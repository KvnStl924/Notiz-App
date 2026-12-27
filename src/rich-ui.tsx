import { useContext, useLayoutEffect, useRef } from 'preact/hooks';
import { colorCss, htmlToRich, richToHtml, type Color } from './rich';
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

export type Format = 'bold' | 'italic' | Color | 'none';
/** Auswahl formatieren (ohne Auswahl gilt es für das, was als Nächstes getippt wird). */
export function applyFormat(f: Format) {
  document.execCommand('styleWithCSS', false, 'false');
  if (f === 'bold' || f === 'italic') document.execCommand(f);
  else document.execCommand('hiliteColor', false, f === 'none' ? 'transparent' : colorCss(f));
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
