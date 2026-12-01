import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text().slice(0,200)); });
await p.goto('http://localhost:5173/'); await p.waitForTimeout(800);
if (await p.getByText("Los geht's").count()) {
  await p.getByText("Los geht's").click();
  const i = p.locator('input'); await i.nth(0).fill('1997'); await i.nth(1).fill('182'); await i.nth(2).fill('86');
  for (const t of ['Weiter','Weiter']) { await p.getByText(t, { exact: true }).click(); await p.waitForTimeout(200); }
  await p.locator('input').first().fill('80'); await p.getByText('Weiter', { exact: true }).click(); await p.getByText('Fertig', { exact: true }).click(); await p.waitForTimeout(800);
}
for (const f of ['label1', 'label2']) {
  await p.goto('http://localhost:5173/#/food/edit/new?meal=snack'); await p.waitForTimeout(600);
  const t0 = Date.now();
  await p.locator('input[type=file]').setInputFiles(`/home/claude/dailyfit/dev/${f}.jpg`);
  await p.waitForSelector('text=/erkannt|fehlgeschlagen|keine Nährwerte/', { timeout: 120000 });
  const vals = await p.locator('.num-wrap input').evaluateAll(els => els.slice(0, 5).map(e => e.value));
  console.log('RAW', f, JSON.stringify(await p.evaluate(() => window.__dfOcrText)));
  console.log(f, (Date.now()-t0)/1000+'s', 'kcal/P/KH/F/Zucker =', vals.join(' | '), '::', await p.locator('.card p.small').innerText());
  await p.screenshot({ path: `/tmp/shots/${f}.png`, fullPage: true });
}
console.log(errs.join('\n') || 'no errors'); await b.close();
