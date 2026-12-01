/* Gesundheitsbewertung: Nutri-Score & NOVA (von Open Food Facts) plus eigene Nährstoff-Ampel */

export const NUTRI_COLORS = { a: '#038141', b: '#85bb2f', c: '#fecb02', d: '#ee8100', e: '#e63e11' };
export const NOVA_INFO = {
  1: { label: 'unverarbeitet', color: '#038141' },
  2: { label: 'Zutat (z. B. Öl, Butter)', color: '#85bb2f' },
  3: { label: 'verarbeitet', color: '#ee8100' },
  4: { label: 'hochverarbeitet', color: '#e63e11' }
};

/* Ampel-Grenzwerte pro 100 g (britisches Ampelsystem, feste Lebensmittel) */
const LEVELS = {
  fat: { name: 'Fett', low: 3, high: 17.5 },
  satfat: { name: 'Gesättigte Fette', low: 1.5, high: 5 },
  sugar: { name: 'Zucker', low: 5, high: 22.5 },
  salt: { name: 'Salz', low: 0.3, high: 1.5 }
};
const OFF_LEVEL_KEYS = { fat: 'fat', satfat: 'saturated-fat', sugar: 'sugars', salt: 'salt' };

/** [{key,name,level:'low'|'moderate'|'high',value}] */
export function nutrientLevels(food) {
  const out = [];
  for (const [key, def] of Object.entries(LEVELS)) {
    let level = food.levels && food.levels[OFF_LEVEL_KEYS[key]];
    const value = food[key];
    if (!level && typeof value === 'number' && !Number.isNaN(value)) level = value <= def.low ? 'low' : value > def.high ? 'high' : 'moderate';
    if (level) out.push({ key, name: def.name, level, value });
  }
  return out;
}

export const LEVEL_TEXT = { low: 'wenig', moderate: 'mittel', high: 'viel' };
export const LEVEL_COLOR = { low: '#038141', moderate: '#d28e05', high: '#e63e11' };

/** Grobe Einordnung des Verarbeitungsgrads für Basis-Lebensmittel */
export const BASIC_NOVA = {
  Haferflocken: 1, Banane: 1, Apfel: 1, 'Ei (Hühnerei)': 1, 'Hähnchenbrust (roh)': 1, 'Reis (gekocht)': 1, 'Reis (roh)': 1,
  'Nudeln (roh)': 1, 'Nudeln (gekocht)': 1, 'Kartoffeln (gekocht)': 1, Vollkornbrot: 3, Toastbrot: 4, 'Brötchen (Weizen)': 3,
  Magerquark: 1, 'Skyr natur': 1, 'Joghurt 3,5 %': 1, 'Milch 1,5 %': 1, Gouda: 3, 'Lachs (roh)': 1, 'Thunfisch (eigener Saft)': 3,
  Rinderhackfleisch: 1, 'Linsen (gekocht)': 1, Brokkoli: 1, Tomate: 1, Gurke: 1, Paprika: 1, Avocado: 1, Olivenöl: 2, Butter: 2,
  Erdnussbutter: 3, Mandeln: 1, 'Whey-Proteinpulver': 4
};

export function novaOf(food) {
  if (!food) return null;
  if (food.nova) return food.nova;
  if (food.source === 'basic' && BASIC_NOVA[food.name]) return BASIC_NOVA[food.name];
  return null;
}

/** Tagesauswertung: Kalorienanteile nach NOVA und Nutri-Score */
export function dayQuality(entries, foodsById) {
  let total = 0;
  let nova4 = 0;
  let novaKnown = 0;
  let good = 0; // A/B
  let bad = 0; // D/E
  let nsKnown = 0;
  for (const e of entries || []) {
    const kcal = e.kcal || 0;
    if (kcal <= 0) continue;
    total += kcal;
    const f = e.foodId ? foodsById[e.foodId] : null;
    const nova = e.nova ?? novaOf(f);
    const ns = e.nutriscore ?? f?.nutriscore;
    if (nova) {
      novaKnown += kcal;
      if (nova === 4) nova4 += kcal;
    }
    if (ns) {
      nsKnown += kcal;
      if (ns === 'a' || ns === 'b') good += kcal;
      if (ns === 'd' || ns === 'e') bad += kcal;
    }
  }
  if (!total) return null;
  return {
    total,
    nova4: nova4 / total,
    novaCoverage: novaKnown / total,
    good: good / total,
    bad: bad / total,
    nsCoverage: nsKnown / total
  };
}
