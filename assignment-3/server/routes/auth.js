import { randomBytes } from 'node:crypto';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { passwordHash, requireCsrf, requireUser, verifyPassword } from '../auth.js';
import { HttpError, registerInput } from '../rules.js';

export function authRouter({ db, dummyHash, secureCookies }) {
  const router = express.Router();
  const loginLimiter = rateLimit({
    windowMs: 15 * 60_000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many sign-in attempts. Please try again in 15 minutes.' },
  });

  async function startSession(req, user) {
    await new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
    req.session.user = { id: user._id, name: user.name, role: user.role };
    req.session.csrf = randomBytes(32).toString('hex');
    return { user: req.session.user, csrf: req.session.csrf };
  }

  router.post('/login', loginLimiter, async (req, res) => {
    const { email, password } = req.body;
    if (typeof email !== 'string' || email.length > 160 || typeof password !== 'string' || password.length > 128) {
      throw new HttpError(400, 'Enter an email and password.');
    }
    const user = await db.collection('users').findOne({ _id: email.trim().toLowerCase() });
    const valid = await verifyPassword(password, user?.passwordHash || dummyHash);
    if (!user || !valid) throw new HttpError(401, 'The email or password is incorrect.');
    res.json(await startSession(req, user));
  });

  router.post('/register', loginLimiter, async (req, res) => {
    const { name, email, password } = registerInput(req.body);
    const hash = await passwordHash(password);
    // Role is always forced server-side; client-supplied roles are ignored.
    const user = { _id: email, name, passwordHash: hash, role: 'donor' };
    try {
      await db.collection('users').insertOne(user);
    } catch (error) {
      if (error?.code === 11000) throw new HttpError(409, 'An account with this email already exists.');
      throw error;
    }
    res.status(201).json(await startSession(req, user));
  });

  router.get('/session', (req, res) => {
    res.json({ user: req.session.user || null, csrf: req.session.csrf || null });
  });

  router.post('/logout', requireUser, requireCsrf, async (req, res) => {
    await new Promise((resolve, reject) => req.session.destroy(error => error ? reject(error) : resolve()));
    res.clearCookie('amanat3', { httpOnly: true, sameSite: 'lax', secure: secureCookies }).status(204).end();
  });

  return router;
}
