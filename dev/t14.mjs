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
await p.evaluate(async () => {
  const r = indexedDB.open('dailyfit'); await new Promise(res => r.onsuccess = res);
  const tx = r.result.transaction('foods', 'readwrite');
  tx.objectStore('foods').put({ id: 'off-4008400401621', barcode: '4008400401621', name: 'Nuss-Nougat-Creme', brand: 'Testmarke', kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, sugar: 56.3, satfat: 10.6, salt: 0.107, units: [{ label: 'Portion (15 g)', g: 15 }], source: 'off', nutriscore: 'e', nova: 4, additives: ['E322', 'E476'], allergens: ['milk', 'nuts', 'soybeans'], levels: { fat: 'high', 'saturated-fat': 'high', sugars: 'high', salt: 'low' }, scoresFetched: true, lastUsed: Date.now() });
  await new Promise(res => tx.oncomplete = res);
});
await p.goto('http://localhost:5173/#/food/item/off-4008400401621?meal=breakfast'); await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/shots/h1.png', fullPage: true });
await p.getByText('Hinzufügen', { exact: true }).click(); await p.waitForTimeout(500);
await p.goto('http://localhost:5173/#/food/add?meal=breakfast'); await p.waitForTimeout(500);
await p.getByText('Basis', { exact: true }).click(); await p.getByText('Haferflocken', { exact: true }).click(); await p.waitForTimeout(500);
await p.screenshot({ path: '/tmp/shots/h2.png', fullPage: true });
await p.getByText('Hinzufügen', { exact: true }).click(); await p.waitForTimeout(600);
await p.screenshot({ path: '/tmp/shots/h3.png', fullPage: true });
console.log(errs.join('\n') || 'no errors'); await b.close();
