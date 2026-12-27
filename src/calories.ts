/**
 * Kalorien eines ganzen Gerichts, grob geschätzt (plus/minus, nicht auf die Kalorie genau).
 *
 * Gewicht je Zutat, in dieser Reihenfolge:
 *   1. Gramm in Klammern hinter der Menge, z. B. „1 Dose (140 g)“: Gewicht von einem Stück, mal Anzahl
 *   2. Gewicht oder Volumen (g, kg, ml, l, TL, EL, Tasse) wie bei der Gramm-Umrechnung
 *   3. Stück, Zehe oder Dose: Durchschnittsgewicht aus der Tabelle unten
 * Kalorien je 100 g kommen aus der Tabelle unten (Richtwerte, roh bzw. ungekocht).
 */
import { foodOf } from './foods';
import { gramsOf } from './units';

export { FOOD_KEYS, foodOf } from './foods';
export { gramsOf } from './units';

/** Nährwerte je 100 g (Gramm, Energie in kcal und kJ). */
export interface Nutrition {
  kj: number;
  kcal: number;
  fat: number;
  /** davon gesättigte Fettsäuren */
  saturated: number;
  carbs: number;
  /** davon Zucker */
  sugar: number;
  protein: number;
  salt: number;
  fiber?: number;
}

/**
 * Nährwerte von Etiketten, die Kevin fotografiert hat (genauer als die Richtwerte oben).
 * Schlüssel = Suchwort aus FOODS; dessen kcal muss mit dem Etikett übereinstimmen.
 */
export const LABELS: Record<string, Nutrition> = {
  // REWE, Saure Sahne 10 %
  'saure sahne': { kj: 491, kcal: 118, fat: 10, saturated: 6.9, carbs: 3.5, sugar: 3.5, protein: 3, salt: 0.1 },
  // „<0,5 g“ auf Etiketten ist als 0,5 g eingetragen (Obergrenze)
  // Gemüsebrühe (Glas, Pulver), Werte je 100 ml zubereitet
  brühe: { kj: 9, kcal: 2, fat: 0, saturated: 0, carbs: 0.5, sugar: 0.5, fiber: 0.5, protein: 0, salt: 1 },
  // Hühner Brühe (Glas), Werte je 100 ml zubereitet
  hühnerbrühe: { kj: 21, kcal: 5, fat: 0.1, saturated: 0.1, carbs: 0.8, sugar: 0.3, fiber: 0.5, protein: 0.2, salt: 1.1 },
  'hühner brühe': { kj: 21, kcal: 5, fat: 0.1, saturated: 0.1, carbs: 0.8, sugar: 0.3, fiber: 0.5, protein: 0.2, salt: 1.1 },
  // Rinderbrühe (Glas), Werte je 100 ml zubereitet
  rinderbrühe: { kj: 18, kcal: 4, fat: 0.1, saturated: 0.1, carbs: 0.6, sugar: 0.1, fiber: 0.5, protein: 0.2, salt: 0.82 },
  'rinder brühe': { kj: 18, kcal: 4, fat: 0.1, saturated: 0.1, carbs: 0.6, sugar: 0.1, fiber: 0.5, protein: 0.2, salt: 0.82 },
  // ja! Kidney-Bohnen rot (kleine Dose: 200 g, abgetropft 130 g), Werte je 100 g abgetropft
  kidney: { kj: 453, kcal: 108, fat: 0.5, saturated: 0.1, carbs: 15, sugar: 0.5, fiber: 5.7, protein: 7.7, salt: 0.4 },
  'kidney-bohnen': { kj: 453, kcal: 108, fat: 0.5, saturated: 0.1, carbs: 15, sugar: 0.5, fiber: 5.7, protein: 7.7, salt: 0.4 },
  // Tomaten gehackt (Dose); gilt auch für frische Tomaten (kaum Unterschied)
  tomate: { kj: 86, kcal: 20, fat: 0.5, saturated: 0.1, carbs: 3, sugar: 3, fiber: 1.1, protein: 1.3, salt: 0.05 },
  // ja! Tomatenmark (2-fach konzentriert, Dose 70 g), Werte je 100 g
  tomatenmark: { kj: 402, kcal: 95, fat: 1, saturated: 0.2, carbs: 15, sugar: 15, fiber: 3.1, protein: 4.8, salt: 0.6 },
  // ja! Sonnenmais supersweet (Dose 150 g, abgetropft 140 g), Werte je 100 g abgetropft
  // REWE Beste Wahl Haltbare Sahne 15 % Fett (Packung 200 g), gilt für Sahne und Kochsahne
  sahne: { kj: 669, kcal: 162, fat: 15, saturated: 9.8, carbs: 3.8, sugar: 3.8, fiber: 0, protein: 2.9, salt: 0.08 },
  kochsahne: { kj: 669, kcal: 162, fat: 15, saturated: 9.8, carbs: 3.8, sugar: 3.8, fiber: 0, protein: 2.9, salt: 0.08 },
  mais: { kj: 349, kcal: 83, fat: 1.8, saturated: 0.4, carbs: 12, sugar: 6.3, fiber: 3.9, protein: 2.6, salt: 0.4 },
};

