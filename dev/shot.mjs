import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const [url, out, w='900', h='1400'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', m => { if (m.type()==='error') console.log('CONSOLE', m.text()); });
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.goto(url); await p.waitForTimeout(1200);
await p.screenshot({ path: out, fullPage: true }); await b.close();
