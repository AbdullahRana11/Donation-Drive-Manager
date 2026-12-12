import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError } from './rules.js';

const derive = promisify(scrypt);

export async function passwordHash(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password, salt, 64);
  return salt + ':' + hash.toString('hex');
}

export async function verifyPassword(password, encoded) {
  const [salt, hash] = encoded.split(':');
  return timingSafeEqual(await derive(password, salt, 64), Buffer.from(hash, 'hex'));
}

export function requireUser(req, res, next) {
  if (!req.session.user) throw new HttpError(401, 'Sign in to continue.');
  next();
}

export function requireCoordinator(req, res, next) {
  if (req.session.user.role !== 'coordinator') throw new HttpError(403, 'This action requires a coordinator account.');
  next();
}

export function requireCsrf(req, res, next) {
  const received = Buffer.from(req.get('X-CSRF-Token') || '');
  const expected = Buffer.from(req.session.csrf || '');
  if (!expected.length || received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new HttpError(403, 'Your form has expired. Refresh and try again.');
  }
  next();
}
