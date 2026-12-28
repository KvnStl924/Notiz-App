import { type Block, type CheckItem, type Mark, type Note, type ShopItem, mk, newId } from './model';
import { foodOf } from './foods';
import { stripPics } from './pics';
import { stripRich } from './rich';
import type { NoteStore, ShopStore } from './store';
import { parseAmount, unitWord } from './units';

/** Verbindung zwischen Notizen und Einkaufsliste: Einträge hinschicken, Haken zurückbringen. */

/** Mengenwörter beim Einkaufen, die in Rezepten (units.ts) nicht vorkommen. */
const BUY_UNITS = /^(?:packungen|tüten?|flaschen?|kisten?|kästen|kasten|kartons?|säcke?|sack|beutel|netze?|eimer|paar|meter|m|cm|pakete?|tuben?|tafeln?|köpfe?|kopf)$/i;

/** „2 Packungen Milch“ → Menge „2 Packungen“, Name „Milch“; „2 Zwiebeln“ → „2“, „Zwiebeln“. Sonst alles Name. */
export function splitAmount(text: string): { amount: string; name: string } {
  const t = text.trim();
  const m = /^((?:\d+(?:[.,/]\d+)?\s*)?[½¼¾⅓⅔⅛]?|\d+(?:[.,]\d+)?\s*[-–]\s*\d+(?:[.,]\d+)?)\s*([A-Za-zÄÖÜäöüß]+\.?)(?:\s+(.+))?$/.exec(t);
  if (!m || !m[1].trim() || parseAmount(m[1]).qty === null) return { amount: '', name: t };
  const word = m[2].replace(/\.$/, '');
  if (m[3] && (unitWord(word) || BUY_UNITS.test(word))) return { amount: `${m[1].trim()} ${m[2]}`, name: m[3] };
  const rest = m[3] ? `${m[2]} ${m[3]}` : m[2];
  return foodOf(rest) ? { amount: m[1].trim(), name: rest } : { amount: '', name: t };
}

/** Eine Kategorie: alles nach einer Überschrift bis zur nächsten gleicher oder höherer Ebene. */
export function sectionBlocks(note: Note, headingId: string): Block[] {
  const i = note.blocks.findIndex((b) => b.id === headingId);
  const h = note.blocks[i];
  if (h?.kind !== 'heading') return [];
  const end = note.blocks.findIndex((b, j) => j > i && b.kind === 'heading' && b.level <= h.level);
  return note.blocks.slice(i + 1, end < 0 ? undefined : end);
}

const hasEntries = (b: Block) =>
  b.kind === 'checklist' ? b.items.some((i) => stripPics(i.text).trim()) : b.kind === 'table' ? b.rows.some((r) => r.some((c) => stripPics(c).trim())) : false;

/**
 * Blöcke, deren Inhalt auf die Einkaufsliste gehört. Freier Text zählt nur in Abschnitten ohne Checkliste und
 * Tabelle, sonst landen Bemerkungen auf der Liste.
 */
export function shoppable(blocks: Block[]): Block[] {
  const out: Block[] = [];
  let part: Block[] = [];
  const flush = () => {
    const lists = part.filter(hasEntries);
    out.push(...(lists.length ? lists : part.filter((b) => b.kind === 'text' && b.text.trim())));
    part = [];
  };
  for (const b of blocks) {
    if (b.kind === 'heading') flush();
    else part.push(b);
  }
  flush();
  return out;
}

export const textToItems = (text: string): CheckItem[] =>
  text
    .split('\n')
    .map((l) => l.replace(/^\s*[-•–]\s+/, '').trim())
    .filter(Boolean)
    .map((l) => mk.item(l));

function tableCols(header: string[]) {
  const h = header.map((x) => x.trim().toLowerCase());
  const name = h.findIndex((x) => /zutat|artikel|produkt|name|was/.test(x));
  const qty = h.findIndex((x) => /menge|anzahl/.test(x));
  return { name: name >= 0 ? name : qty === 0 ? 1 : 0, qty };
}

