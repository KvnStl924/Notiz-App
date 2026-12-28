import { createContext, Fragment } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  Check,
  ChevronRight,
  CircleMinus,
  Clock,
  ClipboardPaste,
  Inbox,
  Copy,
  Ellipsis,
  Folder,
  FileText,
  ImagePlus,
  Heading,
  ListChecks,
  ListOrdered,
  Minus,
  Pin,
  PinOff,
  Plus,
  Scale,
  Search,
  ShoppingCart,
  Table2,
  Trash2,
  Type,
  Utensils,
} from 'lucide-preact';
import { type Block, type Note, type NoteType, mk, newRecipe } from './model';
import { writeMarkdown } from './markdown';
import { shop, store, useNote, useNotes, usePortions } from './store';
import { ChecklistView } from './checklist-ui';
import { dropImage, syncImages } from './images';
import { Cover, ImageView, InlinePics, RecipeIcon } from './photo-ui';
import { joinPics, noteImages, picsOf, placePhotos, type Spot, stripPics } from './pics';
import {
  FolderPanel, folderColor, foldersOf, MarkBadge, noteSummary, NoteToolbar, shortDate, ShopSheet, useKeyboard, usePhotoPicker,
} from './note-ui';
import { sectionBlocks, sendToShop, shoppable, textToItems, toggleInNote } from './note-shop';
import { fieldOf, focusField, RichText, selectedLines, splitAtCursor } from './rich-ui';
import { stripRich } from './rich';
import { sync, usePresence } from './sync/manager';
import { ImportPanel } from './import-ui';
import { InboxPanel } from './inbox-ui';
import { TrashPanel } from './trash-ui';
import { personColor } from './sync-ui';
import { AutoText, BlockMenu, BlockMenuCtx, Menu, type MenuItem, ReadOnlyCtx, Sheet, SwipeRow, Toast, useScrolled } from './ui';
import { convertInText, nameColumn, scaleAmount, scaleInText, shopAmount } from './units';
import { sortByAisle } from './foods';
import { estimateCalories } from './calories';
import { ingredientsOf } from './shopping';
import { cookTime, isTimeBlock, setCookTime, totalWeight, weightText } from './recipe-info';

/** Ganz oben im Rezept: Kochzeit und Gesamtgewicht aller Zutaten (mit den gerade gewählten Portionen). */
function InfoRow(props: { note: Note; factor: number }) {
  const time = cookTime(props.note);
  const { grams } = totalWeight(ingredientsOf(props.note).map((g) => ({ name: g.name, amount: scaleAmount(g.amount, props.factor) })));
  if (!time && !grams) return null;
  return (
    <div class="recipe-info">
      {time && (
        <span>
          <Clock size={17} /> Kochzeit <b>{time}</b>
        </span>
      )}
      {grams > 0 && (
        <span>
          <Scale size={17} /> Gesamtgewicht <b>{weightText(grams)}</b>
        </span>
      )}
    </div>
  );
}

/** Kalorien des ganzen Gerichts (mit den gerade gewählten Portionen), grob geschätzt. */
function CalorieRow(props: { note: Note; factor: number }) {
  const rows = ingredientsOf(props.note).map((g) => ({ name: g.name, amount: scaleAmount(g.amount, props.factor) }));
  if (rows.length === 0) return null;
  const { kcal, fat, carbs, protein, kcalOnly, unknown, noWeight } = estimateCalories(rows);
  const rounded = Math.round(kcal / 10) * 10;
  const notWeighed = totalWeight(rows).missing.filter((n) => !noWeight.includes(n));
  const grams = (g: number) => `ca. ${Math.round(g).toLocaleString('de-DE')} g`;
  return (
    <div class="kcal">
      <div class="meta-row" style={{ margin: '0 4px' }}>
        <span>Kalorien (ganzes Gericht)</span>
        <span class="kcal-value">ca. {rounded.toLocaleString('de-DE')} kcal</span>
      </div>
      <div class="kcal-macros">
        <span>
          Fett <b>{grams(fat)}</b>
        </span>
        <span>
          Kohlenhydrate <b>{grams(carbs)}</b>
        </span>
        <span>
          Eiweiß <b>{grams(protein)}</b>
        </span>
      </div>
      {kcalOnly.length > 0 && (
        <p class="kcal-missing">Nur bei den Kalorien mitgezählt: {kcalOnly.join(', ')}.</p>
      )}
      {unknown.length > 0 && (
        <p class="kcal-missing">
          Unbekannt: {unknown.join(', ')}. Kalorien je 100 g (steht auf der Packung) in Klammern hinter die Zutat
          schreiben, z. B. „Cremefine (90 kcal)“.
        </p>
      )}
      {noWeight.length > 0 && (
        <p class="kcal-missing">
          Ohne Gewicht: {noWeight.join(', ')}. Gewicht in Klammern hinter die Menge schreiben, z. B. „1 Dose (140 g)“.
        </p>
      )}
      {notWeighed.length > 0 && <p class="kcal-missing">Nicht im Gesamtgewicht: {notWeighed.join(', ')}.</p>}
    </div>
  );
}

export type Tab = NoteType | 'shopping';
export const TAB_TITLE: Record<Tab, string> = { recipe: 'Rezepte', note: 'Notizen', shopping: 'Einkauf' };

/** Faktor für die Mengen im Lesemodus (gewählte Portionen / Portionen des Rezepts). 1 = unverändert. */
const ScaleCtx = createContext(1);

/** „heute“, „gestern“ oder „24.12.“ */
function dayText(ts: number): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(new Date(ts))) / 86_400_000);
  return diff <= 0 ? 'heute' : diff === 1 ? 'gestern' : new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
}

const portionText = (n: number) => `${n} ${n === 1 ? 'Portion' : 'Portionen'}`;

/** Für wie viele Portionen eingekauft wurde; auffällig mit Knopf, wenn gerade eine andere Zahl eingestellt ist. */
function ShoppedRow(props: { shopped: { n: number; at: number } | null; shown: number; onApply: (n: number) => void }) {
  const { shopped, shown } = props;
  if (!shopped) return null;
  const differs = shopped.n !== shown;
  return (
    <div class={'shopped' + (differs ? ' differs' : '')}>
      {differs ? <ShoppingCart size={18} /> : <Check size={18} strokeWidth={2.6} />}
      <span>
        Eingekauft für <b>{portionText(shopped.n)}</b> ({dayText(shopped.at)})
      </span>
      {differs && <button onClick={() => props.onApply(shopped.n)}>Auf {shopped.n} stellen</button>}
    </div>
  );
}

