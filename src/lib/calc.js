import { addDays, dayDiff, parseDate, today, toDateStr, weekStart } from './util.js';

/* ================= Ernährung ================= */
export const ACTIVITY = [
  { v: 1.2, label: 'Kaum aktiv', sub: 'Bürojob, wenig Bewegung' },
  { v: 1.375, label: 'Leicht aktiv', sub: '1–3× Sport pro Woche' },
  { v: 1.55, label: 'Aktiv', sub: '3–5× Sport pro Woche' },
  { v: 1.725, label: 'Sehr aktiv', sub: '6–7× Sport oder körperlicher Job' }
];
export const RATES = [
  { v: 0.25, label: '0,25 kg / Woche', sub: 'Sanft' },
  { v: 0.5, label: '0,5 kg / Woche', sub: 'Empfohlen' },
  { v: 0.75, label: '0,75 kg / Woche', sub: 'Ehrgeizig' }
];

export function ageFrom(birthYear) {
  return new Date().getFullYear() - birthYear;
}

/** Grundumsatz nach Mifflin-St Jeor */
export function bmr({ sex, weight, height, birthYear }) {
  const age = ageFrom(birthYear);
  return 10 * weight + 6.25 * height - 5 * age + (sex === 'f' ? -161 : 5);
}

/** Berechnet Kalorien- und Makroziele aus dem Profil. */
export function computeTargets(p, currentWeight) {
  const w = currentWeight || p.weight;
  const base = bmr({ ...p, weight: w });
  const tdee = base * p.activity;
  let kcal = tdee;
  let mode = 'halten';
  if (p.goalWeight && p.goalWeight < w - 0.3) {
    mode = 'abnehmen';
    kcal = tdee - ((p.rate || 0.5) * 7700) / 7;
  } else if (p.goalWeight && p.goalWeight > w + 0.3) {
    mode = 'zunehmen';
    kcal = tdee + 250;
  }
  const floor = Math.max(base, p.sex === 'f' ? 1200 : 1500);
  const floored = kcal < floor;
  kcal = Math.max(kcal, floor);
  kcal = Math.round(kcal / 10) * 10;
  const refW = mode === 'abnehmen' && p.goalWeight ? Math.max(p.goalWeight, w * 0.85) : w;
  const protein = Math.round(2.0 * refW);
  const fat = Math.round(Math.max(0.8 * w, (0.25 * kcal) / 9));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat, bmr: Math.round(base), tdee: Math.round(tdee), mode, floored };
}

/** Ziele: berechnet oder manuell überschrieben */
export function effectiveTargets(profile, currentWeight) {
  if (!profile) return null;
  const auto = computeTargets(profile, currentWeight);
  if (profile.targetsOverride) return { ...auto, ...profile.targetsOverride, manual: true };
  return auto;
}

export function sumNutrients(entries) {
  const s = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const e of entries || []) {
    s.kcal += e.kcal || 0;
    s.protein += e.protein || 0;
    s.carbs += e.carbs || 0;
    s.fat += e.fat || 0;
  }
  return s;
}

export function nutrientsFor(food, grams) {
  const f = grams / 100;
  return {
    kcal: (food.kcal || 0) * f,
    protein: (food.protein || 0) * f,
    carbs: (food.carbs || 0) * f,
    fat: (food.fat || 0) * f
  };
}

/* ================= Gewicht ================= */
/** Exponentiell geglätteter Trend (Tageswerte, Lücken interpoliert). */
export function weightTrend(checkins) {
  const pts = (checkins || [])
    .filter((c) => c.weight)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!pts.length) return [];
  const out = [];
  let trend = pts[0].weight;
  const alpha = 0.15;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (i > 0) {
      const prev = pts[i - 1];
      const gap = dayDiff(prev.date, p.date);
      // Lückentage mit linearer Interpolation einrechnen
      for (let g = 1; g < gap; g++) {
        const w = prev.weight + ((p.weight - prev.weight) * g) / gap;
        trend = trend + alpha * (w - trend);
      }
      trend = trend + alpha * (p.weight - trend);
    }
    out.push({ date: p.date, weight: p.weight, trend });
  }
  return out;
}

/** Prognose: Tage bis Zielgewicht anhand der Trendsteigung der letzten 21 Tage. */
export function forecast(trendPts, goal) {
  if (!trendPts || trendPts.length < 5 || !goal) return null;
  const last = trendPts[trendPts.length - 1];
  const from = addDays(last.date, -21);
  const pts = trendPts.filter((p) => p.date >= from);
  if (pts.length < 4) return null;
  const xs = pts.map((p) => dayDiff(pts[0].date, p.date));
  const ys = pts.map((p) => p.trend);
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  if (!den) return null;
  const slope = num / den; // kg pro Tag
  const diff = goal - last.trend;
  const perWeek = slope * 7;
  if (Math.abs(diff) < 0.2) return { reached: true, perWeek };
  if (Math.sign(slope) !== Math.sign(diff) || Math.abs(slope) < 0.005) return { perWeek, date: null };
  const days = Math.round(diff / slope);
  if (days > 730) return { perWeek, date: null };
  return { perWeek, days, date: addDays(today(), days) };
}

