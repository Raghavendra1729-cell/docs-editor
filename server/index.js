import path from 'node:path';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);
const databaseFile =
  process.env.DATABASE_FILE ?? path.join(import.meta.dirname, '..', 'data', 'docs.db');

createApp({ databaseFile }).listen(port, () => {
  console.log(`Docs editor running on http://localhost:${port}`);
});
