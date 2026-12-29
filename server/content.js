// What a document is allowed to contain. The import and the save route both use this,
// so nothing the editor cannot show ever reaches the database.
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { HttpError } from './errors.js';

export const extensions = [StarterKit];
const schema = getSchema(extensions);

export const EMPTY_DOCUMENT = { type: 'doc', content: [{ type: 'paragraph' }] };
const MAX_BYTES = 500_000;

export function serializeContent(content) {
  const json = JSON.stringify(content);
  if (!json || Buffer.byteLength(json) > MAX_BYTES) {
    throw new HttpError(413, 'This document is too large to save.');
  }
  try {
    if (content.type !== 'doc') throw new Error('not a document');
    schema.nodeFromJSON(content).check();
  } catch {
    throw new HttpError(400, 'The document content is not valid.');
  }
  return json;
}
