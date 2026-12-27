import type { Block, Note } from './model';
import { mk } from './model';
import { foodOf, gramsOf } from './calories';

/**
 * Kochzeit steht als eigene Textzeile im Rezept („Kochzeit: 40 Min.“). So braucht sie kein neues Datenfeld:
 * Markdown, Live-Sync und ältere App-Versionen kommen damit zurecht. Die App zeigt sie oben an statt als Text.
 */
const TIME = /^\s*(?:Kochzeit|Gesamtzeit|Zubereitungszeit)\s*:([^\n]*)$/i;

export const isTimeBlock = (b: Block) => b.kind === 'text' && TIME.test(b.text);

export function cookTime(note: Note): string {
  const b = note.blocks.find(isTimeBlock);
  return b?.kind === 'text' ? (TIME.exec(b.text)?.[1].trim() ?? '') : '';
}

/** Kochzeit setzen; leer = Zeile entfernen. */
export function setCookTime(note: Note, value: string) {
  const b = note.blocks.find(isTimeBlock);
  if (!value.trim()) note.blocks = note.blocks.filter((x) => x !== b);
  else if (b?.kind === 'text') b.text = `Kochzeit: ${value}`;
  else note.blocks = [mk.text(`Kochzeit: ${value}`), ...note.blocks];
}

/** Gesamtgewicht aller Zutaten (roh). `missing`: Zutaten ohne bestimmbares Gewicht, außer Salz, Gewürzen usw. */
export function totalWeight(rows: { name: string; amount: string }[]): { grams: number; missing: string[] } {
  let grams = 0;
  const missing: string[] = [];
  for (const r of rows) {
    const g = gramsOf(r.amount, r.name);
    if (g !== null) grams += g;
    else if (foodOf(r.name)?.kcal !== 0) missing.push(r.name.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim() || r.name);
  }
  return { grams, missing };
}

/** „ca. 850 g“, ab 1 kg „ca. 1,85 kg“ (auf 10 g gerundet). */
export function weightText(grams: number): string {
  const g = Math.round(grams / 10) * 10;
  return g >= 1000 ? `ca. ${(g / 1000).toLocaleString('de-DE', { maximumFractionDigits: 2 })} kg` : `ca. ${g} g`;
}
