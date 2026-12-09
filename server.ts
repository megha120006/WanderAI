import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { seedDatabase } from './src/db/seed.ts';
import { createApiRouter } from './src/server/routes.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  // Ensure SQLite schema is initialized and curated student places/trips are seeded
  seedDatabase(false);

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createApiRouter());

  // Structured API error handler
  app.use(
    '/api',
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('API Error:', err);
      const message = err instanceof Error ? err.message : 'Internal server error';
      res.status(500).json({ error: message });
    }
  );

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run the build first (bun run build).');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Travel Planner server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