/**
 * Fett, Kohlenhydrate, Eiweiß je 100 g (Richtwerte) für alle Lebensmittel aus FOODS ohne Etikett.
 * Schlüssel = Suchwort aus FOODS. Gewürze und Wasser (0 kcal) brauchen keinen Eintrag.
 */
const MACROS: Record<string, [fat: number, carbs: number, protein: number]> = {
  fond: [0.3, 0.5, 1.5],
  'saurer sahne': [10, 3.5, 3],
  schokolade: [31, 57, 6],
  kuvertüre: [32, 50, 7],
  'grüne bohnen': [0.2, 5, 2],
  'crème fraîche': [30, 3, 2.5],
  'creme fraiche': [30, 3, 2.5],
  fraîche: [30, 3, 2.5],
  fraiche: [30, 3, 2.5],
  erdnussbutter: [50, 15, 25],
  erdnussmus: [50, 15, 25],
  buttermilch: [0.5, 4, 3.4],
  butterschmalz: [99.8, 0, 0],
  butterkeks: [12, 74, 7.5],
  kokosmilch: [18, 3, 2],
  kondensmilch: [7.5, 10, 7],
  kochsahne: [15, 3.8, 2.9],
  cremefine: [9, 6, 3],
  kochcreme: [9, 6, 3],
  tzatziki: [10, 4, 4],
  zaziki: [10, 4, 4],
  pesto: [45, 6, 5],
  hummus: [20, 14, 8],
  schlagsahne: [32, 3, 2.4],
  schmand: [24, 3.5, 2.6],
  frischkäse: [22, 4, 6],
  hüttenkäse: [4, 3, 12],
  mascarpone: [44, 4, 4],
  mozzarella: [19, 1, 18],
  burrata: [22, 1, 15],
  parmesan: [29, 0, 32],
  pecorino: [28, 0, 30],
  feta: [21, 1, 16],
  halloumi: [25, 2, 21],
  ricotta: [11, 3, 9],
  magerquark: [0.3, 4, 12],
  quark: [5, 3.5, 12],
  skyr: [0.2, 4, 11],
  joghurt: [3.5, 4.5, 4],
  gouda: [29, 0, 25],
  emmentaler: [29, 0, 28],
  cheddar: [33, 1, 25],
  käse: [28, 1, 25],
  eigelb: [27, 1, 16],
  eiweiß: [0, 1, 11],
  '=eier': [10, 1, 13],
  '=ei': [10, 1, 13],
  butter: [82, 0.6, 0.7],
  margarine: [80, 0.5, 0.2],
  schmalz: [100, 0, 0],
  milch: [3.5, 4.8, 3.4],
  sahne: [15, 3.8, 2.9],
  mayonnaise: [75, 2, 1],
  mayo: [75, 2, 1],
  nutella: [31, 57, 6],
  nougat: [31, 57, 6],
  lotus: [37, 57, 3],
  öl: [100, 0, 0],
  oliven: [14, 2, 1],
  paniermehl: [3, 72, 10],
  semmelbrösel: [3, 72, 10],
  mehl: [1, 72, 10],
  stärke: [0, 86, 0.5],
  grieß: [1, 70, 11],
  haferflocken: [7, 59, 13],
  reisnudeln: [1, 80, 6],
  preiselbeer: [0.5, 45, 0.5],
  reis: [0.6, 77, 7],
  nudeln: [1.5, 71, 12],
  spaghetti: [1.5, 71, 12],
  penne: [1.5, 71, 12],
  rigatoni: [1.5, 71, 12],
  spirelli: [1.5, 71, 12],
  fusilli: [1.5, 71, 12],
  tagliatelle: [1.5, 71, 12],
  makkaroni: [1.5, 71, 12],
  lasagne: [1.5, 71, 12],
  pasta: [1.5, 71, 12],
  gnocchi: [0.5, 32, 4],
  couscous: [2, 70, 12],
  bulgur: [1.5, 70, 12],
  quinoa: [6, 64, 14],
  blätterteig: [25, 33, 5],
  pizzateig: [4, 48, 8],
  teig: [12, 45, 7],
  toast: [4, 48, 8],
  brötchen: [2, 55, 9],
  brot: [2, 45, 8],
  tortilla: [7, 50, 8],
  wrap: [7, 50, 8],
  hefe: [1, 8, 12],
  backpulver: [0, 25, 0],
  puderzucker: [0, 100, 0],
  vanillezucker: [0, 100, 0],
  zucker: [0, 100, 0],
  honig: [0, 80, 0.4],
  sirup: [0, 65, 0],
  marmelade: [0, 60, 0.4],
  konfitüre: [0, 60, 0.4],
  kakao: [21, 11, 20],
  keks: [20, 68, 6],
  mandel: [53, 6, 24],
  haselnuss: [61, 11, 15],
  walnuss: [65, 11, 15],
  erdnuss: [49, 12, 26],
  cashew: [44, 30, 18],
  pinienkern: [68, 13, 14],
  sesam: [50, 10, 18],
  kokosraspel: [64, 7, 6],
  nüsse: [55, 10, 18],
  rosinen: [0.5, 69, 2.5],
  hackfleisch: [20, 0, 18],
  rinderhack: [15, 0, 20],
  '=hack': [20, 0, 18],
  hähnchen: [3, 0, 23],
  hühnchen: [3, 0, 23],
  huhn: [7, 0, 20],
  pute: [1.5, 0, 23],
  rind: [10, 0, 21],
  steak: [10, 0, 21],
  schwein: [13, 0, 20],
  speck: [45, 0, 15],
  bacon: [45, 0, 15],
  guanciale: [65, 0, 10],
  pancetta: [42, 0, 16],
  schinken: [10, 1, 20],
  salami: [34, 1, 23],
  chorizo: [38, 2, 24],
  würstchen: [24, 1, 13],
  wurst: [24, 1, 13],
  lachs: [13, 0, 20],
  thunfisch: [1, 0, 26],
  garnelen: [1, 0, 19],
  kabeljau: [0.7, 0, 18],
  fisch: [3, 0, 18],
  tofu: [7, 2, 13],
  pulver: [10, 40, 12],
  süßkartoffel: [0.1, 20, 1.6],
  kartoffel: [0.1, 15, 2],
  frühlingszwiebel: [0.3, 5, 1.8],
  lauchzwiebel: [0.3, 5, 1.8],
  zwiebel: [0.1, 8, 1.2],
  knoblauch: [0.5, 28, 6],
  passierte: [0.2, 5, 1.5],
  passata: [0.2, 5, 1.5],
  paprika: [0.3, 5, 1],
  karotte: [0.2, 8, 0.9],
  möhre: [0.2, 8, 0.9],
  zucchini: [0.3, 2, 1.5],
  aubergine: [0.2, 3, 1.2],
  brokkoli: [0.4, 3, 3.5],
  blumenkohl: [0.3, 2.5, 2],
  spinat: [0.4, 1, 2.9],
  eisberg: [0.2, 2, 1],
  salat: [0.2, 2, 1],
  gurke: [0.1, 2, 0.6],
  champignon: [0.3, 0.5, 3],
  pilze: [0.3, 0.5, 3],
  kichererbsen: [2.5, 15, 7],
  erbsen: [0.5, 11, 6],
  bohnen: [0.5, 14, 7],
  linsen: [1.5, 48, 24],
  lauch: [0.3, 3, 2],
  porree: [0.3, 3, 2],
  sellerie: [0.2, 2, 1],
  kürbis: [0.1, 5, 1],
  avocado: [15, 1, 2],
  ingwer: [0.8, 15, 1.8],
  chili: [0.4, 7, 2],
  rotkohl: [0.2, 4, 1.5],
  kohl: [0.2, 4, 1.5],
  sauerkraut: [0.3, 1, 1.5],
  apfel: [0.2, 11, 0.3],
  banane: [0.2, 20, 1.1],
  zitrone: [0.3, 3, 0.7],
  limette: [0.3, 3, 0.7],
  orange: [0.2, 9, 1],
  erdbeer: [0.4, 5.5, 0.7],
  himbeer: [0.3, 5, 1.3],
  heidelbeer: [0.6, 7, 0.6],
  blaubeer: [0.6, 7, 0.6],
  beeren: [0.4, 6, 1],
  ananas: [0.1, 12, 0.5],
  mango: [0.4, 13, 0.8],
  essig: [0, 0.5, 0],
  wein: [0, 2.5, 0.1],
  bier: [0, 3, 0.5],
  sojasauce: [0, 5, 8],
  sojasoße: [0, 5, 8],
  ketchup: [0.2, 24, 1.2],
  senf: [4, 5, 6],
  saft: [0.1, 10, 0.4],
  zitronensaft: [0.1, 6.5, 0.4],
  limettensaft: [0.1, 6.5, 0.4],
};

