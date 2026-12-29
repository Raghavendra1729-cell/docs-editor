// Runs in its own thread so a hostile Word file cannot take the server's memory.
import { parentPort, workerData } from 'node:worker_threads';
import mammoth from 'mammoth';

const { value } = await mammoth.convertToHtml(
  { buffer: Buffer.from(workerData) },
  {
    styleMap: ['u => u'], // mammoth drops underline unless it is asked to keep it
    // The editor has no images, so they are never read.
    convertImage: mammoth.images.imgElement(() => ({ src: '' })),
  },
);
parentPort.postMessage(value);
