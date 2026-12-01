/* Open Food Facts – freie Lebensmitteldatenbank (Daten unter ODbL) */
const FIELDS = 'code,product_name,product_name_de,generic_name_de,brands,nutriments,serving_quantity,serving_size,image_front_small_url,quantity,nutriscore_grade,nova_group,additives_tags,nutrient_levels,allergens_tags';

const num = (v) => {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v;
  return typeof n === 'number' && isFinite(n) ? n : null;
};

export function mapProduct(p) {
  if (!p) return null;
  const n = p.nutriments || {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === null && num(n['energy_100g']) !== null) kcal = num(n['energy_100g']) / 4.184;
  if (kcal === null && num(n['energy-kj_100g']) !== null) kcal = num(n['energy-kj_100g']) / 4.184;
  const name = (p.product_name_de || p.product_name || p.generic_name_de || '').trim();
  const serving = num(p.serving_quantity);
  const units = [];
  if (serving && serving > 0 && serving < 2000) units.push({ label: `Portion${p.serving_size ? ' (' + p.serving_size + ')' : ''}`, g: Math.round(serving * 10) / 10 });
  const pkg = p.quantity && /^\s*(\d+[.,]?\d*)\s*(g|ml)\s*$/i.exec(p.quantity);
  if (pkg) {
    const g = num(pkg[1]);
    if (g && g < 3000 && (!serving || Math.abs(g - serving) > 1)) units.push({ label: `Packung (${p.quantity.trim()})`, g });
  }
  return {
    id: 'off-' + p.code,
    barcode: p.code,
    name: name || 'Unbenanntes Produkt',
    brand: String(p.brands || '').split(',')[0].trim(),
    kcal: kcal === null ? null : Math.round(kcal),
    protein: num(n.proteins_100g),
    carbs: num(n.carbohydrates_100g),
    fat: num(n.fat_100g),
    sugar: num(n.sugars_100g),
    satfat: num(n['saturated-fat_100g']),
    fiber: num(n.fiber_100g),
    salt: num(n.salt_100g),
    image: p.image_front_small_url || null,
    units,
    source: 'off',
    incomplete: kcal === null,
    nutriscore: /^[a-e]$/.test(String(p.nutriscore_grade || '')) ? p.nutriscore_grade : null,
    nova: [1, 2, 3, 4].includes(Number(p.nova_group)) ? Number(p.nova_group) : null,
    additives: (p.additives_tags || []).map((t) => String(t).replace(/^en:/, '').toUpperCase()),
    allergens: (p.allergens_tags || []).map((t) => String(t).replace(/^[a-z]{2}:/, '')),
    levels: p.nutrient_levels && typeof p.nutrient_levels === 'object' ? p.nutrient_levels : null,
    scoresFetched: true
  };
}

async function getJson(url, ms = 9000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

/** Produkt per Barcode. Gibt null zurück, wenn nicht gefunden. */
export async function fetchBarcode(code) {
  let j;
  try {
    j = await getJson(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
  } catch (e) {
    if (String(e.message).includes('HTTP 404')) return null;
    throw e;
  }
  if (!j || j.status !== 1 || !j.product) return null;
  return mapProduct({ ...j.product, code: j.product.code || code });
}

/** Textsuche über search.openfoodfacts.org (die alte cgi-Suche erlaubt keine Browser-Abfragen mehr). */
export async function searchProducts(q) {
  const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=30&langs=de&fields=${FIELDS}`;
  const j = await getJson(url, 12000);
  if (j.errors && j.errors.length) throw new Error('Suche fehlgeschlagen');
  return (j.hits || [])
    .map((h) => mapProduct({ ...h, brands: Array.isArray(h.brands) ? h.brands.join(', ') : h.brands }))
    // Suche liefert nicht alle Bewertungsfelder → beim Öffnen einmal vollständig per Barcode nachladen
    .map((p) => p && { ...p, scoresFetched: false })
    .filter((p) => p && p.kcal !== null && p.name !== 'Unbenanntes Produkt');
}
