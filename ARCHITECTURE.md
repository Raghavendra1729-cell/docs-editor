# Architecture note

## Shape

```
Browser (React + TipTap)
        |  JSON over HTTP, session cookie
Express server  ->  SQLite file
        |
serves the built frontend too
```

It is one process and one database file, so it is easy to run, deploy and explain.

## What I put first

1. **Editing that does not lose work.** Autosave, a clear save status, saving when you
   leave the page, and a warning before closing with unsaved text.
2. **Sharing rules checked on the server.** The UI hides buttons, but the server is
   what decides.
3. **Import that keeps structure**, not just text.

I left out live co-editing. Doing it properly needs a CRDT and WebSockets, which would
have taken most of the time and left the rest weak.

## Decisions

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

## Code layout

```
server/   app.js, auth.js, documents.js, shares.js, access.js,
          content.js (schema check), importFile.js, docxToHtml.js, db.js
src/      pages/, components/, useAutosave.js, api.js
test/     api.test.js
```

## What would change at a larger size

Postgres in place of SQLite, object storage for uploads, and Yjs for live co-editing.
