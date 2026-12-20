import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import MongoStore from 'connect-mongo';
import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import { passwordHash, requireCsrf, requireUser } from './auth.js';
import { HttpError } from './rules.js';
import { authRouter } from './routes/auth.js';
import { checkinsRouter } from './routes/checkins.js';
import { drivesRouter } from './routes/drives.js';
import { hubsRouter } from './routes/hubs.js';
import { pledgesRouter } from './routes/pledges.js';

export async function createApp({ client, db, secret, secureCookies = false, trustProxy = false }) {
  if (!secret || secret.length < 32) throw new Error('Set SESSION_SECRET to at least 32 random characters.');
  const app = express();
  const dummyHash = await passwordHash(randomBytes(24).toString('hex'));
  const store = MongoStore.create({ client, dbName: db.databaseName });
  const appDist = fileURLToPath(new URL('../dist/', import.meta.url));
  const cookie = { httpOnly: true, sameSite: 'lax', secure: secureCookies, maxAge: 8 * 3600000 };
  if (trustProxy) app.set('trust proxy', 1);
  app.use(helmet({ strictTransportSecurity: secureCookies ? undefined : false, contentSecurityPolicy: {
    directives: { 'upgrade-insecure-requests': secureCookies ? [] : null },
  } }));
  app.use('/api', express.json({ limit: '20kb' }), (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (['POST', 'PATCH', 'PUT'].includes(req.method) && (!req.is('application/json') || !req.body || Array.isArray(req.body))) {
      throw new HttpError(415, 'Send an application/json object.');
    }
    next();
  });
  app.get('/api/health', async (req, res) => {
    await db.command({ ping: 1 });
    res.json({ status: 'ok' });
  });
  app.use('/api', session({ name: 'amanat3', secret, store, resave: false, saveUninitialized: false, cookie }));
  app.use('/api/auth', authRouter({ db, dummyHash, secureCookies }));

  app.use('/api', requireUser, (req, res, next) => {
    if (['GET', 'HEAD'].includes(req.method)) return next();
    requireCsrf(req, res, next);
  });
  app.use('/api/drives', drivesRouter({ db }));
  app.use('/api/hubs', hubsRouter({ db }));
  app.use('/api/pledges', pledgesRouter({ client, db }));
  app.use('/api/check-ins', checkinsRouter({ db }));
  app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

  if (existsSync(appDist)) {
    app.use(express.static(appDist));
    app.get('/{*path}', (req, res) => res.sendFile(resolve(appDist, 'index.html')));
  }
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message, ...error.details });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
    console.error(error);
    res.status(500).json({ error: 'The registry is temporarily unavailable.' });
  });
  return app;
}
