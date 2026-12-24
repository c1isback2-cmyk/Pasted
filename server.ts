import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { handleApiRequest } from './api/index.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  // Mount the exact same self-contained API handler used on Vercel
  app.use('/api', (req, res) => {
    void handleApiRequest(req, res);
  });

  // Direct plain-text raw paste URL matching Vercel rewrite
  app.get('/paste/:id/raw', (req, res) => {
    const id = encodeURIComponent(req.params.id);
    req.url = `/api/pastes/${id}/raw`;
    (req as { originalUrl?: string }).originalUrl = `/api/pastes/${id}/raw`;
    void handleApiRequest(req, res);
  });

  // Short link HTTP 302 redirects matching Vercel rewrite
  app.get('/s/:code', (req, res) => {
    const code = encodeURIComponent(req.params.code);
    req.url = `/api/s/${code}`;
    (req as { originalUrl?: string }).originalUrl = `/api/s/${code}`;
    void handleApiRequest(req, res);
  });

  // Mount Vite middleware in dev, static dist in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WDNC server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
