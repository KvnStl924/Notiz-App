/**
 * Lebensmittel-Tabelle: Kalorien (Richtwerte), Stück- und Dosengewicht, Dichte für die Umrechnung
 * zwischen Gramm, Milliliter und Löffeln. Genutzt von der Mengen-Anzeige (units.ts) und den Kalorien (calories.ts).
 */

/**
 * Lebensmittel: Suchwort, kcal je 100 g, Gewicht eines Stücks (g), Gewicht einer Dose (g, abgetropft).
 * Ein Suchwort passt, wenn ein Wort der Zutat damit anfängt oder (bis auf eine Mehrzahl-Endung) endet:
 * „Weizenmehl“ → „mehl“, „Kirschtomaten“ → „tomate“. „=“ vorne: nur das ganze Wort („=ei“, nicht „Salbei“).
 * Suchwörter mit Leerzeichen müssen als Ganzes vorkommen. Reihenfolge wichtig: erster Treffer gilt,
 * daher Genaueres zuerst („tomatenmark“ vor „tomate“, „süßkartoffel“ vor „kartoffel“).
 */
const FOODS: [string, number, number?, number?][] = [
  // Fertiges und Zusammengesetztes zuerst
  ['saure sahne', 118],
  ['saurer sahne', 118],
  ['hühner brühe', 5],
  ['hühnerbrühe', 5],
  ['rinder brühe', 4],
  ['rinderbrühe', 4],
  ['brühe', 2],
  ['fond', 10],
  ['schokolade', 540],
  ['kuvertüre', 540],
  ['chiliflocken', 0],
  ['zitronensaft', 25],
  ['limettensaft', 25],
  ['grüne bohnen', 30, 0, 220],
  ['kidney-bohnen', 108, 0, 130],
  ['crème fraîche', 290],
  ['creme fraiche', 290],
  ['fraîche', 290],
  ['fraiche', 290],
  ['erdnussbutter', 600],
  ['erdnussmus', 600],
  ['buttermilch', 40],
  ['butterschmalz', 900],
  ['butterkeks', 440],
  ['kokosmilch', 180, 0, 400],
  ['kondensmilch', 130],
  ['kochsahne', 162, 200],
  ['cremefine', 120],
  ['kochcreme', 120],
  ['tzatziki', 120],
  ['zaziki', 120],
  ['pesto', 450],
  ['hummus', 300],
  ['schlagsahne', 310],
  ['schmand', 240],
  ['frischkäse', 250],
  ['hüttenkäse', 100],
  ['mascarpone', 430],
  ['mozzarella', 250, 125],
  ['burrata', 260, 125],
  ['parmesan', 400],
  ['pecorino', 390],
  ['feta', 270, 200],
  ['halloumi', 320, 225],
  ['ricotta', 150],
  ['magerquark', 70],
  ['quark', 110],
  ['skyr', 63],
  ['joghurt', 65],
  ['gouda', 360],
  ['emmentaler', 380],
  ['cheddar', 400],
  ['käse', 350],
  ['eigelb', 320, 18],
  ['eiweiß', 50, 33],
  ['=eier', 155, 60],
  ['=ei', 155, 60],
  ['butter', 740],
  ['margarine', 720],
  ['schmalz', 900],
  ['milch', 64],
  ['sahne', 162, 200],
  ['mayonnaise', 680],
  ['mayo', 680],
  ['nutella', 540],
  ['nougat', 540],
  ['lotus', 580],

  // Öl vor Oliven („Olivenöl“)
  ['öl', 880],
  ['oliven', 140],

  // Getreide, Teig, Backzutaten
  ['paniermehl', 360],
  ['semmelbrösel', 360],
  ['mehl', 350],
  ['stärke', 350],
  ['grieß', 350],
  ['haferflocken', 370],
  ['reisnudeln', 360],
  ['preiselbeer', 190],
  ['reis', 350],
  ['nudeln', 355],
  ['spaghetti', 355],
  ['penne', 355],
  ['rigatoni', 355],
  ['spirelli', 355],
  ['fusilli', 355],
  ['tagliatelle', 355],
  ['makkaroni', 355],
  ['lasagne', 355],
  ['pasta', 355],
  ['gnocchi', 150],
  ['couscous', 360],
  ['bulgur', 350],
  ['quinoa', 370],
  ['blätterteig', 400],
  ['pizzateig', 260],
  ['teig', 300],
  ['toast', 260, 25],
  ['brötchen', 270, 60],
  ['brot', 250],
  ['tortilla', 300, 60],
  ['wrap', 300, 60],
  ['hefe', 100],
  ['backpulver', 100],
  ['puderzucker', 400],
  ['vanillezucker', 400, 8],
  ['zucker', 400],
  ['honig', 305],
  ['sirup', 260],
  ['marmelade', 250],
  ['konfitüre', 250],
  ['kakao', 360],
  ['keks', 480],

  // Nüsse und Samen
  ['mandel', 600],
  ['haselnuss', 640],
  ['walnuss', 690],
  ['erdnuss', 590],
  ['cashew', 580],
  ['pinienkern', 680],
  ['sesam', 570],
  ['kokosraspel', 650],
  ['nüsse', 620],
  ['rosinen', 300],

  // Fleisch, Fisch, Tofu
  ['hackfleisch', 250],
  ['rinderhack', 220],
  ['=hack', 250], // nicht „gehackt“
  ['hähnchen', 130, 180],
  ['hühnchen', 130, 180],
  ['huhn', 130],
  ['pute', 110, 180],
  ['rind', 180],
  ['steak', 180, 200],
  ['schwein', 200],
  ['speck', 500],
  ['bacon', 500],
  ['guanciale', 650],
  ['pancetta', 450],
  ['schinken', 180],
  ['salami', 400],
  ['chorizo', 450],
  ['würstchen', 280, 50],
  ['wurst', 280],
  ['lachs', 200, 125],
  ['thunfisch', 115, 0, 140],
  ['garnelen', 90],
  ['kabeljau', 80],
  ['fisch', 100],
  ['tofu', 120],

  // Gemüse (Gewürzpulver vor Paprika)
  ['pulver', 300],
  ['süßkartoffel', 86, 250],
  ['kartoffel', 75, 150],
  ['frühlingszwiebel', 30, 15],
  ['lauchzwiebel', 30, 15],
  ['zwiebel', 40, 100],
  ['knoblauch', 140, 5],
  ['tomatenmark', 95, 0, 70],
  ['passierte', 30],
  ['passata', 30],
  ['tomate', 20, 100, 400],
  ['paprika', 30, 160],
  ['karotte', 40, 80],
  ['möhre', 40, 80],
  ['zucchini', 20, 250],
  ['aubergine', 25, 300],
  ['brokkoli', 35, 400],
  ['blumenkohl', 25, 600],
  ['spinat', 23],
  ['eisberg', 15, 500],
  ['salat', 15],
  ['gurke', 15, 400],
  ['champignon', 22, 20],
  ['pilze', 22],
  ['mais', 83, 0, 140],
  ['kichererbsen', 120, 0, 240],
  ['erbsen', 80, 0, 280],
  ['kidney', 108, 0, 130],
  ['bohnen', 100, 0, 250],
  ['linsen', 300, 0, 260],
  ['lauch', 30, 200],
  ['porree', 30, 200],
  ['sellerie', 20, 60],
  ['kürbis', 30],
  ['avocado', 160, 150],
  ['ingwer', 80],
  ['chili', 40, 10],
  ['rotkohl', 30],
  ['kohl', 30],
  ['sauerkraut', 20],

  // Obst
  ['apfel', 52, 150],
  ['banane', 90, 120],
  ['zitrone', 30, 100],
  ['limette', 30, 60],
  ['orange', 47, 180],
  ['erdbeer', 32],
  ['himbeer', 40],
  ['heidelbeer', 57],
  ['blaubeer', 57],
  ['beeren', 45],
  ['ananas', 50],
  ['mango', 60, 300],

  // Flüssiges und Soßen (Essig vor Wein: „Weinessig“)
  ['essig', 20],
  ['wein', 80],
  ['bier', 43],
  ['sojasauce', 60],
  ['sojasoße', 60],
  ['ketchup', 110],
  ['senf', 90],
  ['saft', 45],
  ['wasser', 0],

  // Gewürze und Kräuter: kaum Kalorien
  ['salz', 0],
  ['pfeffer', 0],
  ['oregano', 0],
  ['basilikum', 0],
  ['petersilie', 0],
  ['thymian', 0],
  ['rosmarin', 0],
  ['schnittlauch', 0],
  ['dill', 0],
  ['koriander', 0],
  ['zimt', 0],
  ['kümmel', 0],
  ['muskat', 0],
  ['lorbeer', 0],
  ['gewürz', 0],
  ['kräuter', 0],
];

