import { useContext, useLayoutEffect, useRef } from 'preact/hooks';
import { colorCss, colorOf, htmlToRich, richToHtml, type Color } from './rich';
import { ReadOnlyCtx } from './ui';

/** Setzt den Cursor ans Ende eines Feldes und holt die Tastatur. */
export function focusField(el: HTMLElement | null | undefined) {
  if (!el) return;
  el.focus();
  if (el instanceof HTMLTextAreaElement) {
    el.setSelectionRange(el.value.length, el.value.length);
    return;
  }
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(false);
  const s = getSelection();
  s?.removeAllRanges();
  s?.addRange(r);
}

/** Feld eines Blocks oder Checklisten-Eintrags (data-block / data-item). */
export const fieldOf = (attr: 'block' | 'item', id: string) =>
  document.querySelector<HTMLElement>(`[data-${attr}="${id}"] .rich, [data-${attr}="${id}"] textarea`);

/** Erste und letzte Zeile der Auswahl (0 = erste Zeile des Feldes). */
export function selectedLines(el: HTMLElement): [number, number] {
  const s = getSelection();
  if (!s?.rangeCount || !el.contains(s.anchorNode)) return [0, 0];
  const r = s.getRangeAt(0);
  const lines = (node: Node, offset: number) => {
    const q = document.createRange();
    q.selectNodeContents(el);
    q.setEnd(node, offset);
    const f = q.cloneContents();
    return (f.textContent?.match(/\n/g)?.length ?? 0) + f.querySelectorAll('br').length;
  };
  return [lines(r.startContainer, r.startOffset), lines(r.endContainer, r.endOffset)];
}

/** Text vor und nach dem Cursor. */
export function splitAtCursor(el: HTMLElement): [string, string] | null {
  if (el instanceof HTMLTextAreaElement) return [el.value.slice(0, el.selectionStart), el.value.slice(el.selectionEnd)];
  const s = getSelection();
  if (!s?.rangeCount || !el.contains(s.anchorNode)) return null;
  const r = s.getRangeAt(0);
  const part = (from: boolean) => {
    const q = document.createRange();
    q.selectNodeContents(el);
    if (from) q.setStart(r.endContainer, r.endOffset);
    else q.setEnd(r.startContainer, r.startOffset);
    return htmlToRich(q.cloneContents());
  };
  return [part(false), part(true)];
}

export type Format = 'bold' | 'italic' | Color | 'none';
/**
 * Cursor steht (ohne Auswahl) in einer Farbmarkierung: Markierung dort teilen und den Cursor dazwischen setzen.
 * Der Browser selbst legt neue Farben nur in die alte hinein, „keine Farbe“ bliebe dadurch wirkungslos.
 */
