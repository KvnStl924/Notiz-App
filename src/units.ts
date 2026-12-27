/**
 * Mengen und Einheiten. Eine Menge steht als Text in einer Zelle, z. B. „500 g“, „2 TL“, „½ EL“, „5–6 g“.
 *
 * Umrechnung (nach fester Formel):
 *   Gewicht:  g, kg                -> Gramm (exakt)
 *   Volumen:  ml, l, TL, EL, Tasse -> Milliliter (exakt: 1 TL = 5 ml, 1 EL = 15 ml, 1 Tasse = 250 ml)
 *   Gramm <-> Milliliter:          über die Dichte (g/ml) des Lebensmittels aus foods.ts
 *   Stück, Zehe, Dose:             Durchschnittsgewicht aus foods.ts oder eigenes Gewicht in Klammern
 * Was über Dichte oder Durchschnitt berechnet ist, wird mit „ca.“ angezeigt. Für Lebensmittel ohne Dichte
 * (Fleisch, Gemüse, Nudeln …) gibt es keine Löffel- und ml-Angabe.
 */
import { cleanName, foodOf, type Food } from './foods';

export type UnitKind = 'none' | 'weight' | 'volume' | 'count';

export interface Unit {
  id: string;
  label: string;
  kind: UnitKind;
  /** weight: Faktor nach Gramm; volume: Faktor nach Milliliter */
  factor: number;
}

export const UNITS: Unit[] = [
  { id: '', label: '–', kind: 'none', factor: 1 },
  { id: 'g', label: 'g', kind: 'weight', factor: 1 },
  { id: 'kg', label: 'kg', kind: 'weight', factor: 1000 },
  { id: 'ml', label: 'ml', kind: 'volume', factor: 1 },
  { id: 'l', label: 'l', kind: 'volume', factor: 1000 },
  { id: 'TL', label: 'TL', kind: 'volume', factor: 5 },
  { id: 'EL', label: 'EL', kind: 'volume', factor: 15 },
  { id: 'Tasse', label: 'Tasse', kind: 'volume', factor: 250 },
  { id: 'Stück', label: 'Stück', kind: 'count', factor: 1 },
  { id: 'Prise', label: 'Prise', kind: 'count', factor: 1 },
  { id: 'Dose', label: 'Dose', kind: 'count', factor: 1 },
  { id: 'Pck.', label: 'Pck.', kind: 'count', factor: 1 },
  { id: 'Zehe', label: 'Zehe', kind: 'count', factor: 1 },
  { id: 'Bund', label: 'Bund', kind: 'count', factor: 1 },
  { id: 'Stiel', label: 'Stiel', kind: 'count', factor: 1 },
  { id: 'Spritzer', label: 'Spritzer', kind: 'count', factor: 1 },
  { id: 'Scheibe', label: 'Scheibe', kind: 'count', factor: 1 },
  { id: 'Becher', label: 'Becher', kind: 'count', factor: 1 },
  { id: 'Glas', label: 'Glas', kind: 'count', factor: 1 },
  { id: 'Rolle', label: 'Rolle', kind: 'count', factor: 1 },
  { id: 'Kugel', label: 'Kugel', kind: 'count', factor: 1 },
];

/** Schreibweisen, die auf eine Einheit zeigen (Groß-/Kleinschreibung egal). */
const ALIAS: Record<string, string> = {
  gramm: 'g', g: 'g', gr: 'g', kg: 'kg', kilo: 'kg',
  ml: 'ml', milliliter: 'ml', l: 'l', liter: 'l',
  tl: 'TL', teelöffel: 'TL', el: 'EL', esslöffel: 'EL',
  tasse: 'Tasse', tassen: 'Tasse',
  stück: 'Stück', stücke: 'Stück', stk: 'Stück', st: 'Stück', x: 'Stück',
  prise: 'Prise', prisen: 'Prise', dose: 'Dose', dosen: 'Dose',
  pck: 'Pck.', packung: 'Pck.', päckchen: 'Pck.', zehe: 'Zehe', zehen: 'Zehe', bund: 'Bund',
  stiel: 'Stiel', stiele: 'Stiel', spritzer: 'Spritzer', spritzern: 'Spritzer',
  scheibe: 'Scheibe', scheiben: 'Scheibe', becher: 'Becher', glas: 'Glas', gläser: 'Glas',
  rolle: 'Rolle', rollen: 'Rolle', kugel: 'Kugel', kugeln: 'Kugel',
};

export function unitOf(id: string): Unit {
  return UNITS.find((u) => u.id === id) ?? UNITS[0];
}