/**
 * Dichte in g/ml je Suchwort aus FOODS, für gestrichene Löffel (1 TL = 5 ml, 1 EL = 15 ml).
 * Werte aus üblichen Küchen-Umrechnungstabellen, z. B. 1 EL Mehl ≈ 8 g, 1 TL Salz ≈ 6 g, 1 TL Backpulver ≈ 4 g.
 * Nur für Lebensmittel, die man mit Löffeln oder Messbecher abmisst; Fleisch, Gemüse, Nudeln usw. bleiben ohne.
 */
export const DENSITY: Record<string, number> = {
  // Flüssiges
  milch: 1.03,
  buttermilch: 1.03,
  kondensmilch: 1.07,
  kokosmilch: 1.0,
  sahne: 1.0,
  schlagsahne: 1.0,
  kochsahne: 1.0,
  cremefine: 1.0,
  kochcreme: 1.0,
  wasser: 1.0,
  brühe: 1.0,
  hühnerbrühe: 1.0,
  'hühner brühe': 1.0,
  rinderbrühe: 1.0,
  'rinder brühe': 1.0,
  fond: 1.0,
  öl: 0.92,
  essig: 1.01,
  wein: 0.99,
  bier: 1.01,
  saft: 1.04,
  zitronensaft: 1.03,
  limettensaft: 1.03,
  sojasauce: 1.15,
  sojasoße: 1.15,
  passierte: 1.03,
  passata: 1.03,
  sirup: 1.33,
  // Streich- und Löffelbares
  butter: 0.91,
  margarine: 0.91,
  butterschmalz: 0.9,
  schmalz: 0.9,
  erdnussbutter: 1.1,
  erdnussmus: 1.1,
  nutella: 1.3,
  nougat: 1.3,
  lotus: 1.1,
  honig: 1.42,
  marmelade: 1.3,
  konfitüre: 1.3,
  mayonnaise: 0.95,
  mayo: 0.95,
  ketchup: 1.15,
  senf: 1.05,
  tomatenmark: 1.1,
  pesto: 1.0,
  hummus: 1.0,
  frischkäse: 1.0,
  schmand: 1.0,
  'saure sahne': 1.0,
  'saurer sahne': 1.0,
  'crème fraîche': 1.0,
  'creme fraiche': 1.0,
  fraîche: 1.0,
  fraiche: 1.0,
  mascarpone: 1.0,
  ricotta: 1.0,
  quark: 1.05,
  magerquark: 1.05,
  joghurt: 1.03,
  skyr: 1.05,
  hüttenkäse: 0.95,
  tzatziki: 1.05,
  zaziki: 1.05,
  parmesan: 0.4,
  pecorino: 0.4,
  // Mehl, Zucker, Backzutaten
  mehl: 0.55,
  stärke: 0.6,
  grieß: 0.75,
  haferflocken: 0.4,
  paniermehl: 0.5,
  semmelbrösel: 0.5,
  zucker: 0.85,
  vanillezucker: 0.85,
  puderzucker: 0.55,
  backpulver: 0.75,
  hefe: 0.7,
  kakao: 0.5,
  salz: 1.2,
  // Nüsse, Samen (gemahlen bzw. gehackt)
  mandel: 0.45,
  haselnuss: 0.45,
  walnuss: 0.5,
  erdnuss: 0.6,
  cashew: 0.55,
  nüsse: 0.45,
  pinienkern: 0.6,
  sesam: 0.6,
  kokosraspel: 0.35,
  rosinen: 0.6,
  // Gewürze und getrocknete Kräuter (1 TL ≈ 1–2,5 g)
  pulver: 0.45,
  pfeffer: 0.5,
  zimt: 0.5,
  kümmel: 0.45,
  muskat: 0.5,
  gewürz: 0.5,
  chiliflocken: 0.35,
  oregano: 0.2,
  thymian: 0.25,
  kräuter: 0.2,
};