/** Fett, Kohlenhydrate, Eiweiß je 100 g zu einem Suchwort (Etikett vor Richtwert). */
export function macrosOf(key: string): { fat: number; carbs: number; protein: number } | null {
  const l = LABELS[key];
  if (l) return { fat: l.fat, carbs: l.carbs, protein: l.protein };
  const m = MACROS[key];
  return m ? { fat: m[0], carbs: m[1], protein: m[2] } : null;
}

/** Eigene Kalorien je 100 g in Klammern hinter der Zutat, z. B. „Rama Cremefine 7 % (90 kcal)“. */
const OWN_KCAL = /\(\s*(?:ca\.?\s*)?(\d+(?:[.,]\d+)?)\s*kcal\s*\)/i;

export function ownKcal(name: string): number | null {
  const m = name.match(OWN_KCAL);
  return m ? Number(m[1].replace(',', '.')) : null;
}

export interface CalorieEstimate {
  kcal: number;
  /** Gramm fürs ganze Gericht (nur Zutaten mit bekannten Werten) */
  fat: number;
  carbs: number;
  protein: number;
  /** mit eigenen kcal in Klammern: zählen bei den Kalorien, aber nicht bei Fett, Kohlenhydraten, Eiweiß */
  kcalOnly: string[];
  /** Zutaten, die nicht in der Tabelle stehen (Gewicht wäre bekannt oder egal) */
  unknown: string[];
  /** Zutaten, deren Gewicht sich nicht bestimmen lässt */
  noWeight: string[];
}

