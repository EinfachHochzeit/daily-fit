import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:5173/'); await p.waitForTimeout(800);
await p.getByText("Los geht's").click();
const i = p.locator('input'); await i.nth(0).fill('1997'); await i.nth(1).fill('182'); await i.nth(2).fill('86');
for (const t of ['Weiter','Weiter']) { await p.getByText(t, { exact: true }).click(); await p.waitForTimeout(200); }
await p.locator('input').first().fill('80'); await p.getByText('Weiter', { exact: true }).click(); await p.getByText('Fertig', { exact: true }).click(); await p.waitForTimeout(900);
const plus = p.locator('.card').filter({ hasText: 'Tageszähler' }).locator('button.btn-primary');
for (let k = 0; k < 3; k++) { await plus.click(); await p.waitForTimeout(250); }
await p.getByText('Andere Zahl', { exact: true }).click(); await p.locator('.sheet input').fill('7'); await p.locator('.sheet').getByText('Hinzufügen', { exact: true }).click(); await p.waitForTimeout(400);
await p.screenshot({ path: '/tmp/shots/d1.png' });
await p.getByLabel('Letzten Satz rückgängig').click(); await p.waitForTimeout(400);
console.log('counter:', await p.locator('.card').filter({ hasText: 'Tageszähler' }).locator('.big-num').innerText());
for (let k = 0; k < 7; k++) { await plus.click(); await p.waitForTimeout(200); }
await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/shots/d2.png', fullPage: true });
console.log('toast:', await p.locator('.toast').innerText().catch(() => 'none'));
await p.goto('http://localhost:5173/#/goals'); await p.waitForTimeout(500);
console.log('goals:', (await p.locator('.card').allInnerTexts()).map(t => t.replace(/\n/g, ' | ')).join(' || '));
await p.goto('http://localhost:5173/#/train'); await p.waitForTimeout(500);
console.log('history:', await p.locator('.list .row').first().innerText());
console.log(errs.join('\n') || 'no errors'); await b.close();