/* ───────────────────────── Liste ───────────────────────── */

function plain(n: Note): string {
  return n.blocks
    .map((b) => {
      switch (b.kind) {
        case 'heading':
          return b.text;
        case 'text':
          return stripRich(b.text);
        case 'image':
          return b.caption;
        case 'checklist':
          return b.items.map((i) => stripRich(i.text)).join(' ');
        case 'steps':
          return b.steps.map(stripPics).join(' ');
        case 'table':
          return [...b.header, ...b.rows.flat().map(stripPics)].join(' ');
        default:
          return '';
      }
    })
    .join(' ');
}

function subtitle(n: Note): string {
  if (n.type === 'recipe') {
    const t = n.blocks.find((b) => b.kind === 'table');
    const zutaten = t && t.kind === 'table' ? t.rows.filter((r) => r.some((c) => c.trim())).length : 0;
    const parts = [];
    if (n.servings) parts.push(`${n.servings} Portionen`);
    if (zutaten) parts.push(`${zutaten} Zutaten`);
    return parts.join(' · ') || 'Leeres Rezept';
  }
  const c = n.blocks.find((b) => b.kind === 'checklist');
  if (c && c.kind === 'checklist') {
    const done = c.items.filter((i) => i.done).length;
    return `Checkliste · ${done} von ${c.items.length} erledigt`;
  }
  const text = n.blocks.find((b) => b.kind === 'text' && b.text.trim());
  return text && text.kind === 'text' ? text.text.split('\n')[0] : 'Kein weiterer Text';
}

/** Gewählter Ordner; neue Notizen landen darin. Bleibt beim Wechsel zwischen den Bereichen bestehen. */
let activeFolder: string | null = null;

function NoteRow(props: { n: Note; onOpen: (id: string) => void }) {
  const { n } = props;
  const s = noteSummary(n);
  return (
    <SwipeRow onTap={() => props.onOpen(n.id)} onDelete={() => store.remove(n.id)}>
      <div class="row-icon" style={{ background: n.folder ? folderColor(n.folder) : 'linear-gradient(160deg,#ffe066,#ffc400)' }}>
        {n.folder ? <Folder size={22} /> : <FileText size={22} />}
      </div>
      <div class="row-text">
        <div class="row-title">{n.title || 'Neue Notiz'}</div>
        <div class="row-sub two">{s.text || (s.photos ? '' : 'Kein weiterer Text')}</div>
        <div class="row-facts">
          <span>{shortDate(n.updatedAt)}</span>
          {n.folder && <span>{n.folder}</span>}
          {s.total > 0 && (
            <span class={s.done === s.total ? 'all' : ''}>
              <Check size={13} strokeWidth={3} /> {s.done} von {s.total} erledigt
            </span>
          )}
          {s.photos > 0 && (
            <span>
              <ImagePlus size={13} /> {s.photos}
            </span>
          )}
        </div>
      </div>
      <ChevronRight class="row-chevron" size={20} />
    </SwipeRow>
  );
}

export function ListScreen(props: { type: NoteType; onOpen: (id: string) => void; onNew: () => void }) {
  const [menu, setMenu] = useState<{ anchor: DOMRect; items: MenuItem[] } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const all = useNotes();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState(activeFolder);
  const folders = props.type === 'note' ? foldersOf(all) : [];
  // Ordner verschwindet mit seiner letzten Notiz
  const folder = props.type === 'note' && picked && folders.includes(picked) ? picked : null;
  activeFolder = props.type === 'note' ? folder : activeFolder;
  const { scrolled, onScroll } = useScrolled();
  const needle = q.trim().toLowerCase();
  const notes = all.filter(
    (n) => n.type === props.type && (!folder || n.folder === folder) && (!needle || (n.title + ' ' + plain(n)).toLowerCase().includes(needle)),
  );
  const isRecipe = props.type === 'recipe';

  return (
    <div class={'screen-inner' + (scrolled ? ' scrolled' : '')} style={{ display: 'contents' }}>
      <div class="navbar">
        <div class="navbar-bg" />
        <div class="nav-title">{TAB_TITLE[props.type]}</div>
        <span />
        <div style={{ display: 'flex', gap: '8px' }}>
          <button class="nav-btn round glass tint" onClick={() => setTrashOpen(true)} aria-label="Papierkorb">
            <Trash2 size={21} />
          </button>
        <button
          class="nav-btn round glass tint"
          aria-label="Neu"
          onClick={(e) =>
            setMenu({
              anchor: (e.currentTarget as HTMLElement).getBoundingClientRect(),
              items: [
                {
                  label: props.type === 'recipe' ? 'Neues Rezept' : 'Neue Notiz',
                  icon: <Plus size={20} />,
                  onSelect: props.onNew,
                },
                {
                  label: 'Aus Text einfügen',
                  icon: <ClipboardPaste size={20} />,
                  onSelect: () => setImportOpen(true),
                },
                ...(props.type === 'recipe'
                  ? [{ label: 'Rezept-Eingang', icon: <Inbox size={20} />, onSelect: () => setInboxOpen(true) }]
                  : []),
              ],
            })
          }
        >
          <Plus size={24} strokeWidth={2.2} />
        </button>
        </div>
      </div>
      <div class={'scroll' + (scrolled ? ' scrolled' : '')} onScroll={onScroll}>
        <h1 class="large-title">{TAB_TITLE[props.type]}</h1>
        <label class="search glass">
          <Search size={18} />
          <input
            type="search"
            placeholder="Suchen"
            value={q}
            onInput={(e) => setQ((e.target as HTMLInputElement).value)}
            enterkeyhint="search"
          />
        </label>
        {folders.length > 0 && (
          <div class="chips" role="tablist" aria-label="Ordner">
            {[null, ...folders].map((f) => (
              <button key={f ?? ''} role="tab" aria-selected={folder === f} class={'chip' + (folder === f ? ' on' : '')} onClick={() => setPicked(f)}>
                {f && <i style={{ background: folderColor(f) }} />}
                {f ?? 'Alle'}
              </button>
            ))}
          </div>
        )}

        {notes.length === 0 ? (
          <div class="empty">
            {isRecipe ? <Utensils size={46} strokeWidth={1.4} /> : <FileText size={46} strokeWidth={1.4} />}
            <h3>{needle ? 'Keine Ergebnisse' : isRecipe ? 'Noch keine Rezepte' : 'Noch keine Notizen'}</h3>
            <p>{needle ? `Zu „${q}“ wurde nichts gefunden.` : 'Tippe oben rechts auf das Plus, um zu beginnen.'}</p>
          </div>
        ) : !isRecipe ? (
          [notes.filter((n) => n.pinned), notes.filter((n) => !n.pinned)].map(
            (part, i, both) =>
              part.length > 0 && (
                <section key={i} class="note-group">
                  {both[0].length > 0 && (
                    <h2 class="list-head">
                      {i === 0 && <Pin size={14} />} {i === 0 ? 'Angeheftet' : 'Weitere Notizen'}
                    </h2>
                  )}
                  <div class="group glass">
                    {part.map((n) => (
                      <NoteRow key={n.id} n={n} onOpen={props.onOpen} />
                    ))}
                  </div>
                </section>
              ),
          )
        ) : (
          <div class="group glass">
            {notes.map((n) => (
              <SwipeRow key={n.id} onTap={() => props.onOpen(n.id)} onDelete={() => store.remove(n.id)}>
                <RecipeIcon note={n} />
                <div class="row-text">
                  <div class="row-title">{n.title || 'Neues Rezept'}</div>
                  <div class="row-sub">{subtitle(n)}</div>
                </div>
                <ChevronRight class="row-chevron" size={20} />
              </SwipeRow>
            ))}
          </div>
        )}
      </div>

      {menu && <Menu anchor={menu.anchor} items={menu.items} onClose={() => setMenu(null)} />}
      {inboxOpen && <InboxPanel onClose={() => setInboxOpen(false)} />}
      {trashOpen && <TrashPanel onClose={() => setTrashOpen(false)} />}
      {importOpen && (
        <ImportPanel
          type={props.type}
          onClose={() => setImportOpen(false)}
          onImported={(id) => {
            setImportOpen(false);
            props.onOpen(id);
          }}
        />
      )}
    </div>
  );
}

