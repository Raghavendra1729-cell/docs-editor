import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { generateJSON } from '@tiptap/html/server';
import JSZip from 'jszip';
import { marked } from 'marked';
import { extensions, EMPTY_DOCUMENT } from './content.js';
import { HttpError } from './errors.js';

export const MAX_UPLOAD_BYTES = 1_000_000;
const MAX_UNZIPPED_BYTES = 10_000_000;
const MAX_HTML_LENGTH = 1_000_000;
const WORD_LIMITS = { memoryMb: 256, milliseconds: 10_000 };

const converters = {
  '.txt': (buffer) => textToDocument(buffer.toString('utf8')),
  '.md': (buffer) => generateJSON(marked.parse(buffer.toString('utf8')), extensions),
  '.docx': async (buffer) => {
    await checkUnzippedSize(buffer);
    const html = await wordToHtml(buffer);
    if (html.length > MAX_HTML_LENGTH) throw tooLarge();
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
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'That file could not be read. Is it damaged?');
  }
}

const tooLarge = () => new HttpError(413, 'That file has too much content to import.');

// A .docx is a zip, so a small upload can unpack into something huge. Count the real
// bytes while unpacking (the sizes written in the zip can lie) and stop at the limit.
async function checkUnzippedSize(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  let total = 0;
  for (const entry of Object.values(zip.files)) {
    await new Promise((resolve, reject) => {
      const stream = entry.nodeStream();
      stream.on('data', (chunk) => {
        total += chunk.length;
        if (total > MAX_UNZIPPED_BYTES) {
          stream.pause();
          reject(tooLarge());
        }
      });
      stream.on('error', reject);
      stream.on('end', resolve);
    });
  }
}

function wordToHtml(buffer) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./docxWorker.js', import.meta.url), {
      workerData: buffer,
      resourceLimits: { maxOldGenerationSizeMb: WORD_LIMITS.memoryMb },
    });
    const timer = setTimeout(() => {
      reject(tooLarge());
      worker.terminate();
    }, WORD_LIMITS.milliseconds);
    worker.once('message', resolve);
    worker.once('error', (error) => {
      reject(error.code === 'ERR_WORKER_OUT_OF_MEMORY' ? tooLarge() : error);
    });
    worker.once('exit', () => {
      clearTimeout(timer);
      reject(new Error('The conversion stopped early.')); // ignored if already settled
    });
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