/** Einheit zu einem Wort („EL“, „Zehen“, „Pck.“), '' wenn es keine ist. */
export function unitWord(word: string): string {
  const w = word.toLowerCase();
  return ALIAS[w.replace(/[.,;:]+$/, '')] ?? '';
}

/** Dichte in g/ml aus der Lebensmittel-Tabelle (foods.ts), null wenn das Lebensmittel nicht abgemessen wird. */
export function densityOf(ingredient: string): number | null {
  return foodOf(ingredient)?.density ?? null;
}

/** Deutsche Zahl: höchstens eine Nachkommastelle. */
export function fmt(n: number, digits = 1): string {
  return n.toLocaleString('de-DE', { maximumFractionDigits: digits });
}

/* ───────── Zahlen lesen ───────── */

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
/** Eine Zahl: „1/2“, „1½“, „½“, „0,5“, „12“. */
const NUM = String.raw`(?:\d+\/\d+|\d*[½¼¾⅓⅔⅛]|\d+(?:[.,]\d+)?)`;
/** Zahl oder Bereich („5–6“, „¼–½“). */
const NUM_RANGE = String.raw`${NUM}(?:\s*[–-]\s*${NUM})?`;

function numValue(t: string): number {
  if (t.includes('/')) {
    const [a, b] = t.split('/').map(Number);
    return b ? a / b : NaN;
  }
  const frac = t.match(/[½¼¾⅓⅔⅛]/);
  if (frac) return (Number(t.slice(0, frac.index)) || 0) + FRACTIONS[frac[0]];
  return Number(t.replace(',', '.'));
}

export interface ParsedAmount {
  /** Zahl bzw. Bereich als Text, so wie eingegeben (z. B. „1/2“, „0,5“, „5–6“) */
  numText: string;
  /** Zahlenwert (bei einem Bereich der kleinere), null wenn keine Zahl erkannt wurde */
  qty: number | null;
  /** größerer Wert eines Bereichs, sonst null */
  qtyHi: number | null;
  /** Einheit-Kennung aus UNITS, '' wenn keine erkannt */
  unit: string;
}

const AMOUNT_START = new RegExp(String.raw`^((${NUM})(?:\s*[–-]\s*(${NUM}))?)\s*(.*)$`);

export function parseAmount(text: string): ParsedAmount {
  const m = text.trim().match(AMOUNT_START);
  if (!m) return { numText: '', qty: null, qtyHi: null, unit: '' };
  const lo = numValue(m[2]);
  const hi = m[3] ? numValue(m[3]) : NaN;
  const word = m[4].split(/\s+/)[0] ?? '';
  return {
    numText: m[1],
    qty: Number.isFinite(lo) ? lo : null,
    qtyHi: Number.isFinite(hi) ? hi : null,
    unit: unitWord(word),
  };
}

/** Mittelwert eines Bereichs (für Kalorien), sonst die Zahl selbst. */
const midQty = (p: ParsedAmount) => (p.qty === null ? null : p.qtyHi === null ? p.qty : (p.qty + p.qtyHi) / 2);

/* ───────── Gramm ───────── */

export interface Grams {
  grams: number;
  /** nachvollziehbare Rechnung, z. B. „2 TL = 10 ml × 1,2 g/ml“ */
  formula: string;
}

/** Gramm einer Menge mit Gewichts- oder Volumen-Einheit. null, wenn sich das nicht berechnen lässt. */
export function toGrams(amount: string, ingredient: string): Grams | null {
  const p = parseAmount(amount);
  const q = midQty(p);
  if (q === null || !p.unit) return null;
  const u = unitOf(p.unit);
  if (u.kind === 'weight') {
    const grams = q * u.factor;
    return { grams, formula: `${fmt(q)} ${u.label} = ${fmt(grams, 0)} g` };
  }
  if (u.kind === 'volume') {
    const dens = densityOf(ingredient);
    if (dens === null) return null;
    const ml = q * u.factor;
    return { grams: ml * dens, formula: `${fmt(q)} ${u.label} = ${fmt(ml, 0)} ml × ${fmt(dens, 2)} g/ml` };
  }
  return null;
}

/**
 * Eigenes Gewicht in Klammern, z. B. „1 Dose (140 g)“, „2 Zehen (je ca. 5 g)“ oder mit weiteren Angaben
 * dahinter „1 Pck. (8 g, ca. 2 TL)“. Das Gewicht muss vorne in der Klammer stehen.
 */
