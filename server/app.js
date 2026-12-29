import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import multer from 'multer';
import { authRoutes, requireUser } from './auth.js';
import { openDatabase } from './db.js';
import { documentRoutes } from './documents.js';

const DIST = path.join(import.meta.dirname, '..', 'dist');

export function createApp({ databaseFile }) {
  const db = openDatabase(databaseFile);
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '600kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes(db));
  app.use('/api/documents', requireUser(db), documentRoutes(db));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  app.use(express.static(DIST));

  app.use((error, _req, res, _next) => {
    if (error instanceof multer.MulterError) {
      const tooBig = error.code === 'LIMIT_FILE_SIZE';
      return res.status(tooBig ? 413 : 400).json({
        error: tooBig ? 'The file must be 1 MB or smaller.' : 'That upload was not accepted.',
      });
    }
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'This document is too large to save.' });
    }
    const status = error.status ?? 500;
    if (status === 500) console.error(error);
    res.status(status).json({ error: status === 500 ? 'Something went wrong.' : error.message });
  });

  return app;
}
