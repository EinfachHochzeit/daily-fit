/* Nur für die Vorschau: füllt die App mit Beispieldaten. */
import { put, all, setKV, uid } from './db.js';
import { addDays, today } from './util.js';
import { BASIC_FOODS } from '../data/seed.js';
import { nutrientsFor } from './calc.js';

export async function seedDemo() {
  const t = today();
  const profile = { sex: 'm', birthYear: 1997, height: 182, weight: 89.5, activity: 1.375, goalWeight: 82, rate: 0.5, startDate: addDays(t, -60), restSecs: 90, voice: true, createdAt: Date.now(), demo: true };
  for (let i = 60; i >= 0; i--) {
    if (i % 9 === 4) continue;
    const w = 89.5 - (60 - i) * 0.055 + Math.sin(i * 1.3) * 0.5;
    await put('checkins', { date: addDays(t, -i), weight: Math.round(w * 10) / 10 });
  }
  await put('goals', { id: 'goal-weight', type: 'weight', start: 89.5, target: 82, createdAt: 1 });
  const ex = await all('exercises');
  const byName = (n) => ex.find((e) => e.name === n);
  const bench = byName('Bankdrücken');
  const squat = byName('Kniebeuge');
  const row = byName('Rudern vorgebeugt');
  const plank = byName('Plank');
  const push = byName('Liegestütze');
  for (let k = 0; k < 9; k++) {
    const day = addDays(t, -57 + k * 7);
    const start = new Date(day + 'T18:00:00').getTime();
    await put('sessions', {
      id: 'demo-s' + k,
      date: day,
      name: 'Ganzkörper A',
      workoutId: null,
      start,
      end: start + 52 * 60000,
      prs: k > 0 ? [{ exerciseId: bench.id, name: bench.name }] : [],
      entries: [
        { exerciseId: squat.id, sets: [0, 1, 2].map(() => ({ w: 70 + k * 2.5, r: 8, done: true })) },
        { exerciseId: bench.id, sets: [0, 1, 2].map((j) => ({ w: 62.5 + k * 2.5, r: j === 2 ? 7 : 8, done: true })) },
        { exerciseId: row.id, sets: [0, 1, 2].map(() => ({ w: 50 + k * 2.5, r: 10, done: true })) },
        { exerciseId: plank.id, sets: [0, 1, 2].map(() => ({ t: 40 + k * 5, done: true })) }
      ]
    });
    if (k % 2 === 0) {
      const d2 = addDays(day, 3);
      const s2 = new Date(d2 + 'T07:00:00').getTime();
      await put('sessions', { id: 'demo-h' + k, date: d2, name: 'Zuhause (ohne Geräte)', workoutId: null, start: s2, end: s2 + 25 * 60000, entries: [{ exerciseId: push.id, sets: [0, 1, 2].map(() => ({ r: 14 + k, done: true })) }] });
    }
  }
  for (let k = 0; k < 14; k++) {
    const km = [5, 7.5, 5, 10][k % 4];
    await put('runs', { id: 'demo-r' + k, date: addDays(t, -58 + k * 4), km, secs: Math.round(km * (352 - k * 2.5)), feel: 3, notes: '' });
  }
  for (let k = 0; k < 10; k++) await put('stretchlogs', { id: 'demo-st' + k, date: addDays(t, -k * 3 - 1), ts: Date.now() - (k * 3 + 1) * 86400000, name: 'Nach dem Laufen', secs: 300, count: 9 });
  await put('goals', { id: uid(), type: 'strength', exerciseId: bench.id, weight: 100, reps: 1, createdAt: 2 });
  await put('goals', { id: uid(), type: 'run_time', km: 10, secs: 50 * 60, createdAt: 3 });
  await put('goals', { id: uid(), type: 'routine', what: 'stretch', perWeek: 3, createdAt: 4 });
  // heutiges Essen
  const log = [
    ['Haferflocken', 60, 'breakfast'],
    ['Banane', 120, 'breakfast'],
    ['Skyr natur', 150, 'breakfast'],
    ['Hähnchenbrust (roh)', 180, 'lunch'],
    ['Reis (gekocht)', 200, 'lunch'],
    ['Brokkoli', 200, 'lunch'],
    ['Mandeln', 30, 'snack']
  ];
  for (const [n, g, meal] of log) {
    const f = BASIC_FOODS.find((x) => x.name === n);
    await put('foods', { ...f, lastUsed: Date.now(), uses: 3, lastGrams: g });
    await put('foodlog', { id: uid(), date: t, meal, foodId: f.id, name: f.name, grams: g, ...nutrientsFor(f, g), ts: Date.now() });
  }
  await setKV('lastBackup', Date.now());
  await setKV('profile', profile);
}