/* ───────────────────────── Editor ───────────────────────── */

function isEmptyNote(n: Note): boolean {
  if (n.title.trim() || n.cover) return false;
  return n.blocks.every((b) => {
    switch (b.kind) {
      case 'heading':
      case 'text':
        return !b.text.trim() || (n.type === 'recipe' && (b.text === 'Zutaten' || b.text === 'Zubereitung'));
      case 'checklist':
        return b.items.every((i) => !i.text.trim());
      case 'steps':
        return b.steps.every((s) => !s.trim());
      case 'table':
        return b.rows.every((r) => r.every((c) => !c.trim()));
      default:
        return false;
    }
  });
}

/** Räumt beim Speichern leere Zeilen und Blöcke weg. */
function tidy(n: Note) {
  for (const b of n.blocks) {
    if (b.kind === 'table') b.rows = b.rows.filter((r) => r.some((c) => c.trim()));
    if (b.kind === 'steps') {
      const keep = b.steps.map((x) => x.trim() !== '');
      if (b.done) b.done = b.done.filter((_, i) => keep[i]);
      b.steps = b.steps.filter((_, i) => keep[i]);
    }
    if (b.kind === 'checklist') b.items = b.items.filter((i) => i.text.trim());
  }
  n.blocks = n.blocks.filter((b) => {
    switch (b.kind) {
      case 'heading':
      case 'text':
        return b.text.trim() !== '';
      case 'steps':
        return b.steps.length > 0;
      case 'checklist':
        return b.items.length > 0;
      default:
        return true;
    }
  });
}

/** Vorlage anlegen und speichern. */
export function createNote(type: NoteType): Note {
  const n = type === 'recipe' ? newRecipe() : mk.note({ blocks: [mk.text('')], ...(activeFolder && { folder: activeFolder }) });
  store.save(n);
  return n;
}

