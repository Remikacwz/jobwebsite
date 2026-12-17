import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function localCareerApiPlugin(): Plugin {
  return {
    name: 'career-local-api',
    async configureServer(server) {
      const { handleApiRequest, overviewCache } = await import('./server/router.mjs');
      const isMobileSimPort = process.env.MOBILE_PREVIEW === '1';
      console.log(
        `[career-web api] mounted in-process${isMobileSimPort ? ' (mobile device simulator mode)' : ''}: ${overviewCache.kpis.total_companies} companies, ${overviewCache.kpis.flagship_employers} flagship, ${overviewCache.kpis.real_offers} offers, ${overviewCache.kpis.benchmarks} benchmarks`
      );
      server.middlewares.use((req, res, next) => {
        if (isMobileSimPort && req.method === 'GET' && req.url) {
          const parsed = new URL(req.url, 'http://127.0.0.1');
          if (parsed.pathname === '/' && parsed.searchParams.get('embedded') !== 'mobile') {
            const shellPath = path.resolve(process.cwd(), 'public', 'mobile-preview.html');
            if (fs.existsSync(shellPath)) {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'text/html; charset=utf-8');
              fs.createReadStream(shellPath).pipe(res);
              return;
            }
          }
        }
        if (handleApiRequest(req, res)) return;
        next();
      });
    },
    async configurePreviewServer(server) {
      const { handleApiRequest } = await import('./server/router.mjs');
      server.middlewares.use((req, res, next) => {
        if (handleApiRequest(req, res)) return;
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localCareerApiPlugin()],
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  preview: {
    port: 4173,
    host: '127.0.0.1',
  },
});
