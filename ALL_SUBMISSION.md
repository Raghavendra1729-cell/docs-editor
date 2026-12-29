# Docs editor: full submission

| What              | Link |
|-------------------|------|
| Live app          | https://ajaia-assesment.duckdns.org |
| Source code       | https://github.com/Raghavendra1729-cell/docs-editor |
| Walkthrough video | https://drive.google.com/file/d/1dLhwjgine6YYarWOXX0YOCf2tzhMhWRq/view?usp=sharing |

Demo accounts: `alice@demo.test`, `bob@demo.test`, `carol@demo.test`, password `demo1234`.

## Status

**Working:** create, rename, edit, format, save, reopen, delete, import `.txt` / `.md` /
`.docx`, share as viewer or editor, remove access, and a warning when two people save over
each other.

**Not included:** live co-editing, export, version history, comments and sign up.

**Next, with another 2 to 4 hours:** listed at the end of the setup section below.

## Setup and usage

A small document editor. You can write and format documents in the browser, import
existing files, and share a document with another user.

Live: https://ajaia-assesment.duckdns.org

### Demo accounts

All accounts use the password `demo1234`. The login page also has one-click buttons.

| Name  | Email            |
|-------|------------------|
| Alice | alice@demo.test  |
| Bob   | bob@demo.test    |
| Carol | carol@demo.test  |

### Run it locally

You need Node 24 or newer. There is no database to install.

```bash
npm ci
npm run build
npm start
```

Open http://localhost:3000. Data is saved in `data/docs.db`.

For development with live reload, run `npm run dev:api` and `npm run dev:web` in two
terminals and open the address that Vite prints.

With Docker:

```bash
docker build -t docs-editor .
docker run -p 3000:3000 -v docs-data:/data docs-editor
```

The session cookie is HTTPS only inside the container. Chrome and Firefox still allow
it on `localhost`, but put HTTPS in front for any other address.

### Deployment

The live copy runs in Docker on a small Ubuntu server, behind Caddy for HTTPS.
`deploy/compose.yml` starts the app with a memory and CPU limit, and
`deploy/docs.caddy.template` is the site block for Caddy.

```bash
docker compose -f deploy/compose.yml -p docs-editor up -d --build
```

### Tests

```bash
npm test
```

The tests start the real server with an in-memory database and check sharing
permissions, saving, bad input and file import.

### What you can do

- Create, rename and delete documents
- Format with bold, italic, underline, three heading sizes, bulleted and numbered lists
- Autosave, plus Ctrl+S or Cmd+S
- Import `.txt`, `.md` or `.docx` (up to 1 MB) as a new document
- Share by email as viewer or editor, change the role, or remove access
- See your own documents and documents shared with you in separate lists

### Try the sharing flow

1. Sign in as Alice, create a document and press **Share**.
2. Add `bob@demo.test` with "Can view".
3. In a private window, sign in as Bob. The document is under "Shared with you" and
   is read only.
4. As Alice, share again with "Can edit". Bob reloads and can now type.
5. Keep both windows open and type in both. The second person to save is told about
   it and can keep their text as a copy.

### Limits

- No live co-editing. Two people editing at once get the warning above instead.
- Import keeps text, headings, lists and basic formatting. Images, tables, colours
  and page layout are dropped.
- A Word file that unpacks to more than 10 MB is refused, and only two Word files are
  converted at the same time.
- Accounts are seeded. There is no sign up or password reset, and no limit on login
  attempts.
- A new role reaches the other person when they reload the document.

### With another 2 to 4 hours

1. Export a document as Markdown or PDF.
2. Version history, so an earlier save can be restored.
3. Links and tables in the toolbar.
4. A limit on login attempts and real sign up.

## Architecture note

### Shape

```
Browser (React + TipTap)
        |  JSON over HTTP, session cookie
Express server  ->  SQLite file
        |
serves the built frontend too
```

It is one process and one database file, so it is easy to run, deploy and explain.

### What I put first

1. **Editing that does not lose work.** Autosave, a clear save status, saving when you
   leave the page, and a warning before closing with unsaved text.
2. **Sharing rules checked on the server.** The UI hides buttons, but the server is
   what decides.
3. **Import that keeps structure**, not just text.

I left out live co-editing. Doing it properly needs a CRDT and WebSockets, which would
have taken most of the time and left the rest weak.

### Decisions

**TipTap for the editor.** Writing a rich text editor on `contenteditable` is very
error prone. TipTap (built on ProseMirror) handles that, and only the toolbar is custom.

**Documents are stored as JSON, not HTML.** The server checks every save against the
editor's schema, so unknown nodes such as scripts are refused. Imported Markdown and
Word files are turned into the same JSON. Word conversion runs in a separate process with
memory, time and output limits, at most two at a time, so a hostile file cannot crash the server.

**A version number on each document.** A save sends the version it started from. The
update only happens if that is still the current version, otherwise the server answers
409 and nothing is overwritten.

**One permission function.** `server/access.js` returns the document with the user's
role (owner, editor or viewer). A user with no role gets 404, the same as a missing
document.

