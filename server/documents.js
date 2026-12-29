import { Router } from 'express';
import multer from 'multer';
import { findDocument, requireRole } from './access.js';
import { EMPTY_DOCUMENT, serializeContent } from './content.js';
import { HttpError } from './errors.js';
import { importFile, MAX_UPLOAD_BYTES } from './importFile.js';
import { shareRoutes } from './shares.js';

const MAX_TITLE = 120;

export function documentRoutes(db) {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    defParamCharset: 'utf8',
  });

  function create(ownerId, title, content) {
    const { lastInsertRowid } = db.prepare(`
      INSERT INTO documents (owner_id, title, content, updated_at) VALUES (?, ?, ?, ?)
    `).run(ownerId, title, serializeContent(content), new Date().toISOString());
    return toResponse(findDocument(db, Number(lastInsertRowid), ownerId));
  }

  router.get('/', (req, res) => {
    const rows = db.prepare(`
      SELECT d.id, d.title, d.updated_at, u.name AS owner_name,
             CASE WHEN d.owner_id = :userId THEN 'owner' ELSE s.role END AS role
      FROM documents d
      JOIN users u ON u.id = d.owner_id
      LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = :userId
      WHERE d.owner_id = :userId OR s.user_id = :userId
      ORDER BY d.updated_at DESC
    `).all({ userId: req.user.id });
    res.json(rows.map(toSummary));
  });

  router.post('/', (req, res) => {
    const title = req.body?.title === undefined ? 'Untitled document' : cleanTitle(req.body.title);
    res.status(201).json(create(req.user.id, title, req.body?.content ?? EMPTY_DOCUMENT));
  });

  router.post('/import', upload.single('file'), async (req, res) => {
    const { title, content } = await importFile(req.file);
    const safeTitle = title.trim().slice(0, MAX_TITLE) || 'Imported document';
    res.status(201).json(create(req.user.id, safeTitle, content));
  });

  router.get('/:id', (req, res) => {
    res.json(toResponse(findDocument(db, Number(req.params.id), req.user.id)));
  });

  // Saves the title, the content or both. The client sends the version it last saw;
  // if someone else saved in between, nothing is overwritten and it gets a 409.
  router.put('/:id', (req, res) => {
    const document = findDocument(db, Number(req.params.id), req.user.id);
    requireRole(document, 'owner', 'editor');

    const { title, content, version } = req.body ?? {};
    if (!Number.isInteger(version)) throw new HttpError(400, 'The version number is missing.');

    const { changes } = db.prepare(`
      UPDATE documents SET title = ?, content = ?, version = version + 1, updated_at = ?
      WHERE id = ? AND version = ?
    `).run(
      title === undefined ? document.title : cleanTitle(title),
      content === undefined ? document.content : serializeContent(content),
      new Date().toISOString(),
      document.id,
      version,
    );
    if (!changes) throw new HttpError(409, 'Someone else saved a newer version of this document.');

    res.json(toSummary(findDocument(db, document.id, req.user.id)));
  });

  router.delete('/:id', (req, res) => {
    const document = findDocument(db, Number(req.params.id), req.user.id);
    requireRole(document, 'owner');
    db.prepare('DELETE FROM documents WHERE id = ?').run(document.id);
    res.status(204).end();
  });

  router.use('/:id/shares', shareRoutes(db));

  return router;
}

function cleanTitle(title) {
  const trimmed = typeof title === 'string' ? title.trim() : '';
  if (!trimmed || trimmed.length > MAX_TITLE) {
    throw new HttpError(400, `A title needs 1 to ${MAX_TITLE} characters.`);
  }
  return trimmed;
}

function toSummary(row) {
  return {
    id: row.id,
    title: row.title,
    role: row.role,
    ownerName: row.owner_name,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

function toResponse(row) {
  return { ...toSummary(row), content: JSON.parse(row.content) };
}
