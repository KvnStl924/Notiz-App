import { createPortal } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  Bold, Check, Folder, FolderOpen, Heading, Highlighter, ImagePlus, Italic, ListChecks, ListOrdered, ShoppingCart, Table2, Trash2, X,
} from 'lucide-preact';
import type { Block, Note } from './model';
import { addImage, dropImage, useImage } from './images';
import { applyFormat, type Format } from './rich-ui';
import { COLORS, colorCss, stripRich, type Color } from './rich';
import { sectionBlocks, shoppable } from './note-shop';
import { store } from './store';
import { AutoText, BlockMenu, type MenuItem, Sheet } from './ui';

/* ───────── Übersicht ───────── */

const DAY = 86_400_000;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** „14:05“, „Gestern“, „Montag“, „7. Dez.“, „7. Dez. 2025“ */
export function shortDate(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const days = Math.round((midnight(now) - midnight(d)) / DAY);
  if (days <= 0) return d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  if (days === 1) return 'Gestern';
  if (days < 7) return d.toLocaleDateString('de-DE', { weekday: 'long' });
  const same = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', ...(same ? {} : { year: 'numeric' }) });
}

/** Vorschautext, Stand der Checklisten und Zahl der Fotos. */
export function noteSummary(n: Note): { text: string; done: number; total: number; photos: number } {
  const lines: string[] = [];
  let done = 0;
  let total = 0;
  let photos = 0;
  for (const b of n.blocks) {
    if (b.kind === 'text') lines.push(...b.text.split('\n').map(stripRich));
    else if (b.kind === 'heading') lines.push(b.text);
    else if (b.kind === 'steps') lines.push(...b.steps);
    else if (b.kind === 'image') photos++;
    else if (b.kind === 'table') lines.push(...b.rows.map((r) => r.filter((c) => c.trim()).join(' ')));
    else if (b.kind === 'checklist') {
      const items = b.items.filter((i) => i.text.trim());
      total += items.length;
      done += items.filter((i) => i.done).length;
      lines.push(...items.filter((i) => !i.done).map((i) => stripRich(i.text)));
    }
  }
  return { text: lines.map((l) => l.trim()).filter(Boolean).slice(0, 6).join(' · '), done, total, photos };
}

/* ───────── Ordner ───────── */

const FOLDER_COLORS = ['#ff9500', '#007aff', '#34c759', '#af52de', '#ff2d55', '#5ac8fa', '#a2845e'];
const SUGGESTED = ['Haus', 'Arbeit', 'Privat'];
export function folderColor(name: string): string {
  const known = SUGGESTED.indexOf(name);
  if (known >= 0) return FOLDER_COLORS[known];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return FOLDER_COLORS[3 + (h % (FOLDER_COLORS.length - 3))];
}
export const foldersOf = (notes: Note[]) =>
  [...new Set(notes.filter((n) => n.type === 'note' && n.folder).map((n) => n.folder!))].sort((a, b) => a.localeCompare(b, 'de'));

