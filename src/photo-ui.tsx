import { createPortal } from 'preact/compat';
import { useContext, useRef, useState } from 'preact/hooks';
import { ImagePlus, MoveDiagonal2, Trash2, Utensils, X } from 'lucide-preact';
import type { Block, Note } from './model';
import { useImage, useThumb } from './images';
import { joinPics, PIC_MAX, PIC_MIN, picsOf, stripPics } from './pics';
import { AutoText, BlockMenu, ReadOnlyCtx, Sheet } from './ui';

/** Foto über den ganzen Bildschirm, nicht nur im Block. */
function Viewer(props: { src: string; alt: string; onRemove?: () => void; onClose: () => void }) {
  const [zoom, setZoom] = useState(false);
  const [ask, setAsk] = useState(false);
  return createPortal(
    <div class="viewer" role="dialog" aria-label="Foto">
      <div class={'viewer-img' + (zoom ? ' zoom' : '')} onClick={() => setZoom(!zoom)}>
        <img src={props.src} alt={props.alt} />
      </div>
      <div class="viewer-bar">
        {props.onRemove && (
          <button class="nav-btn round" aria-label="Foto löschen" onClick={() => setAsk(true)}>
            <Trash2 size={22} />
          </button>
        )}
        <button class="nav-btn round" aria-label="Schließen" onClick={props.onClose}>
          <X size={24} />
        </button>
      </div>
      {ask && (
        <Sheet
          title="Das Foto wird gelöscht, auf beiden Handys."
          actions={[{ label: 'Foto löschen', destructive: true, onSelect: () => (props.onClose(), props.onRemove!()) }]}
          onClose={() => setAsk(false)}
        />
      )}
    </div>,
    document.querySelector('.screen.top') ?? document.getElementById('app')!,
  );
}

