import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import { config } from './config.js';
import { runMigrations } from './db/migrate.js';
import { authMiddleware } from './middleware/auth.js';
import { rateLimitMiddleware } from './middleware/rateLimit.js';
import { errorHandler } from './middleware/errorHandler.js';

import projectsRouter from './routes/projects.js';
import sessionsRouter from './routes/sessions.js';
import eventsRouter from './routes/events.js';
import analyticsRouter from './routes/analytics.js';
import replayRouter from './routes/replay.js';
import flagsRouter from './routes/flags.js';
import retentionRouter from './routes/retention.js';
import safetyRouter from './routes/safety.js';
import divergencesRouter from './routes/divergences.js';

const app = express();

// Global middleware
app.use(cors());
app.use(helmet());
app.use(morgan('short'));
app.use(express.json({ limit: '5mb' }));

// Health check (no auth)
app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Project creation is unauthenticated (for initial setup)
app.use('/api/v1/projects', projectsRouter);

// All other routes require authentication
app.use('/api/v1', authMiddleware);
app.use('/api/v1', rateLimitMiddleware);

// Mount routes
app.use('/api/v1/sessions', sessionsRouter);
app.use('/api/v1/events', eventsRouter);
app.use('/api/v1/analytics', analyticsRouter);
app.use('/api/v1/replay', replayRouter);
app.use('/api/v1/flags', flagsRouter);
app.use('/api/v1/retention', retentionRouter);
app.use('/api/v1/safety', safetyRouter);
app.use('/api/v1/divergences', divergencesRouter);

// Error handler
app.use(errorHandler);

async function start() {
  console.log('Running database migrations...');
  await runMigrations();

  app.listen(config.port, () => {
    console.log(`AgentWatch API running on port ${config.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start API:', err);
  process.exit(1);
});
