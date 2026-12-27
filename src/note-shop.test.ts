import { describe, expect, it } from 'vitest';
import { type Block, mk } from './model';
import { markInNote, sectionBlocks, sendToShop, shoppable, splitAmount, toggleInNote } from './note-shop';
import { noteSummary, shortDate } from './note-ui';
import { NoteStore, ShopStore } from './store';

type Check = Extract<Block, { kind: 'checklist' }>;
type Table = Extract<Block, { kind: 'table' }>;
let n = 0;
const setup = (blocks: Block[]) => {
  const store = new NoteStore(`ns.${++n}`, false);
  const shop = new ShopStore(`nss.${n}`);
  const note = mk.note({ title: 'Baumarkt', blocks });
  store.save(note);
  return { store, shop, note };
};
const names = (s: ShopStore) => s.all().map((i) => [i.amount, i.name].filter(Boolean).join('|'));

describe('Notiz und Einkaufsliste', () => {
  it('trennt Menge und Name', () => {
    expect(splitAmount('2 Packungen Milch')).toEqual({ amount: '2 Packungen', name: 'Milch' });
    expect(splitAmount('500g Hackfleisch')).toEqual({ amount: '500 g', name: 'Hackfleisch' });
    expect(splitAmount('2 Zwiebeln')).toEqual({ amount: '2', name: 'Zwiebeln' });
    expect(splitAmount('3x Dübel')).toEqual({ amount: '3 x', name: 'Dübel' });
    for (const t of ['Klopapier', '4 Gewinnt', '10', 'WD 40', 'Milch 1,5 %']) expect(splitAmount(t)).toEqual({ amount: '', name: t });
  });
  it('ganze Notiz oder nur eine Kategorie; Bemerkungen bleiben draußen', () => {
    const h = mk.heading('Garten');
    const blocks = [mk.text('Milch\n**Brot**'), h, mk.text('am Samstag holen'), mk.checklist([mk.item('Erde'), mk.item('Samen', true)]), mk.heading('Bad'), mk.text('- Seife')];
    const a = setup(blocks);
    expect(shoppable(blocks)).toHaveLength(3);
    expect(sendToShop(a.store, a.shop, a.note, sectionBlocks(a.note, h.id))).toEqual({ added: 1, already: 0, done: 1 });
    expect(names(a.shop)).toEqual(['Erde']);
    expect(sendToShop(a.store, a.shop, a.note, a.note.blocks)).toEqual({ added: 3, already: 1, done: 1 });
    expect(names(a.shop).sort()).toEqual(['Brot', 'Erde', 'Milch', 'Seife']);
    // Text wurde zur Checkliste, die Bemerkung nicht
    expect(a.note.blocks.map((b) => b.kind)).toEqual(['checklist', 'heading', 'text', 'checklist', 'heading', 'checklist']);
    expect(sendToShop(a.store, a.shop, a.note, a.note.blocks).added).toBe(0);
  });
  it('Haken der Einkaufsliste erscheinen in der Notiz und bleiben nach dem Aufräumen', () => {
    const { store, shop, note } = setup([mk.checklist([mk.item('Erde'), mk.item('Samen')]), mk.table(['Artikel', 'Menge'], [['Farbe', '1'], ['Pinsel', '2']])]);
    sendToShop(store, shop, note, note.blocks);
    expect(names(shop)).toEqual(['Erde', 'Samen', '1|Farbe', '2|Pinsel']);
    const list = note.blocks[0] as Check;
    const [erde, samen, , pinsel] = shop.all();
    erde.bought = true;
    markInNote(store, erde);
    samen.home = true;
    markInNote(store, samen);
    pinsel.bought = true;
    markInNote(store, pinsel);
    expect(list.items.map((i) => [i.done, i.mark])).toEqual([[true, 'bought'], [true, 'home']]);
    expect((note.blocks[1] as Table).marks).toEqual(['', 'bought']);
    shop.removeWhere(() => true);
    expect(list.items[0].mark).toBe('bought');
    expect(sendToShop(store, shop, note, note.blocks)).toEqual({ added: 1, already: 0, done: 3 });
  });
  it('Haken zurücknehmen und in der Notiz abhaken wirkt auf beiden Seiten', () => {
    const { store, shop, note } = setup([mk.checklist([mk.item('Erde')])]);
    sendToShop(store, shop, note, note.blocks);
    const it0 = (note.blocks[0] as Check).items[0];
    toggleInNote(shop, it0);
    expect([it0.mark, shop.all()[0].bought]).toEqual(['bought', true]);
    const s = shop.all()[0];
    s.bought = false;
    markInNote(store, s);
    expect([it0.done, it0.mark]).toEqual([false, undefined]);
  });
  it('Übersicht: Vorschau, Stand und Datum', () => {
    expect(noteSummary(mk.note({ blocks: [mk.text('**Hallo**\nDu'), mk.checklist([mk.item('a', true), mk.item('b'), mk.item('')]), mk.image('bild:ab:1')] }))).toEqual({
      text: 'Hallo · Du · b', done: 1, total: 2, photos: 1,
    });
    const now = new Date(2026, 11, 27, 12);
    expect(shortDate(new Date(2026, 11, 27, 9, 5).toISOString(), now)).toBe('09:05');
    expect(shortDate(new Date(2026, 11, 26, 23).toISOString(), now)).toBe('Gestern');
    expect(shortDate(new Date(2026, 11, 22).toISOString(), now)).toBe('Dienstag');
    expect(shortDate(new Date(2025, 11, 22).toISOString(), now)).toContain('2025');
  });
});
