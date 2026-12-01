import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
p.on('console', m => console.log('C', m.type(), m.text().slice(0, 200)));
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.goto('http://localhost:5181/wrap.html'); await p.waitForTimeout(3000);
await p.screenshot({ path: '/tmp/shots/sb.png' });
const f = p.frames()[1]; console.log('app html length:', (await f.evaluate(() => document.getElementById('app').innerHTML)).length);
await b.close();
