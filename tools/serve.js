// Mini-webserver om lokaal te testen: node tools/serve.js  →  http://localhost:7800
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 7800;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary' };

http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let bestand = path.normalize(path.join(ROOT, url === '/' ? 'index.html' : url));
  if (!bestand.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  fs.readFile(bestand, (err, data) => {
    if (err) { res.writeHead(404).end('Niet gevonden'); return; }
    res.writeHead(200, { 'Content-Type': (TYPES[path.extname(bestand)] ?? 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}).listen(PORT, () => console.log(`Ganzenbord draait op http://localhost:${PORT}`));
