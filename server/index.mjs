import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { ROOT_DIR } from './db.mjs';
import { handleApiRequest, overviewCache } from './router.mjs';

const PORT = Number(process.env.API_PORT || process.env.PORT || 3001);
const HOST = process.env.HOST || '127.0.0.1';
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function serveStatic(reqPath, res) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Frontend dist not built yet. Run `npm run dev` (Vite) or `npm run build`.');
    return;
  }
  let decoded = reqPath;
  try {
    decoded = decodeURIComponent(reqPath);
  } catch {
    decoded = reqPath;
  }
  const cleanPath = decoded === '/' ? '/index.html' : decoded;
  const fullPath = path.resolve(DIST_DIR, '.' + cleanPath);
  if (!fullPath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  const target =
    fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()
      ? fullPath
      : path.join(DIST_DIR, 'index.html');
  const ext = path.extname(target).toLowerCase();
  const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
  if (cleanPath.startsWith('/logos/') || cleanPath.startsWith('/assets/')) {
    headers['Cache-Control'] = 'public, max-age=86400';
  }
  res.writeHead(200, headers);
  fs.createReadStream(target).pipe(res);
}

const server = http.createServer((req, res) => {
  if (handleApiRequest(req, res)) return;
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  serveStatic(url.pathname, res);
});

server.listen(PORT, HOST, () => {
  console.log(`[career-web] listening on http://${HOST}:${PORT}`);
  console.log(
    `[career-web] loaded ${overviewCache.kpis.total_companies} companies, ${overviewCache.kpis.flagship_employers} flagship employers, ${overviewCache.kpis.real_offers} real offers, ${overviewCache.kpis.benchmarks} benchmarks`
  );
});
