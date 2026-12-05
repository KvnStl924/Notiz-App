import { describe, expect, it } from 'vitest';
import { buildNotes, fromFields, spaceCode, toMarkdown } from '../tools/rezepte-lesen.mjs';
import { writeMarkdown } from './markdown';
import { type Note, mk } from './model';

describe('Lese-Programm für den gemeinsamen Bereich', () => {
  it('erkennt den Code im Einladungslink', () => {
    const code = 'a'.repeat(32);
    expect(spaceCode(`https://kvnstl924.github.io/Notiz-App/#join-${code}`)).toBe(code);
    expect(spaceCode(code.toUpperCase() + '\n')).toBe(code);
    expect(spaceCode('zu kurz')).toBeNull();
  });

  it('baut Notizen wie die App zusammen und schreibt dasselbe Markdown', () => {
    const table = mk.table(['Menge', 'Zutat'], [['500 g', 'Mehl']]);
    const steps = mk.steps(['Alles verrühren.']);
    const extra = mk.text('Tipp');
    const note: Note = {
      id: 'n1',
      type: 'recipe',
      title: 'Waffeln',
      servings: 4,
      blocks: [table, steps, extra],
      updatedAt: '2026-12-05T12:00:00.000Z',
    };
    const fields = fromFields({
      title: { stringValue: 'Waffeln' },
      type: { stringValue: 'recipe' },
      servings: { integerValue: '4' },
      order: { arrayValue: { values: [{ stringValue: steps.id }, { stringValue: table.id }] } },
      updatedAt: { integerValue: String(Date.parse(note.updatedAt)) },
    });
    const block = (b: object) => ({ noteId: 'n1', data: JSON.stringify(b), rev: 1 });
    const metas = new Map([
      ['n1', fields],
      ['weg', { title: '', type: 'note', order: [], updatedAt: 1, deleted: true }],
    ]);
    const blocks = new Map([
      [table.id, block(table)],
      [steps.id, block(steps)],
      [extra.id, block(extra)],
    ]);
    const [got, ...rest] = buildNotes(metas, blocks);
    expect(rest).toEqual([]);
    // Reihenfolge aus „order“, nicht aufgeführte Blöcke hinten dran
    expect(got.blocks.map((b) => b.id)).toEqual([steps.id, table.id, extra.id]);
    expect(toMarkdown(got)).toBe(writeMarkdown({ ...note, blocks: got.blocks }));
  });
});
