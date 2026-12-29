# Docs editor

A small document editor. You can write and format documents in the browser, import
existing files, and share a document with another user.

Live: https://ajaia-assesment.duckdns.org

## Demo accounts

All accounts use the password `demo1234`. The login page also has one-click buttons.

| Name  | Email            |
|-------|------------------|
| Alice | alice@demo.test  |
| Bob   | bob@demo.test    |
| Carol | carol@demo.test  |

## Run it locally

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

## Deployment

The live copy runs in Docker on a small Ubuntu server, behind Caddy for HTTPS.
`deploy/compose.yml` starts the app with a memory and CPU limit, and
`deploy/docs.caddy.template` is the site block for Caddy.

```bash
docker compose -f deploy/compose.yml -p docs-editor up -d --build
```

## Tests

```bash
npm test
```

The tests start the real server with an in-memory database and check sharing
permissions, saving, bad input and file import.

## What you can do

- Create, rename and delete documents
- Format with bold, italic, underline, three heading sizes, bulleted and numbered lists
- Autosave, plus Ctrl+S or Cmd+S
- Import `.txt`, `.md` or `.docx` (up to 1 MB) as a new document
- Share by email as viewer or editor, change the role, or remove access
- See your own documents and documents shared with you in separate lists

## Try the sharing flow

1. Sign in as Alice, create a document and press **Share**.
2. Add `bob@demo.test` with "Can view".
3. In a private window, sign in as Bob. The document is under "Shared with you" and
   is read only.
4. As Alice, share again with "Can edit". Bob reloads and can now type.
5. Keep both windows open and type in both. The second person to save is told about
   it and can keep their text as a copy.

## Limits

- No live co-editing. Two people editing at once get the warning above instead.
- Import keeps text, headings, lists and basic formatting. Images, tables, colours
  and page layout are dropped.
- A Word file that unpacks to more than 10 MB is refused, and only two Word files are
  converted at the same time.
- Accounts are seeded. There is no sign up or password reset, and no limit on login
  attempts.
- A new role reaches the other person when they reload the document.

## With another 2 to 4 hours

1. Export a document as Markdown or PDF.
2. Version history, so an earlier save can be restored.
3. Links and tables in the toolbar.
4. A limit on login attempts and real sign up.
