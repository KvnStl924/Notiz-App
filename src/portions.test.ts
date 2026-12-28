import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newRecipe } from './model';
import { NoteStore, PortionStore, ShopStore } from './store';
import { SyncEngine } from './sync/engine';
import { MemoryServer } from './sync/memory-backend';

let n = 0;
async function device(server: MemoryServer, name: string, portions = new PortionStore(`p.portionen.${n}`)) {
  const id = ++n;
  const notes = new NoteStore(`p.notes.${id}`, false);
  const shop = new ShopStore(`p.shop.${id}`);
  const backend = server.backend();
  const engine = new SyncEngine(notes, shop, backend, { clientId: `c${id}`, name }, portions);
  const started = engine.start();
  await vi.advanceTimersByTimeAsync(50);
  await started;
  return { notes, shop, portions, backend, engine };
}
const settle = () => vi.advanceTimersByTimeAsync(4000);
const recipe = () => {
  const r = newRecipe(); // 4 Portionen
  (r.blocks[1] as { rows: string[][] }).rows = [['400 g', 'Nudeln'], ['4', 'Zwiebeln']];
  return r;
};
type Dev = Awaited<ReturnType<typeof device>>;
const buy = (d: Dev, r: ReturnType<typeof recipe>, p: number) => {
  const res = d.shop.addFromRecipe(r, p / 4);
  d.portions.markShopped(r.id, p, res);
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('Portionen für beide Geräte', () => {
  it('Kevin wählt 3 und kauft ein: Isabelle sieht beides, auch nach dem Leeren der Liste', async () => {
    const s = new MemoryServer();
    const a = await device(s, 'Kevin');
    const b = await device(s, 'Isabelle');
    const r = recipe();
    a.notes.save(r);
    a.portions.choose(r.id, 3);
    buy(a, r, 3);
    await settle();
    expect(b.portions.chosen(r.id)).toBe(3);
    expect(b.portions.shopped(r.id)?.n).toBe(3);
    expect(b.shop.all()).toHaveLength(2); // Portionen tauchen nicht als Einkauf auf

    a.shop.removeWhere(() => true);
    b.portions.choose(r.id, 4); // stellt um: der Einkauf bleibt bei 3
    await settle();
    expect(a.portions.chosen(r.id)).toBe(4);
    expect(b.portions.shopped(r.id)?.n).toBe(3);
  });

  it('ein Gerät, das später dazukommt, bekommt den Stand', async () => {
    const s = new MemoryServer();
    const a = await device(s, 'Kevin');
    a.portions.choose('x', 3);
    await settle();
    const b = await device(s, 'Isabelle');
    expect(b.portions.chosen('x')).toBe(3);
  });

  it('die jüngere Wahl gewinnt, auch wenn die ältere später ankommt', async () => {
    const s = new MemoryServer();
    const a = await device(s, 'Kevin');
    const b = await device(s, 'Isabelle');
    a.backend.offline = true;
    a.portions.choose('x', 2);
    await settle();
    b.portions.choose('x', 5);
    await settle();
    a.backend.goOnline(); // ältere Wahl kommt nach
    await settle();
    expect(b.portions.chosen('x')).toBe(5);
  });

  it('schnelles Tippen springt nicht zurück', async () => {
    const s = new MemoryServer();
    const a = await device(s, 'Kevin');
    const b = await device(s, 'Isabelle');
    for (const p of [5, 6, 7]) {
      a.portions.choose('x', p);
      await vi.advanceTimersByTimeAsync(200);
      expect(a.portions.chosen('x')).toBe(p);
    }
    await settle();
    expect(b.portions.chosen('x')).toBe(7);
  });

  it('schon Gekauftes für 3: danach 4 übertragen bleibt „eingekauft für 3“', async () => {
    const d = await device(new MemoryServer(), 'Kevin');
    const r = recipe();
    buy(d, r, 3);
    const item = d.shop.all()[0];
    item.bought = true;
    d.shop.save(item);
    buy(d, r, 4);
    expect(d.portions.shopped(r.id)?.n).toBe(3);
    buy(d, r, 2);
    expect(d.portions.shopped(r.id)?.n).toBe(2);
  });

  it('nichts gekauft: die neue Zahl gilt; nach 14 Tagen verschwindet der Hinweis', async () => {
    const d = await device(new MemoryServer(), 'Kevin');
    const r = recipe();
    buy(d, r, 3);
    buy(d, r, 4);
    expect(d.portions.shopped(r.id)?.n).toBe(4);
    expect(d.portions.shopped(r.id, Date.now() + 13 * 86_400_000)?.n).toBe(4);
    expect(d.portions.shopped(r.id, Date.now() + 15 * 86_400_000)).toBeNull();
  });

  it('unbrauchbare Dokumente werden übersprungen und nie als Einkauf gezeigt', async () => {
    const s = new MemoryServer();
    s.docs.set('shop/portionen-x', { portions: 3, rev: 5, by: 'c' });
    s.docs.set('shop/portionen-kaputt', { portions: 'drei', rev: 5, by: 'c' });
    const d = await device(s, 'Isabelle');
    expect(d.portions.chosen('x')).toBe(3);
    expect(d.portions.chosen('kaputt')).toBeNull();
    expect(d.shop.all()).toHaveLength(0);
    expect(d.engine.status).not.toBe('error');
  });
});
