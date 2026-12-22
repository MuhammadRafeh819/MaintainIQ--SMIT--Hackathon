import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import healthRoutes from './modules/health/health.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import assetsRoutes from './modules/assets/assets.routes.js';
import publicRoutes from './modules/public/public.routes.js';
import issuesRoutes from './modules/issues/issues.routes.js';
import maintenanceRoutes from './modules/maintenance/maintenance.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import settingsRoutes from './modules/settings/settings.routes.js';
import analyticsRoutes from './modules/analytics/analytics.routes.js';
import { uploadsDir } from './middleware/upload.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { logger } from './lib/logger.js';

const app = express();

app.set('trust proxy', 1); // behind Render/Railway/Vercel proxy
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () =>
    logger.info(
      { method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - start },
      'request',
    ),
  );
  next();
});

// Only our own frontend may call this API from a browser.
// credentials:true lets the httpOnly refresh cookie travel.
// On Vercel the frontend and API share one origin (same-origin calls
// skip CORS entirely); CLIENT_URL plus Vercel's own deployment URLs
// are allowed so preview deployments and reset-link origins work too.
const allowedOrigins = new Set(
  [
    env.CLIENT_URL,
    env.VERCEL_URL && `https://${env.VERCEL_URL}`,
    env.VERCEL_PROJECT_PRODUCTION_URL &&
      `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`,
  ].filter(Boolean),
);
app.use(
  cors({
    origin: (origin, callback) =>
      callback(null, !origin || allowedOrigins.has(origin)),
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());
// Evidence photos (dev: local disk; deploy: object storage).
app.use('/uploads', express.static(uploadsDir));

app.use('/api/v1/health', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/assets', assetsRoutes);
app.use('/api/v1/public', publicRoutes);
app.use('/api/v1/issues', issuesRoutes);
app.use('/api/v1/maintenance', maintenanceRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/v1/settings', settingsRoutes);
app.use('/api/v1/analytics', analyticsRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