/** Flüssigkeiten: werden zusätzlich in ml angezeigt. */
export const LIQUID = new Set([
  'milch', 'buttermilch', 'kondensmilch', 'kokosmilch', 'sahne', 'schlagsahne', 'kochsahne', 'cremefine', 'kochcreme',
  'wasser', 'brühe', 'hühnerbrühe', 'hühner brühe', 'rinderbrühe', 'rinder brühe', 'fond', 'öl', 'essig', 'wein', 'bier',
  'saft', 'zitronensaft', 'limettensaft', 'sojasauce', 'sojasoße', 'passierte', 'passata', 'sirup',
]);

/** Text in Klammern gehört nicht zum Namen („Butter (Keksboden)“ ist Butter). */
export const cleanName = (name: string) =>
  name
    .replace(/\([^)]*\)/g, ' ')
    .toLowerCase()
    .trim();

export interface Food {
  key: string;
  /** kcal je 100 g */
  kcal: number;
  /** Gewicht eines Stücks bzw. einer Dose in g, 0 = unbekannt */
  piece: number;
  can: number;
  /** g/ml, null = wird nicht mit Löffeln abgemessen */
  density: number | null;
  liquid: boolean;
}

function wordMatches(w: string, key: string): boolean {
  if (key.startsWith('=')) return w === key.slice(1);
  if (w.startsWith(key)) return true;
  const i = w.lastIndexOf(key);
  return i > 0 && w.length - i - key.length <= 2; // „Tomaten“, „Zwiebeln“
}