const PAREN_WEIGHT = /\(\s*(?:je\s+|ca\.?\s*)*(\d+(?:[.,]\d+)?)\s*(g|kg|ml|l)\b[^)]*\)/i;
/** Einheiten, bei denen eine Klammer nur eine Umrechnung ist („125 g (ca. 9 EL)“), kein Gewicht je Stück. */
const MEASURED = ['g', 'kg', 'ml', 'l'];

/** Gewicht bzw. Inhalt eines Stücks aus der Klammer („1 Dose (140 g)“ → 140 g), null ohne. */
function parenPerPiece(amount: string): { g: number } | { ml: number } | null {
  const m = amount.match(PAREN_WEIGHT);
  if (!m) return null;
  const rest = parseAmount(amount.replace(PAREN_WEIGHT, ' '));
  // „500 g (0,5 kg)“: vorne steht schon ein Gewicht, die Klammer ist nur eine Erklärung
  if (MEASURED.includes(rest.unit)) return null;
  const unit = m[2].toLowerCase();
  const n = Number(m[1].replace(',', '.')) * (unit === 'kg' || unit === 'l' ? 1000 : 1);
  return unit === 'ml' || unit === 'l' ? { ml: n } : { g: n };
}

/**
 * Gewicht aus der Klammer, bezogen auf ein Stück (eine Dose, eine Zehe) und mal Anzahl genommen:
 * „2 Dosen (140 g)“ = 280 g. So stimmt es auch, wenn die Portionen die Anzahl ändern. null ohne Klammer.
 * Milliliter in der Klammer zählen hier wie Gramm.
 */
export function parenGrams(amount: string): number | null {
  const per = parenPerPiece(amount);
  if (!per) return null;
  const q = midQty(parseAmount(amount.replace(PAREN_WEIGHT, ' ')));
  return ('g' in per ? per.g : per.ml) * (q ?? 1);
}

/** Gewicht einer Zutat in Gramm (für die Kalorien), null wenn es sich nicht bestimmen lässt. */
export function gramsOf(amount: string, name: string): number | null {
  const inParens = parenGrams(amount) ?? parenGrams(name);
  if (inParens !== null) return inParens;
  const plain = amount.replace(/\([^)]*\)/g, ' ').trim();
  const g = toGrams(plain, cleanName(name));
  if (g) return g.grams;
  const p = parseAmount(plain);
  const q = midQty(p);
  if (q === null) return null;
  const u = unitOf(p.unit);
  if (u.kind === 'volume') return q * u.factor; // ohne bekannte Dichte: 1 ml ≈ 1 g
  if (p.unit === 'Prise') return q * 0.5;
  const food = foodOf(name);
  if (!food) return null;
  const each = pieceWeight(p.unit, food);
  return each === null ? null : q * each;
}

/** Durchschnittsgewicht einer Einheit Stück/Zehe/Dose/Packung, null wenn unbekannt. */
function pieceWeight(unit: string, food: Food): number | null {
  if (unit === 'Dose') return food.can || null;
  if (['', 'Stück', 'Zehe', 'Pck.', 'Kugel', 'Scheibe'].includes(unit)) return food.piece || null;
  return null;
}

/* ───────── Anzeige in mehreren Einheiten ───────── */

interface Measure {
  g: number | null;
  ml: number | null;
  /** g bzw. ml berechnet (Dichte, Durchschnitt): mit „ca.“ anzeigen */
  gApprox: boolean;
  mlApprox: boolean;
}

/** Gramm und Milliliter für eine Zahl in einer Einheit. */
function measure(q: number, unitId: string, per: ReturnType<typeof parenPerPiece>, food: Food | null): Measure {
  const u = unitOf(unitId);
  const dens = food?.density ?? null;
  let g: number | null = null;
  let ml: number | null = null;
  let gApprox = false;
  let mlApprox = false;
  if (u.kind === 'weight') g = q * u.factor;
  else if (u.kind === 'volume') ml = q * u.factor;
  else if (per && 'g' in per) g = q * per.g;
  else if (per) ml = q * per.ml;
  else if (food && unitId !== 'Prise') {
    const each = pieceWeight(unitId, food);
    if (each !== null) {
      g = q * each;
      gApprox = true;
    }
  }
  if (g === null && ml !== null && dens) {
    g = ml * dens;
    gApprox = true;
  } else if (ml === null && g !== null && dens) {
    ml = g / dens;
    mlApprox = true;
  }
  return { g, ml, gApprox, mlApprox };
}

