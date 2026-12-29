import { Router } from 'express';
import { findDocument, requireRole } from './access.js';
import { HttpError } from './errors.js';

// Only the owner can see or change who has access.
export function shareRoutes(db) {
  const router = Router({ mergeParams: true });

  router.use((req, _res, next) => {
    req.document = findDocument(db, Number(req.params.id), req.user.id);
    requireRole(req.document, 'owner');
    next();
  });

  function listShares(documentId) {
    return db.prepare(`
      SELECT u.id AS userId, u.name, u.email, s.role
      FROM shares s JOIN users u ON u.id = s.user_id
      WHERE s.document_id = ? ORDER BY u.name
    `).all(documentId);
  }

  router.get('/', (req, res) => res.json(listShares(req.document.id)));

  // Sharing again with the same person changes their role.
  router.post('/', (req, res) => {
    const { email, role } = req.body ?? {};
    if (role !== 'viewer' && role !== 'editor') {
      throw new HttpError(400, 'Role must be viewer or editor.');
    }
    const user = db.prepare('SELECT id FROM users WHERE email = ?')
      .get(String(email ?? '').trim().toLowerCase());
    if (!user) throw new HttpError(404, 'No user has that email.');
    if (user.id === req.user.id) throw new HttpError(400, 'You already own this document.');

    db.prepare(`
      INSERT INTO shares (document_id, user_id, role) VALUES (?, ?, ?)
      ON CONFLICT (document_id, user_id) DO UPDATE SET role = excluded.role
    `).run(req.document.id, user.id, role);
    res.status(201).json(listShares(req.document.id));
  });

  router.delete('/:userId', (req, res) => {
    db.prepare('DELETE FROM shares WHERE document_id = ? AND user_id = ?')
      .run(req.document.id, Number(req.params.userId));
    res.json(listShares(req.document.id));
  });

  return router;
}
