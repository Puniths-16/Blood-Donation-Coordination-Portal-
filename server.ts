import 'dotenv/config';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  initializeDatabase,
  syncAllBloodReportFreshness,
  syncAllRequestPriorities,
} from './server/db.ts';
import { adminRouter } from './server/routes/adminRoutes.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { donorRouter } from './server/routes/donorRoutes.ts';
import { hospitalRouter } from './server/routes/hospitalRoutes.ts';
import { notificationRouter } from './server/routes/notificationRoutes.ts';
import { paymentRouter } from './server/routes/paymentRoutes.ts';
import { profileRouter } from './server/routes/profileRoutes.ts';
import { requestRouter } from './server/routes/requestRoutes.ts';

async function startServer(): Promise<void> {
  initializeDatabase();

  // Periodic server-side freshness & dynamic request priority sweep
  const maintenanceTimer = setInterval(() => {
    try {
      syncAllBloodReportFreshness();
      syncAllRequestPriorities();
    } catch (err) {
      console.error('[Scheduled Monitor Error]', err);
    }
  }, 60 * 60 * 1000);
  maintenanceTimer.unref();

  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Increment 1–5 Complete API Routes
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', increment: 5 });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/donor', donorRouter);
  app.use('/api/requests', requestRouter);
  app.use('/api/hospital', hospitalRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/notifications', notificationRouter);
  app.use('/api/payments', paymentRouter);

  // Return structured JSON 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Centralized API error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[Server Error]', err);
    res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Application build not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Blood Donation Coordination Portal server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
