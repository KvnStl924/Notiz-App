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
  it('ohne Dichte (Fleisch, Gemüse) keine Löffel; Stück nicht über toGrams', () => {
    expect(densityOf('Hackfleisch')).toBeNull();
    expect(toGrams('2 EL', 'Drachenfrucht')).toBeNull();
    expect(toGrams('2 Stück', 'Ei')).toBeNull();
    expect(densityOf('Currypulver')).toBe(0.45);
  });
  it('Anzeige: wie geschrieben, dazu ml (Flüssiges), Gramm und Löffel', () => {
    expect(shopAmount('2 TL', 'Salz')).toBe('2 TL (ca. 12 g)');
    expect(shopAmount('3 EL', 'Öl')).toBe('3 EL (45 ml, ca. 41 g)');
    expect(shopAmount('250 ml', 'Milch')).toBe('250 ml (ca. 258 g)');
    expect(shopAmount('500 g', 'Hühnerbrühe')).toBe('500 g (ca. 500 ml)');
    expect(shopAmount('125 g', 'Butter (weich)')).toBe('125 g');
    expect(shopAmount('30 g', 'Butter')).toBe('30 g (ca. 2 EL)');
    expect(shopAmount('5–6 g', 'Salz')).toBe('5–6 g (ca. ¾–1 TL)');
    expect(shopAmount('½ TL', 'Salz')).toBe('½ TL (ca. 3 g)');
    expect(shopAmount('500 g', 'Mehl')).toBe('500 g');
    expect(shopAmount('500 g', 'Hackfleisch')).toBe('500 g');
    expect(shopAmount('2 Stück', 'Zwiebeln')).toBe('2 Stück (ca. 200 g)');
    expect(shopAmount('5–6 Zehe', 'Knoblauch')).toBe('5–6 Zehe (ca. 25–30 g)');
    expect(shopAmount('1 Dose', 'Mais')).toBe('1 Dose (ca. 140 g)');
    expect(shopAmount('1 Dose (70g)', 'Tomatenmark')).toBe('1 Dose (70g, ca. 4 EL)');
    expect(shopAmount('1 Prise', 'Salz')).toBe('1 Prise');
    // Löffel nur bis 4 EL: 100 ml Wasser misst niemand mit dem Löffel ab
    expect(shopAmount('100 ml', 'Wasser')).toBe('100 ml (ca. 100 g)');
    expect(shopAmount('60 ml', 'Wasser')).toBe('60 ml (ca. 60 g, ca. 4 EL)');
    expect(shopAmount('150 ml', 'Sahne')).toBe('150 ml (ca. 150 g)');
    expect(convertInText('100 ml Wasser und 2 EL Öl dazugeben.')).toBe('100 ml (ca. 100 g) Wasser und 2 EL (30 ml, ca. 28 g) Öl dazugeben.');
    expect(convertInText('Mit 2 TL Salz würzen und 1 EL Butter zugeben, 400 g Nudeln und 3 Eier.')).toBe(
      'Mit 2 TL (ca. 12 g) Salz würzen und 1 EL (ca. 14 g) Butter zugeben, 400 g Nudeln und 3 Eier (ca. 180 g).',
    );
    expect(convertInText('2 Zwiebeln würfeln, 1 Pck. Bacon anbraten, 30 Minuten bei 180 °C, Zwiebel (100 g) dazu.')).toBe(
      '2 Zwiebeln (ca. 200 g) würfeln, 1 Pck. Bacon anbraten, 30 Minuten bei 180 °C, Zwiebel (100 g) dazu.',
    );
  });
  it('Portionen: Mengen werden um den Faktor verändert', () => {
    expect(scaleAmount('500 g', 1.5)).toBe('750 g');
    expect(scaleAmount('1000 g', 1.5)).toBe('1500 g');
    expect(scaleAmount('2 TL', 0.5)).toBe('1 TL');
    expect(scaleAmount('1 Stück', 1.5)).toBe('1,5 Stück');
    expect(scaleInText('2 TL Salz, 40 Minuten, 180 Grad', 2)).toBe('4 TL Salz, 40 Minuten, 180 Grad');
    expect(scaleAmount('5–6 g', 2)).toBe('10–12 g');
    expect(scaleAmount('½ TL', 2)).toBe('1 TL');
    expect(scaleInText('2 Zwiebeln und 5–6 Zehen Knoblauch', 2)).toBe('4 Zwiebeln und 10–12 Zehen Knoblauch');
  });
  it('Mengen mit mehreren Einheiten', () => {
    expect(shopAmount('125 g (ca. 9 EL)', 'Butter')).toBe('125 g (ca. 9 EL)');
    expect(shopAmount('250 ml (258 g, ca. 17 EL)', 'Milch')).toBe('250 ml (258 g, ca. 17 EL)');
    expect(shopAmount('1 Pck. (8 g, ca. 2 TL)', 'Vanillezucker')).toBe('1 Pck. (8 g, ca. 2 TL)');
    expect(shopAmount('3 Stück (je ca. 60 g)', 'Eier')).toBe('3 Stück (je ca. 60 g)');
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

describe('Dosen nur ganz', () => {
  it('Portionen runden auf ganze Dosen, mindestens eine', () => {
    expect(scaleAmount('1 Dose (70 g)', 1.5)).toBe('2 Dose (70 g)');
    expect(scaleAmount('1 Pck. (200 g)', 0.5)).toBe('1 Pck. (200 g)');
    expect(scaleInText('1 Pck. (200 g) Sahne einrühren', 1.5)).toBe('2 Pck. (200 g) Sahne einrühren');
    expect(shopAmount('1 Pck. (200 g)', 'Sahne')).toBe('1 Pck. (200 g, ca. 200 ml)');
    expect(scaleAmount('1 Dose (70 g)', 0.5)).toBe('1 Dose (70 g)');
    expect(scaleAmount('3 Dosen (je 130 g)', 0.5)).toBe('2 Dosen (je 130 g)');
    expect(scaleInText('1 Dose (70 g) Tomatenmark und 2 TL Salz', 1.5)).toBe('2 Dose (70 g) Tomatenmark und 3 TL Salz');
    expect(shopAmount('3 Dosen (je 130 g)', 'Kidney-Bohnen')).toBe('3 Dosen (je 130 g)');
  });
});
