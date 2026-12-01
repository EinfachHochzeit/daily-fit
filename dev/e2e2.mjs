import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const BASE = process.argv[2] || 'http://localhost:5173/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'de-DE' });
const p = await ctx.newPage();
const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
const shot = async (n, full=false) => { await p.waitForTimeout(450); await p.screenshot({ path: `/tmp/shots/${n}.png`, fullPage: full }); };
const click = async (t, opts={}) => { await p.getByText(t, { exact: true }).first().click(); await p.waitForTimeout(300); };
const step = async (name, fn) => { try { await fn(); } catch (e) { errs.push(`STEP ${name}: ${e.message.split('\n')[0]}`); } };
// Onboarding
await p.goto(BASE); await p.waitForTimeout(700);
await click("Los geht's");
const inputs = p.locator('input');
await inputs.nth(0).fill('1997'); await inputs.nth(1).fill('182'); await inputs.nth(2).fill('86,5');
await click('Weiter'); await click('Weiter'); await p.locator('input').first().fill('79'); await click('Weiter'); await click('Fertig');
await p.waitForTimeout(500);

// Testdaten-Historie direkt in IndexedDB
await p.evaluate(async () => {
  const open = () => new Promise((res, rej) => { const r = indexedDB.open('dailyfit'); r.onsuccess = () => res(r.result); r.onerror = rej; });
  const d = await open();
  const put = (s, v) => new Promise((res, rej) => { const tx = d.transaction(s, 'readwrite'); tx.objectStore(s).put(v); tx.oncomplete = res; tx.onerror = rej; });
  const getAll = (s) => new Promise((res) => { const r = d.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result); });
  const ds = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return x.toISOString().slice(0, 10); };
  for (let i = 60; i >= 1; i--) { if (i % 9 === 4) continue; await put('checkins', { date: ds(i), weight: Math.round((89.5 - (60 - i) * 0.05 + Math.sin(i) * 0.6) * 10) / 10 }); }
  const ex = await getAll('exercises');
  const bench = ex.find(e => e.name === 'Bankdrücken'); const push = ex.find(e => e.name === 'Liegestütze');
  for (let k = 0; k < 8; k++) {
    const day = ds(56 - k * 7); const start = new Date(day + 'T18:00:00').getTime();
    await put('sessions', { id: 'test-' + k, date: day, name: 'Ganzkörper A', workoutId: null, start, end: start + 50 * 60000,
      entries: [ { exerciseId: bench.id, sets: [0,1,2].map(() => ({ w: 60 + k * 2.5, r: 8, done: true })) },
                 { exerciseId: push.id, sets: [0,1].map(() => ({ r: 15 + k, done: true })) } ] });
  }
  for (let k = 0; k < 10; k++) await put('runs', { id: 'run-' + k, date: ds(60 - k * 6), km: 5 + (k % 3) * 2.5, secs: (5 + (k % 3) * 2.5) * (345 - k * 4), feel: 3, notes: '' });
  await put('stretchlogs', { id: 'sl1', date: ds(1), ts: Date.now() - 86400000, name: 'Ganzkörper', secs: 540, count: 19 });
  window.dispatchEvent(new CustomEvent('db-change', { detail: '*' }));
});
await p.goto(BASE + '#/'); await p.waitForTimeout(800);
await shot('10-today-data', true);

// Ernährung: Basis-Lebensmittel hinzufügen
await step('food', async () => {
  await p.goto(BASE + '#/food'); await p.waitForTimeout(600); await shot('11-food-empty');
  await p.getByLabel('Frühstück hinzufügen').click(); await p.waitForTimeout(400);
  await click('Basis'); await shot('12-food-add');
  await click('Haferflocken'); await p.waitForTimeout(400); await shot('13-portion');
  await click('Hinzufügen'); await p.waitForTimeout(500);
  await p.getByLabel('Mittagessen hinzufügen').click(); await p.waitForTimeout(300);
  await p.locator('input[type=search]').fill('hähn'); await p.waitForTimeout(300); await shot('14-search');
  await click('Hähnchenbrust (roh)'); await click('Hinzufügen');
  await p.getByLabel('Abendessen hinzufügen').click(); await click('Nur Kalorien');
  const sh = p.locator('.sheet input');
  await sh.nth(0).fill('Pizza'); await sh.nth(1).fill('850'); await sh.nth(2).fill('35');
  await p.locator('.sheet').getByText('Speichern', { exact: true }).click(); await p.waitForTimeout(600);
  await shot('15-diary', true);
  // Eigenes Produkt
  await p.getByLabel('Snacks hinzufügen').click(); await click('Eigenes Produkt');
  const fi = p.locator('input');
  await fi.nth(0).fill('Proteinriegel'); await fi.nth(3).fill('360'); await fi.nth(4).fill('33'); await fi.nth(5).fill('30'); await fi.nth(6).fill('12');
  await fi.nth(8).fill('1 Riegel'); await fi.nth(9).fill('45');
  await click('Speichern'); await p.waitForTimeout(500); await shot('16-own-portion');
  await click('Hinzufügen');
  // Scanner-Seite (keine Kamera im Test)
  await p.goto(BASE + '#/food/scan'); await p.waitForTimeout(1200); await shot('17-scan');
});

