import { describe, expect, it } from 'vitest';
import { parseMarkdown, writeMarkdown } from './markdown';
import { mk } from './model';
import { cookTime, isTimeBlock, setCookTime, totalWeight, weightText } from './recipe-info';

describe('Kochzeit und Gesamtgewicht', () => {
  it('Kochzeit lesen, ändern, entfernen', () => {
    const n = mk.note({ type: 'recipe', blocks: [mk.heading('Zutaten')] });
    expect(cookTime(n)).toBe('');
    setCookTime(n, '40 Min.');
    expect(cookTime(n)).toBe('40 Min.');
    const id = n.blocks[0].id;
    setCookTime(n, '1 Std. ');
    expect([n.blocks[0].id, n.blocks.length, cookTime(n)]).toEqual([id, 2, '1 Std.']);
    expect(cookTime(parseMarkdown(writeMarkdown(n)))).toBe('1 Std.');
    setCookTime(n, '');
    expect(n.blocks.map((b) => b.kind)).toEqual(['heading']);
    expect(isTimeBlock(mk.text('Tipp: Die Kochzeit: egal'))).toBe(false);
  });
  it('Gewicht zählt alles mit, auch Wasser; Gewürze ohne Menge stören nicht', () => {
    const w = totalWeight([
      { name: 'Reis', amount: '200 g' },
      { name: 'Wasser', amount: '400 ml' },
      { name: 'Sahne', amount: '3 Pck. (je 200 g)' },
      { name: 'Pfeffer', amount: '' },
      { name: 'Bacon', amount: '1 Pck.' },
      { name: 'Drachenfrucht (reif)', amount: '' },
    ]);
    expect(w).toEqual({ grams: 1200, missing: ['Bacon', 'Drachenfrucht'] });
    expect(weightText(846)).toBe('ca. 850 g');
    expect(weightText(1852)).toBe('ca. 1,85 kg');
    expect(weightText(998)).toBe('ca. 1 kg');
  });
});