const round = (n: number) => fmt(n, n >= 10 ? 0 : 1);
/** „5“ oder „5–6“, gleiche Werte nur einmal. */
const span = (vals: number[], f: (n: number) => string) => {
  const parts = vals.map(f);
  return parts.length === 2 && parts[0] !== parts[1] ? `${parts[0]}–${parts[1]}` : parts[0];
};

/** Löffel-Zahl lesbar: Viertel unter 1 (¼, ½, ¾), sonst auf halbe gerundet („1½“). */
function spoonNum(n: number): string {
  if (n < 0.875) return n < 0.375 ? '¼' : n < 0.625 ? '½' : '¾';
  const h = Math.round(n * 2) / 2;
  const whole = Math.floor(h);
  return h === whole ? String(whole) : `${whole}½`;
}

/**
 * Löffel nur für kleine Mengen, die man wirklich mit dem Löffel abmisst: höchstens 4 EL (ca. 60 ml), ab ¼ TL.
 * Mehr (z. B. 100 ml Wasser = 6½ EL) misst niemand mit dem Löffel ab, dafür gibt es ml und Gramm.
 */
const SPOON_MAX_EL = 4;
const SPOON_MIN_ML = 1;

/**
 * Zusätzliche Angaben zu einer Menge, z. B. für „3 EL“ Öl: ["45 ml", "ca. 41 g"]; für „30 g“ Butter: ["ca. 2 EL"].
 * Was schon in der Menge steht (g, ml, Löffel), kommt nicht noch einmal dazu.
 */
function extrasFor(amount: string, ingredient: string): string[] {
  const text = amount.trim();
  const p = parseAmount(text.replace(/\([^)]*\)/g, ' '));
  if (p.qty === null) return [];
  const food = foodOf(ingredient);
  const per = parenPerPiece(text);
  const qs = p.qtyHi === null ? [p.qty] : [p.qty, p.qtyHi];
  const ms = qs.map((q) => measure(q, p.unit, per, food));

  const hasG = /\d\s*(?:g|gr|kg|gramm)\b/i.test(text);
  const hasMl = /\d\s*(?:ml|l|liter)\b/i.test(text);
  const hasSpoon = /(?:^|[\s\d(])(?:EL|TL|Esslöffel|Teelöffel)\b/i.test(text);
  const out: string[] = [];

  if (food?.liquid && !hasMl && ms.every((m) => m.ml !== null)) {
    out.push(`${ms.some((m) => m.mlApprox) ? 'ca. ' : ''}${span(ms.map((m) => m.ml!), round)} ml`);
  }
  if (!hasG && ms.every((m) => m.g !== null)) {
    out.push(`${ms.some((m) => m.gApprox) ? 'ca. ' : ''}${span(ms.map((m) => m.g!), round)} g`);
  }
  const mls = ms.map((m) => m.ml);
  if (food?.density && !hasSpoon && mls.every((v): v is number => v !== null)) {
    const top = Math.max(...mls);
    if (Math.round((top / 15) * 2) / 2 <= SPOON_MAX_EL && Math.min(...mls) >= SPOON_MIN_ML) {
      const unit = top < 15 ? 'TL' : 'EL';
      out.push(`ca. ${span(mls.map((v) => v / (unit === 'TL' ? 5 : 15)), spoonNum)} ${unit}`);
    }
  }
  return out;
}

/**
 * Anzeige einer Menge (Zutatenliste, Lesemodus, Einkaufsliste): so wie geschrieben, dahinter in Klammern
 * die anderen Einheiten — ml (nur Flüssigkeiten), Gramm und Löffel. „3 EL“ Öl → „3 EL (45 ml, ca. 41 g)“,
 * „30 g“ Butter → „30 g (ca. 2 EL)“, „2“ Zwiebeln → „2 (ca. 200 g)“. Eine Klammer, die schon dasteht, wird ergänzt.
 */
export function shopAmount(amount: string, ingredient: string): string {
  const extras = extrasFor(amount, ingredient);
  if (!extras.length) return amount;
  const text = amount.trim();
  const m = text.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  return m ? `${m[1]} (${m[2]}, ${extras.join(', ')})` : `${text} (${extras.join(', ')})`;
}

/** Zahl (oder Bereich) plus Wort im Fließtext, z. B. „2 TL“, „5–6 g“, „2 Zwiebeln“. */
const AMOUNT_IN_TEXT = new RegExp(String.raw`(?<![\d.,/½¼¾⅓⅔⅛])(${NUM_RANGE})\s*([A-Za-zÄÖÜäöüß]+)(\.?)`, 'g');
/** Abkürzungen, deren Punkt zur Einheit gehört („1 Pck. Bacon“), anders als ein Satzende („2 Zwiebeln.“). */
const ABBREV = /^(?:pck|stk|st|gr)$/i;