export interface SendResult {
  added: number;
  /** stand schon auf der Liste */
  already: number;
  /** in der Notiz schon abgehakt, wird nicht mitgenommen */
  done: number;
}

/** Schickt die Einträge der Blöcke auf die Einkaufsliste. Textzeilen werden dabei zur Checkliste, damit man sie abhaken kann. */
export function sendToShop(store: NoteStore, shop: ShopStore, note: Note, blocks: Block[]): SendResult {
  const res: SendResult = { added: 0, already: 0, done: 0 };
  let changed = false;
  const mine = shop.forRecipe(note.id);
  const now = Date.now();

  const put = (amount: string, name: string, refBlock: string, refItem?: string) => {
    const hit = mine.find((i) =>
      refItem ? i.refItem === refItem : i.refBlock === refBlock && !i.refItem && i.name.toLowerCase() === name.toLowerCase(),
    );
    if (hit) {
      res.already++;
      if (!hit.bought && (hit.name !== name || hit.amount !== amount)) shop.save(Object.assign(hit, { name, amount }));
      return;
    }
    const item: ShopItem = {
      id: newId(),
      name,
      amount,
      recipeId: note.id,
      recipeTitle: note.title,
      home: false,
      bought: false,
      addedAt: new Date(now + res.added).toISOString(), // Reihenfolge wie in der Notiz
      refBlock,
      ...(refItem && { refItem }),
    };
    shop.save(item);
    mine.push(item);
    res.added++;
  };

  for (const b of shoppable(blocks)) {
    let list = b;
    if (b.kind === 'text') {
      list = mk.checklist(textToItems(b.text));
      note.blocks[note.blocks.indexOf(b)] = list;
      changed = true;
    }
    if (list.kind === 'checklist') {
      for (const it of list.items) {
        const text = stripRich(it.text).trim();
        if (!text) continue;
        if (it.done) {
          res.done++;
          continue;
        }
        const { amount, name } = splitAmount(text);
        put(amount, name, list.id, it.id);
      }
    } else if (list.kind === 'table') {
      const c = tableCols(list.header);
      list.rows.forEach((r, i) => {
        const name = stripPics(r[c.name] ?? '').trim();
        if (!name) return;
        if ((list as Extract<Block, { kind: 'table' }>).marks?.[i]) res.done++;
        else put(c.qty >= 0 ? stripPics(r[c.qty] ?? '').trim() : '', name, list.id);
      });
    }
  }
  if (changed) store.save(note);
  return res;
}

/** Auf der Einkaufsliste wurde „Gekauft“ oder „Zuhause“ getippt: dasselbe in der Notiz kennzeichnen. */
export function markInNote(store: NoteStore, item: ShopItem) {
  if (!item.recipeId || !item.refBlock) return;
  const note = store.get(item.recipeId);
  const b = note?.blocks.find((x) => x.id === item.refBlock);
  if (!note || !b) return;
  const mark: Mark | undefined = item.bought ? 'bought' : item.home ? 'home' : undefined;
  if (b.kind === 'checklist') {
    const it = b.items.find((x) => x.id === item.refItem);
    if (!it || (it.mark === mark && it.done === !!mark)) return;
    it.done = !!mark;
    if (mark) it.mark = mark;
    else delete it.mark;
  } else if (b.kind === 'table') {
    const col = tableCols(b.header).name;
    const i = b.rows.findIndex((r) => stripPics(r[col] ?? '').trim().toLowerCase() === item.name.toLowerCase());
    if (i < 0) return;
    b.marks = b.rows.map((_, j) => (j === i ? (mark ?? '') : (b.marks?.[j] ?? '')));
  } else return;
  store.save(note);
}

/** In der Notiz abgehakt: steht der Eintrag auf der Einkaufsliste, gilt er dort als gekauft (oder wieder offen). */
export function toggleInNote(shop: ShopStore, it: CheckItem) {
  it.done = !it.done;
  delete it.mark;
  const item = shop.all().find((i) => i.refItem === it.id);
  if (!item) return;
  if (it.done) it.mark = 'bought';
  item.bought = it.done;
  item.home = false;
  shop.save(item);
}
