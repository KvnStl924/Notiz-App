#!/usr/bin/env node
/**
 * Liest den aktuellen Stand aller Rezepte und Notizen aus dem gemeinsamen Bereich (Firestore) und gibt sie
 * als Markdown aus, im selben Format wie „Exportieren“ in der App. Nur lesen: Das Programm ändert nichts.
 *
 * Der Bereichs-Code steht im Einladungslink (…#join-<Code>) und ist geheim. Er kommt NIE ins Repo.
 * Woher das Programm ihn nimmt (erster Treffer gilt):
 *   1. Umgebungsvariable NOTIZ_BEREICH (Code oder ganzer Einladungslink)
 *   2. Datei .notiz-app-bereich im Benutzerordner (z. B. C:\Users\Kevin\.notiz-app-bereich)
 *
 * Aufruf (im Projektordner):
 *   node tools/rezepte-lesen.mjs                 alle Rezepte und Notizen als Markdown
 *   node tools/rezepte-lesen.mjs --liste         nur Titel, Typ und letzte Änderung
 *   node tools/rezepte-lesen.mjs --rezepte       nur Rezepte
 *   node tools/rezepte-lesen.mjs --ordner out    jede Notiz als eigene .md-Datei in den Ordner „out“
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Code aus einem Einladungslink oder dem Code selbst; null, wenn keiner erkennbar ist. */
export function spaceCode(text) {
  const m = String(text ?? '').trim().match(/(?:#join-)?([0-9a-f]{24,64})\s*$/i);
  return m ? m[1].toLowerCase() : null;
}

/** Firestore-REST-Wert („stringValue“, „arrayValue“ …) in einen normalen JS-Wert umwandeln. */
export function fromValue(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(fromValue);
  if ('mapValue' in v) return fromFields(v.mapValue.fields ?? {});
  return null;
}
export function fromFields(fields) {
  return Object.fromEntries(Object.entries(fields ?? {}).map(([k, v]) => [k, fromValue(v)]));
}

/**
 * Baut die Notizen aus den Dokumenten zusammen, wie es die App tut: Blöcke gehören über `noteId` zu einer
 * Notiz, `order` bestimmt die Reihenfolge, Blöcke ohne Platz in der Liste kommen hinten dran.
 * Gelöschte Notizen (im Papierkorb) fehlen.
 */
export function buildNotes(metas, blocks) {
  const byNote = new Map();
  for (const [id, b] of blocks) {
    if (typeof b.noteId !== 'string' || typeof b.data !== 'string') continue;
    let block;
    try {
      block = JSON.parse(b.data);
    } catch {
      continue;
    }
    if (!byNote.has(b.noteId)) byNote.set(b.noteId, new Map());
    byNote.get(b.noteId).set(id, block);
  }
  const notes = [];
  for (const [id, m] of metas) {
    if (m.deleted || typeof m.title !== 'string') continue;
    const own = byNote.get(id) ?? new Map();
    const order = Array.isArray(m.order) ? m.order.filter((b) => own.has(b)) : [];
    const rest = [...own.keys()].filter((b) => !order.includes(b));
    notes.push({
      id,
      title: m.title,
      type: m.type === 'recipe' ? 'recipe' : 'note',
      servings: m.servings ?? null,
      updatedAt: typeof m.updatedAt === 'number' ? new Date(m.updatedAt).toISOString() : '',
      blocks: [...order, ...rest].map((b) => own.get(b)),
    });
  }
  return notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const row = (cells) => `| ${cells.map(cell).join(' | ')} |`;
const fit = (r, n) => Array.from({ length: n }, (_, i) => r[i] ?? '');

/** Gleiches Format wie writeMarkdown in src/markdown.ts (ein Test prüft das). */
export function toMarkdown(note) {
  const out = ['---', `id: ${note.id}`, `typ: ${note.type === 'recipe' ? 'rezept' : 'notiz'}`];
  if (note.servings != null) out.push(`portionen: ${note.servings}`);
  out.push('---', `# ${note.title}`);
  for (const b of note.blocks) {
    out.push('');
    switch (b.kind) {
      case 'heading':
        out.push(`${'#'.repeat(b.level)} ${b.text}`);
        break;
      case 'text':
        out.push(b.text);
        break;
      case 'checklist':
        for (const i of b.items) out.push(`- [${i.done ? 'x' : ' '}] ${i.text}`);
        break;
      case 'steps':
        b.steps.forEach((s, n) => out.push(`${n + 1}. ${s}`));
        break;
      case 'table':
        out.push(row(b.header), row(b.header.map(() => '---')));
        for (const r of b.rows) out.push(row(fit(r, b.header.length)));
        break;
      case 'image':
        out.push(`![${b.caption}](${b.source})`);
        break;
    }
  }
  return out.join('\n') + '\n';
}

export function readCode() {
  const fromEnv = spaceCode(process.env.NOTIZ_BEREICH);
  if (fromEnv) return fromEnv;
  const file = join(homedir(), '.notiz-app-bereich');
  if (existsSync(file)) return spaceCode(readFileSync(file, 'utf8'));
  return null;
}

export async function listAll(cfg, space, collection) {
  const docs = new Map();
  let pageToken = '';
  do {
    const url =
      `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/spaces/${space}/${collection}` +
      `?key=${cfg.apiKey}&pageSize=300${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Firestore antwortet mit ${res.status} für „${collection}“: ${(await res.text()).slice(0, 300)}`);
    const body = await res.json();
    for (const d of body.documents ?? []) docs.set(d.name.split('/').pop(), fromFields(d.fields));
    pageToken = body.nextPageToken ?? '';
  } while (pageToken);
  return docs;
}

async function main() {
  const args = process.argv.slice(2);
  const space = readCode();
  if (!space) {
    console.error('Kein Bereichs-Code gefunden. NOTIZ_BEREICH setzen oder den Einladungslink in ~/.notiz-app-bereich speichern.');
    process.exit(2);
  }
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  const cfg = JSON.parse(readFileSync(join(root, 'public', 'firebase-config.json'), 'utf8'));
  const [metas, blocks] = await Promise.all([listAll(cfg, space, 'notes'), listAll(cfg, space, 'blocks')]);
  let notes = buildNotes(metas, blocks);
  if (args.includes('--rezepte')) notes = notes.filter((n) => n.type === 'recipe');

  if (args.includes('--liste')) {
    const when = (iso) =>
      iso ? new Date(iso).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' }) : '–';
    for (const n of notes) console.log(`${when(n.updatedAt)}  ${n.type === 'recipe' ? 'Rezept' : 'Notiz '}  ${n.title}`);
    console.log(`\n${notes.length} Einträge`);
    return;
  }
  const dirIdx = args.indexOf('--ordner');
  if (dirIdx >= 0) {
    const dir = args[dirIdx + 1] ?? 'rezepte-export';
    mkdirSync(dir, { recursive: true });
    for (const n of notes) {
      const name = (n.title || 'ohne-titel').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) + ` (${n.id.slice(0, 6)}).md`;
      writeFileSync(join(dir, name), toMarkdown(n), 'utf8');
    }
    console.log(`${notes.length} Dateien in ${dir}`);
    return;
  }
  console.log(notes.map(toMarkdown).join('\n\n'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
