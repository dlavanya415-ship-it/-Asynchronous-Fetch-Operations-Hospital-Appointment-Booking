import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAppConfig } from './src/config/appConfig.ts';
import { createDiagnosticLogger } from './src/core/logger.ts';
import { PerformanceTracker } from './src/core/performanceTracker.ts';
import { AppointmentStore } from './src/server/appointmentStore.ts';
import { createApiApp } from './src/server/createApp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer(): Promise<void> {
  const config = loadAppConfig(process.env);
  const logger = createDiagnosticLogger({ level: config.logLevel });
  const tracker = new PerformanceTracker();
  const store = new AppointmentStore({ filePath: config.dataFile, persistToDisk: true });

  const app = createApiApp({ config, store, logger, tracker });
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(config.port, '0.0.0.0', () => {
    logger.info('Server', `Listening on http://0.0.0.0:${config.port}`, {
      mode: isProduction ? 'production' : 'development',
      hospitalName: config.hospitalName,
    });
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup failure:', err);
  process.exit(1);
});
