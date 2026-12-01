import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:5173/'); await p.waitForTimeout(800);
if (await p.getByText("Los geht's").count()) {
  await p.getByText("Los geht's").click();
  const i = p.locator('input'); await i.nth(0).fill('1997'); await i.nth(1).fill('182'); await i.nth(2).fill('86');
  for (const t of ['Weiter','Weiter']) { await p.getByText(t, { exact: true }).click(); await p.waitForTimeout(200); }
  await p.locator('input').first().fill('80'); await p.getByText('Weiter', { exact: true }).click(); await p.getByText('Fertig', { exact: true }).click(); await p.waitForTimeout(800);
}
// 1) iPhone-Texterkennung (eingefügter Text, spaltenweise)
await p.goto('http://localhost:5173/#/food/edit/new?meal=snack'); await p.waitForTimeout(600);
await p.getByText('iPhone-Texterkennung (empfohlen)').click();
await p.locator('textarea').fill("Brennwert\nFett\n- davon gesättigte Fettsäuren\nKohlenhydrate\n- davon Zucker\nEiweiß\nSalz\n2252 kJ\n539 kcal\n30,9 g\n10,6 g\n57,5 g\n56,3 g\n6,3 g\n0,107 g");
await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/shots/x1.png' });
await p.getByText('Werte übernehmen').click(); await p.waitForTimeout(300);
console.log('text mode:', (await p.locator('.num-wrap input').evaluateAll(els => els.slice(0, 5).map(e => e.value))).join(' | '));
// 2) Foto mit Zuschneiden
await p.goto('http://localhost:5173/#/food'); await p.waitForTimeout(300);
await p.goto('http://localhost:5173/#/food/edit/new?meal=lunch'); await p.waitForTimeout(600);
await p.locator('input[type=file]').setInputFiles('/home/claude/dailyfit/dev/label1.jpg'); await p.waitForTimeout(800);
const box = await p.locator('.sheet img').boundingBox();
await p.mouse.move(box.x + box.width * 0.08, box.y + box.height * 0.2); await p.mouse.down();
await p.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.85, { steps: 8 }); await p.mouse.up();
await p.screenshot({ path: '/tmp/shots/x2.png' });
await p.getByText('Markierten Bereich auswerten').click();
await p.waitForSelector('text=/erkannt|fehlgeschlagen|keine Nährwerte/', { timeout: 120000 });
console.log('photo crop:', (await p.locator('.num-wrap input').evaluateAll(els => els.slice(0, 5).map(e => e.value))).join(' | '), '::', await p.locator('.card p.small').innerText());
console.log(errs.join('\n') || 'no errors'); await b.close();
