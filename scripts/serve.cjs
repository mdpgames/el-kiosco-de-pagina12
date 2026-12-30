/* Servidor de revisión local: nunca accede a la API real ni sirve secretos. */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.wasm': 'application/wasm' };
const port = Number(process.env.KIOSCO_REVIEW_PORT || 8765);
function handler(req, res) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400); return res.end(); }
  if (pathname.startsWith('/api/')) {
    res.writeHead(503, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'Servidor de revisión sin API remota.' }));
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  // Sólo esta página externa al juego se habilita para exportar el tutorial local.
  const tutorial = pathname === '/fuentes/tutorial/tutorial.html';
  const originalTutorialImage = /^\/PARA EL CMS\/tutorial\/paso-[1-7]\.jpg$/.test(pathname);
  if (pathname.startsWith('/juego/')) pathname = pathname.slice(6);
  const file = tutorial ? path.resolve(root, '../fuentes/tutorial/tutorial.html') : originalTutorialImage ? path.resolve(root, '..', '.' + pathname) : path.resolve(root, '.' + pathname);
  if ((!tutorial && !originalTutorialImage && !file.startsWith(root + path.sep)) || pathname.split('/').some(x => x.startsWith('.')) || !mime[path.extname(file)]) {
    res.writeHead(403); return res.end();
  }
  fs.readFile(file, (error, bytes) => {
    if (error) { res.writeHead(404); return res.end(); }
    const headers = { 'Content-Type': mime[path.extname(file)], 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    if (range) {
      const first = Number(range[1]), last = range[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
      if (first > last || first >= bytes.length) { res.writeHead(416); return res.end(); }
      headers['Content-Range'] = `bytes ${first}-${last}/${bytes.length}`;
      res.writeHead(206, headers); return res.end(bytes.subarray(first, last + 1));
    }
    res.writeHead(200, headers); res.end(bytes);
  });
}
if (require.main === module) http.createServer(handler).listen(port, '127.0.0.1', () => console.log('Kiosco local: http://127.0.0.1:' + port));
module.exports = { handler };
