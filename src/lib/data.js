import { all, get, getKV, put, setKV, uid, inRange, byDate } from './db.js';
import { weightTrend, effectiveTargets } from './calc.js';
import { SEED_EXERCISES, SEED_WORKOUTS, BASIC_FOODS } from '../data/seed.js';
import { addDays, today } from './util.js';

export async function seedIfNeeded() {
  if (await getKV('seeded', false)) return;
  const byName = {};
  for (const e of SEED_EXERCISES) {
    const ex = { id: uid(), ...e, notes: '', createdAt: Date.now() };
    byName[e.name] = ex.id;
    await put('exercises', ex);
  }
  let order = 0;
  for (const w of SEED_WORKOUTS) {
    await put('workouts', {
      id: uid(),
      name: w.name,
      order: order++,
      items: w.items.map(([n, sets, reps]) => ({ exerciseId: byName[n], sets, reps }))
    });
  }
  await setKV('seeded', true);
}

/** Sätze zum Tageszähler hinzufügen (eine Session pro Tag und Ziel) */
export async function addDailySet(goal, exercise, amount) {
  const date = today();
  const id = `daily-${goal.id}-${date}`;
  const now = Date.now();
  const s = (await get('sessions', id)) || { id, date, daily: true, goalId: goal.id, name: `${exercise.name} (Tageszähler)`, workoutId: null, start: now, end: now, entries: [{ exerciseId: exercise.id, sets: [] }] };
  const set = exercise.kind === 'time' ? { t: amount, done: true, ts: now } : { r: amount, done: true, ts: now };
  s.entries[0].sets.push(set);
  s.end = now;
  await put('sessions', s);
}

export async function undoDailySet(goal) {
  const id = `daily-${goal.id}-${today()}`;
  const s = await get('sessions', id);
  if (!s || !s.entries[0].sets.length) return false;
  s.entries[0].sets.pop();
  if (!s.entries[0].sets.length) {
    const { del } = await import('./db.js');
    await del('sessions', id);
  } else {
    s.end = s.entries[0].sets[s.entries[0].sets.length - 1].ts || s.end;
    await put('sessions', s);
  }
  return true;
}

/** Einmalige Ergänzungen für bestehende Installationen */
export async function migrate() {
  if (!(await getKV('m2-pushups-daily', false))) {
    const [goals, ex] = await Promise.all([all('goals'), all('exercises')]);
    const push = ex.find((e) => e.name === 'Liegestütze');
    if (push && !goals.some((g) => g.type === 'daily_reps' && g.exerciseId === push.id)) {
      await put('goals', { id: uid(), type: 'daily_reps', exerciseId: push.id, total: 100, step: 10, createdAt: Date.now() });
    }
    await setKV('m2-pushups-daily', true);
  }
  if (!(await getKV('m1-stretch-goal', false))) {
    const goals = await all('goals');
    if (!goals.some((g) => g.type === 'routine' && g.what === 'stretch')) {
      await put('goals', { id: uid(), type: 'routine', what: 'stretch', perWeek: 7, createdAt: Date.now() });
    }
    await setKV('m1-stretch-goal', true);
  }
}

/** Alle Daten für Ziele/Dashboard */
export async function loadContext() {
  const [profile, checkins, exercises, sessions, runs, stretchlogs, goals] = await Promise.all([
    getKV('profile', null),
    all('checkins'),
    all('exercises'),
    all('sessions'),
    all('runs'),
    all('stretchlogs'),
    all('goals')
  ]);
  const trend = weightTrend(checkins);
  const curW = trend.length ? trend[trend.length - 1].trend : profile?.weight;
  const targets = effectiveTargets(profile, curW);
  return { profile, checkins, exercises, sessions, runs, stretchlogs, goals, trend, targets, curW };
}

export async function getFood(id) {
  if (id && id.startsWith('basic-')) {
    const local = await get('foods', id);
    return local || BASIC_FOODS.find((f) => f.id === id);
  }
  return get('foods', id);
}

/** Lebensmittel als zuletzt genutzt markieren (Basis-Lebensmittel werden dabei lokal gespeichert). */
export async function touchFood(food) {
  const f = { ...food, lastUsed: Date.now(), uses: (food.uses || 0) + 1 };
  await put('foods', f);
  return f;
}

export async function logsForDate(date) {
  return byDate('foodlog', date);
}

export async function activitiesForDate(date) {
  const [sessions, runs, stretch] = await Promise.all([byDate('sessions', date), byDate('runs', date), byDate('stretchlogs', date)]);
  return { sessions: sessions.filter((s) => s.end), runs, stretch };
}

export async function activeSession() {
  const s = await all('sessions');
  return s.find((x) => !x.end) || null;
}

export async function lastBackupAge() {
  const t = await getKV('lastBackup', null);
  const created = (await getKV('profile', null))?.createdAt;
  const ref = t || created;
  if (!ref) return 0;
  return Math.floor((Date.now() - ref) / 86400000);
}

export async function recentRange(store, days) {
  return inRange(store, addDays(today(), -days), today());
}
