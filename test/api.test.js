import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import JSZip from 'jszip';
import { createApp } from '../server/app.js';

let server;
let base;

before(async () => {
  server = createApp({ databaseFile: ':memory:' }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://localhost:${server.address().port}/api`;
});

after(() => server.close());

// Signs in and returns a small client that sends that user's cookie.
async function signIn(name) {
  const res = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${name}@demo.test`, password: 'demo1234' }),
  });
  const cookie = res.headers.get('set-cookie').split(';')[0];

  return async (method, url, body) => {
    const isForm = body instanceof FormData;
    const response = await fetch(base + url, {
      method,
      headers: { cookie, ...(body && !isForm && { 'Content-Type': 'application/json' }) },
      body: isForm || !body ? body : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
}

const paragraph = (text) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text, marks: [{ type: 'bold' }] }] }],
});

function upload(name, data) {
  const form = new FormData();
  form.append('file', new Blob([data]), name);
  return form;
}

test('sharing decides who can read, edit and manage a document', async () => {
  const [alice, bob, carol] = await Promise.all(['alice', 'bob', 'carol'].map(signIn));
  const { body: doc } = await alice('POST', '/documents', { title: 'Plan' });
  const url = `/documents/${doc.id}`;

  assert.equal((await bob('GET', url)).status, 404);

  await alice('POST', `${url}/shares`, { email: 'bob@demo.test', role: 'viewer' });
  assert.equal((await bob('GET', url)).body.role, 'viewer');
  assert.equal((await bob('PUT', url, { title: 'Bob was here', version: 1 })).status, 403);

  await alice('POST', `${url}/shares`, { email: 'bob@demo.test', role: 'editor' });
  assert.equal((await bob('PUT', url, { content: paragraph('hi'), version: 1 })).status, 200);
  assert.equal((await bob('DELETE', url)).status, 403);
  assert.equal((await bob('GET', `${url}/shares`)).status, 403);
  assert.equal((await carol('GET', url)).status, 404);

  const { body: bobsList } = await bob('GET', '/documents');
  assert.equal(bobsList.find((d) => d.id === doc.id).ownerName, 'Alice');
});

test('formatting survives a save, and an old version cannot overwrite a newer one', async () => {
  const alice = await signIn('alice');
  const { body: doc } = await alice('POST', '/documents');
  const url = `/documents/${doc.id}`;

  await alice('PUT', url, { content: paragraph('first'), version: 1 });
  const stale = await alice('PUT', url, { content: paragraph('second'), version: 1 });

  assert.equal(stale.status, 409);
  assert.deepEqual((await alice('GET', url)).body.content, paragraph('first'));
});

test('bad input is rejected', async () => {
  const alice = await signIn('alice');
  const { body: doc } = await alice('POST', '/documents');
  const url = `/documents/${doc.id}`;
  const script = { type: 'doc', content: [{ type: 'script' }] };

  assert.equal((await alice('PUT', url, { content: script, version: 1 })).status, 400);
  assert.equal((await alice('PUT', url, { title: '   ', version: 1 })).status, 400);
  assert.equal((await alice('POST', '/documents/import', upload('a.pdf', 'x'))).status, 415);
  assert.equal((await alice('POST', '/documents/import', upload('a.docx', 'x'))).status, 400);
  const big = 'x'.repeat(1_100_000);
  assert.equal((await alice('POST', '/documents/import', upload('a.txt', big))).status, 413);
});

test('a markdown file becomes a formatted document', async () => {
  const alice = await signIn('alice');
  const markdown = '# Notes\n\n- **one**\n- two\n\n<script>alert(1)</script>';

  const { status, body } = await alice('POST', '/documents/import', upload('Notes.md', markdown));

  assert.equal(status, 201);
  assert.equal(body.title, 'Notes');
  assert.deepEqual(body.content.content.map((node) => node.type).slice(0, 2), [
    'heading',
    'bulletList',
  ]);
  assert.ok(!JSON.stringify(body.content).includes('alert'));
});

test('a Word file keeps headings, lists and underline', async () => {
  const alice = await signIn('alice');
  const file = await readFile(new URL('./files/notes.docx', import.meta.url));

  const { body } = await alice('POST', '/documents/import', upload('notes.docx', file));
  const json = JSON.stringify(body.content);

  for (const expected of ['heading', 'bulletList', 'orderedList', 'underline']) {
    assert.ok(json.includes(expected), `missing ${expected}`);
  }
});

test('a Word file that unpacks to something huge is refused', async () => {
  const alice = await signIn('alice');
  const zip = new JSZip();
  zip.file('word/document.xml', 'a'.repeat(20_000_000));
  const bomb = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });

  assert.ok(bomb.length < 1_000_000);
  assert.equal((await alice('POST', '/documents/import', upload('bomb.docx', bomb))).status, 413);
});

test('a Word file that multiplies while converting is refused', async () => {
  const alice = await signIn('alice');
  // One long footnote, referenced thousands of times.
  const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const run = (xml) => `<w:p><w:r>${xml}</w:r></w:p>`;
  const zip = new JSZip();
  zip.file(
    'word/document.xml',
    `<w:document ${w}><w:body>${run('<w:footnoteReference w:id="1"/>').repeat(5000)}</w:body></w:document>`,
  );
  zip.file(
    'word/footnotes.xml',
    `<w:footnotes ${w}><w:footnote w:id="1">${run(`<w:t>${'a'.repeat(100_000)}</w:t>`)}</w:footnote></w:footnotes>`,
  );
  const file = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });

  assert.equal((await alice('POST', '/documents/import', upload('notes.docx', file))).status, 413);
  assert.equal((await alice('GET', '/documents')).status, 200); // server is still up
});

test('only a few Word files are converted at the same time', async () => {
  const alice = await signIn('alice');
  const file = await readFile(new URL('./files/notes.docx', import.meta.url));
  const send = () => alice('POST', '/documents/import', upload('notes.docx', file));

  const statuses = (await Promise.all(Array.from({ length: 6 }, send))).map((r) => r.status);

  assert.ok(statuses.includes(201) && statuses.includes(503), String(statuses));
  assert.equal((await send()).status, 201); // the slots are free again
});