function leaveColor(): boolean {
  const s = getSelection();
  if (!s?.isCollapsed || !s.anchorNode) return false;
  let mark: HTMLElement | null = null;
  for (let n: Node | null = s.anchorNode; n && !(n as HTMLElement).classList?.contains('rich'); n = n.parentNode)
    if (n instanceof HTMLElement && n.style.backgroundColor && colorOf(n.style.backgroundColor)) mark = n;
  if (!mark) return false;
  const was = { bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic') };
  const r = document.createRange();
  r.setStart(s.anchorNode, s.anchorOffset);
  r.setEndAfter(mark);
  const rest = r.extractContents();
  const gap = document.createTextNode('\u200b'); // unsichtbarer Halt für den Cursor, wird nicht gespeichert
  mark.after(gap);
  if (rest.textContent) gap.after(rest);
  if (!mark.textContent) mark.remove();
  s.collapse(gap, 1);
  for (const k of ['bold', 'italic'] as const) if (document.queryCommandState(k) !== was[k]) document.execCommand(k);
  return true;
}

/** Auswahl formatieren (ohne Auswahl gilt es für das, was als Nächstes getippt wird). */
export function applyFormat(f: Format) {
  document.execCommand('styleWithCSS', false, 'false');
  if (f === 'bold' || f === 'italic') document.execCommand(f);
  else if (leaveColor() && f === 'none') return;
  else document.execCommand('hiliteColor', false, f === 'none' ? 'transparent' : colorCss(f));
}

/** Was am Cursor gerade gilt, auch wenn es eben erst gewählt und noch nichts getippt wurde. */
export function currentFormat(): { b: boolean; i: boolean; h?: Color; head: boolean; list: boolean } {
  const el = document.activeElement;
  const at = { head: !!el?.classList.contains('h-input'), list: !!el?.closest('[data-item]') };
  if (!el?.classList.contains('rich')) return { b: false, i: false, ...at };
  return {
    ...at,
    b: document.queryCommandState('bold'),
    i: document.queryCommandState('italic'),
    h: colorOf(String(document.queryCommandValue('backColor') || '')),
  };
}

/**
 * Markierung hinter kursiver Schrift schräg abschließen, sonst ragen die Buchstaben heraus. Schräg wird nur ein Ende, an dem
 * kursive Schrift steht und nicht gleich die nächste Markierung folgt. Setzt nur Klassen, der Cursor bleibt, wo er ist.
 */
function slantMarks(root: HTMLElement) {
  const spans = [...root.querySelectorAll<HTMLElement>('span')];
  const units: { span?: HTMLElement; italic: boolean }[] = [];
  const walk = (n: Node, span: HTMLElement | undefined, italic: boolean) =>
    n.childNodes.forEach((c) => {
      if (c.nodeType === 3) {
        if ((c.nodeValue ?? '').replace(/\u200b/g, '')) units.push({ span, italic });
      } else if (c instanceof HTMLElement) {
        if (/^(BR|DIV|P)$/.test(c.tagName)) units.push({ italic: false });
        const style = c.style.fontStyle;
        walk(c, colorOf(c.style.backgroundColor) ? c : span, style ? style === 'italic' : italic || /^(I|EM)$/.test(c.tagName));
      }
    });
  walk(root, undefined, false);
  for (const s of spans) {
    const first = units.findIndex((u) => u.span === s);
    const last = units.map((u) => u.span).lastIndexOf(s);
    const l = first >= 0 && units[first].italic && !units[first - 1]?.span;
    const r = last >= 0 && units[last].italic && !units[last + 1]?.span;
    s.classList.toggle('slant-l', l);
    s.classList.toggle('slant-r', r);
    if (l || r) s.style.setProperty('--hl', s.style.backgroundColor);
  }
}

/** Textfeld mit Formatierung. Gespeichert wird Markdown (siehe rich.ts). */
export function RichText(props: {
  value: string;
  onInput: (v: string) => void;
  placeholder?: string;
  class?: string;
  autoFocus?: boolean;
  /** Return erzeugt einen neuen Eintrag statt eines Zeilenumbruchs */
  onEnter?: () => void;
  onBackspaceEmpty?: () => void;
  /** Mehrzeiliges Einfügen in ein einzeiliges Feld: die weiteren Zeilen */
  onPasteLines?: (lines: string[]) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  const readOnly = useContext(ReadOnlyCtx);

  useLayoutEffect(() => {
    // Nur neu aufbauen, wenn der Text von außen kommt; sonst spränge der Cursor
    if (ref.current && props.value !== last.current) {
      ref.current.innerHTML = richToHtml(props.value);
      slantMarks(ref.current);
      last.current = props.value;
    }
  });
  useLayoutEffect(() => {
    if (props.autoFocus) focusField(ref.current);
  }, []);

  const changed = () => {
    const el = ref.current!;
    const v = htmlToRich(el);
    if (!v && !el.textContent) el.innerHTML = v; // sonst bleibt ein Umbruch stehen und verdeckt den Platzhalter
    slantMarks(el);
    last.current = v;
    props.onInput(v);
  };
  const enter = (e: Event) => {
    e.preventDefault();
    if (props.onEnter) props.onEnter();
    else document.execCommand('insertLineBreak');
  };

  return (
    <div
      ref={ref}
      class={'rich ' + (props.class ?? '')}
      contentEditable={!readOnly}
      role="textbox"
      aria-multiline={!props.onEnter}
      data-placeholder={props.placeholder}
      autocapitalize="sentences"
      enterkeyhint={props.onEnter ? 'next' : 'enter'}
      onInput={changed}
      onKeyDown={(e) => {
        if (e.isComposing) return;
        if (e.key === 'Enter') enter(e);
        else if (e.key === 'Backspace' && props.onBackspaceEmpty && !ref.current!.textContent && props.value === '') {
          e.preventDefault();
          props.onBackspaceEmpty();
        }
      }}
      onBeforeInput={(e) => {
        // Manche Android-Tastaturen melden Return nur hier
        if ((e as InputEvent).inputType === 'insertParagraph') enter(e);
      }}
      onPaste={(e) => {
        e.preventDefault();
        const lines = (e.clipboardData?.getData('text/plain') ?? '').replace(/\r/g, '').split('\n');
        const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const many = props.onPasteLines && lines.length > 1;
        document.execCommand('insertHTML', false, many ? esc(lines[0]) : lines.map(esc).join('<br>'));
        if (many) props.onPasteLines!(lines.slice(1).filter((l) => l.trim()));
      }}
    />
  );
}