/* ================= Kraft ================= */
export const KINDS = {
  weight: { label: 'Mit Gewicht', short: 'kg × Wdh.' },
  bodyweight: { label: 'Eigengewicht', short: 'Wdh.' },
  time: { label: 'Auf Zeit', short: 'Sekunden' }
};
export const GROUPS = ['Brust', 'Rücken', 'Beine', 'Schultern', 'Arme', 'Bauch/Core', 'Ganzkörper', 'Sonstiges'];

export const e1rm = (w, r) => {
  if (!w || !r) return 0;
  if (r === 1) return w;
  return w * (1 + Math.min(r, 15) / 30);
};

/** Bester Satz-Wert je Session für eine Übung. */
export function sessionMetric(ex, sets) {
  const done = (sets || []).filter((s) => s.done);
  if (!done.length) return null;
  if (ex.kind === 'weight') {
    let best = 0;
    let maxW = 0;
    let vol = 0;
    for (const s of done) {
      best = Math.max(best, e1rm(s.w || 0, s.r || 0));
      maxW = Math.max(maxW, s.w || 0);
      vol += (s.w || 0) * (s.r || 0);
    }
    return { value: best, maxW, vol, label: 'gesch. Max (kg)' };
  }
  if (ex.kind === 'bodyweight') {
    let maxR = 0;
    let tot = 0;
    for (const s of done) {
      maxR = Math.max(maxR, s.r || 0);
      tot += s.r || 0;
    }
    return { value: maxR, total: tot, label: 'max. Wdh.' };
  }
  let maxT = 0;
  for (const s of done) maxT = Math.max(maxT, s.t || 0);
  return { value: maxT, label: 'max. Sekunden' };
}

/** Verlauf (pro Session) + Rekorde für eine Übung. */
export function exerciseHistory(ex, sessions) {
  const hist = [];
  for (const s of (sessions || []).filter((x) => x.end).sort((a, b) => a.start - b.start)) {
    for (const en of s.entries || []) {
      if (en.exerciseId !== ex.id) continue;
      const m = sessionMetric(ex, en.sets);
      if (m) hist.push({ date: s.date, sessionId: s.id, ...m, sets: en.sets.filter((x) => x.done) });
    }
  }
  return hist;
}

export function lastSetsFor(exerciseId, sessions, excludeId) {
  const sorted = (sessions || [])
    .filter((s) => s.end && s.id !== excludeId)
    .sort((a, b) => b.start - a.start);
  for (const s of sorted) {
    const en = (s.entries || []).find((e) => e.exerciseId === exerciseId);
    if (en && en.sets.some((x) => x.done)) return { date: s.date, start: s.start, sets: en.sets.filter((x) => x.done) };
  }
  return null;
}

export function describeSets(kind, sets) {
  if (!sets || !sets.length) return '';
  if (kind === 'weight') {
    const same = sets.every((s) => s.w === sets[0].w && s.r === sets[0].r);
    if (same) return `${sets.length}× ${sets[0].r} à ${fmtW(sets[0].w)} kg`;
    return sets.map((s) => `${fmtW(s.w)}×${s.r}`).join(', ');
  }
  if (kind === 'bodyweight') return sets.map((s) => s.r).join(' / ') + ' Wdh.';
  return sets.map((s) => `${s.t}s`).join(' / ');
}
const fmtW = (w) => String(w ?? 0).replace('.', ',');

/* ================= Laufen ================= */
export const pacePerKm = (run) => (run && run.km > 0 ? run.secs / run.km : null);
/** Riegel-Formel: Zeit für Distanz d2 aus Lauf (d1, t1) */
export const riegel = (t1, d1, d2) => t1 * Math.pow(d2 / d1, 1.06);

