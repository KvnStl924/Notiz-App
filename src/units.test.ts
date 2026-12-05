import { describe, expect, it } from 'vitest';
import { convertInText, densityOf, nameColumn, parenGrams, parseAmount, scaleAmount, scaleInText, shopAmount, toGrams } from './units';

describe('Mengen lesen', () => {
  it('Zahl und Einheit werden getrennt', () => {
    expect(parseAmount('500 g')).toMatchObject({ qty: 500, unit: 'g' });
    expect(parseAmount('2 TL')).toMatchObject({ qty: 2, unit: 'TL' });
    expect(parseAmount('0,5 kg')).toMatchObject({ qty: 0.5, unit: 'kg' });
    expect(parseAmount('1/2 EL')).toMatchObject({ qty: 0.5, unit: 'EL' });
    expect(parseAmount('2 el')).toMatchObject({ qty: 2, unit: 'EL' });
    expect(parseAmount('3 Stk.')).toMatchObject({ qty: 3, unit: 'Stück' });
  });
  it('ohne Zahl bleibt der Text, ohne Einheit bleibt sie leer', () => {
    expect(parseAmount('nach Geschmack')).toMatchObject({ qty: null, unit: '' });
    expect(parseAmount('4')).toMatchObject({ qty: 4, unit: '' });
  });
});

describe('Umrechnung in Gramm (feste Formel)', () => {
  it('Gewicht ist exakt', () => {
    expect(toGrams('500 g', 'Mehl')?.grams).toBe(500);
    expect(toGrams('0,5 kg', 'Mehl')?.grams).toBe(500);
  });
  it('2 TL Salz = 10 ml × 1,2 g/ml = 12 g', () => {
    const r = toGrams('2 TL', 'Salz');
    expect(r?.grams).toBeCloseTo(12, 6);
    expect(r?.formula).toContain('10 ml');
  });
  it('1 EL Öl = 15 ml × 0,92 g/ml', () => {
    expect(toGrams('1 EL', 'Olivenöl')?.grams).toBeCloseTo(13.8, 6);
  });
  it('unbekannte Zutat oder Stück: keine Umrechnung', () => {
    expect(densityOf('Currypulver')).toBeNull();
    expect(toGrams('2 EL', 'Currypulver')).toBeNull();
    expect(toGrams('2 Stück', 'Ei')).toBeNull();
  });
  it('shopAmount zeigt Gramm und die ursprüngliche Angabe', () => {
    expect(shopAmount('2 TL', 'Salz')).toBe('12 g (2 TL)');
    expect(shopAmount('500 g', 'Mehl')).toBe('500 g');
    expect(shopAmount('0,5 kg', 'Mehl')).toBe('500 g (0,5 kg)');
    expect(shopAmount('1 Stück', 'Ei')).toBe('1 Stück');
    expect(convertInText('Mit 2 TL Salz würzen und 1 EL Butter zugeben, 400 g Nudeln und 3 Eier.')).toBe(
      'Mit 12 g (2 TL) Salz würzen und 14 g (1 EL) Butter zugeben, 400 g Nudeln und 3 Eier.',
    );
  });
  it('Portionen: Mengen werden um den Faktor verändert', () => {
    expect(scaleAmount('500 g', 1.5)).toBe('750 g');
    expect(scaleAmount('1000 g', 1.5)).toBe('1500 g');
    expect(scaleAmount('2 TL', 0.5)).toBe('1 TL');
    expect(scaleAmount('1 Stück', 1.5)).toBe('1,5 Stück');
    expect(scaleInText('2 TL Salz, 40 Minuten, 180 Grad', 2)).toBe('4 TL Salz, 40 Minuten, 180 Grad');
  });
  it('Mengen mit mehreren Einheiten', () => {
    expect(shopAmount('125 g (ca. 9 EL)', 'Butter')).toBe('125 g (ca. 9 EL)');
    expect(shopAmount('250 ml (258 g, ca. 17 EL)', 'Milch')).toBe('250 ml (258 g, ca. 17 EL)');
    expect(shopAmount('1 Pck. (8 g, ca. 2 TL)', 'Vanillezucker')).toBe('1 Pck. (8 g, ca. 2 TL)');
    expect(shopAmount('3 Stück (je ca. 60 g)', 'Eier')).toBe('180 g (3 Stück)');
    expect(parenGrams('1 Pck. (8 g, ca. 2 TL)')).toBe(8);
    expect(parenGrams('250 ml (258 g, ca. 17 EL)')).toBeNull();
    expect(scaleAmount('125 g (ca. 9 EL)', 2)).toBe('250 g (ca. 18 EL)');
    expect(scaleAmount('250 ml (258 g, ca. 17 EL)', 2)).toBe('500 ml (516 g, ca. 34 EL)');
    expect(scaleAmount('1 Dose (140 g)', 2)).toBe('2 Dose (140 g)');
  });
  it('Namensspalte wird erkannt', () => {
    expect(nameColumn(['Menge', 'Zutat'])).toBe(1);
    expect(nameColumn(['Zutat', 'Menge'])).toBe(0);
    expect(nameColumn(['A', 'B'])).toBe(1);
  });
});
