import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { HttpError } from './errors.js';
import { checkPassword } from './passwords.js';

const COOKIE = 'session';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function authRoutes(db) {
  const router = Router();
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  };

  router.post('/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      throw new HttpError(400, 'Enter an email and a password.');
    }
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
    if (!user || !checkPassword(password, user.password_hash)) {
      throw new HttpError(401, 'Wrong email or password.');
    }
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
      .run(token, user.id, Date.now() + WEEK_MS);
    res.cookie(COOKIE, token, { ...cookieOptions, maxAge: WEEK_MS });
    res.json({ id: user.id, email: user.email, name: user.name });
  });

  router.post('/logout', (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(req.cookies[COOKIE] ?? '');
    res.clearCookie(COOKIE, cookieOptions);
    res.status(204).end();
  });

  router.get('/me', requireUser(db), (req, res) => res.json(req.user));

  return router;
}

export function requireUser(db) {
  const findUser = db.prepare(`
    SELECT users.id, users.email, users.name
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token = ? AND sessions.expires_at > ?
  `);
  return (req, _res, next) => {
    const user = findUser.get(req.cookies[COOKIE] ?? '', Date.now());
    if (!user) throw new HttpError(401, 'Please sign in.');
    req.user = { ...user };
    next();
  };
}
