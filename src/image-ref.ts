import type { Note } from './model';
import { noteImages } from './pics';

/** Verweis auf ein eigenes Foto im Block: `bild:<id>:<Anzahl Teile>`. Andere Quellen sind normale Bild-Adressen. */
export const imageRef = (id: string, parts: number) => `bild:${id}:${parts}`;
export function parseImageRef(source: string): { id: string; parts: number } | null {
  const m = /^bild:([0-9a-f]+):(\d+)$/.exec(source);
  return m ? { id: m[1], parts: Number(m[2]) } : null;
}
export const hasImage = (note: Note, source: string) => noteImages(note).includes(source);

/** Fotos, die endgültig weg sollen. Gelöscht wird erst, wenn der gemeinsame Bereich erreichbar ist (siehe images.ts). */
export interface Gone {
  source: string;
  noteId: string;
  /** frühestens dann löschen (Zeitstempel), damit „Rückgängig“ das Foto noch findet */
  after?: number;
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
  const gone = noteImages(note).filter(parseImageRef).map((source) => ({ source, noteId: note.id }));
  if (gone.length) setGoneImages([...goneImages(), ...gone]);
}
