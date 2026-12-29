import path from 'node:path';
import { generateJSON } from '@tiptap/html/server';
import mammoth from 'mammoth';
import { marked } from 'marked';
import { extensions, EMPTY_DOCUMENT } from './content.js';
import { HttpError } from './errors.js';

export const MAX_UPLOAD_BYTES = 1_000_000;

const converters = {
  '.txt': (buffer) => textToDocument(buffer.toString('utf8')),
  '.md': (buffer) => generateJSON(marked.parse(buffer.toString('utf8')), extensions),
  '.docx': async (buffer) => {
    // mammoth drops underline unless it is asked to keep it.
    const { value: html } = await mammoth.convertToHtml({ buffer }, { styleMap: ['u => u'] });
    return generateJSON(html, extensions);
  },
};

export async function importFile(file) {
  if (!file) throw new HttpError(400, 'Choose a file to import.');

  const extension = path.extname(file.originalname).toLowerCase();
  const convert = converters[extension];
  if (!convert) throw new HttpError(415, 'Only .txt, .md and .docx files can be imported.');

  try {
    const content = await convert(file.buffer);
    const title = path.basename(file.originalname, path.extname(file.originalname));
    return { title, content: content.content?.length ? content : EMPTY_DOCUMENT };
  } catch {
    throw new HttpError(400, 'That file could not be read. Is it damaged?');
  }
}

// Plain text keeps its line breaks: one line becomes one paragraph.
function textToDocument(text) {
  const lines = text.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
  return {
    type: 'doc',
    content: lines.map((line) =>
      line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' },
    ),
  };
}
