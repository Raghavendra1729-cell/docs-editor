// Runs as its own process: a .docx arrives on stdin and HTML leaves on stdout.
// The server limits its memory and time, so a hostile file can only hurt this process.
import { buffer } from 'node:stream/consumers';
import JSZip from 'jszip';
import mammoth from 'mammoth';

const MAX_UNZIPPED_BYTES = 10_000_000;
const TOO_LARGE_EXIT_CODE = 2;

// A .docx is a zip, so a small upload can unpack into something huge. Count the real
// bytes while unpacking, because the sizes written in the zip can lie.
async function checkUnzippedSize(file) {
  const zip = await JSZip.loadAsync(file);
  let total = 0;
  for (const entry of Object.values(zip.files)) {
    await new Promise((resolve, reject) => {
      const stream = entry.nodeStream();
      stream.on('data', (chunk) => {
        total += chunk.length;
        if (total > MAX_UNZIPPED_BYTES) process.exit(TOO_LARGE_EXIT_CODE);
      });
      stream.on('error', reject);
      stream.on('end', resolve);
    });
  }
}

const file = await buffer(process.stdin);
await checkUnzippedSize(file);
const { value } = await mammoth.convertToHtml(
  { buffer: file },
  {
    styleMap: ['u => u'], // mammoth drops underline unless it is asked to keep it
    // The editor has no images, so they are never read.
    convertImage: mammoth.images.imgElement(() => ({ src: '' })),
  },
);
process.stdout.write(value);
