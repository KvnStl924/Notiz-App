import { type Block, type Note, mk } from './model';

/**
 * Fotos in Einträgen (Checkliste, Schritt, Tabellenzelle). Sie stehen als `![Breite](bild:…)` direkt im Text des
 * Eintrags, Breite in Pixeln. So wandern sie beim Verschieben, Löschen und Abgleichen von selbst mit.
 * Für alles, was nur den Text braucht (Suche, Einkaufsliste, Kalorien): `stripPics`.
 */
export interface Pic {
  source: string;
  width: number;
}
export const PIC_MIN = 48;
export const PIC_MAX = 320;
/** Startgröße: in Tabellen klein, in Listen etwas größer */
export const PIC_CELL = 72;
export const PIC_ROW = 120;

const RE = /!\[(\d+)\]\((bild:[0-9a-f]+:\d+)\)/g;

export const stripPics = (text: string) => text.replace(RE, '');
export const picsOf = (text: string): Pic[] => [...text.matchAll(RE)].map((m) => ({ source: m[2], width: Number(m[1]) }));
export const joinPics = (text: string, pics: Pic[]) => text + pics.map((p) => `![${Math.round(p.width)}](${p.source})`).join('');

/** Alle Fotos eines Blocks (`noteImages`: der ganzen Notiz samt Titelbild). */
export function blockImages(b: Block): string[] {
  switch (b.kind) {
    case 'image':
      return [b.source];
    case 'checklist':
      return b.items.flatMap((i) => picsOf(i.text).map((p) => p.source));
    case 'steps':
      return b.steps.flatMap((s) => picsOf(s).map((p) => p.source));
    case 'table':
      return b.rows.flat().flatMap((c) => picsOf(c).map((p) => p.source));
    default:
      return [];
  }
}
export const noteImages = (n: Note) => [...(n.cover ? [n.cover] : []), ...n.blocks.flatMap(blockImages)];

/** Stelle, an der gerade geschrieben wird. `text` = Inhalt beim Öffnen der Kamera, um spätere Änderungen zu bemerken. */
export type Spot =
  | { kind: 'item'; block: string; item: string }
  | { kind: 'step'; block: string; index: number; text: string }
  | { kind: 'cell'; block: string; row: number; col: number; text: string }
  | { kind: 'text'; block: string; text: string; before: string; after: string };

/** Fotos genau an der Stelle einsetzen. `false`: Die Stelle gibt es so nicht mehr. */
export function placePhotos(note: Note, spot: Spot, sources: string[]): boolean {
  const i = note.blocks.findIndex((b) => b.id === spot.block);
  const b = note.blocks[i];
  if (!b) return false;
  const add = (text: string, width: number) => joinPics(text, sources.map((source) => ({ source, width })));
  if (spot.kind === 'item' && b.kind === 'checklist') {
    const it = b.items.find((x) => x.id === spot.item);
    if (!it) return false;
    it.text = add(it.text, PIC_ROW);
    return true;
  }
  if (spot.kind === 'step' && b.kind === 'steps' && b.steps[spot.index] === spot.text) {
    b.steps[spot.index] = add(spot.text, PIC_ROW);
    return true;
  }
  if (spot.kind === 'cell' && b.kind === 'table' && b.rows[spot.row]?.[spot.col] === spot.text) {
    b.rows[spot.row][spot.col] = add(spot.text, PIC_CELL);
    return true;
  }
  if (spot.kind === 'text' && b.kind === 'text' && b.text === spot.text) {
    const before = spot.before.replace(/\n$/, '');
    const after = spot.after.replace(/^\n/, '');
    const head = before.trim() ? [{ ...b, text: before }] : [];
    const tail = after.trim() ? [head.length ? mk.text(after) : { ...b, text: after }] : [];
    note.blocks.splice(i, 1, ...head, ...sources.map((s) => mk.image(s)), ...tail);
    return true;
  }
  return false;
}
