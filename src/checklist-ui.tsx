import { useContext, useRef, useState } from 'preact/hooks';
import { GripVertical, Plus } from 'lucide-preact';
import { type Block, type CheckItem, mk } from './model';
import { MarkBadge } from './note-ui';
import { InlinePics } from './photo-ui';
import { joinPics, picsOf, stripPics } from './pics';
import { fieldOf, focusField, RichText } from './rich-ui';
import { AutoText, BlockMenu, CheckCircle, ReadOnlyCtx } from './ui';

type Checklist = Extract<Block, { kind: 'checklist' }>;

/**
 * Checkliste: Erledigtes steht unten (die gespeicherte Reihenfolge bleibt, beim Zurücknehmen kehrt der Eintrag an
 * seinen Platz zurück), Verschieben am Griff rechts, Aufräumen mit einem Tipp.
 */
export function ChecklistView(props: {
  b: Checklist;
  noteId: string;
  focus: boolean;
  rich: boolean;
  update: () => void;
  toggle: (it: CheckItem) => void;
  /** Return im leeren letzten Eintrag: Liste beenden und darunter weiterschreiben */
  onLeave?: () => void;
  /** Aufgeräumt; `before` = Einträge davor, fürs Rückgängigmachen */
  onTidied: (removed: number, before: CheckItem[]) => void;
}) {
  const { b, update } = props;
  const readOnly = useContext(ReadOnlyCtx);
  const [focusItem, setFocusItem] = useState<string | null>(props.focus ? (b.items[b.items.length - 1]?.id ?? null) : null);
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ idx: number; dy: number; rects: { top: number; h: number }[] } | null>(null);
  const open = b.items.filter((i) => !i.done);
  const done = b.items.filter((i) => i.done);

  const insertAfter = (it: CheckItem | null, texts: string[]) => {
    const fresh = texts.map((t) => mk.item(t));
    b.items.splice(it ? b.items.indexOf(it) + 1 : b.items.length, 0, ...fresh);
    setFocusItem(fresh[fresh.length - 1].id);
    update();
  };

  /** Wohin der gezogene Eintrag beim Loslassen kommt. */
  const target = (d: NonNullable<typeof drag>) => {
    const mid = d.rects[d.idx].top + d.rects[d.idx].h / 2 + d.dy;
    let to = d.idx;
    d.rects.forEach((r, j) => {
      if (j > d.idx && mid > r.top + r.h / 2) to++;
      if (j < d.idx && mid < r.top + r.h / 2) to--;
    });
    return to;
  };
  const startDrag = (e: PointerEvent, idx: number) => {
    e.preventDefault();
    const rects = [...box.current!.querySelectorAll('.li.open')].map((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, h: r.height };
    });
    let cur = { idx, dy: 0, rects };
    setDrag(cur);
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      cur = { ...cur, dy: ev.clientY - e.clientY };
      setDrag(cur);
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      setDrag(null);
      const to = target(cur);
      if (ev.type === 'pointerup' && to !== idx) {
        const list = b.items.filter((i) => !i.done);
        list.splice(to, 0, ...list.splice(idx, 1));
        b.items = [...list, ...b.items.filter((i) => i.done)];
        update();
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  const shift = (idx: number) => {
    if (!drag) return undefined;
    if (idx === drag.idx) return { transform: `translateY(${drag.dy}px)` };
    const to = target(drag);
    const h = drag.rects[drag.idx].h;
    const y = idx > drag.idx && idx <= to ? -h : idx < drag.idx && idx >= to ? h : 0;
    return { transform: `translateY(${y}px)`, transition: 'transform 0.2s var(--ease)' };
  };

  const row = (it: CheckItem, idx: number) => {
    const pics = picsOf(it.text);
    const shared = {
      value: stripPics(it.text),
      placeholder: 'Eintrag',
      autoFocus: focusItem === it.id,
      onInput: (v: string) => {
        it.text = joinPics(v, pics);
        update();
      },
      onEnter: () => {
        if (!it.text.trim() && props.onLeave && b.items.length > 1) {
          b.items.splice(b.items.indexOf(it), 1);
          props.onLeave();
        } else insertAfter(it, ['']);
      },
      onBackspaceEmpty: () => {
        if (b.items.length < 2 || pics.length) return;
        // erst den Cursor umsetzen, dann entfernen: so bleibt die Tastatur offen
        const near = open[idx - 1] ?? open[idx + 1];
        if (near) focusField(fieldOf('item', near.id));
        b.items.splice(b.items.indexOf(it), 1);
        update();
      },
    };
    return (
      <div
        class={'li' + (it.done ? ' is-done' : ' open') + (drag?.idx === idx && !it.done ? ' dragging' : '')}
        key={it.id}
        data-item={it.id}
        style={it.done ? undefined : shift(idx)}
      >
        <CheckCircle done={it.done} onToggle={() => props.toggle(it)} />
        {props.rich ? (
          <RichText {...shared} onPasteLines={(l) => l.length && insertAfter(it, l)} />
        ) : (
          <AutoText {...shared} enterKeyHint="next" />
        )}
        <MarkBadge mark={it.mark} />
        {!readOnly && !it.done && open.length > 1 && (
          <span class="grip" onPointerDown={(e) => startDrag(e, idx)} aria-hidden="true">
            <GripVertical size={18} />
          </span>
        )}
        <InlinePics
          text={it.text}
          noteId={props.noteId}
          onChange={(t) => {
            it.text = t;
            update();
          }}
        />
      </div>
    );
  };

  return (
    <div class="card glass" ref={box}>
      {open.map(row)}
      <div class="add-row">
        <button class="add-line" onClick={() => insertAfter(open[open.length - 1] ?? null, [''])}>
          <Plus size={20} /> Eintrag
        </button>
        <BlockMenu />
      </div>
      {done.length > 0 && (
        <>
          <div class="done-head">
            <span>{done.length} erledigt</span>
            {!readOnly && (
              <button
                onClick={() => {
                  const before = [...b.items];
                  b.items = b.items.filter((i) => !i.done);
                  if (!b.items.length) b.items.push(mk.item());
                  update();
                  props.onTidied(done.length, before);
                }}
              >
                Aufräumen
              </button>
            )}
          </div>
          {done.map(row)}
        </>
      )}
    </div>
  );
}