// Krafttraining
await step('strength', async () => {
  await p.goto(BASE + '#/train'); await p.waitForTimeout(600); await shot('20-train');
  await p.getByLabel('Ganzkörper A starten').click(); await p.waitForTimeout(600);
  await shot('21-session');
  const checks = p.getByLabel('Satz erledigt');
  await checks.first().click(); await p.waitForTimeout(400); await shot('22a-need-weight'); await p.locator('.set-row input').first().fill('80'); await checks.first().click(); await p.waitForTimeout(500); await shot('22-session-rest');
  await p.getByLabel('Satz erledigt').first().click(); await p.waitForTimeout(200);
  // Bankdrücken: Gewicht eintragen
  await p.getByText('Weiter', { exact: true }).click().catch(() => {});
  await click('Beenden'); await p.waitForTimeout(300);
  await p.locator('.dialog').getByText('Beenden', { exact: true }).click(); await p.waitForTimeout(600);
  await shot('23-summary');
  await click('Fertig');
  await p.goto(BASE + '#/workout/new'); await p.waitForTimeout(400); await shot('24-workout-new');
  await p.goto(BASE + '#/exercise'); await p.waitForTimeout(400); await shot('25-exercises');
});

// Dehnen
await step('stretch', async () => {
  await p.goto(BASE + '#/train?tab=dehnen'); await p.waitForTimeout(600); await shot('30-stretch', true);
  await p.goto(BASE + '#/stretch/play/preset-laufen'); await p.waitForTimeout(1500); await shot('31-player-prep');
  await p.waitForTimeout(5000); await shot('32-player-hold');
  await p.getByLabel('Überspringen').click(); await p.waitForTimeout(800); await shot('33-player-next'); await p.getByLabel('Pause').click(); await shot('33b-paused');
  await p.goto(BASE + '#/stretch/info/wade'); await p.waitForTimeout(600); await shot('34-stretch-info');
});

// Laufen
await step('runs', async () => {
  await p.goto(BASE + '#/train?tab=laufen'); await p.waitForTimeout(600); await shot('40-runs');
  await p.goto(BASE + '#/run/edit/new'); await p.waitForTimeout(400);
  const ri = p.locator('input');
  await ri.nth(1).fill('6,2'); await ri.nth(2).fill('33:10'); await shot('41-run-edit');
  await click('Speichern'); await p.waitForTimeout(600); await shot('42-run-detail');
  // GPX-Import
  await p.goto(BASE + '#/train?tab=laufen'); await p.waitForTimeout(400);
  await p.locator('input[type=file]').setInputFiles('/home/claude/dailyfit/dev/test.gpx'); await p.waitForTimeout(1500);
  await shot('43-gpx-detail', true);
});

// Fortschritt
for (const t of ['gewicht', 'kraft', 'laufen', 'fotos', 'routine']) {
  await step('progress-' + t, async () => { await p.goto(BASE + '#/progress?tab=' + t); await p.waitForTimeout(700); await shot('50-progress-' + t, true); });
}
// Chart-Hover
await step('hover', async () => { await p.goto(BASE + '#/progress?tab=gewicht'); await p.waitForTimeout(600); const box = await p.locator('.chart svg').first().boundingBox(); await p.mouse.move(box.x + box.width * 0.6, box.y + 60); await shot('51-hover'); });

// Ziele
await step('goals', async () => {
  await p.goto(BASE + '#/goals'); await p.waitForTimeout(500);
  await click('Ziel hinzufügen');
  await p.locator('.sheet select').nth(1).selectOption({ label: 'Bankdrücken' });
  const gi = p.locator('.sheet input'); await gi.nth(0).fill('100'); await gi.nth(1).fill('1');
  await shot('60-goal-edit');
  await p.locator('.sheet').getByText('Speichern', { exact: true }).click(); await p.waitForTimeout(400);
  await click('Ziel hinzufügen');
  await p.locator('.sheet select').first().selectOption('routine');
  await p.locator('.sheet').getByText('Dehneinheiten', { exact: true }).click();
  await p.locator('.sheet input').first().fill('3');
  await p.locator('.sheet').getByText('Speichern', { exact: true }).click(); await p.waitForTimeout(400);
  await click('Ziel hinzufügen');
  await p.locator('.sheet select').first().selectOption('run_time');
  const ri = p.locator('.sheet input'); await ri.nth(0).fill('10'); await ri.nth(1).fill('50:00');
  await p.locator('.sheet').getByText('Speichern', { exact: true }).click(); await p.waitForTimeout(400);
  await shot('61-goals', true);
});
await step('more', async () => {
  await p.goto(BASE + '#/more'); await p.waitForTimeout(400); await shot('70-more');
  await p.goto(BASE + '#/profile'); await p.waitForTimeout(400); await shot('71-profile', true);
  await p.goto(BASE + '#/checkin'); await p.waitForTimeout(400); await shot('72-checkin');
  await p.goto(BASE + '#/'); await p.waitForTimeout(700); await shot('73-today-final', true);
  // Backup-Export
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), (async () => { await p.goto(BASE + '#/backup'); await p.waitForTimeout(300); await click('Backup erstellen'); await p.waitForTimeout(800); await p.getByText(/Backup sichern/).first().click(); })()]);
  console.log('download:', dl ? await dl.suggestedFilename() : 'none');
  if (dl) await dl.saveAs('/tmp/backup.json');
});
console.log(errs.join('\n') || 'no errors');
await b.close();
