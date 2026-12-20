import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import MongoStore from 'connect-mongo';
import express from 'express';
import session from 'express-session';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { passwordHash, requireCoordinator, requireCsrf, requireUser, verifyPassword } from './auth.js';
import { changePledge, listDrives, record, reference, windowCounts } from './registry.js';
import { HUBS, HUB_BY_ID } from '../shared/constants.js';
import { dateField, driveInput, HttpError } from './rules.js';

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
    if (['POST', 'PATCH'].includes(req.method) && (!req.is('application/json') || !req.body || Array.isArray(req.body))) {
      throw new HttpError(415, 'Send an application/json object.');
    }
    next();
  });
  app.get('/api/health', async (req, res) => {
    await db.command({ ping: 1 });
    res.json({ status: 'ok' });
  });
  app.use('/api', session({ name: 'amanat3', secret, store, resave: false, saveUninitialized: false, cookie }));
  app.post('/api/auth/login', rateLimit({
    windowMs: 15 * 60_000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many sign-in attempts. Please try again in 15 minutes.' },
  }), async (req, res) => {
    const { email, password } = req.body;
    if (typeof email !== 'string' || email.length > 160 || typeof password !== 'string' || password.length > 128) {
      throw new HttpError(400, 'Enter an email and password.');
    }
    const user = await db.collection('users').findOne({ _id: email.trim().toLowerCase() });
    const valid = await verifyPassword(password, user?.passwordHash || dummyHash);
    if (!user || !valid) throw new HttpError(401, 'The email or password is incorrect.');
    await new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
    req.session.user = { id: user._id, name: user.name, role: user.role };
    req.session.csrf = randomBytes(32).toString('hex');
    res.json({ user: req.session.user, csrf: req.session.csrf });
  });
  app.get('/api/auth/session', (req, res) => {
    res.json({ user: req.session.user || null, csrf: req.session.csrf || null });
  });

  app.use('/api', requireUser, (req, res, next) => {
    if (['GET', 'HEAD'].includes(req.method)) return next();
    requireCsrf(req, res, next);
  });
  app.post('/api/auth/logout', async (req, res) => {
    await new Promise((resolve, reject) => req.session.destroy(error => error ? reject(error) : resolve()));
    res.clearCookie('amanat3', { httpOnly: true, sameSite: 'lax', secure: secureCookies }).status(204).end();
  });

  app.get('/api/drives', async (req, res) => res.json({ drives: await listDrives(db) }));
  app.post('/api/drives', requireCoordinator, async (req, res) => {
    const drive = { _id: reference('DRV'), ...driveInput(req.body), openingUnits: 0, createdAt: new Date() };
    await db.collection('drives').insertOne(drive);
    res.status(201).json({ drive: record(drive) });
  });
  app.get('/api/hubs', (req, res) => res.json({ hubs: HUBS }));
  app.get('/api/hubs/:hub/windows', async (req, res) => {
    if (!Object.hasOwn(HUB_BY_ID, req.params.hub)) throw new HttpError(404, 'Hub not found.');
    const date = dateField(req.query.date);
    const exclude = typeof req.query.pledge === 'string' ? await db.collection('pledges')
      .findOne({ _id: req.query.pledge, owner: req.session.user.id }) : null;
    res.json({ windows: await windowCounts(db, req.params.hub, date, exclude?._id) });
  });

  app.get('/api/pledges', async (req, res) => {
    const pledges = await db.collection('pledges').find({ owner: req.session.user.id }).sort({ createdAt: -1 }).toArray();
    res.json({ pledges: pledges.map(record) });
  });
  app.post('/api/pledges', async (req, res) => {
    res.status(201).json({ pledge: await changePledge(client, db, req.session.user, 'create', req.body) });
  });
  app.patch('/api/pledges/:id', async (req, res) => {
    res.json({ pledge: await changePledge(client, db, req.session.user, 'edit', req.body, req.params.id) });
  });
  app.delete('/api/pledges/:id', async (req, res) => {
    await changePledge(client, db, req.session.user, 'delete', {}, req.params.id);
    res.status(204).end();
  });

  app.get('/api/check-ins', requireCoordinator, async (req, res) => {
    const filter = { owner: { $ne: null } };
    if (req.query.hub) {
      if (typeof req.query.hub !== 'string' || !Object.hasOwn(HUB_BY_ID, req.query.hub)) throw new HttpError(422, 'Choose a hub.');
      filter.hub = req.query.hub;
    }
    const queue = await db.collection('pledges').find(filter, {
      projection: { name: 1, driveId: 1, hub: 1, date: 1, slot: 1, quantity: 1, status: 1, receivedAt: 1 },
    }).sort({ date: 1, slot: 1, _id: 1 }).toArray();
    res.json({ queue: queue.map(record) });
  });
  app.patch('/api/check-ins/:id', requireCoordinator, async (req, res) => {
    if (req.body.status !== 'received') throw new HttpError(422, 'Check-in status must be received.');
    const { id } = req.params;
    const filter = { _id: id, owner: { $ne: null } };
    const receivedAt = new Date();
    const pledge = await db.collection('pledges').findOneAndUpdate({ ...filter, status: 'reserved' },
      { $set: { status: 'received', receivedAt, receivedBy: req.session.user.id } }, { returnDocument: 'after' });
    if (!pledge) {
      if (!await db.collection('pledges').findOne(filter, { projection: { _id: 1 } })) throw new HttpError(404, 'Pledge not found.');
      throw new HttpError(409, 'This pledge has already been checked in.');
    }
    res.json({ id, status: 'received', receivedAt });
  });
  app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));
  if (existsSync(appDist)) app.use(express.static(appDist));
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
