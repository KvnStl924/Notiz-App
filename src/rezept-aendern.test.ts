import { describe, expect, it } from 'vitest';
import { parseNote, plan } from '../tools/rezept-aendern.mjs';
import { parseMarkdown, writeMarkdown } from './markdown';
import { type Block, mk } from './model';

const noIds = (blocks: Block[]) =>
  JSON.parse(JSON.stringify(blocks, (k, v) => (k === 'id' ? undefined : v))) as unknown;

describe('Schreib-Programm für den gemeinsamen Bereich', () => {
  it('liest Markdown genauso wie die App', () => {
    const md = writeMarkdown(
      mk.note({
        id: 'abc',
        type: 'recipe',
        title: 'Test',
        servings: 2,
        blocks: [
          mk.heading('Zutaten'),
          mk.table(['Menge', 'Zutat'], [['2 EL', 'Öl'], ['1 | 2', 'x']]),
          mk.steps(['Erst das.', 'Dann das.']),
          mk.checklist([mk.item('a', true), mk.item('b')]),
          mk.text('Tipp: lecker'),
        ],
      }),
    );
    const mine = parseNote(md);
    const app = parseMarkdown(md);
    expect(mine.id).toBe('abc');
    expect([mine.title, mine.type, mine.servings]).toEqual([app.title, app.type, app.servings]);
    expect(noIds(mine.blocks as Block[])).toEqual(noIds(app.blocks));
  });

  it('behält ids und schreibt nur, was sich geändert hat', () => {
    const table = mk.table(['Menge', 'Zutat'], [['2', 'Zwiebeln']]);
    const steps = { ...mk.steps(['Zwiebeln würfeln.']), done: [true] } as Block;
    const untouched = mk.table(['Menge', 'Zutat'], [['1 Dose ', 'Mais ']]);
    const old = mk.text('weg');
    const p = plan(
      { blocks: [table, steps, untouched, old] },
      {
        blocks: [
          { kind: 'table', header: ['Menge', 'Zutat'], rows: [['2', 'Zwiebeln']] },
          { kind: 'steps', steps: ['2 Zwiebeln würfeln.'] },
          { kind: 'table', header: ['Menge', 'Zutat'], rows: [['1 Dose', 'Mais']] },
        ],
      },
    );
    expect(p.blocks.map((b) => b.id)).toEqual([table.id, steps.id, untouched.id]);
    expect(p.write.map((b) => b.id)).toEqual([steps.id]);
    expect(p.remove).toEqual([old.id]);
    // Kochfortschritt bleibt, solange die Zahl der Schritte gleich ist
    expect((p.write[0] as { done?: boolean[] }).done).toEqual([true]);
  });
});
