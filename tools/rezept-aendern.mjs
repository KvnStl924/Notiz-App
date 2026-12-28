#!/usr/bin/env node
/**
 * Ändert eine bestehende Notiz bzw. ein Rezept im gemeinsamen Bereich (Firestore) anhand einer Markdown-Datei,
 * wie sie `node tools/rezepte-lesen.mjs --ordner …` schreibt (mit `id:` im Kopf). Beide Handys übernehmen die
 * Änderung per Live-Sync. Unveränderte Blöcke bleiben unangetastet, damit nichts unnötig überschrieben wird.
 *
 * Ohne --schreiben wird nur angezeigt, was sich ändern würde (Probelauf).
 *   node tools/rezept-aendern.mjs "rezepte/Waffeln (63973d).md"
 *   node tools/rezept-aendern.mjs "rezepte/Waffeln (63973d).md" --schreiben
 *
 * Neues Rezept (Datei ohne `id:`) anlegen, auf Wunsch mit Titelbild (JPEG, höchstens etwa 420 KB; auch bei bestehenden):
 *   node tools/rezept-aendern.mjs neu.md --neu --titelbild bild.jpg --schreiben
 *
 * Vorher immer eine Sicherung ziehen (rezepte-lesen.mjs --ordner). Der Bereichs-Code kommt wie beim Lesen aus
 * NOTIZ_BEREICH oder ~/.notiz-app-bereich und nie ins Repo.
 */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildNotes, listAll, readCode } from './rezepte-lesen.mjs';

const checkRe = /^[-*] \[([ xX])\] ?(.*)$/;
const stepRe = /^\d+[.)] ?(.*)$/;
const headingRe = /^(#{1,6}) +(.*)$/;
const imageRe = /^!\[(.*?)\]\((.*?)\)$/;

const newId = () => randomBytes(8).toString('hex');

function cells(line) {
  let t = line.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
  return t.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}
const fit = (r, n) => (r.length === n ? r : r.length > n ? r.slice(0, n) : [...r, ...Array(n - r.length).fill('')]);

/** Gleiches Ergebnis wie parseMarkdown in src/markdown.ts (ein Test prüft das), Blöcke noch ohne id. */
export function parseNote(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  const meta = {};
  if (lines[0]?.trim() === '---') {
    i = 1;
    while (i < lines.length && lines[i].trim() !== '---') {
      const c = lines[i].indexOf(':');
      if (c > 0) meta[lines[i].slice(0, c).trim()] = lines[i].slice(c + 1).split(/\s+#/)[0].trim();
      i++;
    }
    i++;
  }
  let title = null;
  const blocks = [];
  const blank = (l) => l.trim() === '';
  while (i < lines.length) {
    const line = lines[i];
    if (blank(line)) {
      i++;
      continue;
    }
    const h = headingRe.exec(line);
    if (h) {
      const level = h[1].length;
      if (level === 1 && title === null) title = h[2].trim();
      else blocks.push({ kind: 'heading', text: h[2].trim(), level });
      i++;
      continue;
    }
    if (checkRe.test(line)) {
      const items = [];
      while (i < lines.length && checkRe.test(lines[i])) {
        const m = checkRe.exec(lines[i]);
        items.push({ text: m[2].trim(), done: m[1].toLowerCase() === 'x' });
        i++;
      }
      blocks.push({ kind: 'checklist', items });
      continue;
    }
    if (stepRe.test(line)) {
      const steps = [];
      while (i < lines.length && stepRe.test(lines[i])) steps.push(stepRe.exec(lines[i++])[1].trim());
      blocks.push({ kind: 'steps', steps });
      continue;
    }
    if (line.trimStart().startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].trimStart().startsWith('|')) rows.push(cells(lines[i++]));
      const sep = rows.length >= 2 && rows[1].every((c) => /^:?-+:?$/.test(c));
      const header = rows[0];
      blocks.push({ kind: 'table', header, rows: rows.slice(sep ? 2 : 1).map((r) => fit(r, header.length)) });
      continue;
    }
    const img = imageRe.exec(line.trim());
    if (img) {
      blocks.push({ kind: 'image', source: img[2], caption: img[1] });
      i++;
      continue;
    }
    const para = [];
    while (
      i < lines.length &&
      !blank(lines[i]) &&
      !headingRe.test(lines[i]) &&
      !checkRe.test(lines[i]) &&
      !stepRe.test(lines[i]) &&
      !lines[i].trimStart().startsWith('|')
    ) {
      para.push(lines[i++]);
    }
    blocks.push({ kind: 'text', text: para.join('\n') });
  }
  return {
    id: meta.id ?? null,
    title: title ?? 'Ohne Titel',
    type: meta.typ === 'rezept' ? 'recipe' : 'note',
    servings: /^\d+$/.test(meta.portionen ?? '') ? Number(meta.portionen) : null,
    blocks,
  };
}