export function foodOf(name: string): Food | null {
  const n = cleanName(name);
  const found = (hit: (typeof FOODS)[number] | undefined): Food | null =>
    hit
      ? {
          key: hit[0],
          kcal: hit[1],
          piece: hit[2] || 0,
          can: hit[3] || 0,
          density: DENSITY[hit[0]] ?? null,
          liquid: LIQUID.has(hit[0]),
        }
      : null;
  const phrase = FOODS.find(([key]) => /[ -]/.test(key) && n.includes(key));
  if (phrase) return found(phrase);
  // Hauptwort steht meist hinten („Gehackte Tomaten“, „Rote Linsen“): von hinten suchen
  const words = n.split(/[^a-zäöüß]+/).filter(Boolean).reverse();
  for (const w of words) {
    const hit = FOODS.find(([key]) => !/[ -]/.test(key) && wordMatches(w, key));
    if (hit) return found(hit);
  }
  return null;
}

/** Alle Suchwörter, für die Tests. */
export const FOOD_KEYS = (): { key: string; kcal: number }[] => FOODS.map(([key, kcal]) => ({ key, kcal }));

/**
 * Reihenfolge im Supermarkt (typischer REWE-Rundgang): vom Eingang mit Obst und Gemüse über Brot, Kühltheke und
 * Molkerei zu den Regalen mit Nudeln, Konserven, Gewürzen und Backzutaten, Tiefkühl zum Schluss vor der Kasse.
 * Die Märkte sind unterschiedlich aufgebaut; das ist die übliche Reihenfolge.
 */
export const AISLES = [
  'Obst & Gemüse',
  'Brot & Backwaren',
  'Fleisch & Fisch',
  'Käse, Milch & Kühlregal',
  'Nudeln, Reis & Konserven',
  'Öl, Saucen & Gewürze',
  'Backen & Frühstück',
  'Süßes & Snacks',
  'Getränke',
  'Tiefkühl',
  'Sonstiges',
] as const;

