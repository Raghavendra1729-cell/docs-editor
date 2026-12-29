import { execFile } from 'node:child_process';
import path from 'node:path';
import { generateJSON } from '@tiptap/html/server';
import { marked } from 'marked';
import { extensions, EMPTY_DOCUMENT } from './content.js';
import { HttpError } from './errors.js';

export const MAX_UPLOAD_BYTES = 1_000_000;
const MAX_HTML_LENGTH = 1_000_000;
const WORD_LIMITS = { memoryMb: 256, milliseconds: 10_000 };
// Each conversion has its own memory limit, so the number running at once needs one too.
const MAX_CONVERSIONS = 2;
let conversions = 0;
const WORD_CONVERTER = path.join(import.meta.dirname, 'docxToHtml.js');

const converters = {
  '.txt': (buffer) => textToDocument(buffer.toString('utf8')),
  '.md': (buffer) => generateJSON(marked.parse(buffer.toString('utf8')), extensions),
  '.docx': async (buffer) => {
    if (conversions >= MAX_CONVERSIONS) {
      throw new HttpError(503, 'The server is busy importing. Please try again in a moment.');
    }
    conversions += 1;
    try {
      return generateJSON(await wordToHtml(buffer), extensions);
    } finally {
      conversions -= 1;
    }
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
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'That file could not be read. Is it damaged?');
  }
}

const tooLarge = () => new HttpError(413, 'That file has too much content to import.');

// A converter that runs out of memory, time or output space counts as "too large".
// An exit code of 1 is an ordinary failure, such as a damaged file.
function wordToHtml(buffer) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      process.execPath,
      [`--max-old-space-size=${WORD_LIMITS.memoryMb}`, WORD_CONVERTER],
      { timeout: WORD_LIMITS.milliseconds, maxBuffer: MAX_HTML_LENGTH },
      (error, html) => {
        if (!error) return resolve(html);
        reject(error.code === 1 ? error : tooLarge());
      },
    );
    child.stdin.on('error', () => {}); // the callback above already reports a dead child
    child.stdin.end(buffer);
  });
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