export function haversine(a, b) {
  const R = 6371;
  const toR = (x) => (x * Math.PI) / 180;
  const dLat = toR(b[0] - a[0]);
  const dLon = toR(b[1] - a[1]);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(toR(a[0])) * Math.cos(toR(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** GPX-Text -> { km, secs, gain, date, track, splits, name } */
export function parseGpx(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Die Datei ist keine gültige GPX-Datei.');
  let nodes = [...doc.getElementsByTagName('trkpt')];
  if (!nodes.length) nodes = [...doc.getElementsByTagName('rtept')];
  if (nodes.length < 2) throw new Error('In der Datei wurden keine Streckenpunkte gefunden.');
  const pts = nodes.map((n) => {
    const ele = n.getElementsByTagName('ele')[0];
    const time = n.getElementsByTagName('time')[0];
    return [
      parseFloat(n.getAttribute('lat')),
      parseFloat(n.getAttribute('lon')),
      ele ? parseFloat(ele.textContent) : null,
      time ? Date.parse(time.textContent) : null
    ];
  });
  let km = 0;
  let gain = 0;
  const splits = [];
  let nextSplit = 1;
  let splitStartT = pts[0][3];
  let lastEle = pts[0][2];
  for (let i = 1; i < pts.length; i++) {
    km += haversine(pts[i - 1], pts[i]);
    const e = pts[i][2];
    if (e !== null && lastEle !== null) {
      const d = e - lastEle;
      if (Math.abs(d) >= 2) {
        if (d > 0) gain += d;
        lastEle = e;
      }
    } else if (e !== null) lastEle = e;
    if (km >= nextSplit && pts[i][3] && splitStartT) {
      splits.push({ km: nextSplit, secs: (pts[i][3] - splitStartT) / 1000 });
      splitStartT = pts[i][3];
      nextSplit++;
    }
  }
  const t0 = pts[0][3];
  const t1 = pts[pts.length - 1][3];
  const secs = t0 && t1 ? (t1 - t0) / 1000 : null;
  if (secs && splitStartT && km - (nextSplit - 1) > 0.05) {
    splits.push({ km: Math.round(km * 100) / 100, secs: (t1 - splitStartT) / 1000, partial: true });
  }
  // Strecke ausdünnen (max. ~600 Punkte)
  const step = Math.max(1, Math.ceil(pts.length / 600));
  const track = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p) => [
    Math.round(p[0] * 1e5) / 1e5,
    Math.round(p[1] * 1e5) / 1e5
  ]);
  const nameNode = doc.getElementsByTagName('name')[0];
  return {
    km: Math.round(km * 100) / 100,
    secs,
    gain: Math.round(gain),
    date: t0 ? toDateStr(new Date(t0)) : null,
    startTime: t0 || null,
    track,
    splits,
    name: nameNode ? nameNode.textContent.trim() : ''
  };
}

/* ================= Ziele ================= */
export const GOAL_TYPES = {
  weight: 'Zielgewicht',
  strength: 'Kraftziel',
  run_time: 'Laufzeit-Ziel',
  run_weekly: 'Wochenkilometer',
  routine: 'Routine-Ziel',
  daily_reps: 'Tageszähler'
};

/** Summe der Wiederholungen (bzw. Sekunden) einer Übung an einem Tag */
export function dailyTotal(exerciseId, date, sessions) {
  let n = 0;
  for (const s of sessions || []) {
    if (s.date !== date || !s.end) continue;
    for (const en of s.entries || []) if (en.exerciseId === exerciseId) for (const st of en.sets) if (st.done) n += st.r || st.t || 0;
  }
  return n;
}

/** Tage in Folge (bis heute bzw. gestern), an denen das Tagesziel erreicht wurde */
export function dailyStreak(goal, sessions) {
  let d = today();
  if (dailyTotal(goal.exerciseId, d, sessions) < goal.total) d = addDays(d, -1);
  let n = 0;
  while (n < 3650 && dailyTotal(goal.exerciseId, d, sessions) >= goal.total) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}
export const ROUTINE_WHAT = {
  workout: 'Krafttrainings',
  stretch: 'Dehneinheiten',
  run: 'Läufe',
  any: 'Aktive Tage'
};

export function weekRange(date = today()) {
  const from = weekStart(date);
  return { from, to: addDays(from, 6) };
}

/** Gibt {pct, text, sub} für ein Ziel zurück. */
export function goalProgress(goal, ctx) {
  const { profile, trend, exercises, sessions, runs, stretchlogs } = ctx;
  if (goal.type === 'weight') {
    const target = goal.target ?? profile?.goalWeight;
    const start = goal.start ?? profile?.weight;
    const cur = trend?.length ? trend[trend.length - 1].trend : start;
    if (!target || !start || cur === undefined) return { pct: 0, text: '–' };
    const total = start - target;
    const done = start - cur;
    const pct = total === 0 ? 1 : done / total;
    return {
      pct: Math.max(0, Math.min(1, pct)),
      text: `${fmt1(cur)} → ${fmt1(target)} kg`,
      sub: `noch ${fmt1(Math.abs(cur - target))} kg`
    };
  }
  if (goal.type === 'strength') {
    const ex = (exercises || []).find((e) => e.id === goal.exerciseId);
    if (!ex) return { pct: 0, text: 'Übung fehlt' };
    const hist = exerciseHistory(ex, sessions);
    if (ex.kind === 'weight') {
      const targetVal = e1rm(goal.weight, goal.reps || 1);
      const best = Math.max(0, ...hist.map((h) => h.value));
      // bestes echtes Erreichen: Satz mit w >= Ziel und r >= Ziel
      const achieved = hist.some((h) => h.sets.some((s) => (s.w || 0) >= goal.weight && (s.r || 0) >= (goal.reps || 1)));
      return {
        pct: achieved ? 1 : Math.min(0.99, best / targetVal),
        text: `${ex.name}: ${fmtMax(goal.weight)} kg × ${goal.reps || 1}`,
        sub: hist.length ? `gesch. Max ${fmtMax(best)} kg (Ziel ${fmtMax(targetVal)})` : 'noch keine Sätze'
      };
    }
    const target = ex.kind === 'time' ? goal.secs : goal.reps;
    const best = Math.max(0, ...hist.map((h) => h.value));
    const unit = ex.kind === 'time' ? 's' : ' Wdh.';
    return {
      pct: Math.min(1, best / (target || 1)),
      text: `${ex.name}: ${target}${unit}`,
      sub: `Bestwert ${best}${unit}`
    };
  }
  if (goal.type === 'run_time') {
    const cands = (runs || []).filter((r) => r.km >= goal.km * 0.8 && r.secs);
    if (!cands.length)
      return { pct: 0, text: `${fmtMax(goal.km)} km in ${fmtDurS(goal.secs)}`, sub: 'noch kein passender Lauf' };
    let best = Infinity;
    for (const r of cands) best = Math.min(best, riegel(r.secs, r.km, goal.km));
    return {
      pct: Math.min(1, goal.secs / best),
      text: `${fmtMax(goal.km)} km in ${fmtDurS(goal.secs)}`,
      sub: `aktuell ca. ${fmtDurS(best)}`
    };
  }
  if (goal.type === 'run_weekly') {
    const { from, to } = weekRange();
    const km = (runs || []).filter((r) => r.date >= from && r.date <= to).reduce((a, r) => a + (r.km || 0), 0);
    return {
      pct: Math.min(1, km / goal.km),
      text: `${fmtMax(goal.km)} km pro Woche`,
      sub: `diese Woche ${fmtMax(km)} km`
    };
  }
  if (goal.type === 'daily_reps') {
    const ex = (exercises || []).find((e) => e.id === goal.exerciseId);
    const n = dailyTotal(goal.exerciseId, today(), sessions);
    const streak = dailyStreak(goal, sessions);
    return {
      pct: Math.min(1, n / (goal.total || 1)),
      text: `${ex ? ex.name : 'Übung'}: ${goal.total} pro Tag`,
      sub: `heute ${n} von ${goal.total}${streak > 1 ? ` · ${streak} Tage in Folge` : ''}`
    };
  }
  if (goal.type === 'routine') {
    const { from, to } = weekRange();
    const n = countActivities(goal.what, from, to, { sessions, runs, stretchlogs });
    return {
      pct: Math.min(1, n / goal.perWeek),
      text: `${goal.perWeek}× ${ROUTINE_WHAT[goal.what]} pro Woche`,
      sub: `diese Woche ${n} von ${goal.perWeek}`
    };
  }
  return { pct: 0, text: '' };
}

export function countActivities(what, from, to, { sessions, runs, stretchlogs }) {
  const inR = (d) => d >= from && d <= to;
  const ses = (sessions || []).filter((s) => s.end && inR(s.date));
  const rn = (runs || []).filter((r) => inR(r.date));
  const st = (stretchlogs || []).filter((s) => inR(s.date));
  if (what === 'workout') return ses.filter((s) => !s.daily).length;
  if (what === 'run') return rn.length;
  if (what === 'stretch') return st.length;
  const days = new Set([...ses, ...rn, ...st].map((x) => x.date));
  return days.size;
}

/** Aufeinanderfolgende Tage mit Check-in bis heute (oder gestern). */
export function checkinStreak(checkins) {
  const set = new Set((checkins || []).map((c) => c.date));
  let d = today();
  if (!set.has(d)) d = addDays(d, -1);
  let n = 0;
  while (set.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

const fmt1 = (n) => (n === undefined || n === null ? '–' : Number(n).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const fmtMax = (n) => Number(n || 0).toLocaleString('de-DE', { maximumFractionDigits: 1 });
const fmtDurS = (secs) => {
  secs = Math.round(secs);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const p = (x) => String(x).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
};

export { parseDate };
