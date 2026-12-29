import { HttpError } from './errors.js';

// Every document route goes through this, so the permission rules live in one place.
export function findDocument(db, documentId, userId) {
  const row = db.prepare(`
    SELECT d.*, u.name AS owner_name,
           CASE WHEN d.owner_id = :userId THEN 'owner' ELSE s.role END AS role
    FROM documents d
    JOIN users u ON u.id = d.owner_id
    LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = :userId
    WHERE d.id = :documentId
  `).get({ documentId, userId });

  // Same answer for "does not exist" and "not yours", so ids cannot be probed.
  if (!row?.role) throw new HttpError(404, 'Document not found.');
  return row;
}

export function requireRole(document, ...allowed) {
  if (!allowed.includes(document.role)) {
    throw new HttpError(403, 'You do not have permission to do that.');
  }
}
