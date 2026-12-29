// Runs as its own process: a .docx arrives on stdin and HTML leaves on stdout.
// If a hostile file uses too much memory, only this process dies.
import { buffer } from 'node:stream/consumers';
import mammoth from 'mammoth';

const { value } = await mammoth.convertToHtml(
  { buffer: await buffer(process.stdin) },
  {
    styleMap: ['u => u'], // mammoth drops underline unless it is asked to keep it
    // The editor has no images, so they are never read.
    convertImage: mammoth.images.imgElement(() => ({ src: '' })),
  },
);
process.stdout.write(value);
