/* Nährwerttabelle per Foto lesen – Texterkennung läuft komplett im Browser (Tesseract, Daten lokal gehostet). */

const base = () => new URL('tesseract/', document.baseURI).href;

/** Foto vorbereiten: verkleinern, Graustufen, Kontrast strecken */
async function preprocess(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    // Tesseract liest am besten bei großer Schrift: auf ca. 2400 px skalieren (auch vergrößern)
    const target = 2400;
    const scale = Math.min(2.5, target / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h);
    const px = d.data;
    let lo = 255;
    let hi = 0;
    const g = new Uint8ClampedArray(w * h);
    for (let i = 0, j = 0; i < px.length; i += 4, j++) {
      const v = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      g[j] = v;
    }
    // Perzentile für robuste Kontraststreckung
    const hist = new Uint32Array(256);
    for (let j = 0; j < g.length; j++) hist[g[j]]++;
    let acc = 0;
    const n = g.length;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc > n * 0.02 && lo === 255) lo = v;
      if (acc > n * 0.98) {
        hi = v;
        break;
      }
    }
    const span = Math.max(1, hi - lo);
    for (let i = 0, j = 0; i < px.length; i += 4, j++) {
      const v = Math.max(0, Math.min(255, ((g[j] - lo) * 255) / span));
      px[i] = px[i + 1] = px[i + 2] = v;
    }
    ctx.putImageData(d, 0, 0);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Text aus Foto lesen. onProgress(0..1, text) */
export async function readLabel(file, onProgress = () => {}) {
  onProgress(0.02, 'Foto wird vorbereitet …');
  const canvas = await preprocess(file);
  onProgress(0.08, 'Texterkennung wird geladen …');
  const { createWorker } = await import('tesseract.js');
  const b = base();
  const worker = await createWorker('deu', 1, {
    workerPath: b + 'worker.min.js',
    corePath: b,
    langPath: b + 'lang',
    gzip: true,
    workerBlobURL: false,
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress(0.3 + m.progress * 0.35, 'Etikett wird gelesen …');
      else if (m.status && m.status.includes('load')) onProgress(0.1 + (m.progress || 0) * 0.2, 'Texterkennung wird geladen …');
    }
  });
  try {
    const { data } = await worker.recognize(canvas);
    let text = data.text || '';
    // Fehlen Hauptwerte, zweiter Durchgang mit anderer Seitenaufteilung (Spalten)
    if (parseNutrition(text).found.length < 4) {
      onProgress(0.65, 'Zweiter Durchgang …');
      await worker.setParameters({ tessedit_pageseg_mode: '4' });
      const r2 = await worker.recognize(canvas);
      text += '\n' + (r2.data.text || '');
    }
    try {
      window.__dfOcrText = text;
    } catch (e) {}
    return text;
  } finally {
    worker.terminate();
  }
}

/* ---------- Auswertung ---------- */

/**
 * Wert-Token normalisieren. Tesseract liest das „g“ hinter Zahlen oft als „9“:
 * „12 g“ → „129g“, „4,3 g“ → „4,39“, „0,45 g“ → „0,459“.
 * Gibt { v, strong } zurück; strong = Token hatte Einheit oder Komma (zuverlässiger).
 */
export function normToken(tok) {
  let t = tok.replace(/[^\d.,<gG9]/g, '').replace(/^</, '').replace(/[.,]+$/, '');
  if (!/\d/.test(t)) return null;
  // Tabellenlinien/Füllpunkte werden oft als führende „2“ gelesen: „2.219“ → „219“
  if (/^2[.,]\d{3}/.test(t)) t = t.slice(2);
  const r = coreToken(t);
  // „212g“ → „12g“ (nur ein Zeichen entfernen, nur wenn sonst unplausibel)
  if (r && r.v > 100 && /^2/.test(t)) {
    const r2 = coreToken(t.slice(1));
    if (r2 && r2.v <= 100) return r2;
  }
  return r;
}

function coreToken(t) {
  let strong = false;
  let m;
  if ((m = /^(\d+(?:[.,]\d+)?)9[gG]$/.exec(t))) return { v: num(m[1]), strong: true };
  if ((m = /^(\d+(?:[.,]\d+)?)[gG]$/.exec(t))) {
    t = m[1];
    strong = true;
  }
  if ((m = /^(\d+[.,]\d{1,2})9$/.exec(t)) && !strong) return { v: num(m[1]), strong: true };
  if (/[.,]/.test(t)) return { v: num(t), strong: true };
  if (/^0\d{2}$/.test(t)) return { v: num('0.' + t.slice(1)), strong }; // „045“ → 0,45
  if (/^\d+$/.test(t)) {
    let v = parseInt(t, 10);
    if (v > 100 && /9$/.test(t)) v = parseInt(t.slice(0, -1), 10);
    return { v, strong };
  }
  return null;
}
const num = (s) => parseFloat(String(s).replace(',', '.'));

function valuesIn(s) {
  return s
    .split(/\s+/)
    .map((raw) => {
      const t = normToken(raw);
      if (t) t.leader = !t.strong && /^[^\d]*(\d)\1*[^\d]*$/.test(raw) && raw.replace(/\D/g, '').length >= 1 && /^[.…:=_\-]*2+[.…:=_\-]*$/.test(raw);
      return t;
    })
    .filter((x) => x && !Number.isNaN(x.v) && x.v <= 100);
}

