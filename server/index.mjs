import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ROOT = process.cwd();
const DATA_DIRECTORY = path.resolve(process.env.APP_DATA_DIR || path.join(ROOT, 'runtime'));
const DATABASE_PATH = path.join(DATA_DIRECTORY, 'claude-cert-workbench.sqlite');
const DIST_DIRECTORY = path.join(ROOT, 'dist');
const PORT = Number.parseInt(process.env.PORT || '4179', 10);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_BODY_BYTES = 20 * 1024 * 1024;
const CONTENT_TYPES = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.wasm', 'application/wasm'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
]);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

mkdirSync(DATA_DIRECTORY, { recursive: true });

const database = new DatabaseSync(DATABASE_PATH);
database.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS attempts (
    id TEXT PRIMARY KEY,
    completed_at TEXT NOT NULL,
    payload TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS attempts_completed_at_idx ON attempts(completed_at DESC);
  CREATE TABLE IF NOT EXISTS active_session (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    payload TEXT NOT NULL
  );
`);

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateHistory(value) {
  if (!Array.isArray(value)) {
    throw new HttpError(400, 'History must be an array.');
  }
  for (const attempt of value) {
    if (
      !isRecord(attempt) ||
      typeof attempt.id !== 'string' ||
      typeof attempt.completedAt !== 'string' ||
      (attempt.certId !== 'CCAR-F' && attempt.certId !== 'CCDV-F') ||
      typeof attempt.scaledScore !== 'number' ||
      !Number.isFinite(attempt.scaledScore)
    ) {
      throw new HttpError(400, 'History contains an invalid attempt record.');
    }
  }
  return value;
}

function isValidActiveSession(value) {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    Array.isArray(value.questions) &&
    value.questions.length > 0
  );
}

function validateSession(value) {
  if (value !== null && !isValidActiveSession(value)) {
    throw new HttpError(400, 'Active session is invalid.');
  }
  return value;
}

function readState() {
  const historyRows = database
    .prepare('SELECT payload FROM attempts ORDER BY completed_at DESC, id DESC')
    .all();
  const activeRow = database.prepare('SELECT payload FROM active_session WHERE id = 1').get();
  return {
    history: historyRows.map((row) => JSON.parse(row.payload)),
    activeSession: activeRow ? JSON.parse(activeRow.payload) : null,
  };
}

function withTransaction(operation) {
  database.exec('BEGIN IMMEDIATE');
  try {
    operation();
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

function replaceHistory(history) {
  const deleteAttempts = database.prepare('DELETE FROM attempts');
  const insertAttempt = database.prepare(
    'INSERT INTO attempts (id, completed_at, payload) VALUES (?, ?, ?)',
  );
  withTransaction(() => {
    deleteAttempts.run();
    for (const attempt of history) {
      insertAttempt.run(attempt.id, attempt.completedAt, JSON.stringify(attempt));
    }
  });
}

function persistActiveSession(session) {
  if (session === null) {
    database.prepare('DELETE FROM active_session WHERE id = 1').run();
    return;
  }
  database
    .prepare(
      `INSERT INTO active_session (id, payload) VALUES (1, ?)
       ON CONFLICT(id) DO UPDATE SET payload = excluded.payload`,
    )
    .run(JSON.stringify(session));
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new HttpError(413, 'Request body is too large.');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Request body must be valid JSON.');
  }
}

function sendJson(response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(payload));
}

async function handleApiRequest(request, response, pathname) {
  if (request.method === 'GET' && pathname === '/api/health') {
    sendJson(response, 200, { status: 'ok' });
    return;
  }
  if (request.method === 'GET' && pathname === '/api/state') {
    sendJson(response, 200, readState());
    return;
  }

  if (request.method === 'POST' && pathname === '/api/migrate') {
    const body = await readJsonBody(request);
    if (!isRecord(body)) throw new HttpError(400, 'Migration payload must be an object.');
    const history = validateHistory(body.history);
    const session = body.activeSession === null ? null : validateSession(body.activeSession);
    const insertAttempt = database.prepare(
      'INSERT OR IGNORE INTO attempts (id, completed_at, payload) VALUES (?, ?, ?)',
    );
    withTransaction(() => {
      for (const attempt of history) {
        insertAttempt.run(attempt.id, attempt.completedAt, JSON.stringify(attempt));
      }
      if (session) {
        database
          .prepare('INSERT OR IGNORE INTO active_session (id, payload) VALUES (1, ?)')
          .run(JSON.stringify(session));
      }
    });
    sendJson(response, 200, readState());
    return;
  }

  if (request.method === 'PUT' && pathname === '/api/history') {
    const body = await readJsonBody(request);
    if (!isRecord(body)) throw new HttpError(400, 'Request payload must be an object.');
    replaceHistory(validateHistory(body.history));
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === 'PUT' && pathname === '/api/active-session') {
    const body = await readJsonBody(request);
    if (!isRecord(body)) throw new HttpError(400, 'Request payload must be an object.');
    persistActiveSession(validateSession(body.session));
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === 'POST' && pathname === '/api/complete') {
    const body = await readJsonBody(request);
    if (!isRecord(body)) throw new HttpError(400, 'Request payload must be an object.');
    const history = validateHistory(body.history);
    const deleteAttempts = database.prepare('DELETE FROM attempts');
    const insertAttempt = database.prepare(
      'INSERT INTO attempts (id, completed_at, payload) VALUES (?, ?, ?)',
    );
    withTransaction(() => {
      deleteAttempts.run();
      for (const attempt of history) {
        insertAttempt.run(attempt.id, attempt.completedAt, JSON.stringify(attempt));
      }
      database.prepare('DELETE FROM active_session WHERE id = 1').run();
    });
    sendJson(response, 200, { ok: true });
    return;
  }

  sendJson(response, 404, { error: 'API route not found.' });
}

function serveStaticFile(request, response, pathname) {
  const requestedPath = decodeURIComponent(pathname);
  const resolvedPath =
    requestedPath === '/'
      ? path.join(DIST_DIRECTORY, 'index.html')
      : path.resolve(DIST_DIRECTORY, `.${requestedPath}`);
  if (
    resolvedPath !== path.join(DIST_DIRECTORY, 'index.html') &&
    !resolvedPath.startsWith(`${DIST_DIRECTORY}${path.sep}`)
  ) {
    sendJson(response, 403, { error: 'Invalid path.' });
    return;
  }

  const filePath =
    existsSync(resolvedPath) && statSync(resolvedPath).isFile()
      ? resolvedPath
      : path.join(DIST_DIRECTORY, 'index.html');
  if (!existsSync(filePath)) {
    sendJson(response, 503, { error: 'Build the frontend before starting the production server.' });
    return;
  }

  response.writeHead(200, {
    'Content-Type': CONTENT_TYPES.get(path.extname(filePath)) || 'application/octet-stream',
  });
  if (request.method === 'HEAD') response.end();
  else createReadStream(filePath).pipe(response);
}

const server = createServer((request, response) => {
  void (async () => {
    const url = new URL(request.url || '/', `http://${HOST}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApiRequest(request, response, url.pathname);
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      sendJson(response, 405, { error: 'Method not allowed.' });
      return;
    }
    serveStaticFile(request, response, url.pathname);
  })().catch((error) => {
    if (response.headersSent) {
      response.destroy(error);
      return;
    }
    const status = error instanceof HttpError ? error.status : 500;
    if (status === 500) console.error('Local backend request failed:', error);
    sendJson(response, status, {
      error: error instanceof HttpError ? error.message : 'Local backend operation failed.',
    });
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Local backend listening at http://${HOST}:${PORT}`);
  console.log(`SQLite database: ${DATABASE_PATH}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(() => {
      database.close();
      process.exit(0);
    });
  });
}
