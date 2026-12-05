import { describe, expect, it } from 'vitest';
import { AISLES, DENSITY, LIQUID, aisleOf, productOf, sortByAisle } from './foods';
import { FOOD_KEYS, LABELS, estimateCalories, foodOf, gramsOf, macrosOf } from './calories';
import { parenGrams, shopAmount } from './units';

describe('Kalorien', () => {
  it('erkennt Zutaten am Wort, auch in Mehrzahl und mit Zusatz', () => {
    expect(foodOf('Weizenmehl')?.kcal).toBe(350);
    expect(foodOf('Gehackte Tomaten')?.kcal).toBe(20);
    expect(foodOf('Zwiebel, gehackt')?.kcal).toBe(40);
    expect(foodOf('Butter (Keksboden)')?.kcal).toBe(740);
    expect(foodOf('Olivenöl')?.kcal).toBe(880);
    expect(foodOf('Salbei')).toBeNull();
    expect(foodOf('Eier')?.piece).toBe(60);
  });
  it('Gewicht in Klammern gilt für ein Stück', () => {
    expect(parenGrams('1 Dose (140 g)')).toBe(140);
    expect(parenGrams('2 Zehen (je 5 g)')).toBe(10);
    expect(parenGrams('500 g (0,5 kg)')).toBeNull();
    expect(shopAmount('1 Dose (140 g)', 'Mais')).toBe('1 Dose (140 g)');
    expect(gramsOf('1 Dose', 'Mais')).toBe(140);
    expect(gramsOf('3', 'Eier')).toBe(180);
  });
  it('rechnet das ganze Gericht und nennt Unbekanntes', () => {
    const r = estimateCalories([
      { name: 'Spaghetti', amount: '500 g' },
      { name: 'Eier', amount: '4' },
      { name: 'Salz', amount: 'nach Geschmack' },
      { name: 'Drachenfrucht', amount: '1' },
    ]);
    expect(Math.round(r.kcal)).toBe(1775 + 372);
    expect(r.unknown).toEqual(['Drachenfrucht']);
  });
  it('eigene Kalorien in Klammern hinter der Zutat', () => {
    const r = estimateCalories([
      { name: 'Rama Cremefine 7 % (90 kcal)', amount: '250 g (1x)' },
      { name: 'Tzatziki (optional)', amount: '' },
    ]);
    expect(r.kcal).toBe(225);
    expect(r.unknown).toEqual([]);
    expect(r.noWeight).toEqual(['Tzatziki']);
  });
  it('Fett, Kohlenhydrate, Eiweiß für jedes Lebensmittel mit Kalorien', () => {
    for (const { key, kcal } of FOOD_KEYS()) if (kcal > 0) expect(macrosOf(key), key).not.toBeNull();
    const r = estimateCalories([
      { name: 'Spaghetti', amount: '500 g' },
      { name: 'Cremefine (90 kcal)', amount: '200 g' },
    ]);
    expect(r.carbs).toBeCloseTo(355, 6);
    expect(r.kcalOnly).toEqual(['Cremefine']);
  });
  it('Etiketten-Werte passen zur Tabelle', () => {
    for (const [key, n] of Object.entries(LABELS)) expect(foodOf(key)?.kcal, key).toBe(n.kcal);
  });
});

describe('Lebensmittel-Tabelle', () => {
  it('Dichte nur für bekannte Lebensmittel, jede Flüssigkeit hat eine', () => {
    const keys = new Set(FOOD_KEYS().map((f) => f.key));
    for (const k of Object.keys(DENSITY)) expect(keys.has(k), k).toBe(true);
    for (const k of LIQUID) expect(DENSITY[k], k).toBeGreaterThan(0);
  });
});

describe('Supermarkt-Reihenfolge', () => {
  it('sortiert wie beim Rundgang durch den Markt', () => {
    const rows = ['Tiefkühl Beeren', 'Mehl', 'Hackfleisch', 'Milch', 'Zwiebel', 'Gehackte Tomaten', 'Salz', 'Drachenfrucht', 'Spaghetti'];
    expect(sortByAisle(rows, (x) => x)).toEqual([
      'Zwiebel', 'Hackfleisch', 'Milch', 'Gehackte Tomaten', 'Spaghetti', 'Salz', 'Mehl', 'Tiefkühl Beeren', 'Drachenfrucht',
    ]);
    expect(aisleOf('Mais', '1 Dose')).toBe(AISLES.indexOf('Nudeln, Reis & Konserven'));
    expect(aisleOf('Tomaten', '1 Dose (400g)')).toBe(AISLES.indexOf('Nudeln, Reis & Konserven'));
    expect(aisleOf('TK-Erbsen')).toBe(AISLES.indexOf('Tiefkühl'));
  });
  it('jedes Lebensmittel hat einen Bereich', () => {
    const known = new Set(Object.values(FOOD_KEYS()).map((f) => f.key));
    for (const k of known) {
      const name = k.replace(/^=/, '');
      if (foodOf(name)?.key === k) expect(aisleOf(name), k).toBeLessThan(AISLES.length - 1);
    }
  });
});

describe('Produkte', () => {
  it('Einkaufsliste nennt das Produkt von der Packung', () => {
    expect(productOf('Kidney-Bohnen')).toBe('ja! Kidney-Bohnen rot, Dose 200 g');
    expect(productOf('Mais')).toBe('ja! Sonnenmais supersweet, Dose 150 g');
    expect(productOf('Hackfleisch')).toBeNull();
  });
});