/** Name ohne eigene Angaben in Klammern, für die Anzeige. */
const shortName = (name: string) => name.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim() || name;

export function estimateCalories(rows: { name: string; amount: string }[]): CalorieEstimate {
  let kcal = 0;
  let fat = 0;
  let carbs = 0;
  let protein = 0;
  const unknown: string[] = [];
  const noWeight: string[] = [];
  const kcalOnly: string[] = [];
  for (const r of rows) {
    const own = ownKcal(r.name);
    const food = foodOf(r.name);
    const per100 = own ?? food?.kcal ?? null;
    if (per100 === 0) continue; // Salz, Gewürze, Wasser
    const g = gramsOf(r.amount, r.name);
    if (per100 === null) unknown.push(shortName(r.name));
    else if (g === null) noWeight.push(shortName(r.name));
    else {
      kcal += (g * per100) / 100;
      // eigene kcal gehören zu einem anderen Produkt: dessen Fett usw. kennen wir nicht
      const m = own === null && food ? macrosOf(food.key) : null;
      if (m) {
        fat += (g * m.fat) / 100;
        carbs += (g * m.carbs) / 100;
        protein += (g * m.protein) / 100;
      } else kcalOnly.push(shortName(r.name));
    }
  }
  return { kcal, fat, carbs, protein, kcalOnly, unknown, noWeight };
}