/** Sucht Nährwerte pro 100 g in erkanntem Etikett-Text. */
export function parseNutrition(rawText) {
  const text = rawText.replace(/\r/g, '');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const res = {};

  // Energie: „1520 kJ / 362 kcal“ – kcal direkt oder aus dem Paar kJ/kcal, sonst kJ umrechnen
  const pair = /(\d{2,4})\s*k\s*[jJ]\s*\/\s*(\d{1,3})/.exec(text);
  if (pair && Math.abs(+pair[1] / 4.184 - +pair[2]) / +pair[2] < 0.06) res.kcal = +pair[2];
  if (res.kcal === undefined) {
    const kcalM = /(\d{1,3}(?:[.,]\d)?)\s*k\s*c\s*a\s*[l1iI|]/i.exec(text);
    if (kcalM) res.kcal = num(kcalM[1]);
  }
  if (res.kcal === undefined) {
    const kjM = /(\d{2,4}(?:[.,]\d)?)\s*k\s*[jJ]/.exec(text);
    if (kjM) res.kcal = Math.round(num(kjM[1]) / 4.184);
  }
  if (res.kcal === undefined) {
    for (const l of lines) {
      if (/brennwert|energie/i.test(l)) {
        const m = /(\d{2,4})\s*\/\s*(\d{1,3})/.exec(l);
        if (m && +m[1] > +m[2] * 3.5) res.kcal = +m[2];
      }
    }
  }

  const rules = [
    ['fat', /\bfett\b|^fett/i, /ges[aä]tt|davon|fetts[aä]ur|einfach|mehrfach/i],
    ['satfat', /ges[aä]tt/i, /unges[aä]tt/i],
    ['carbs', /kohlen\s*hydrat|kohlenh/i, /davon/i],
    ['sugar', /zucker/i, null],
    ['protein', /ei\s*wei[sßb]*|elwei[sßb]*|eiwe[il]?[sßb]*|protein/i, null],
    ['fiber', /ballast\S*/i, null],
    ['salt', /\bsalz/i, null]
  ];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    for (const [key, re, not] of rules) {
      if (res[key] !== undefined) continue;
      if (!re.test(l) || (not && not.test(l))) continue;
      let vals = valuesIn(l.replace(re, ' '));
      // Wert steht manchmal in der nächsten Zeile (Tabellen werden spaltenweise gelesen)
      if (!vals.length && lines[i + 1] && !/[a-zäöü]{3}/i.test(lines[i + 1])) vals = valuesIn(lines[i + 1]);
      // erste Spalte = pro 100 g; Füllpunkte, die als „2“/„22“ gelesen wurden, überspringen
      const pick = vals.find((x) => !x.leader) || vals[0];
      if (pick) res[key] = pick.v;
    }
  }
  // Spaltenweise gelesene Tabellen (typisch für iPhone-Texterkennung):
  // erst alle Bezeichnungen untereinander, dann alle Werte untereinander → der Reihe nach zuordnen
  const SLOTS = [
    ['energy', /brennwert|energie/i, null],
    ['mono', /einfach|mehrfach|unges[aä]tt/i, null],
    ...rules.filter(([k]) => k !== 'fat'),
    ['fat', /\bfett\b|^fett/i, null],
    ['polyol', /mehrwertig|st[aä]rke/i, null]
  ];
  const isValueLine = (l) => /\d/.test(l) && !/[a-zäöüß]{3,}/i.test(l.replace(/kcal|kj/gi, ''));
  const labels = [];
  const values = [];
  for (const l of lines) {
    if (isValueLine(l)) {
      if (/k\s*j|kcal/i.test(l)) continue; // Energie wird oben separat erkannt
      values.push(l);
      continue;
    }
    if (valuesIn(l).length) continue; // Zeile mit Bezeichnung UND Wert wurde oben schon verarbeitet
    const slot = SLOTS.find(([, re, not]) => re.test(l) && !(not && not.test(l)));
    if (slot && slot[0] !== 'energy') labels.push(slot[0]);
  }
  if (labels.length >= 2 && values.length >= labels.length) {
    labels.forEach((key, i) => {
      if (res[key] !== undefined || ['mono', 'polyol'].includes(key)) return;
      const v = valuesIn(values[i])[0];
      if (v) res[key] = v.v;
    });
  }

  // Plausibilität
  if (res.sugar !== undefined && res.carbs !== undefined && res.sugar > res.carbs) delete res.sugar;
  if (res.kcal !== undefined && (res.kcal > 950 || res.kcal < 0)) delete res.kcal;
  const found = ['kcal', 'fat', 'carbs', 'protein'].filter((k) => res[k] !== undefined);
  let check = null;
  if (found.length === 4) {
    const calc = res.protein * 4 + res.carbs * 4 + res.fat * 9 + (res.fiber || 0) * 2;
    check = Math.abs(calc - res.kcal) / Math.max(res.kcal, 1);
  }
  return { ...res, found, plausible: check === null ? null : check < 0.2 };
}
