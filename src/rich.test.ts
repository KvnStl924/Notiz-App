import { describe, expect, it } from 'vitest';
import { parseRich, richToHtml, stripRich, writeRich, type Run } from './rich';

const norm = (runs: Run[]) => {
  const out: Run[] = [];
  for (const r of runs)
    for (const t of r.t) {
      const c = { t, b: t !== '\n' && !!r.b, i: t !== '\n' && !!r.i, h: t === '\n' ? undefined : r.h };
      const l = out[out.length - 1];
      if (l && l.b === c.b && l.i === c.i && l.h === c.h) l.t += t;
      else out.push(c);
    }
  return out;
};

describe('Formatierter Text', () => {
  it('liest fett, kursiv, farbig und geschützte Zeichen', () => {
    expect(parseRich('a **b** *c* =={rot}d== \\*e')).toEqual([
      { t: 'a ' }, { t: 'b', b: true }, { t: ' ' }, { t: 'c', i: true }, { t: ' ' }, { t: 'd', h: 'rot' }, { t: ' *e' },
    ]);
    // alte Notizen ohne Formatierung bleiben, wie sie sind
    for (const t of ['5 * 3', 'a == b', 'C:\\Ordner', '- Milch', 'x = 1'])
      expect(stripRich(t)).toBe(t);
    expect(richToHtml('<b> & **x**\n')).toBe('&lt;b&gt; &amp; <b>x</b><br><br>');
  });
  it('schreiben und lesen ergibt immer dasselbe (Zufallsprobe)', () => {
    let s = 7;
    const rnd = (n: number) => (s = (s * 48271) % 2147483647) % n;
    const parts = ['a', ' ', '*', '**', '=', '==', '\\', '\n', 'Öl', '{rot}x', '#'];
    for (let k = 0; k < 4000; k++) {
      const runs: Run[] = Array.from({ length: 1 + rnd(5) }, () => ({
        t: Array.from({ length: 1 + rnd(4) }, () => parts[rnd(parts.length)]).join(''),
        b: rnd(2) === 1,
        i: rnd(2) === 1,
        h: ([undefined, undefined, 'gelb', 'gruen', 'rot'] as const)[rnd(5)],
      }));
      const text = writeRich(runs);
      expect(norm(parseRich(text)), JSON.stringify(text)).toEqual(norm(runs));
      expect(writeRich(parseRich(text))).toBe(writeRich(norm(runs)));
    }
  });
});