/** Die ersten zwei Wörter hinter einer Menge (bis Satzzeichen oder Klammer), z. B. „weiche Butter“. */
const nextWords = (after: string) => after.split(/[.,;:!?\n()]/)[0].trim().split(/\s+/).slice(0, 2).join(' ');

/**
 * Mengen im Fließtext (Zubereitung) wie in der Tabelle ergänzen: „2 TL Salz“ → „2 TL (ca. 12 g) Salz“,
 * „2 Zwiebeln“ → „2 Zwiebeln (ca. 200 g)“. Mengen in Klammern und solche mit eigener Klammer bleiben, wie sie sind.
 */
export function convertInText(text: string): string {
  return text.replace(AMOUNT_IN_TEXT, (match: string, num: string, word: string, dot: string, offset: number, full: string) => {
    if (full[offset - 1] === '(') return match;
    const after = full.slice(offset + match.length);
    if (after.trimStart().startsWith('(')) return match;
    const unit = unitWord(word);
    const extras = unit
      ? extrasFor(`${num} ${word}`, nextWords(after))
      : foodOf(word)
        ? extrasFor(num, word)
        : [];
    if (!extras.length) return match;
    const note = ` (${extras.join(', ')})`;
    // Satzpunkt hinter die Klammer, Abkürzungspunkt davor
    return dot && !ABBREV.test(word) ? `${match.slice(0, -1)}${note}.` : `${match}${note}`;
  });
}

/** Zahl ohne Tausenderpunkt, damit sie wieder lesbar ist („1500“, nicht „1.500“). */
const plain = (n: number, digits: number) => n.toLocaleString('de-DE', { maximumFractionDigits: digits, useGrouping: false });
const scaled = (n: number) => plain(n, n >= 10 ? 0 : 1);

/** Einheiten, die es nur ganz gibt (Kevins Packungen). */
const WHOLE = ['Dose', 'Pck.'];

/** Menge um einen Faktor verändern (Portionen): Zahl ändert sich, Einheit und Schreibweise bleiben. */
export function scaleAmount(amount: string, factor: number): string {
  const p = parseAmount(amount);
  if (factor === 1 || p.qty === null) return amount;
  // Dosen und Packungen gibt es nur ganz: auf ganze runden, mindestens eine
  const f = WHOLE.includes(p.unit) ? (n: number) => String(Math.max(1, Math.round(n))) : scaled;
  const num = p.qtyHi === null ? f(p.qty * factor) : `${f(p.qty * factor)}–${f(p.qtyHi * factor)}`;
  const main = amount.replace(p.numText, num);
  // Umrechnung in Klammern („125 g (ca. 9 EL)“) mit ändern; Gewicht je Stück („1 Dose (140 g)“) bleibt
  if (!MEASURED.includes(p.unit)) return main;
  return main.replace(/\(([^)]*)\)/g, (_, inner: string) => `(${scaleInText(inner, factor)})`);
}

/** Mengen im Fließtext mit einer Einheit oder vor einem Lebensmittel verändern („2 TL“ → „4 TL“, „2 Zwiebeln“ → „4 Zwiebeln“). */
export function scaleInText(text: string, factor: number): string {
  if (factor === 1) return text;
  return text.replace(AMOUNT_IN_TEXT, (match: string, num: string, word: string, _dot: string, offset: number, full: string) => {
    if (!unitWord(word) && !foodOf(word)) return match;
    // Gewicht je Stück in Klammern („1 Dose (70 g)“) bleibt gleich
    if (full[offset - 1] === '(') {
      const last = full.slice(0, offset - 1).trimEnd().split(/\s+/).pop() ?? '';
      if (unitOf(unitWord(last)).kind === 'count') return match;
    }
    const n = WHOLE.includes(unitWord(word)) ? scaleAmount(`${num} ${unitWord(word)}`, factor).split(' ')[0] : scaleAmount(num, factor);
    return n + match.slice(num.length);
  });
}

/** Spalte mit dem Namen der Zutat (Zutat/Artikel/… oder letzte Spalte). */
export function nameColumn(header: string[]): number {
  const h = header.map((x) => x.trim().toLowerCase());
  const i = h.findIndex((x) => /zutat|artikel|produkt|name/.test(x));
  return i >= 0 ? i : h.length - 1;
}
