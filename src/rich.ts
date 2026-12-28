import { stripPics } from './pics';

/**
 * Formatierter Text in Notizen, gespeichert als einfaches Markdown:
 * **fett**, *kursiv*, ==markiert== (gelb) und =={gruen}markiert== für andere Farben.
 * Formatierungen gelten immer nur innerhalb einer Zeile. Echte * und == im Text werden mit \ geschützt.
 */
export type Color = 'gelb' | 'gruen' | 'blau' | 'rot';
export const COLORS: Record<Color, [number, number, number]> = {
  gelb: [255, 204, 0],
  gruen: [52, 199, 89],
  blau: [0, 122, 255],
  rot: [255, 59, 48],
};

export interface Run {
  t: string;
  b?: boolean;
  i?: boolean;
  h?: Color;
}

/** Kommt `mark` in der Zeile ab `from` noch einmal vor (ohne Schutzzeichen davor)? */
function closes(line: string, mark: string, from: number): boolean {
  for (let p = from; p < line.length; p++) {
    if (line[p] === '\\') p++;
    else if (line.startsWith(mark, p)) return true;
  }
  return false;
}

function parseLine(line: string, out: Run[]) {
  let b = false;
  let i = false;
  let h: Color | undefined;
  let t = '';
  const flush = () => {
    if (t) out.push({ t, ...(b && { b }), ...(i && { i }), ...(h && { h }) });
    t = '';
  };
  for (let p = 0; p < line.length; ) {
    if (line[p] === '\\' && '*=\\'.includes(line[p + 1] ?? ' ')) {
      t += line[p + 1];
      p += 2;
    } else if (line.startsWith('**', p) && (b || closes(line, '**', p + 2))) {
      flush();
      b = !b;
      p += 2;
    } else if (line[p] === '*' && (i || closes(line, '*', p + 1))) {
      flush();
      i = !i;
      p += 1;
    } else if (line.startsWith('==', p) && (h || closes(line, '==', p + 2))) {
      flush();
      p += 2;
      if (h) h = undefined;
      else {
        const m = /^\{(gelb|gruen|blau|rot)\}/.exec(line.slice(p));
        h = m ? (m[1] as Color) : 'gelb';
        if (m) p += m[0].length;
      }
    } else t += line[p++];
  }
  flush();
}

export function parseRich(text: string): Run[] {
  const out: Run[] = [];
  text.split('\n').forEach((l, n) => {
    if (n) out.push({ t: '\n' });
    parseLine(l, out);
  });
  return out;
}

/** `all`: jedes = schützen (nötig, sobald Farbmarken im Text sind), sonst nur doppelte. */
const escape = (t: string, all: boolean) =>
  t.replace(/\\(?=[*=\\]|$)/g, '\\\\').replace(/\*/g, '\\*').replace(all ? /=/g : /=(?==)|(?<==)=/g, '\\=');

export function writeRich(runs: Run[]): string {
  let out = '';
  let cur: Run = { t: '' };
  const colored = runs.some((r) => r.h);
  const go = (n: Omit<Run, 't'>, next = '') => {
    // erst schließen, dann öffnen: Die Reihenfolge passt zum Lesen in parseLine
    if (cur.h && cur.h !== n.h) out += '==';
    if (!!cur.b !== !!n.b && !!cur.i !== !!n.i) out += '***';
    else if (!!cur.b !== !!n.b) out += '**';
    else if (!!cur.i !== !!n.i) out += '*';
    if (n.h && cur.h !== n.h) out += n.h === 'gelb' && !next.startsWith('{') ? '==' : `=={${n.h}}`;
    cur = { t: '', ...n };
  };
  for (const r of runs) {
    r.t.split('\n').forEach((part, n) => {
      if (n) {
        go({});
        out += '\n';
      }
      if (!part) return;
      go({ b: r.b, i: r.i, h: r.h }, part);
      out += escape(part, colored);
    });
  }
  go({});
  return out;
}

/** Nur der Text, ohne Formatierung und Fotos (Listen, Suche, Einkaufsliste). */
export const stripRich = (text: string) => parseRich(stripPics(text)).map((r) => r.t).join('');

const html = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const colorCss = (c: Color) => `rgba(${COLORS[c].join(', ')}, 0.38)`;

export function richToHtml(text: string): string {
  let s = '';
  let open: Color | undefined;
  // gleiche Farbe bleibt eine Markierung, auch wenn sich darin fett oder kursiv ändert
  const mark = (h?: Color) => {
    if (h === open) return;
    if (open) s += '</span>';
    if (h) s += `<span style="background-color: ${colorCss(h)}">`;
    open = h;
  };
  for (const r of parseRich(text)) {
    mark(r.h);
    let h = r.t === '\n' ? '<br>' : html(r.t);
    if (r.i) h = `<i>${h}</i>`;
    if (r.b) h = `<b>${h}</b>`;
    s += h;
  }
  mark();
  return text.endsWith('\n') ? s + '<br>' : s; // die letzte leere Zeile braucht einen zweiten Umbruch, um sichtbar zu sein
}

export function colorOf(css: string): Color | undefined {
  const n = css.match(/[\d.]+/g)?.map(Number);
  if (!n || n.length < 3 || n[3] === 0) return undefined;
  return (Object.keys(COLORS) as Color[]).find((c) => COLORS[c].every((v, i) => Math.abs(v - n[i]) < 3));
}

/** Inhalt eines bearbeitbaren Feldes zurück in Markdown. */
export function htmlToRich(root: Node): string {
  const runs: Run[] = [];
  const walk = (node: Node, a: Omit<Run, 't'>) => {
    node.childNodes.forEach((c) => {
      if (c.nodeType === 3) {
        runs.push({ t: (c.nodeValue ?? '').replace(/\u00a0/g, ' ').replace(/[\u200b\r]/g, ''), ...a });
        return;
      }
      if (c.nodeType !== 1) return;
      const el = c as HTMLElement;
      if (el.tagName === 'BR') {
        runs.push({ t: '\n' });
        return;
      }
      if (/^(DIV|P)$/.test(el.tagName) && runs.length && !runs[runs.length - 1].t.endsWith('\n')) runs.push({ t: '\n' });
      const n = { ...a };
      if (/^(B|STRONG)$/.test(el.tagName)) n.b = true;
      if (/^(I|EM)$/.test(el.tagName)) n.i = true;
      const w = el.style.fontWeight;
      if (w) n.b = w === 'bold' || Number(w) >= 600;
      const s = el.style.fontStyle;
      if (s) n.i = s === 'italic';
      if (el.style.backgroundColor) n.h = colorOf(el.style.backgroundColor);
      walk(el, n);
    });
  };
  walk(root, {});
  return writeRich(runs).replace(/\n$/, ''); // der letzte Umbruch ist nur Platzhalter
}
