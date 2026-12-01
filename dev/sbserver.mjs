import http from 'http'; import fs from 'fs'; import path from 'path';
const root = process.argv[2];
http.createServer((req, res) => {
  let u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/wrap.html') { res.writeHead(200, {'Content-Type':'text/html'}); return res.end(`<iframe sandbox="allow-scripts" src="/index.html" style="width:390px;height:800px;border:0"></iframe>`); }
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  const t = f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.html') ? 'text/html' : 'image/png';
  res.writeHead(200, {'Content-Type': t, 'Access-Control-Allow-Origin': '*'}); fs.createReadStream(f).pipe(res);
}).listen(5181);
