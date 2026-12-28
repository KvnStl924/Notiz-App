import { useEffect, useState } from 'preact/hooks';
import { newId } from './model';
import { store } from './store';
import { sync } from './sync/manager';
import { goneImages, hasImage, imageRef, parseImageRef, setGoneImages, type Gone } from './image-ref';

/**
 * Fotos in Notizen. Sie werden auf dem Gerät verkleinert (dabei verschwinden auch Ort und Kameradaten), liegen in
 * der IndexedDB und gehen in Teilen in den gemeinsamen Bereich. Im Block steht nur ein Verweis (image-ref.ts).
 */
const PART = 190_000; // Zeichen je Dokument, die Firestore-Regeln erlauben 200 000
const MAX_PARTS = 3;

interface Rec {
  id: string;
  noteId: string;
  data: string; // data:-URL
  /** Anfang des Bereichs-Codes, in den das Foto schon hochgeladen ist */
  sent?: string;
}

/* ───────── Ablage auf dem Gerät ───────── */

const mem = new Map<string, Rec>();
let dbp: Promise<IDBDatabase | null> | null = null;
function db(): Promise<IDBDatabase | null> {
  dbp ??= new Promise((res) => {
    try {
      const r = indexedDB.open('notiz-bilder', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('bilder', { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch {
      res(null);
    }
  });
  return dbp;
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const d = await db();
  if (!d) return undefined;
  return new Promise((res, rej) => {
    const tx = d.transaction('bilder', mode);
    const req = fn(tx.objectStore('bilder'));
    tx.oncomplete = () => res(req.result);
    tx.onerror = tx.onabort = () => rej(tx.error ?? new Error('Speicher voll'));
  });
}
async function putLocal(r: Rec) {
  mem.set(r.id, r);
  await run('readwrite', (s) => s.put(r));
}
async function getLocal(id: string): Promise<Rec | undefined> {
  const r = mem.get(id) ?? ((await run('readonly', (s) => s.get(id)).catch(() => undefined)) as Rec | undefined);
  if (r) mem.set(id, r);
  return r;
}
async function removeLocal(id: string) {
  mem.delete(id);
  await run('readwrite', (s) => s.delete(id)).catch(() => {});
}

/* ───────── Aufnehmen ───────── */

async function shrink(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const [max, q] of [[1600, 0.82], [1600, 0.7], [1280, 0.7], [1024, 0.6], [800, 0.5]]) {
      const f = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * f));
      c.height = Math.max(1, Math.round(img.naturalHeight * f));
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff'; // durchsichtige Bilder bekommen einen weißen Hintergrund
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', q);
      if (data.length <= PART * MAX_PARTS) return data;
    }
    throw new Error('zu groß');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Foto übernehmen; liefert den Verweis für den Block. Fehler, wenn die Datei kein lesbares Bild ist. */
export async function addImage(file: Blob, noteId: string): Promise<string> {
  const data = await shrink(file);
  const id = newId();
  await putLocal({ id, noteId, data });
  return imageRef(id, Math.ceil(data.length / PART));
}

/* ───────── Abgleich ───────── */

const spaceKey = () => sync.saved?.space.slice(0, 8);
let running = false;

/** Neue Fotos hochladen und endgültig gelöschte entfernen. Gefahrlos beliebig oft aufrufbar. */
export async function syncImages() {
  const engine = sync.engine;
  const key = spaceKey();
  if (running) return;
  running = true;
  try {
    if (engine && key && sync.view === 'online') {
      const all = ((await run('readonly', (s) => s.getAll()).catch(() => undefined)) as Rec[] | undefined) ?? [...mem.values()];
      for (const r of all) {
        const note = store.get(r.noteId);
        const ref = imageRef(r.id, Math.ceil(r.data.length / PART));
        if (r.sent === key || !note || !hasImage(note, ref)) continue;
        // jeder Teil einzeln, damit ein einzelner Schreibvorgang klein bleibt
        for (let i = 0; i * PART < r.data.length; i++)
          await engine.putDocs([{ id: `${r.id}-${i}`, data: { noteId: r.noteId, data: r.data.slice(i * PART, (i + 1) * PART), foto: r.id } }]);
        await putLocal({ ...r, sent: key });
      }
    }
    const left: Gone[] = [];
    const todo = goneImages();
    for (const g of todo) {
      const ref = parseImageRef(g.source);
      const note = store.get(g.noteId);
      if (!ref || (note && hasImage(note, g.source))) continue; // wiederhergestellt: behalten
      if (g.after && g.after > Date.now()) {
        left.push(g);
        continue;
      }
      if (sync.saved) {
        // Nur löschen, wenn sicher ist, dass das Foto nirgends mehr gebraucht wird
        if (!engine || sync.view !== 'online' || (!note && !engine.isDeleted(g.noteId))) {
          left.push(g);
          continue;
        }
        await engine.deleteDocs(Array.from({ length: ref.parts }, (_, i) => `${ref.id}-${i}`));
      }
      await removeLocal(ref.id);
    }
    // während des Löschens neu hinzugekommene behalten
    setGoneImages([...left, ...goneImages().filter((g) => !todo.some((x) => x.source === g.source))]);
  } catch {
    /* nicht erreichbar: beim nächsten Mal */
  } finally {
    running = false;
  }
}

const UNDO = 15_000;
/** Foto gehört nicht mehr zur Notiz (gelöscht, auch mit Zeile, Eintrag oder Block). */
export function dropImage(source: string, noteId: string) {
  if (!parseImageRef(source)) return;
  setGoneImages([...goneImages(), { source, noteId, after: Date.now() + UNDO }]);
  window.setTimeout(() => void syncImages(), UNDO + 500);
}

export function startImageSync() {
  let was = '';
  sync.subscribe(() => {
    if (sync.view !== was && sync.view === 'online') window.setTimeout(() => void syncImages(), 1000);
    was = sync.view;
  });
}

/* ───────── Anzeigen ───────── */

async function load(source: string, noteId: string): Promise<string | null> {
  const ref = parseImageRef(source);
  if (!ref) return source;
  const local = await getLocal(ref.id);
  if (local) return local.data;
  const engine = sync.engine;
  if (!engine) return null;
  const docs = await Promise.all(Array.from({ length: ref.parts }, (_, i) => engine.getDoc(`${ref.id}-${i}`)));
  if (docs.some((d) => typeof d?.data !== 'string')) return null;
  const data = docs.map((d) => d!.data as string).join('');
  if (!data.startsWith('data:image/')) return null;
  await putLocal({ id: ref.id, noteId, data, sent: spaceKey() }).catch(() => {});
  return data;
}

const thumbs = new Map<string, string>();
/** Kleines quadratisches Bild für die Liste; wird je Foto nur einmal berechnet. */
export function useThumb(source: string, noteId: string): string | null {
  const { src } = useImage(source, noteId);
  const [, force] = useState(0);
  useEffect(() => {
    if (!src || thumbs.has(source)) return;
    let off = false;
    const img = new Image();
    img.src = src;
    void img
      .decode()
      .then(() => {
        const c = document.createElement('canvas');
        c.width = c.height = 168;
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        c.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 168, 168);
        thumbs.set(source, c.toDataURL('image/jpeg', 0.85));
        if (!off) force((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [src, source]);
  return thumbs.get(source) ?? null;
}

/** Bildadresse zu einem Block. `failed`: gerade nicht zu bekommen (es wird weiter versucht). */
export function useImage(source: string, noteId: string): { src: string | null; failed: boolean } {
  const [state, set] = useState<{ src: string | null; failed: boolean }>({ src: null, failed: false });
  useEffect(() => {
    let off = false;
    let timer = 0;
    let tries = 0;
    const go = async () => {
      const src = await load(source, noteId).catch(() => null);
      if (off) return;
      set({ src, failed: !src && tries >= 2 });
      // Der Text ist oft schneller da als das Foto vom anderen Handy
      if (!src && tries++ < 40) timer = window.setTimeout(() => void go(), Math.min(15_000, 1500 * tries));
    };
    set({ src: null, failed: false });
    void go();
    return () => {
      off = true;
      window.clearTimeout(timer);
    };
  }, [source]);
  return state;
}
