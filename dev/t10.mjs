import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:5173/'); await p.waitForTimeout(800);
await p.getByText("Los geht's").click();
const i = p.locator('input'); await i.nth(0).fill('1997'); await i.nth(1).fill('182'); await i.nth(2).fill('86');
for (const t of ['Weiter','Weiter']) { await p.getByText(t, { exact: true }).click(); await p.waitForTimeout(200); }
await p.locator('input').first().fill('80'); await p.getByText('Weiter', { exact: true }).click(); await p.getByText('Fertig', { exact: true }).click(); await p.waitForTimeout(800);
console.log('goal shown:', await p.getByText('7× Dehneinheiten pro Woche').count());
await p.goto('http://localhost:5173/#/train?tab=dehnen'); await p.waitForTimeout(600);
console.log('routine:', await p.locator('.card').first().innerText());
await p.goto('http://localhost:5173/#/'); await p.waitForTimeout(600);
await p.getByText('Dehnen', { exact: true }).click(); await p.waitForTimeout(1200);
console.log('player:', (await p.locator('.player h1').innerText()), await p.locator('.player .small.muted.tnum').first().innerText().catch(()=>''));
console.log(errs.join('\n') || 'no errors'); await b.close();
