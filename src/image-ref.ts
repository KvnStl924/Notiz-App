import type { Note } from './model';

/** Verweis auf ein eigenes Foto im Block: `bild:<id>:<Anzahl Teile>`. Andere Quellen sind normale Bild-Adressen. */
export const imageRef = (id: string, parts: number) => `bild:${id}:${parts}`;
export function parseImageRef(source: string): { id: string; parts: number } | null {
  const m = /^bild:([0-9a-f]+):(\d+)$/.exec(source);
  return m ? { id: m[1], parts: Number(m[2]) } : null;
}
export const hasImage = (note: Note, source: string) => note.blocks.some((b) => b.kind === 'image' && b.source === source);

/** Fotos, die endgültig weg sollen. Gelöscht wird erst, wenn der gemeinsame Bereich erreichbar ist (siehe images.ts). */
export interface Gone {
  source: string;
  noteId: string;
}
const KEY = 'notiz.bilder.weg.v1';
export function goneImages(): Gone[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Gone[];
  } catch {
    return [];
  }
}
export function setGoneImages(list: Gone[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* Speicher nicht verfügbar */
  }
}
export function forgetImages(note: Note) {
  const gone = note.blocks.flatMap((b) => (b.kind === 'image' && parseImageRef(b.source) ? [{ source: b.source, noteId: note.id }] : []));
  if (gone.length) setGoneImages([...goneImages(), ...gone]);
}
