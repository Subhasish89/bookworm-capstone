import { createApp } from './app.js';
import { pool } from './db.js';
import { assertAuthConfig } from './auth.js';

assertAuthConfig();

const port = Number(process.env.PORT ?? 4000);
const host = '127.0.0.1';
const server = createApp().listen(port, host, () => {
  console.log(`Book Worm API listening on http://${host}:${port}`);
});

async function shutdown() {
  server.close();
  await pool.end();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