export function FolderPanel(props: { current?: string; onPick: (f: string | undefined) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const all = foldersOf(store.all());
  const list = [...all, ...SUGGESTED.filter((s) => !all.includes(s))];
  const pick = (f: string | undefined) => {
    props.onPick(f);
    props.onClose();
  };
  const typed = name.trim();
  return (
    <>
      <div class="sheet-backdrop" onClick={props.onClose} />
      <div class="panel glass strong" role="dialog" aria-label="Ordner">
        <button class="panel-close" onClick={props.onClose} aria-label="Schließen">
          <X size={20} />
        </button>
        <h2 class="panel-title">Ordner</h2>
        <div class="folder-list">
          <button class="folder-row" onClick={() => pick(undefined)}>
            <FolderOpen size={22} /> <span>Kein Ordner</span> {!props.current && <Check size={20} />}
          </button>
          {list.map((f) => (
            <button class="folder-row" key={f} onClick={() => pick(f)}>
              <Folder size={22} color={folderColor(f)} fill={folderColor(f)} /> <span>{f}</span> {props.current === f && <Check size={20} />}
            </button>
          ))}
        </div>
        <label class="field-label" for="new-folder">
          Neuer Ordner
        </label>
        <input
          id="new-folder"
          class="field"
          value={name}
          maxLength={30}
          placeholder="Name"
          enterKeyHint="done"
          onInput={(e) => setName(e.currentTarget.value)}
          onKeyDown={(e) => e.key === 'Enter' && typed && pick(typed)}
        />
        <button class="btn-primary" disabled={!typed} onClick={() => pick(typed)}>
          Anlegen und verschieben
        </button>
      </div>
    </>
  );
}

/* ───────── Einkaufsliste: ganze Notiz oder Kategorie ───────── */

export function ShopSheet(props: { note: Note; onSend: (blocks: Block[]) => void; onClose: () => void }) {
  const { note } = props;
  const heads = note.blocks.flatMap((b) =>
    b.kind === 'heading' && b.text.trim() && shoppable(sectionBlocks(note, b.id)).length ? [{ id: b.id, text: b.text.trim() }] : [],
  );
  return (
    <Sheet
      title="Was soll auf die Einkaufsliste? Schon abgehakte Einträge bleiben hier."
      actions={[
        { label: 'Ganze Notiz', onSelect: () => props.onSend(note.blocks) },
        ...heads.map((h) => ({ key: h.id, label: `Nur „${h.text}“`, onSelect: () => props.onSend(sectionBlocks(note, h.id)) })),
      ]}
      onClose={props.onClose}
    />
  );
}

/* ───────── Leiste über der Tastatur ───────── */

/** Höhe der Bildschirmtastatur (0 = zu). */
export function useKeyboard(): number {
  const [h, set] = useState(0);
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const f = () => set(Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)));
    v.addEventListener('resize', f);
    v.addEventListener('scroll', f);
    f();
    return () => {
      v.removeEventListener('resize', f);
      v.removeEventListener('scroll', f);
    };
  }, []);
  return h;
}

export interface ToolbarActions {
  checklist: () => void;
  heading: () => void;
  table: () => void;
  steps: () => void;
  photo: (anchor: DOMRect) => void;
}

export function NoteToolbar(props: { bottom: number; actions: ToolbarActions }) {
  const [colors, setColors] = useState(false);
  const [on, setOn] = useState({ b: false, i: false });
  useEffect(() => {
    const f = () => {
      const rich = document.activeElement?.classList.contains('rich');
      const b = !!rich && document.queryCommandState('bold');
      const i = !!rich && document.queryCommandState('italic');
      setOn((o) => (o.b === b && o.i === i ? o : { b, i }));
    };
    document.addEventListener('selectionchange', f);
    return () => document.removeEventListener('selectionchange', f);
  }, []);
  const a = props.actions;
  const fmt = (f: Format) => () => {
    applyFormat(f);
    if (f !== 'bold' && f !== 'italic') setColors(false);
  };
  return (
    <div
      class="note-bar glass strong"
      style={{ bottom: props.bottom ? `${props.bottom + 8}px` : 'calc(var(--safe-bottom) + 10px)' }}
      // Feld behält den Cursor, die Tastatur bleibt offen
      onMouseDown={(e) => e.preventDefault()}
      role="toolbar"
      aria-label="Bearbeiten"
    >
      {colors ? (
        <>
          {(Object.keys(COLORS) as Color[]).map((c) => (
            <button key={c} aria-label={`Markieren: ${c === 'gruen' ? 'grün' : c}`} onClick={fmt(c)}>
              <i class="swatch" style={{ background: colorCss(c).replace('0.38', '1') }} />
            </button>
          ))}
          <button aria-label="Markierung entfernen" onClick={fmt('none')}>
            <i class="swatch none" />
          </button>
          <button aria-label="Zurück" onClick={() => setColors(false)}>
            <X size={21} />
          </button>
        </>
      ) : (
        <>
          <button aria-label="Checkliste" onClick={a.checklist}>
            <ListChecks size={23} />
          </button>
          <button aria-label="Fett" aria-pressed={on.b} class={on.b ? 'on' : ''} onClick={fmt('bold')}>
            <Bold size={21} />
          </button>
          <button aria-label="Kursiv" aria-pressed={on.i} class={on.i ? 'on' : ''} onClick={fmt('italic')}>
            <Italic size={21} />
          </button>
          <button aria-label="Farbig markieren" onClick={() => setColors(true)}>
            <Highlighter size={21} />
          </button>
          <button aria-label="Überschrift" onClick={a.heading}>
            <Heading size={21} />
          </button>
          <button aria-label="Foto" onClick={(e) => a.photo(e.currentTarget.getBoundingClientRect())}>
            <ImagePlus size={22} />
          </button>
          <button aria-label="Tabelle" onClick={a.table}>
            <Table2 size={21} />
          </button>
          <button aria-label="Schritt für Schritt" onClick={a.steps}>
            <ListOrdered size={21} />
          </button>
        </>
      )}
    </div>
  );
}