/** Griff an der Ecke: ziehen = stufenlos, antippen = nächste Größe. */
function ResizeHandle(props: {
  size: number;
  presets: number[];
  /** neue Größe nach dem Ziehen um dx Pixel */
  at: (start: number, dx: number) => number;
  onLive: (size: number | null) => void;
  onDone: (size: number) => void;
}) {
  const start = (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const from = props.size;
    let size = from;
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - e.clientX;
      if (!moved && Math.hypot(dx, ev.clientY - e.clientY) < 6) return;
      moved = true;
      size = props.at(from, dx);
      props.onLive(size);
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      props.onLive(null);
      if (ev.type === 'pointercancel') return;
      props.onDone(moved ? size : (props.presets.find((p) => p > from + 4) ?? props.presets[0]));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  return (
    <button
      class="resize"
      aria-label="Größe ändern"
      onPointerDown={start}
      onMouseDown={(e) => e.preventDefault()} // Tastatur bleibt offen
      onClick={(e) => e.stopPropagation()}
    >
      <MoveDiagonal2 size={15} strokeWidth={2.4} />
    </button>
  );
}

function InlinePic(props: {
  source: string;
  width: number;
  noteId: string;
  onLive: (w: number | null) => void;
  onWidth: (w: number) => void;
  onRemove: () => void;
}) {
  const readOnly = useContext(ReadOnlyCtx);
  const { src, failed } = useImage(props.source, props.noteId);
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState<number | null>(null);
  const width = live ?? props.width;
  return (
    <span class="pic" style={{ width: `${width}px` }}>
      {src ? (
        <button class="pic-btn" aria-label="Foto groß anzeigen" onClick={() => setOpen(true)}>
          <img src={src} alt="" draggable={false} />
        </button>
      ) : (
        <span class="pic-wait" title={failed ? 'Foto noch nicht da' : 'Foto wird geladen'} />
      )}
      {!readOnly && (
        <ResizeHandle
          size={props.width}
          presets={[PIC_MIN, 72, 120, 200]}
          at={(s, dx) => Math.min(PIC_MAX, Math.max(PIC_MIN, s + dx))}
          onLive={(w) => {
            setLive(w);
            props.onLive(w);
          }}
          onDone={props.onWidth}
        />
      )}
      {open && src && <Viewer src={src} alt="" onRemove={readOnly ? undefined : props.onRemove} onClose={() => setOpen(false)} />}
    </span>
  );
}

/** Die Fotos eines Eintrags, unter dessen Text. `onLive`: Breite während des Ziehens (Tabellen machen die Spalte breiter). */
export function InlinePics(props: {
  text: string;
  noteId: string;
  onChange: (text: string) => void;
  onLive?: (w: number | null) => void;
}) {
  const pics = picsOf(props.text);
  if (!pics.length) return null;
  const set = (list: typeof pics) => props.onChange(joinPics(stripPics(props.text), list));
  return (
    // Antippen eines Fotos soll den Schritt nicht abhaken
    <div class="pics" onClick={(e) => e.stopPropagation()}>
      {pics.map((p) => (
        <InlinePic
          key={p.source}
          {...p}
          noteId={props.noteId}
          onLive={(w) => props.onLive?.(w)}
          onWidth={(width) => set(pics.map((x) => (x === p ? { ...p, width } : x)))}
          onRemove={() => set(pics.filter((x) => x !== p))}
        />
      ))}
    </div>
  );
}

/** Symbol in der Rezeptliste: das Titelbild, sonst Messer und Gabel. */
export function RecipeIcon(props: { note: Note }) {
  return (
    <div class="row-icon recipe">
      <Utensils size={22} />
      {props.note.cover && <Thumb key={props.note.cover} source={props.note.cover} noteId={props.note.id} />}
    </div>
  );
}
function Thumb(props: { source: string; noteId: string }) {
  const src = useThumb(props.source, props.noteId);
  return src ? <img src={src} alt="" draggable={false} /> : null;
}

/** Titelbild oben im Rezept. Beim Bearbeiten mit Knopf zum Hinzufügen und Ändern. */
export function Cover(props: { note: Note; readOnly: boolean; busy: boolean; onPick: (anchor: DOMRect) => void; onRemove: () => void }) {
  const { note } = props;
  const pick = (e: Event) => props.onPick((e.currentTarget as HTMLElement).getBoundingClientRect());
  if (note.cover)
    return (
      <div class="cover">
        <CoverImage key={note.cover} source={note.cover} noteId={note.id} onRemove={props.onRemove} />
        {!props.readOnly && (
          <button class="cover-change" onClick={pick}>
            <ImagePlus size={18} /> {props.busy ? 'Moment …' : 'Ändern'}
          </button>
        )}
      </div>
    );
  if (props.readOnly) return null;
  return (
    <button class="cover-add" onClick={pick}>
      <ImagePlus size={22} /> {props.busy ? 'Bild wird vorbereitet …' : 'Titelbild hinzufügen'}
    </button>
  );
}
function CoverImage(props: { source: string; noteId: string; onRemove: () => void }) {
  const { src, failed } = useImage(props.source, props.noteId);
  const [open, setOpen] = useState(false);
  if (!src) return <div class="photo-wait">{failed ? 'Bild noch nicht da, wird weiter versucht …' : 'Bild wird geladen …'}</div>;
  return (
    <>
      <button class="cover-img" aria-label="Titelbild groß anzeigen" onClick={() => setOpen(true)}>
        <img src={src} alt="" draggable={false} />
      </button>
      {open && <Viewer src={src} alt="" onRemove={props.onRemove} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Foto als eigener Block. Breite in Prozent. */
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
  const [live, setLive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const width = live ?? b.width ?? 100;
  return (
    <>
      <div class="card glass photo" ref={box}>
        {src ? (
          <div class={'photo-size' + (width < 100 ? ' small' : '')} style={{ width: `${width}%` }}>
            <button class="photo-btn" onClick={() => setOpen(true)} aria-label="Foto groß anzeigen">
              <img src={src} alt={b.caption} draggable={false} />
            </button>
            {!props.readOnly && (
              <ResizeHandle
                size={b.width ?? 100}
                presets={[30, 60, 100]}
                at={(s, dx) => {
                  const w = Math.round(s + (dx / box.current!.clientWidth) * 100);
                  return w > 96 ? 100 : Math.max(20, w);
                }}
                onLive={setLive}
                onDone={(w) => {
                  b.width = w;
                  props.update();
                }}
              />
            )}
          </div>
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
      {open && src && (
        <Viewer src={src} alt={b.caption} onRemove={props.readOnly ? undefined : props.onRemove} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