const AISLE_KEYS: string[][] = [
  // Obst & Gemüse (auch frische Kräuter)
  ['süßkartoffel', 'kartoffel', 'frühlingszwiebel', 'lauchzwiebel', 'zwiebel', 'knoblauch', 'tomate', 'paprika', 'karotte',
    'möhre', 'zucchini', 'aubergine', 'brokkoli', 'blumenkohl', 'spinat', 'eisberg', 'salat', 'gurke', 'champignon', 'pilze',
    'lauch', 'porree', 'sellerie', 'kürbis', 'avocado', 'ingwer', 'chili', 'rotkohl', 'kohl', 'apfel', 'banane', 'zitrone',
    'limette', 'orange', 'erdbeer', 'himbeer', 'heidelbeer', 'blaubeer', 'beeren', 'ananas', 'mango', 'petersilie',
    'basilikum', 'schnittlauch', 'dill', 'koriander', 'thymian', 'rosmarin'],
  // Brot & Backwaren
  ['toast', 'brötchen', 'brot', 'tortilla', 'wrap'],
  // Fleisch & Fisch
  ['hackfleisch', 'rinderhack', '=hack', 'hähnchen', 'hühnchen', 'huhn', 'pute', 'rind', 'steak', 'schwein', 'speck', 'bacon',
    'guanciale', 'pancetta', 'schinken', 'salami', 'chorizo', 'würstchen', 'wurst', 'lachs', 'garnelen', 'kabeljau', 'fisch'],
  // Käse, Milch & Kühlregal
  ['saure sahne', 'saurer sahne', 'crème fraîche', 'creme fraiche', 'fraîche', 'fraiche', 'buttermilch', 'butterschmalz',
    'kochsahne', 'cremefine', 'kochcreme', 'schlagsahne', 'schmand', 'frischkäse', 'hüttenkäse', 'mascarpone', 'mozzarella',
    'burrata', 'parmesan', 'pecorino', 'feta', 'halloumi', 'ricotta', 'magerquark', 'quark', 'skyr', 'joghurt', 'gouda',
    'emmentaler', 'cheddar', 'käse', 'eigelb', 'eiweiß', '=eier', '=ei', 'butter', 'margarine', 'schmalz', 'milch', 'sahne', 'tzatziki',
    'zaziki', 'hummus', 'tofu', 'gnocchi', 'blätterteig', 'pizzateig', 'teig', 'hefe'],
  // Nudeln, Reis & Konserven
  ['reisnudeln', 'reis', 'nudeln', 'spaghetti', 'penne', 'rigatoni', 'spirelli', 'fusilli', 'tagliatelle', 'makkaroni', 'lasagne', 'pasta', 'couscous',
    'bulgur', 'quinoa', 'grüne bohnen', 'kidney-bohnen', 'kidney', 'bohnen', 'kichererbsen', 'erbsen', 'linsen', 'mais',
    'tomatenmark', 'passierte', 'passata', 'kokosmilch', 'kondensmilch', 'thunfisch', 'oliven', 'sauerkraut'],
  // Öl, Saucen & Gewürze
  ['öl', 'essig', 'senf', 'ketchup', 'mayonnaise', 'mayo', 'sojasauce', 'sojasoße', 'pesto', 'hühner brühe', 'hühnerbrühe',
    'rinder brühe', 'rinderbrühe', 'brühe', 'fond', 'salz', 'pfeffer', 'pulver', 'zimt', 'kümmel', 'muskat', 'lorbeer',
    'gewürz', 'chiliflocken', 'oregano', 'kräuter', 'zitronensaft', 'limettensaft'],
  // Backen & Frühstück
  ['mehl', 'stärke', 'grieß', 'haferflocken', 'paniermehl', 'semmelbrösel', 'puderzucker', 'vanillezucker', 'zucker',
    'backpulver', 'kakao', 'schokolade', 'kuvertüre', 'honig', 'sirup', 'marmelade', 'konfitüre', 'nutella', 'nougat',
    'erdnussbutter', 'erdnussmus', 'mandel', 'haselnuss', 'walnuss', 'erdnuss', 'cashew', 'pinienkern', 'sesam',
    'kokosraspel', 'nüsse', 'rosinen', 'preiselbeer'],
  // Süßes & Snacks
  ['butterkeks', 'keks', 'lotus'],
  // Getränke
  ['wein', 'bier', 'saft', 'wasser'],
];
const AISLE_OF = new Map(AISLE_KEYS.flatMap((keys, i) => keys.map((k) => [k, i] as [string, number])));
const FROZEN = AISLES.indexOf('Tiefkühl');
const CANS = AISLES.indexOf('Nudeln, Reis & Konserven');

/** Bereich im Supermarkt (Index in AISLES) für eine Zutat; die Menge hilft bei Dosen („1 Dose Tomaten“). */
export function aisleOf(name: string, amount = ''): number {
  const n = cleanName(name);
  if (/\b(tk|tiefkühl|tiefgekühlt|gefroren)/.test(n)) return FROZEN;
  const food = foodOf(name);
  if (!food) return AISLES.length - 1;
  const i = AISLE_OF.get(food.key) ?? AISLES.length - 1;
  // Obst/Gemüse aus der Dose oder gehackt/stückig/passiert steht bei den Konserven
  if (i === 0 && (/\bdose/i.test(amount) || /gehackt|stückig|passiert|geschält|eingelegt/.test(n))) return CANS;
  return i;
}

/** Stabil nach Supermarkt-Reihenfolge sortieren (gleicher Bereich: Reihenfolge bleibt). */
export function sortByAisle<T>(items: T[], name: (t: T) => string, amount: (t: T) => string = () => ''): T[] {
  return items
    .map((t, i) => ({ t, i, a: aisleOf(name(t), amount(t)) }))
    .sort((x, y) => x.a - y.a || x.i - y.i)
    .map((x) => x.t);
}

/** Produkte, die Kevin kauft (Name genau wie auf der Packung), für die Einkaufsliste. Schlüssel = Suchwort aus FOODS. */
export const PRODUCTS: Record<string, string> = {
  kidney: 'ja! Kidney-Bohnen rot, Dose 200 g',
  'kidney-bohnen': 'ja! Kidney-Bohnen rot, Dose 200 g',
  mais: 'ja! Sonnenmais supersweet, Dose 150 g',
  tomatenmark: 'ja! Tomatenmark 2-fach konzentriert, Dose 70 g',
  sahne: 'REWE Beste Wahl Haltbare Sahne 15 % Fett, 200 g',
  kochsahne: 'REWE Beste Wahl Haltbare Sahne 15 % Fett, 200 g',
};

/** Produkt zu einer Zutat, null wenn keins hinterlegt ist. */
export function productOf(name: string): string | null {
  const key = foodOf(name)?.key;
  return key ? (PRODUCTS[key] ?? null) : null;
}