/* ───────── Fotos ───────── */

/** Drei Wege zum Foto: Kamera, Galerie, Dateien. Liefert die Menüpunkte und die versteckten Felder dazu. */
export function usePhotoPicker(noteId: string, onAdd: (sources: string[]) => void, onError: (t: string) => void) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const picked = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const list = [...(input.files ?? [])];
    input.value = ''; // dasselbe Bild noch einmal wählbar
    if (!list.length) return;
    setBusy(true);
    const ok: string[] = [];
    let bad = 0;
    for (const f of list) {
      try {
        ok.push(await addImage(f, noteId));
      } catch {
        bad++;
      }
    }
    setBusy(false);
    if (ok.length) onAdd(ok);
    if (bad) onError(bad === 1 ? 'Eine Datei ist kein lesbares Bild' : `${bad} Dateien sind keine lesbaren Bilder`);
  };
  const items: Omit<MenuItem, 'icon'>[] = [
    { label: 'Foto aufnehmen', onSelect: () => camera.current?.click() },
    { label: 'Aus der Galerie', onSelect: () => gallery.current?.click() },
    { label: 'Aus dem Datei-Manager', onSelect: () => files.current?.click() },
  ];
  const inputs = (
    <div hidden>
      <input ref={camera} type="file" accept="image/*" capture="environment" onChange={picked} />
      <input ref={gallery} type="file" accept="image/*" multiple onChange={picked} />
      <input ref={files} type="file" multiple onChange={picked} />
    </div>
  );
  return { items, inputs, busy };
}

export function ImageView(props: {
  b: Extract<Block, { kind: 'image' }>;
  noteId: string;
  readOnly: boolean;
  update: () => void;
  onRemove: () => void;
}) {
  const { b } = props;
  const { src, failed } = useImage(b.source, props.noteId);
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [ask, setAsk] = useState(false);
  return (
    <>
      <div class="card glass photo">
        {src ? (
          <button class="photo-btn" onClick={() => setOpen(true)} aria-label="Foto groß anzeigen">
            <img src={src} alt={b.caption} />
          </button>
        ) : (
          <div class="photo-wait">{failed ? 'Foto noch nicht da, wird weiter versucht …' : 'Foto wird geladen …'}</div>
        )}
        {(!props.readOnly || b.caption) && (
          <div class="add-row">
          <AutoText
            class="photo-cap"
            value={b.caption}
            placeholder="Beschriftung"
            singleLine
            onInput={(v) => {
              b.caption = v;
              props.update();
            }}
          />
          <BlockMenu />
          </div>
        )}
      </div>
      {open && src && createPortal(
        // über den ganzen Bildschirm, nicht nur im Block
        <div class="viewer" role="dialog" aria-label="Foto">
          <div class={'viewer-img' + (zoom ? ' zoom' : '')} onClick={() => setZoom(!zoom)}>
            <img src={src} alt={b.caption} />
          </div>
          <div class="viewer-bar">
            {!props.readOnly && (
              <button class="nav-btn round" aria-label="Foto löschen" onClick={() => setAsk(true)}>
                <Trash2 size={22} />
              </button>
            )}
            <button
              class="nav-btn round"
              aria-label="Schließen"
              onClick={() => {
                setOpen(false);
                setZoom(false);
              }}
            >
              <X size={24} />
            </button>
          </div>
          {ask && (
            <Sheet
              title="Das Foto wird aus der Notiz gelöscht, auf beiden Handys."
              actions={[
                {
                  label: 'Foto löschen',
                  destructive: true,
                  onSelect: () => {
                    props.onRemove();
                    dropImage(b.source, props.noteId);
                  },
                },
              ]}
              onClose={() => setAsk(false)}
            />
          )}
        </div>,
        document.querySelector('.screen.top') ?? document.getElementById('app')!,
      )}
    </>
  );
}

/** Kennzeichnung eines Eintrags von der Einkaufsliste. */
export function MarkBadge(props: { mark?: string }) {
  if (!props.mark) return null;
  return (
    <span class={'mark ' + props.mark}>
      <ShoppingCart size={12} strokeWidth={2.4} /> {props.mark === 'bought' ? 'Gekauft' : 'Zuhause'}
    </span>
  );
}