/** Block ohne ids vergleichbar machen (Checklisten-Punkte haben eigene ids). */
const trimAll = (v) =>
  typeof v === 'string' ? v.trim() : Array.isArray(v) ? v.map(trimAll) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trimAll(x)])) : v;
const shape = (b) => {
  const plain = b.kind === 'checklist' ? { ...b, items: b.items.map((x) => ({ text: x.text, done: x.done })) } : { ...b };
  delete plain.id;
  // feste Reihenfolge der Felder und ohne Leerzeichen am Rand, damit gleiche Inhalte gleich aussehen
  return JSON.stringify(trimAll(plain), Object.keys(plain).sort().concat('text', 'done'));
};

/**
 * Ordnet neue Blöcke den alten zu (gleiche Reihenfolge, gleiche Art, am liebsten gleicher Inhalt), auch wenn vorne
 * oder in der Mitte etwas dazukommt. Ergebnis: je neuem Block der alte Block oder null.
 */
function align(old, next) {
  const score = (a, b) => (a.kind !== b.kind ? 0 : shape(a) === shape(b) ? 3 : 2);
  const m = Array.from({ length: old.length + 1 }, () => Array(next.length + 1).fill(0));
  for (let i = old.length - 1; i >= 0; i--)
    for (let j = next.length - 1; j >= 0; j--) {
      const s = score(old[i], next[j]);
      m[i][j] = Math.max(m[i + 1][j], m[i][j + 1], s ? s + m[i + 1][j + 1] : 0);
    }
  const out = Array(next.length).fill(null);
  for (let i = 0, j = 0; i < old.length && j < next.length; ) {
    const s = score(old[i], next[j]);
    if (s && m[i][j] === s + m[i + 1][j + 1]) out[j++] = old[i++];
    else if (m[i][j] === m[i + 1][j]) i++;
    else j++;
  }
  return out;
}

/**
 * Plant die Änderung: Zugeordnete Blöcke behalten ihre id; nur geänderte werden
 * geschrieben, weggefallene gelöscht. Ergebnis: { blocks (mit ids), write: [...], remove: [...] }.
 */
export function plan(current, next) {
  const match = align(current.blocks, next.blocks);
  const blocks = next.blocks.map((b, i) => {
    const old = match[i];
    if (!old) {
      const fresh = { ...b, id: newId() };
      if (b.kind === 'checklist') fresh.items = b.items.map((it) => ({ id: newId(), ...it }));
      return fresh;
    }
    // Felder, die Markdown nicht kennt (z. B. Kochfortschritt „done“ bei Schritten), bleiben erhalten
    const merged = { ...old, ...b, id: old.id };
    if (b.kind === 'steps' && Array.isArray(old.done) && old.done.length !== b.steps.length) delete merged.done;
    if (b.kind === 'checklist') merged.items = b.items.map((it, j) => ({ id: newId(), ...old.items?.[j], ...it }));
    return merged;
  });
  const before = new Map(current.blocks.map((b) => [b.id, b]));
  const write = blocks.filter((b) => !before.has(b.id) || shape(before.get(b.id)) !== shape(b));
  const keep = new Set(blocks.map((b) => b.id));
  const remove = current.blocks.filter((b) => !keep.has(b.id)).map((b) => b.id);
  return { blocks, write, remove };
}

/** Wert ins Firestore-REST-Format. */
function toValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toValue(x)])) } };
}
const fields = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, toValue(v)]));

/** JPEG in Teile zerlegen, wie es die App tut (Firestore-Regeln: unter 200 000 Zeichen je Dokument). */
function readCover(path) {
  const buf = readFileSync(path);
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error('Das Titelbild muss ein JPEG sein.');
  const data = `data:image/jpeg;base64,${buf.toString('base64')}`;
  const parts = data.match(/[^]{1,190000}/g);
  if (parts.length > 3) throw new Error('Das Titelbild ist zu groß (höchstens etwa 420 KB).');
  return { id: newId(), parts };
}