| Action              | Owner | Editor | Viewer |
|---------------------|-------|--------|--------|
| Read                | yes   | yes    | yes    |
| Edit and rename     | yes   | yes    | no     |
| Share and delete    | yes   | no     | no     |

**SQLite.** Enough for this size, with real relations between users, documents and
shares. It uses the SQLite that ships with Node, so nothing native has to be compiled.

**Simple login.** Seeded users, passwords hashed with scrypt, a random session token in
an HttpOnly, SameSite cookie.

### Code layout

```
server/   app.js, auth.js, documents.js, shares.js, access.js,
          content.js (schema check), importFile.js, docxToHtml.js, db.js
src/      pages/, components/, useAutosave.js, api.js
test/     api.test.js
```

### What would change at a larger size

Postgres in place of SQLite, object storage for uploads, and Yjs for live co-editing.

## AI workflow note

### Tools Used

- **Claude Code (Anthropic)** in the terminal for design iteration, implementation, refactoring, testing, and initial documentation drafts.
- **Automated commit-time security review** (Claude Code security plugin) to catch vulnerabilities as changes were committed.
- **Headless Brave browser** (run with an isolated profile) for automated end-to-end verification and responsive screenshot checks.

---

### Step-by-Step Workflow

#### 1. Framing scope, priorities, and architecture before writing code
I started by giving Claude Code the full assignment brief along with explicit constraints: keep the stack simple, run everything from a single process with zero paid dependencies, and optimize for depth in core workflows over feature count. Together we locked the product slice before generating code:
- **Reliability first:** Rich-text editing (bold, italic, underline, headings, bulleted/numbered lists) via TipTap + React, debounced autosave, and optimistic version checks (`409` conflict recovery) instead of partial live co-editing.
- **Server-enforced access control:** Seeded demo accounts (`alice`, `bob`, `carol`), `owner`/`editor`/`viewer` roles checked in one place (`server/access.js`), returning `404` for unauthorized IDs so document IDs cannot be probed.
- **Structured, safe storage & import:** Store TipTap JSON validated against the ProseMirror schema (`server/content.js`), and convert `.txt`, `.md`, and `.docx` uploads (up to 1 MB) into that same validated format.
- **Simple persistence & deployment:** Node's built-in SQLite (no native compilation or external DB setup) and a `Dockerfile` serving the built Vite frontend from Express.

#### 2. Building the vertical slice with tests alongside code
Claude Code generated the Express API, SQLite schema, TipTap schema validator, file import converters (`marked` and `mammoth`), React frontend, and an initial suite of real-server API tests (`node:test` against an in-memory SQLite database). Writing tests alongside the routes immediately validated role boundaries, formatting persistence, optimistic locking, and bad-input rejection.

#### 3. First browser run, visual review, and code cleanup
Before accepting the initial build, I had it run the real app end-to-end in a headless browser and inspect rendered screenshots alongside the generated code. That pass surfaced four real issues—dropped underlines on `.docx` import, an unrealistic macOS-generated `.docx` test file, awkward React state updates for document versions, and loose list spacing—all of which were fixed and backed by tests.

#### 4. Iterative security hardening of `.docx` import (4 passes)
Because `.docx` files are ZIP archives containing XML, commit-time security reviews flagged stacked Denial-of-Service risks in `server/importFile.js`. Rather than patching superficially, I worked through each finding with stress tests over four focused commits—rejecting an intermediate worker-thread design after a test proved it could still crash the server—until conversion ran safely inside a bounded child process with a concurrency cap.

#### 5. Final code review, error-path UX fixes, and production parity check
When evaluating optional stretch features, I intentionally declined adding another half-finished feature (since `viewer`/`editor`/`owner` roles already covered role-based sharing) and instead spent a final pass auditing error paths and UX polish. That pass caught silent data loss on failed saves, missing error feedback, and a title-blur bug—all fixed and re-verified against the production build (`dist/` served by Express) in both automated tests and headless browser runs.

---

### Where AI Materially Sped Up Delivery

- **Project setup & plumbing:** Express 5 routes, SQLite schema, session auth with `scrypt` + `HttpOnly`/`SameSite` cookies, and Docker packaging.
- **Format conversion pipelines:** Translating `.txt`, Markdown (`marked`), and Word (`.docx` via `mammoth`) into schema-validated TipTap JSON.
- **Tests written next to features:** Fast turnaround adding adversarial tests (ZIP bombs, XML footnote amplification, concurrency spikes) right after each fix.
- **Automated browser verification:** Driving complete multi-user flows (sharing, role upgrades, revoking access mid-edit, conflict handling) in headless Brave instead of manually repeating clicks after every change.

---

### AI Output Changed, Refined, or Rejected (Before -> After)

#### 1. Word import lost underline formatting
- **Initial AI output:** Used `mammoth.convertToHtml` with default settings, which silently strip underline tags.
- **How it was caught:** Live browser check importing a `.docx` file.
- **Change made:** Added `styleMap: ['u => u']` in `server/docxToHtml.js` and added a regression test in `test/api.test.js` asserting headings, bullet lists, numbered lists, and underline survive import.