export function EditorScreen(props: {
  id: string;
  backLabel: string;
  onBack: () => void;
  focusTitle: boolean;
  onShowShopping: () => void;
}) {
  const note = useNote(props.id);
  const [, force] = useState(0);
  const others = usePresence(props.id);
  const [menu, setMenu] = useState<{ anchor: DOMRect; items: MenuItem[] } | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  // Gewählte Portionen fürs Lesen: gelten auf allen Geräten, das Rezept selbst bleibt unverändert
  const portions = usePortions();
  const choosePortions = (n: number) => portions.choose(props.id, n);
  const shown = portions.chosen(props.id) ?? note?.servings ?? 1;
  const factor = shown / (note?.servings ?? 1);
  const { scrolled, onScroll } = useScrolled();
  // Rezepte öffnen im Lesemodus (nichts lässt sich versehentlich ändern); neue Rezepte direkt im Bearbeiten-Modus
  const [editing, setEditing] = useState(!note || note.type !== 'recipe' || props.focusTitle);
  const [toast, setToast] = useState<{ text: string; action?: { label: string; run: () => void } } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const plusRef = useRef<HTMLButtonElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const [folderOpen, setFolderOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  /** Block, in dem zuletzt geschrieben wurde: dort setzt die Leiste an */
  const current = useRef<string | null>(null);
  /** Stelle, an der beim Öffnen des Foto-Menüs geschrieben wurde: dort kommt das Foto hin */
  const spot = useRef<Spot | null>(null);
  const images = useRef<string[]>([]);
  images.current = note ? noteImages(note) : [];
  const [typing, setTyping] = useState(false);
  const keyboard = useKeyboard();
  const photos = usePhotoPicker(
    props.id,
    (sources) => {
      const n = store.get(props.id);
      if (!n) return;
      if (!spot.current || !placePhotos(n, spot.current, sources)) insertBlocks(n, sources.map((s) => mk.image(s)));
      spot.current = null;
      store.save(n);
      window.setTimeout(() => void syncImages(), 1500);
    },
    (t) => showToast(t),
  );

  const coverPicker = usePhotoPicker(
    props.id,
    ([source]) => {
      const n = store.get(props.id);
      if (!n) return;
      const old = n.cover;
      n.cover = source;
      store.save(n);
      if (old) dropImage(old, n.id);
      window.setTimeout(() => void syncImages(), 1500);
    },
    (t) => showToast(t),
    true,
  );
  const pickCover = (anchor: DOMRect) =>
    setMenu({ anchor, items: coverPicker.items.map((x) => ({ ...x, icon: <ImagePlus size={20} /> })) });

  // Notiz verschwunden (z. B. vom anderen Gerät gelöscht): zurück zur Liste
  useEffect(() => {
    if (!note) props.onBack();
  }, [!note]);
  // Dem anderen zeigen, dass man in dieser Notiz ist; beim Verlassen abmelden
  useEffect(() => {
    sync.engine?.setFocus(props.id, null);
    return () => sync.engine?.setFocus(null, null);
  }, [props.id, sync.engine]);

  const showToast = (text: string, action?: { label: string; run: () => void }) => {
    setToast({ text, action: action && { ...action, run: () => (setToast(null), action.run()) } });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), action ? 6000 : 4000);
  };

  /** Hinter dem aktuellen Block einfügen; ein leerer Text an der Stelle wird ersetzt. */
  function insertBlocks(n: Note, blocks: Block[]) {
    const i = n.blocks.findIndex((b) => b.id === current.current);
    const at = i < 0 ? n.blocks.length - 1 : i;
    const b = n.blocks[at];
    const empty = b?.kind === 'text' && !b.text.trim();
    n.blocks.splice(empty ? at : at + 1, empty ? 1 : 0, ...blocks);
    current.current = blocks[blocks.length - 1]?.id ?? null;
  }

  if (!note) return null;
  const isNote = note.type === 'note';
  const update = () => {
    // Fotos, die mit einer Zeile, einem Eintrag oder Block verschwunden sind, auch aus dem Speicher nehmen
    const left = noteImages(note);
    for (const s of images.current) if (!left.includes(s)) dropImage(s, note.id);
    images.current = left;
    store.save(note);
    force((n) => n + 1);
  };

  const readOnly = note.type === 'recipe' && !editing;

  const back = () => {
    if (isEmptyNote(note)) store.discard(note.id);
    else if (note.type === 'recipe') tidy(note), store.save(note);
    props.onBack();
  };

  const save = () => {
    (document.activeElement as HTMLElement | null)?.blur();
    tidy(note);
    update();
    setMenu(null);
    setEditing(false);
  };

  const addToShopping = () => {
    const r = shop.addFromRecipe(note, readOnly ? factor : 1);
    portions.markShopped(note.id, readOnly ? shown : (note.servings ?? 1), r);
    force((n) => n + 1);
    const n = r.added.length;
    const text =
      r.found === 0
        ? 'Keine Zutaten gefunden. Trage sie in die Zutaten-Tabelle ein.'
        : n > 0
          ? `${n} ${n === 1 ? 'Zutat' : 'Zutaten'} zur Einkaufsliste hinzugefügt`
          : r.updated.length > 0
            ? 'Mengen auf der Einkaufsliste aktualisiert'
            : 'Alle Zutaten stehen schon auf der Einkaufsliste';
    showToast(text, r.found ? { label: 'Anzeigen', run: props.onShowShopping } : undefined);
  };
  const onList = note.type === 'recipe' && shop.forRecipe(note.id).length > 0;

  const addBlock = (b: Block) => {
    note.blocks.push(b);
    update();
    setFocusId(b.id);
  };

  /* ── Leiste über der Tastatur (nur Notizen) ── */

  const insert = (b: Block) => {
    insertBlocks(note, [b]);
    update();
    setFocusId(b.id);
  };
  /** Die Zeilen, in denen der Cursor steht, durch einen anderen Block ersetzen; der Text davor und danach bleibt. */
  const convertLines = (make: (lines: string) => Block) => {
    const i = note.blocks.findIndex((b) => b.id === current.current);
    const b = note.blocks[i];
    if (b?.kind !== 'text') return insert(make(''));
    const lines = b.text.split('\n');
    const el = fieldOf('block', b.id);
    const [from, to] = el ? selectedLines(el) : [lines.length - 1, lines.length - 1];
    const before = lines.slice(0, from).join('\n');
    const after = lines.slice(to + 1).join('\n');
    const mid = make(lines.slice(from, to + 1).join('\n'));
    note.blocks.splice(i, 1, ...(before.trim() ? [{ ...b, text: before }] : []), mid, ...(after.trim() ? [mk.text(after)] : []));
    current.current = mid.id;
    update();
    setFocusId(mid.id);
  };
  const turnInto = (b: Block, next: Block) => {
    note.blocks[note.blocks.indexOf(b)] = next;
    current.current = next.id;
    update();
    setFocusId(next.id);
  };
  const findSpot = (): Spot | null => {
    const el = document.activeElement as HTMLElement | null;
    const b = note.blocks.find((x) => x.id === el?.closest<HTMLElement>('[data-block]')?.dataset.block);
    if (!el || !b) return null;
    const at = (name: string) => el.closest<HTMLElement>(`[data-${name}]`)?.dataset[name];
    if (b.kind === 'checklist') {
      const item = at('item');
      return item ? { kind: 'item', block: b.id, item } : null;
    }
    if (b.kind === 'steps') {
      const index = Number(at('step') ?? -1);
      return index in b.steps ? { kind: 'step', block: b.id, index, text: b.steps[index] } : null;
    }
    if (b.kind === 'table') {
      const [row, col] = (at('cell') ?? '-1,-1').split(',').map(Number);
      const text = b.rows[row]?.[col];
      return text === undefined ? null : { kind: 'cell', block: b.id, row, col, text };
    }
    const cut = b.kind === 'text' ? splitAtCursor(el) : null;
    return cut && b.kind === 'text' ? { kind: 'text', block: b.id, text: b.text, before: cut[0], after: cut[1] } : null;
  };
  const here = () => note.blocks.find((b) => b.id === current.current);
  const toolbar = {
    checklist: () => {
      const b = here();
      if (b?.kind === 'heading') return turnInto(b, mk.checklist([mk.item(b.text)]));
      if (b?.kind === 'checklist') {
        // Einzelner Eintrag: zurück zu normalem Text, sonst ein neuer Eintrag
        if (b.items.length === 1) {
          const { text } = b.items[0];
          note.blocks.splice(note.blocks.indexOf(b) + 1, 0, ...picsOf(text).map((p) => mk.image(p.source)));
          return turnInto(b, mk.text(stripPics(text)));
        }
        const it = mk.item();
        b.items.push(it);
        update();
        window.setTimeout(() => focusField(fieldOf('item', it.id)), 0);
        return;
      }
      convertLines((t) => mk.checklist(t.trim() ? textToItems(t) : undefined));
    },
    heading: () => {
      const b = here();
      if (b?.kind === 'heading') return turnInto(b, mk.text(b.text));
      convertLines((t) => mk.heading(stripRich(t).replace(/\n+/g, ' ').trim()));
    },
    table: () => insert(mk.table(['Spalte 1', 'Spalte 2'], [['', '']])),
    steps: () => insert(mk.steps()),
    photo: (anchor: DOMRect) => {
      spot.current = findSpot();
      setMenu({ anchor, items: photos.items.map((x) => ({ ...x, icon: <ImagePlus size={20} /> })) });
    },
  };
  /** Unterhalb des Textes getippt: dort weiterschreiben. */
  const writeAtEnd = () => {
    const last = note.blocks[note.blocks.length - 1];
    if (last?.kind === 'text') focusField(fieldOf('block', last.id));
    else addBlock(mk.text(''));
  };
  const send = (blocks: Block[]) => {
    const r = sendToShop(store, shop, note, blocks);
    force((n) => n + 1);
    const text = r.added
      ? `${r.added} ${r.added === 1 ? 'Eintrag' : 'Einträge'} zur Einkaufsliste hinzugefügt`
      : r.already
        ? 'Steht schon alles auf der Einkaufsliste'
        : r.done
          ? 'Hier ist schon alles abgehakt'
          : 'Hier steht nichts, was auf die Einkaufsliste kann';
    showToast(text, r.added || r.already ? { label: 'Anzeigen', run: props.onShowShopping } : undefined);
  };

  const showAddMenu = () => {
    spot.current = findSpot();
    setMenu({
      anchor: plusRef.current!.getBoundingClientRect(),
      items: [
        { label: 'Überschrift', icon: <Heading size={20} />, onSelect: () => addBlock(mk.heading('')) },
        { label: 'Text', icon: <Type size={20} />, onSelect: () => addBlock(mk.text('')) },
        { label: 'Checkliste', icon: <ListChecks size={20} />, onSelect: () => addBlock(mk.checklist()) },
        {
          label: 'Tabelle',
          icon: <Table2 size={20} />,
          onSelect: () => addBlock(mk.table(['Spalte 1', 'Spalte 2'], [['', '']])),
        },
        { label: 'Schritt für Schritt', icon: <ListOrdered size={20} />, onSelect: () => addBlock(mk.steps()) },
        ...photos.items.map((x, i) => ({ ...x, icon: <ImagePlus size={20} />, separatorBefore: i === 0 })),
      ],
    });
  };

  const showMoreMenu = () =>
    setMenu({
      anchor: moreRef.current!.getBoundingClientRect(),
      items: [
        ...(note.type === 'recipe'
          ? [{ label: 'Zur Einkaufsliste', icon: <ShoppingCart size={20} />, onSelect: addToShopping },
              {
                label: note.cover ? 'Titelbild ändern' : 'Titelbild hinzufügen',
                icon: <ImagePlus size={20} />,
                // erst nach dem Schließen dieses Menüs öffnen
                onSelect: () => pickCover(moreRef.current!.getBoundingClientRect()),
              }]
          : [
              { label: 'In die Einkaufsliste', icon: <ShoppingCart size={20} />, onSelect: () => setShopOpen(true) },
              {
                label: note.pinned ? 'Nicht mehr anheften' : 'Oben anheften',
                icon: note.pinned ? <PinOff size={20} /> : <Pin size={20} />,
                onSelect: () => {
                  if (note.pinned) delete note.pinned;
                  else note.pinned = true;
                  update();
                  showToast(note.pinned ? 'Notiz ist angeheftet' : 'Notiz ist nicht mehr angeheftet');
                },
              },
              { label: note.folder ? `Ordner: ${note.folder}` : 'In einen Ordner', icon: <Folder size={20} />, onSelect: () => setFolderOpen(true) },
            ]),
        {
          label: 'Als Markdown kopieren',
          icon: <Copy size={20} />,
          onSelect: () => void navigator.clipboard?.writeText(writeMarkdown(note)).catch(() => {}),
        },
        { label: 'Löschen', icon: <Trash2 size={20} />, destructive: true, separatorBefore: true, onSelect: () =>
            setAsk({
              title: `„${note.title || 'Ohne Titel'}“ wird gelöscht.`,
              label: 'Löschen',
              run: () => {
                store.remove(note.id);
                props.onBack();
              },
            }),
        },
      ],
    });

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= note.blocks.length) return;
    [note.blocks[i], note.blocks[j]] = [note.blocks[j], note.blocks[i]];
    update();
  };

  const blockMenu = (e: MouseEvent, i: number) => {
    const anchor = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const items: MenuItem[] = [];
    const b = note.blocks[i];
    // Überschrift = ganze Kategorie, sonst nur dieser Block
    const part = b.kind === 'heading' ? sectionBlocks(note, b.id) : [b];
    if (isNote && shoppable(part).length)
      items.push({
        label: b.kind === 'heading' ? 'Kategorie in die Einkaufsliste' : 'In die Einkaufsliste',
        icon: <ShoppingCart size={20} />,
        onSelect: () => send(part),
      });
    if (i > 0) items.push({ label: 'Nach oben', icon: <ArrowUp size={20} />, onSelect: () => move(i, -1) });
    if (i < note.blocks.length - 1) items.push({ label: 'Nach unten', icon: <ArrowDown size={20} />, onSelect: () => move(i, 1) });
    items.push({
      label: 'Block löschen',
      icon: <Trash2 size={20} />,
      destructive: true,
      separatorBefore: items.length > 0,
      onSelect: () => {
        note.blocks.splice(i, 1);
        update();
      },
    });
    setMenu({ anchor, items });
  };

  return (
    <div class={scrolled ? 'scrolled' : ''} style={{ display: 'contents', '--kb': `${keyboard}px` } as Record<string, string>}>
      <div class="navbar">
        <div class="navbar-bg" />
        <div class="nav-title">{note.title || (note.type === 'recipe' ? 'Rezept' : 'Notiz')}</div>
        <button class="nav-btn glass tint" onClick={back} style={{ paddingLeft: '6px' }}>
          <ChevronLeft size={26} strokeWidth={2.2} />
          <span>{props.backLabel}</span>
        </button>
        <div style={{ display: 'flex', gap: '8px' }}>
          <div class="glass" style={{ borderRadius: '22px', display: 'flex' }}>
            <button ref={moreRef} class="nav-btn round tint" onClick={showMoreMenu} aria-label="Mehr">
              <Ellipsis size={22} />
            </button>
            {readOnly ? (
              <button class="nav-btn tint" style={{ fontWeight: 500 }} onClick={() => setEditing(true)}>
                Bearbeiten
              </button>
            ) : isNote ? (
              typing && (
                <button class="nav-btn tint" style={{ fontWeight: 600 }} onClick={() => (document.activeElement as HTMLElement | null)?.blur()}>
                  Fertig
                </button>
              )
            ) : (
              <button ref={plusRef} class="nav-btn round tint" onMouseDown={(e) => e.preventDefault()} onClick={showAddMenu} aria-label="Block hinzufügen">
                <Plus size={24} strokeWidth={2.2} />
              </button>
            )}
          </div>
          {note.type === 'recipe' && editing && (
            <button class="nav-btn prominent" onClick={save}>
              Speichern
            </button>
          )}
        </div>
      </div>

      <ScaleCtx.Provider value={readOnly ? factor : 1}>
      <ReadOnlyCtx.Provider value={readOnly}>
      <div
        class={'scroll' + (scrolled ? ' scrolled' : '') + (readOnly ? ' readonly' : '') + (isNote ? ' note-page' : '')}
        style={keyboard && isNote ? { paddingBottom: `${keyboard + 90}px`, scrollPaddingBottom: `${keyboard + 80}px` } : undefined}
        onScroll={onScroll}
        onFocusIn={() => setTyping(true)}
        onFocusOut={() => setTyping(false)}
      >
        <AutoText
          class="title-input"
          value={note.title}
          placeholder="Titel"
          autoFocus={props.focusTitle && editing}
          singleLine
          enterKeyHint="next"
          onEnter={
            isNote
              ? () => {
                  const first = note.blocks[0];
                  const field = first && fieldOf('block', first.id);
                  if (field) focusField(field);
                  else {
                    const t = mk.text('');
                    note.blocks.unshift(t);
                    update();
                    setFocusId(t.id);
                  }
                }
              : undefined
          }
          onInput={(v) => {
            note.title = v;
            update();
          }}
        />

        {!isNote && (
          <Cover
            note={note}
            readOnly={readOnly}
            busy={coverPicker.busy}
            onPick={pickCover}
            onRemove={() => {
              delete note.cover;
              update();
            }}
          />
        )}
        {note.type === 'recipe' && readOnly && (
          <>
            <InfoRow note={note} factor={factor} />
            <div class="meta-row" style={{ marginBottom: '12px' }}>
              <span>Portionen</span>
              <div class="stepper glass">
                <button aria-label="Weniger" onClick={() => choosePortions(Math.max(1, shown - 1))}>
                  <Minus size={18} strokeWidth={2.4} />
                </button>
                <span>{shown}</span>
                <button aria-label="Mehr" onClick={() => choosePortions(shown + 1)}>
                  <Plus size={18} strokeWidth={2.4} />
                </button>
              </div>
            </div>
            <ShoppedRow shopped={portions.shopped(note.id)} shown={shown} onApply={choosePortions} />
            <CalorieRow note={note} factor={factor} />
            <button class="cta glass" onClick={addToShopping}>
              <ShoppingCart size={22} />
              <span>{onList ? 'Einkaufsliste aktualisieren' : 'Zur Einkaufsliste hinzufügen'}</span>
              {onList && <Check size={20} strokeWidth={2.6} style={{ marginLeft: 'auto', color: 'var(--green)' }} />}
            </button>
          </>
        )}
        {note.type === 'recipe' && !readOnly && (
          <label class="meta-row">
            <span>Kochzeit</span>
            <input
              class="time-input"
              value={cookTime(note)}
              placeholder="z. B. 40 Min."
              enterKeyHint="done"
              onChange={(e) => {
                setCookTime(note, e.currentTarget.value);
                update();
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </label>
        )}
        {note.type === 'recipe' && !readOnly && (
          <div class="meta-row">
            <span>Portionen</span>
            <div class="stepper glass">
              <button
                aria-label="Weniger"
                onClick={() => {
                  note.servings = Math.max(1, (note.servings ?? 1) - 1);
                  update();
                }}
              >
                <Minus size={18} strokeWidth={2.4} />
              </button>
              <span>{note.servings ?? 1}</span>
              <button
                aria-label="Mehr"
                onClick={() => {
                  note.servings = (note.servings ?? 1) + 1;
                  update();
                }}
              >
                <Plus size={18} strokeWidth={2.4} />
              </button>
            </div>
          </div>
        )}

        {others.length > 0 && (
          <div class="here">
            {others.map((p) => (
              <span class="here-chip" key={p.clientId} style={{ '--pc': personColor(p.name) } as Record<string, string>}>
                <i /> {p.name} ist hier
              </span>
            ))}
          </div>
        )}

        {note.blocks.map((b, i) => {
          if (note.type === 'recipe' && isTimeBlock(b)) return null; // steht schon oben
          const who = others.find((p) => p.blockId === b.id);
          // Bei einer leeren Notiz gibt es noch nichts zu tun
          const blank = note.blocks.length === 1 && b.kind === 'text' && !b.text.trim();
          const more = !readOnly && !blank && (
            <button
              class="block-more"
              onMouseDown={(e) => e.preventDefault()} // Tastatur bleibt offen
              onClick={(e) => blockMenu(e as unknown as MouseEvent, i)}
              aria-label="Optionen"
            >
              <Ellipsis size={19} />
            </button>
          );
          const inline = b.kind === 'text' || b.kind === 'heading';
          return (
          <div
            class={'block' + (inline ? ' inline' : '') + (who ? ' remote' : '')}
            key={b.id}
            data-block={b.id}
            style={who ? ({ '--pc': personColor(who.name) } as Record<string, string>) : undefined}
            onFocusIn={() => {
              current.current = b.id;
              sync.engine?.setFocus(note.id, b.id);
            }}
            onFocusOut={() => sync.engine?.setFocus(note.id, null)}
          >
            {who && <span class="who">{who.name}</span>}
            <div class="block-body">
              <BlockMenuCtx.Provider value={more}>
              <BlockView
                block={b}
                note={note}
                focus={focusId === b.id}
                update={update}
                ask={setAsk}
                readOnly={readOnly}
                toast={showToast}
                insertAfter={(x) => {
                  note.blocks.splice(note.blocks.indexOf(b) + 1, 0, x);
                  update();
                  setFocusId(x.id);
                }}
                remove={() => {
                  const prev = note.blocks[i - 1];
                  if (prev && b.kind !== 'image') focusField(fieldOf('block', prev.id));
                  note.blocks.splice(note.blocks.indexOf(b), 1);
                  update();
                }}
              />
              </BlockMenuCtx.Provider>
            </div>
            {inline && more}
          </div>
          );
        })}
        {photos.busy && <p class="photo-wait">Foto wird vorbereitet …</p>}
        {isNote && <div class="write-more" onClick={writeAtEnd} />}
      </div>
      </ReadOnlyCtx.Provider>
      </ScaleCtx.Provider>

      {photos.inputs}
      {coverPicker.inputs}
      {isNote && <NoteToolbar bottom={keyboard} actions={toolbar} />}
      {folderOpen && (
        <FolderPanel
          current={note.folder}
          onPick={(f) => {
            if (f) note.folder = f;
            else delete note.folder;
            update();
          }}
          onClose={() => setFolderOpen(false)}
        />
      )}
      {shopOpen && <ShopSheet note={note} onSend={send} onClose={() => setShopOpen(false)} />}

      {toast && <Toast text={toast.text} action={toast.action} />}
      {menu && <Menu anchor={menu.anchor} items={menu.items} onClose={() => setMenu(null)} />}
      {ask && (
        <Sheet
          title={ask.title}
          actions={[{ label: ask.label, destructive: true, onSelect: ask.run }]}
          onClose={() => setAsk(null)}
        />
      )}
    </div>
  );
}

/* ───────────────────────── Blöcke ───────────────────────── */

function BlockView(props: {
  block: Block;
  note: Note;
  focus: boolean;
  update: () => void;
  ask: (a: Ask) => void;
  readOnly: boolean;
  toast: (text: string, action?: { label: string; run: () => void }) => void;
  insertAfter: (b: Block) => void;
  remove: () => void;
}) {
  const isNote = props.note.type === 'note';
  const { block: b, update } = props;

  switch (b.kind) {
    case 'heading':
      return (
        <AutoText
          class="h-input"
          value={b.text}
          placeholder="Überschrift"
          autoFocus={props.focus}
          singleLine
          onEnter={isNote ? () => props.insertAfter(mk.text('')) : undefined}
          onBackspaceEmpty={isNote ? props.remove : undefined}
          onInput={(v) => {
            b.text = v;
            update();
          }}
        />
      );

    case 'text':
      if (isNote)
        return (
          <RichText
            class="t-input"
            value={b.text}
            placeholder={props.note.blocks.length === 1 ? 'Notiz schreiben …' : 'Text'}
            autoFocus={props.focus}
            onInput={(v) => {
              b.text = v;
              update();
            }}
            onBackspaceEmpty={props.note.blocks.length > 1 ? props.remove : undefined}
          />
        );
      return (
        <AutoText
          class="t-input"
          value={b.text}
          placeholder="Text"
          autoFocus={props.focus}
          onInput={(v) => {
            b.text = v;
            update();
          }}
        />
      );

    case 'checklist':
      return (
        <ChecklistView
          b={b}
          noteId={props.note.id}
          focus={props.focus}
          rich={isNote}
          update={update}
          toggle={(it) => {
            toggleInNote(shop, it);
            update();
          }}
          onLeave={isNote ? () => props.insertAfter(mk.text('')) : undefined}
          onTidied={(n, before) =>
            props.toast(`${n} ${n === 1 ? 'Eintrag' : 'Einträge'} entfernt`, {
              label: 'Rückgängig',
              run: () => {
                // die Notiz kann inzwischen vom Abgleich ersetzt worden sein
                const cur = store.get(props.note.id);
                const list = cur?.blocks.find((x) => x.id === b.id);
                if (cur && list?.kind === 'checklist') {
                  list.items = [...before, ...list.items.filter((x) => x.text.trim() && !before.some((y) => y.id === x.id))];
                  store.save(cur);
                }
              },
            })
          }
        />
      );
    case 'steps':
      return <StepsView b={b} noteId={props.note.id} focus={props.focus} update={update} />;
    case 'table':
      return <TableView b={b} noteId={props.note.id} update={update} ask={props.ask} readOnly={props.readOnly} />;

    case 'image':
      return <ImageView b={b} noteId={props.note.id} readOnly={props.readOnly} update={update} onRemove={props.remove} />;
  }
}

type Of<K extends Block['kind']> = Extract<Block, { kind: K }>;

/** Bestätigungsblatt für Löschen mit Inhalt. */
interface Ask {
  title: string;
  label: string;
  run: () => void;
}

function StepsView(props: { b: Of<'steps'>; noteId: string; focus: boolean; update: () => void }) {
  const { b, update } = props;
  const readOnly = useContext(ReadOnlyCtx);
  const factor = useContext(ScaleCtx);
  // Schritte sind einfache Texte; Fokus per Index
  const [focusIdx, setFocusIdx] = useState<number | null>(props.focus ? 0 : null);

  /** Fortschritt auf gleiche Länge wie die Schritte bringen, bevor Schritte eingefügt/entfernt werden. */
  const syncDone = () => {
    b.done = b.steps.map((_, i) => b.done?.[i] ?? false);
    return b.done;
  };
  const isDone = (i: number) => readOnly && !!b.done?.[i];
  const anyDone = readOnly && !!b.done?.some(Boolean);

  return (
    <>
      <div class="card glass">
        {b.steps.map((s, idx) => (
          <div
            class={'li' + (readOnly ? ' tappable' : '') + (isDone(idx) ? ' step-done' : '')}
            key={idx}
            data-step={idx}
            onClick={() => {
              if (!readOnly) return;
              syncDone()[idx] = !b.done![idx];
              update();
            }}
          >
            <div class="step-num">{isDone(idx) ? <Check size={14} strokeWidth={3.4} /> : idx + 1}</div>
            <AutoText
              value={readOnly ? convertInText(scaleInText(stripPics(s), factor)) : stripPics(s)}
              placeholder={`Schritt ${idx + 1}`}
              autoFocus={focusIdx === idx}
              enterKeyHint="next"
              onInput={(v) => {
                b.steps[idx] = joinPics(v, picsOf(s));
                update();
              }}
              onEnter={() => {
                syncDone().splice(idx + 1, 0, false);
                b.steps.splice(idx + 1, 0, '');
                setFocusIdx(idx + 1);
                update();
              }}
              onBackspaceEmpty={() => {
                if (b.steps.length > 1 && !picsOf(s).length) {
                  syncDone().splice(idx, 1);
                  b.steps.splice(idx, 1);
                  setFocusIdx(Math.max(0, idx - 1));
                  update();
                }
              }}
            />
            <InlinePics
              text={s}
              noteId={props.noteId}
              onChange={(t) => {
                b.steps[idx] = t;
                update();
              }}
            />
          </div>
        ))}
        <div class="add-row">
        <button
          class="add-line"
          onClick={() => {
            syncDone().push(false);
            b.steps.push('');
            setFocusIdx(b.steps.length - 1);
            update();
          }}
        >
          <Plus size={20} /> Schritt
        </button>
        <BlockMenu />
        </div>
      </div>
      {anyDone && (
        <button
          class="reset-line"
          onClick={() => {
            b.done = b.steps.map(() => false);
            update();
          }}
        >
          Fortschritt zurücksetzen
        </button>
      )}
    </>
  );
}

function TableView(props: { b: Of<'table'>; noteId: string; update: () => void; ask: (a: Ask) => void; readOnly: boolean }) {
  const { b, update } = props;
  const ro = props.readOnly;
  const factor = useContext(ScaleCtx);
  const nameCol = nameColumn(b.header);
  const isQty = (c: number) => b.header[c]?.trim().toLowerCase() === 'menge';
  const cols = b.header.length;
  // Spalten wachsen mit dem breitesten Foto darin, auch schon während des Ziehens
  const [live, setLive] = useState<{ col: number; w: number } | null>(null);
  const colWidth = (c: number) => {
    const widest = Math.max(live?.col === c ? live.w : 0, ...b.rows.flatMap((r) => picsOf(r[c] ?? '').map((p) => p.width)));
    return Math.max(96, widest + 26);
  };
  // Zutaten im Lesemodus in Supermarkt-Reihenfolge; beim Bearbeiten bleibt die eigene Reihenfolge
  const qtyCol = b.header.findIndex((_, c) => isQty(c));
  const rows = ro && qtyCol >= 0 ? sortByAisle(b.rows, (r) => stripPics(r[nameCol] ?? ''), (r) => stripPics(r[qtyCol] ?? '')) : b.rows;

  const removeColumn = (c: number) => {
    const run = () => {
      b.header.splice(c, 1);
      b.rows.forEach((r) => r.splice(c, 1));
      update();
    };
    // Nur nachfragen, wenn in der Spalte etwas steht
    if (b.rows.some((r) => r[c]?.trim())) {
      props.ask({ title: `Spalte „${b.header[c] || c + 1}“ enthält Text und wird gelöscht.`, label: 'Spalte löschen', run });
    } else run();
  };

  return (
    <div class="card glass">
      <div class="table-scroll">
        <div class="tbl" style={{ gridTemplateColumns: b.header.map((_, c) => `minmax(${colWidth(c)}px, 1fr)`).join(' ') + (ro ? '' : ' 44px') }}>
          {b.header.map((h, c) => (
            <div class="th" key={'h' + c}>
              <AutoText
                value={h}
                singleLine
                placeholder="Spalte"
                onInput={(v) => {
                  b.header[c] = v;
                  update();
                }}
              />
            </div>
          ))}
          {!ro && <div class="th del" />}
          {rows.map((r, ri) => (
            <Fragment key={'r' + ri}>
              {r.map((cell, c) => (
                <div key={`c${ri}-${c}`} data-cell={`${ri},${c}`}>
                  {isQty(c) ? (
                    <AutoText
                      value={ro ? shopAmount(scaleAmount(stripPics(cell), factor), stripPics(r[nameCol] ?? '')) : stripPics(cell)}
                      placeholder="z. B. 2 TL"
                      onInput={(v) => {
                        r[c] = joinPics(v, picsOf(cell));
                        update();
                      }}
                    />
                  ) : (
                    <AutoText
                      value={stripPics(cell)}
                      onInput={(v) => {
                        r[c] = joinPics(v, picsOf(cell));
                        update();
                      }}
                    />
                  )}
                  <InlinePics
                    text={cell}
                    noteId={props.noteId}
                    onLive={(w) => setLive(w === null ? null : { col: c, w })}
                    onChange={(t) => {
                      r[c] = t;
                      update();
                    }}
                  />
                  {!ro && c === 0 && <MarkBadge mark={b.marks?.[ri]} />}
                </div>
              ))}
              {!ro && (
              <div class="del" key={`d${ri}`}>
                {b.rows.length > 1 && (
                  <button
                    aria-label="Zeile entfernen"
                    onClick={() => {
                      b.rows.splice(ri, 1);
                      b.marks?.splice(ri, 1);
                      update();
                    }}
                  >
                    <CircleMinus size={22} />
                  </button>
                )}
              </div>
              )}
            </Fragment>
          ))}
          {!ro && cols > 1 && (
            <>
              {b.header.map((h, c) => (
                <div class="colfoot" key={'f' + c}>
                  <button aria-label={`Spalte ${h || c + 1} entfernen`} onClick={() => removeColumn(c)}>
                    <CircleMinus size={22} />
                  </button>
                </div>
              ))}
              <div class="colfoot" />
            </>
          )}
        </div>
      </div>
      <div class="add-row">
        <button
          class="add-line"
          onClick={() => {
            b.rows.push(Array(cols).fill(''));
            update();
          }}
        >
          <Plus size={20} /> Zeile
        </button>
        <button
          class="add-line"
          onClick={() => {
            b.header.push(`Spalte ${cols + 1}`);
            b.rows.forEach((r) => r.push(''));
            update();
          }}
        >
          <Plus size={20} /> Spalte
        </button>
        <BlockMenu />
      </div>
    </div>
  );
}

