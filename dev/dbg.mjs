import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
p.on('console', m => console.log('C', m.type(), m.text()));
p.on('pageerror', e => console.log('PAGEERR', e.message, e.stack));
await p.goto('http://localhost:5173/'); await p.waitForTimeout(500);
await p.evaluate(async () => {
  const r = indexedDB.open('dailyfit'); await new Promise(res => r.onsuccess = res);
  const tx = r.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ sex:'m', birthYear:1997, height:182, weight:86, activity:1.375, goalWeight:80, rate:0.5, restSecs:90, voice:true, createdAt:Date.now() }, 'profile');
  await new Promise(res => tx.oncomplete = res);
});
await p.goto('http://localhost:5173/#/stretch/play/preset-laufen'); await p.reload(); await p.waitForTimeout(2500);
console.log(await p.evaluate(() => document.getElementById('app').innerHTML.slice(0, 2500)));
await p.screenshot({ path: '/tmp/shots/dbg.png' });
await b.close();
