import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { auth, notFound, errorHandler } from './middleware/index.js';
import authRoutes from './routes/auth.js';
import contactRoutes, { lists } from './routes/contacts.js';
import campaignRoutes from './routes/campaigns.js';
import integrationRoutes from './routes/integrations.js';
import aiRoutes from './routes/ai.js';
import followUpRoutes from './routes/followups.js';
import analyticsRoutes from './routes/analytics.js';
import publicRoutes from './routes/public.js';
import emailWebhook from './webhooks/email.js';
import inboxRoutes from './routes/inbox.js';
import templateRoutes from './routes/templates.js';
import { openapi } from './docs/openapi.js';
import { queueMode } from './queues/index.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
  app.use(cors({ origin: env.clientUrl.split(',').map((s) => s.trim()), credentials: true }));
  app.use(express.json({ limit: '1mb', verify: (req, res, buf) => { req.rawBody = buf; } }));
  app.use(express.urlencoded({ extended: false, limit: '10kb' }));

  app.get('/health', (req, res) => {
    const dbOk = mongoose.connection.readyState === 1;
    res.status(dbOk ? 200 : 503).json({ status: dbOk ? 'ok' : 'degraded', db: dbOk, queue: queueMode(), uptime: process.uptime() });
  });

  const api = express.Router();
  api.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false, message: { success: false, error: 'Too many requests. Please slow down.' } }));
  const strict = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { success: false, error: 'Too many attempts. Try again in a few minutes.' } });
  api.use('/auth/login', strict); api.use('/auth/register', strict); api.use('/auth/forgot-password', strict); api.use('/auth/reset-password', strict);

  api.use('/public', publicRoutes);
  api.use('/webhooks', emailWebhook);
  api.use('/auth', (req, res, next) => (['/register', '/login', '/forgot-password', '/reset-password'].includes(req.path) ? next() : auth(req, res, next)), authRoutes);
  api.use('/contacts', auth, contactRoutes);
  api.use('/contact-lists', auth, lists);
  api.use('/campaigns', auth, campaignRoutes);
  api.use('/integrations', auth, integrationRoutes);
  api.use('/ai', auth, rateLimit({ windowMs: 60 * 1000, limit: 20, message: { success: false, error: 'AI rate limit reached. Wait a minute.' } }), aiRoutes);
  api.use('/follow-ups', auth, followUpRoutes);
  api.use('/analytics', auth, analyticsRoutes);
  api.use('/inbox', auth, inboxRoutes);
  api.use('/templates', auth, templateRoutes);
  app.use('/api/v1', api);
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
