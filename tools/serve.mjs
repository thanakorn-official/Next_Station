// A tiny static server for the web app (app/). The pages need http(s): fonts and the service worker do not load from file://.
// usage: node tools/serve.mjs [port]   (npm run dev)   ·   tests import { startServer } from here
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../app/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
// opts.swExtra (tests): a function whose text is added to sw.js, to stand in for a new build going live
export function startServer(port = 0, host = '127.0.0.1', opts = {}) {
  const srv = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    if (opts.swExtra && rel === 'sw.js') { res.end(fs.readFileSync(file, 'utf8') + opts.swExtra()); return; }
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(ok => srv.listen(port, host, () => ok({ url: `http://${host}:${srv.address().port}/`, close: () => new Promise(r => srv.close(r)) })));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { url } = await startServer(+process.argv[2] || 8080, '0.0.0.0');
  console.log(`Next Station: ${url.replace('0.0.0.0', 'localhost')}  (same Wi-Fi: use this computer's IP address)  Ctrl+C to stop`);
}