async function main() {
  const args = process.argv.slice(2);
  const at = args.indexOf('--titelbild');
  const cover = at >= 0 ? readCover(args.splice(at, 2)[1]) : null;
  const isNew = args.includes('--neu');
  const file = args.find((a) => !a.startsWith('--'));
  const doWrite = args.includes('--schreiben');
  if (!file) {
    console.error('Aufruf: node tools/rezept-aendern.mjs <datei.md> [--schreiben]');
    process.exit(2);
  }
  const space = readCode();
  if (!space) {
    console.error('Kein Bereichs-Code gefunden (NOTIZ_BEREICH oder ~/.notiz-app-bereich).');
    process.exit(2);
  }
  const next = parseNote(readFileSync(file, 'utf8'));
  if (isNew) {
    if (next.id) throw new Error('--neu ist nur für Dateien ohne „id:“ im Kopf.');
    next.id = newId();
  }
  if (!next.id) throw new Error('In der Datei fehlt „id:“ im Kopf – nur bestehende Notizen lassen sich ändern.');
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  const cfg = JSON.parse(readFileSync(join(root, 'public', 'firebase-config.json'), 'utf8'));
  const [metas, blockDocs] = await Promise.all([listAll(cfg, space, 'notes'), listAll(cfg, space, 'blocks')]);
  const all = buildNotes(metas, blockDocs);
  if (isNew && all.some((n) => n.title === next.title)) throw new Error(`„${next.title}“ gibt es schon.`);
  const current = isNew ? { id: next.id, title: null, type: next.type, servings: null, blocks: [] } : all.find((n) => n.id === next.id);
  if (!current) throw new Error(`Notiz ${next.id} gibt es im Bereich nicht (gelöscht?).`);

  const p = plan(current, next);
  const metaChanged =
    current.title !== next.title ||
    current.type !== next.type ||
    current.servings !== next.servings ||
    current.blocks.map((b) => b.id).join() !== p.blocks.map((b) => b.id).join();
  console.log(`${next.title}: ${p.write.length} Block/Blöcke geändert, ${p.remove.length} entfernt${metaChanged ? ', Kopf geändert' : ''}.`);
  for (const b of p.write) console.log(`  ~ ${b.kind} ${b.id}`);
  for (const id of p.remove) console.log(`  - ${id}`);
  if (cover) console.log(`  + Titelbild (${cover.parts.length} Teile)`);
  if (!p.write.length && !p.remove.length && !metaChanged && !cover) return;
  if (!doWrite) {
    console.log('Probelauf: nichts geschrieben. Mit --schreiben übernehmen.');
    return;
  }

  const now = Date.now();
  const base = `projects/${cfg.projectId}/databases/(default)/documents/spaces/${space}`;
  const writes = [
    // Fototeile ohne `rev`, wie in src/images.ts
    ...(cover?.parts ?? []).map((data, i) => ({
      update: { name: `${base}/blocks/${cover.id}-${i}`, fields: fields({ noteId: next.id, data, foto: cover.id }) },
    })),
    ...p.write.map((b, i) => ({
      update: { name: `${base}/blocks/${b.id}`, fields: fields({ noteId: next.id, data: JSON.stringify(b), rev: now + i, by: 'claude' }) },
    })),
    ...p.remove.map((id) => ({ delete: `${base}/blocks/${id}` })),
    {
      update: {
        name: `${base}/notes/${next.id}`,
        fields: fields({
          title: next.title,
          type: next.type,
          servings: next.servings,
          // kennt die Markdown-Datei nicht, darf aber nicht verloren gehen
          ...(metas.get(next.id)?.pinned && { pinned: true }),
          ...(metas.get(next.id)?.folder && { folder: metas.get(next.id).folder }),
          ...((cover || metas.get(next.id)?.cover) && { cover: cover ? `bild:${cover.id}:${cover.parts.length}` : metas.get(next.id).cover }),
          order: p.blocks.map((b) => b.id),
          updatedAt: now + p.write.length,
          by: 'claude',
        }),
      },
    },
  ];
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents:commit?key=${cfg.apiKey}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes }) },
  );
  if (!res.ok) throw new Error(`Firestore antwortet mit ${res.status}: ${(await res.text()).slice(0, 300)}`);
  console.log('Geschrieben.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
