import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function localCareerApiPlugin(): Plugin {
  return {
    name: 'career-local-api',
    async configureServer(server) {
      const { handleApiRequest, overviewCache } = await import('./server/router.mjs');
      console.log(
        `[career-web api] mounted in-process: ${overviewCache.kpis.total_companies} companies, ${overviewCache.kpis.flagship_employers} flagship, ${overviewCache.kpis.real_offers} offers, ${overviewCache.kpis.benchmarks} benchmarks`
      );
      server.middlewares.use((req, res, next) => {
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
