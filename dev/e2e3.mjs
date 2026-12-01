import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const BASE = 'http://localhost:5173/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
p.on('console', m => { if (m.type() === 'error' && !m.text().includes('TUNNEL') && !m.text().includes('vibrate')) errs.push('CONSOLE ' + m.text()); });
const shot = async (n) => { await p.waitForTimeout(450); await p.screenshot({ path: `/tmp/shots/${n}.png` }); };
// Backup aus Test 2 wiederherstellen (Willkommensseite -> Backup)
await p.goto(BASE); await p.waitForTimeout(600);
await p.getByText('Backup wiederherstellen', { exact: true }).first().click(); await p.waitForTimeout(400);
await p.locator('input[type=file]').setInputFiles('/tmp/backup.json');
await p.locator('.dialog').getByText('Wiederherstellen', { exact: true }).click();
await p.waitForTimeout(2500);
await shot('80-restored');
console.log('restored title:', await p.locator('h1').first().textContent());
// Foto-Check-ins für zwei Tage
for (const [d, f, w] of [['2026-11-20', 'test1.jpg', '87,4'], ['', 'test2.jpg', '86,5']]) {
  await p.goto(BASE + '#/checkin' + (d ? '?d=' + d : '')); await p.waitForTimeout(500);
  await p.locator('input').first().fill(w);
  await p.locator('input[type=file]').setInputFiles('/home/claude/dailyfit/dev/' + f); await p.waitForTimeout(1200);
  await shot('81-checkin-photo');
  await p.getByText('Speichern', { exact: true }).click(); await p.waitForTimeout(600);
}
await p.goto(BASE + '#/progress?tab=fotos'); await p.waitForTimeout(900); await shot('82-photos');
await p.getByText('Zeitraffer', { exact: true }).click(); await p.waitForTimeout(700); await shot('83-timelapse');
await p.goto(BASE + '#/progress?tab=gewicht'); await p.waitForTimeout(700); await shot('84-weight');
await p.goto(BASE + '#/'); await p.waitForTimeout(700); await shot('85-today');
// Player Pause
await p.goto(BASE + '#/stretch/play/preset-schreibtisch'); await p.waitForTimeout(1200);
await p.getByLabel('Pause').click(); await shot('86-paused');
console.log(errs.join('\n') || 'no errors');
await b.close();