#### 2. Unrealistic `.docx` test fixture
- **Initial AI output:** Generated a test `.docx` using a macOS utility that emitted lists as plain text rather than native Word list styles, which masked list-conversion behavior.
- **Change made:** Replaced it with a proper Word document (`test/files/notes.docx`) using genuine Word heading, list, and underline styles.

#### 3. Awkward React version tracking
- **Initial AI output:** Set and mutated the document version inside React `useState`.
- **Change made:** Refactored to pass `loadedVersion` into `src/useAutosave.js`, which holds `version` in a `useRef`, debounces edits (`800ms`), and serializes saves so a single browser tab never conflicts with itself.

#### 4. Unsafe `.docx` parsing — including a rejected worker-thread fix
- **Initial AI output:** Converted uploaded `.docx` buffers directly in the main Express process with no unzipped size limit, memory limit, timeout, or concurrency cap.
- **Iteration 1 (ZIP bomb):** Added a streaming `10 MB` unzipped-byte check via `jszip` (counting actual inflated bytes rather than trusting ZIP headers) and disabled image inlining (`convertImage` returning empty `src`), backed by a 20 MB XML-in-zip test (`413`).
- **Iteration 2 (XML expansion — rejected approach):** Tried running `mammoth` inside a memory-capped Node `worker_threads` worker (`docxWorker.js`). Writing a footnote-amplification stress test (one 100 KB footnote referenced 5,000 times) proved an out-of-memory failure in a worker thread could still take down the whole server process.
- **Iteration 3 (Child process isolation):** Rejected the worker thread and replaced it with a dedicated child process (`server/docxToHtml.js`) invoked via `execFile` with strict limits (`--max-old-space-size=256`, `10 s` timeout, `1 MB` stdout cap). Hostile files now return `413` while the server stays healthy (`200`).
- **Iteration 4 (Concurrency & timed unzip):** Added a global concurrency limit (`MAX_CONVERSIONS = 2`, returning `503` when busy) so parallel 256 MB processes cannot exhaust RAM, then moved the streaming unzip check inside the child process so one `10 s` timeout bounds both unzipping and conversion. (Moving the check initially broke 4 tests because `jszip`'s stream did not support `for await`; switched back to event-based streaming and verified all 8 tests passed.)

#### 5. Silent data loss and weak error handling in the editor
- **Initial AI output:** Clicking **All documents** after a failed save navigated away without warning; failed saves showed only a generic retry button without the failure reason; clearing the title box reverted to the *initial* `document.title` instead of the last saved title; clicking "Discard mine and reload" could trigger a redundant `beforeunload` prompt.
- **How it was caught:** Second manual/code review pass over `src/pages/Editor.jsx` and `src/useAutosave.js`.
- **Change made:** Surfaced the server error message (`problem`), prompted with `window.confirm` if pending edits remain on navigation, added a `lastTitle` ref to restore the latest saved title on empty blur, and added `discard()` to clear pending state on intentional reload.

#### 6. Visual spacing polish
- **Initial AI output:** List spacing in the document editor looked overly loose on rendered pages.
- **How it was caught:** Desktop and phone-width screenshot inspection.
- **Change made:** Tightened list spacing in `src/styles.css`.

---

### AI Suggestions Deliberately Declined

- **Removing seeded demo passwords** (flagged by automated security review): Kept intentionally because the assignment asks for seeded accounts so reviewers can test sharing without sign-up; documented the public-demo limitation clearly in `README.md`.
- **Per-user `.docx` import throttling** (suggested by security review): Declined because reviewers share the same three demo accounts, so per-user caps add complexity without meaningful protection beyond the global 2-slot cap and `10 s` timeout.
- **Additional stretch features** (live co-editing, comments, export, version history, sign-up): Deliberately left out to keep core editing, server-side permissions, and file import reliable and well-tested.

---

### How Correctness, UX, and Reliability Were Verified

1. **Automated API integration suite (`npm test`):** 8 tests run against the real Express server with an in-memory SQLite database (`test/api.test.js`), verifying:
   - Role-based access control (`owner` / `editor` / `viewer`, `403` forbidden, `404` for unauthorized users).
   - Formatting persistence and optimistic version conflicts (`409` preserving newer content).
   - Validation and bad-input rejection (blocked `<script>` nodes `400`, blank titles `400`, unsupported `.pdf` `415`, corrupt `.docx` `400`, oversized uploads `413`).
   - Markdown import (headings, lists, `<script>` stripped) and real `.docx` import (headings, bullet/numbered lists, underline).
   - Adversarial `.docx` defense: ZIP bomb (`413`), 5,000× footnote expansion (`413` with server still answering `200`), and 6 concurrent imports (`201`/`503` mix followed by clean slot release).
2. **End-to-end headless browser runs:** Tested the built app through login, wrong password rejection, formatting, reload persistence, leaving right after typing, `.txt`/`.md`/`.docx` import, sharing (viewer -> editor -> revoking access while editing), delete, and edit-conflict recovery ("Keep mine as a copy"), with zero console errors.
3. **Production-build & responsive layout check:** Verified the compiled frontend served by Express (matching the `Dockerfile` steps) and reviewed screenshots at both desktop and mobile widths.
