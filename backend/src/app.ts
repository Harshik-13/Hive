import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { config } from './config';
import { requestLogger } from './middleware/requestLogger';
import { securityHeaders } from './middleware/securityHeaders';
import { globalLimiter } from './middleware/rateLimiter';
import { errorHandler } from './middleware/errorHandler';
import healthRoutes from './routes/health';
import authRoutes from './routes/auth';
import categoryRoutes from './routes/categories';
import studentRoutes from './routes/students';
import sessionRoutes from './routes/sessions';
import scanRoutes from './routes/scan';
import activityLogRoutes from './routes/activityLogs';
import notificationRoutes from './routes/notifications';
import pushRoutes from './routes/push';

import facultyRoutes from './routes/faculty';

import dashboardRoutes from './routes/dashboard';
import profileRoutes from './routes/profile';
import registrationsRoutes from './routes/registrations';

const app = express();

app.use(cors({ origin: config.cors.origins }));
app.use(express.json({ limit: '1mb' }));
app.use(securityHeaders);
app.use(requestLogger);
app.use(globalLimiter);

app.use('/api', healthRoutes);
app.use('/api', authRoutes);
app.use('/api', categoryRoutes);
app.use('/api', studentRoutes);
app.use('/api', sessionRoutes);
app.use('/api', scanRoutes);
app.use('/api', activityLogRoutes);
app.use('/api', notificationRoutes);
app.use('/api', pushRoutes);

app.use('/api', facultyRoutes);

app.use('/api', dashboardRoutes);
app.use('/api', profileRoutes);
app.use('/api', registrationsRoutes);

// 404 for unknown API routes (never fall through to SPA index.html)
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', message: 'Route not found' });
});

// Serve built React PWA in production from the same origin
const frontendDistDir = path.resolve(__dirname, '../../../../frontend/dist');
if (fs.existsSync(frontendDistDir)) {
  app.use(express.static(frontendDistDir, { index: false }));
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
}

app.use((_req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', message: 'Route not found' });
});

app.use(errorHandler);

export default app;
