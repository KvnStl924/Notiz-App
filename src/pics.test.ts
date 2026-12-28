import { describe, expect, it } from 'vitest';
import { parseMarkdown, writeMarkdown } from './markdown';
import { type Block, mk } from './model';
import { noteSummary } from './note-ui';
import { joinPics, noteImages, picsOf, placePhotos, stripPics } from './pics';
import { ingredientsOf } from './shopping';

type Of<K extends Block['kind']> = Extract<Block, { kind: K }>;

describe('Fotos in Einträgen', () => {
  it('Text und Fotos trennen und zusammensetzen', () => {
    const t = joinPics('Milch ', [{ source: 'bild:ab:1', width: 72.4 }, { source: 'bild:cd:2', width: 100 }]);
    expect(stripPics(t)).toBe('Milch ');
    expect(picsOf(t)).toEqual([{ source: 'bild:ab:1', width: 72 }, { source: 'bild:cd:2', width: 100 }]);
  });

  it('setzt Fotos dort ein, wo geschrieben wird', () => {
    const text = mk.text('eins\nzwei');
    const list = mk.checklist([mk.item('a'), mk.item('b')]) as Of<'checklist'>;
    const table = mk.table(['Menge', 'Zutat'], [['2', 'Zwiebeln']]) as Of<'table'>;
    const steps = mk.steps(['kochen']) as Of<'steps'>;
    const n = mk.note({ type: 'recipe', blocks: [text, list, table, steps] });
    expect(placePhotos(n, { kind: 'item', block: list.id, item: list.items[1].id }, ['bild:a1:1'])).toBe(true);
    expect(placePhotos(n, { kind: 'cell', block: table.id, row: 0, col: 1, text: 'Zwiebeln' }, ['bild:a2:1'])).toBe(true);
    expect(placePhotos(n, { kind: 'step', block: steps.id, index: 0, text: 'kochen' }, ['bild:a3:1'])).toBe(true);
    expect(placePhotos(n, { kind: 'step', block: steps.id, index: 0, text: 'inzwischen anders' }, ['bild:a9:1'])).toBe(false);
    expect(placePhotos(n, { kind: 'text', block: text.id, text: 'eins\nzwei', before: 'eins', after: '\nzwei' }, ['bild:a4:1'])).toBe(true);
    expect(n.blocks.slice(0, 3).map((b) => (b.kind === 'text' ? b.text : b.kind))).toEqual(['eins', 'image', 'zwei']);
    expect(noteImages(n)).toEqual(['bild:a4:1', 'bild:a1:1', 'bild:a2:1', 'bild:a3:1']);
    // Zutaten und Vorschau bleiben sauber
    expect(ingredientsOf(n)).toEqual([{ name: 'Zwiebeln', amount: '2' }]);
    expect(noteSummary(n)).toMatchObject({ text: 'eins · zwei · a · b · 2 Zwiebeln · kochen', photos: 4 });
    // Markdown hin und zurück
    expect(noteImages(parseMarkdown(writeMarkdown(n)))).toEqual(noteImages(n));
  });
});
