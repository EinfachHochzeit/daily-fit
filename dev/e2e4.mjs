import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const BASE = 'http://localhost:5173/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
await p.goto(BASE); await p.waitForTimeout(500);
await p.getByText('Backup wiederherstellen', { exact: true }).first().click(); await p.waitForTimeout(300);
await p.locator('input[type=file]').setInputFiles('/tmp/backup.json');
await p.locator('.dialog').getByText('Wiederherstellen', { exact: true }).click(); await p.waitForTimeout(2500);
const count = () => p.evaluate(() => new Promise(res => { const r = indexedDB.open('dailyfit'); r.onsuccess = () => { const q = r.result.transaction('foodlog').objectStore('foodlog').count(); q.onsuccess = () => res(q.result); }; }));
console.log('foodlog before bad import', await count());
// kaputtes Backup: runs ohne id + ungültiges Foto
const bad = JSON.parse(fs.readFileSync('/tmp/backup.json'));
bad.stores.runs.push({ km: 3 }); bad.stores.photos.push({ date: '2026-01-01', blob: 'data:kaputt' });
fs.writeFileSync('/tmp/bad.json', JSON.stringify(bad));
await p.goto(BASE + '#/backup'); await p.waitForTimeout(400);
await p.locator('input[type=file]').setInputFiles('/tmp/bad.json');
await p.locator('.dialog').getByText('Wiederherstellen', { exact: true }).click(); await p.waitForTimeout(2500);
console.log('toast:', await p.locator('.toast').textContent().catch(() => 'none'));
console.log('foodlog after bad import', await count());
// NumInput: 15 in Routine-Sekunden tippen
await p.goto(BASE + '#/stretch/routine/preset-laufen'); await p.waitForTimeout(500);
const inp = p.locator('.num-wrap input').first();
await inp.click(); await inp.press('Backspace'); await inp.press('Backspace'); await inp.type('15'); await p.waitForTimeout(200);
console.log('typed value:', await inp.inputValue());
// Gelöschtes Produkt -> Eintrag löschbar
await p.goto(BASE + '#/food'); await p.waitForTimeout(500);
console.log(errs.join('\n') || 'no errors');
await b.close();
