import http from 'node:http';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_BODY = 5 * 1024 * 1024; // 5MB guard

export function createApp({ dataDir = process.env.DATA_DIR || '/data' } = {}) {
  const dataFile = path.join(dataDir, 'board.json');
  // In-memory copy of the persisted document: { version, board }.
  let doc = { version: 0, board: null };
  let persistQueue = Promise.resolve();

  async function load() {
    try {
      const raw = await readFile(dataFile, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.version === 'number') doc = parsed;
    } catch {
      // No file yet (or unreadable) — start empty; the first client seeds it.
    }
  }

  /** Atomic write: serialize to a temp file, then rename over the target. */
  function persist() {
    const run = async () => {
      await mkdir(dataDir, { recursive: true });
      const tmp = `${dataFile}.tmp`;
      await writeFile(tmp, JSON.stringify(doc));
      await rename(tmp, dataFile);
    };
    const next = persistQueue.then(run, run);
    persistQueue = next.catch(() => {});
    return next;
  }

  const server = http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    try {
      if (req.method === 'GET' && pathname === '/api/health') {
        return send(res, 200, { ok: true });
      }
      if (req.method === 'GET' && pathname === '/api/version') {
        return send(res, 200, { version: doc.version });
      }
      if (req.method === 'GET' && pathname === '/api/board') {
        return send(res, 200, { version: doc.version, board: doc.board });
      }
      if (req.method === 'PUT' && pathname === '/api/board') {
        const raw = await readBody(req);
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch {
          return send(res, 400, { error: 'invalid json' });
        }
        // Support both { version, board } (optimistic locking) and raw BoardState.
        const hasEnvelope =
          parsed && typeof parsed === 'object' && 'board' in parsed && !('columns' in parsed);
        const board = hasEnvelope ? parsed.board : parsed;
        const expectedVersion = hasEnvelope ? parsed.version : undefined;

        if (!isBoard(board)) return send(res, 400, { error: 'invalid board shape' });
        if (typeof expectedVersion === 'number' && expectedVersion !== doc.version) {
          return send(res, 409, {
            error: 'version conflict',
            version: doc.version,
            board: doc.board,
          });
        }
        doc = { version: doc.version + 1, board };
        await persist();
        return send(res, 200, { version: doc.version, board: doc.board });
      }
      return send(res, 404, { error: 'not found' });
    } catch (err) {
      return send(res, 500, { error: err?.message ?? String(err) });
    }
  });

  return { server, load, dataFile };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const PORT = Number(process.env.PORT) || 3001;
  const { server, load, dataFile } = createApp();
  await load();
  server.listen(PORT, () => {
    console.log(`kando server listening on :${PORT} (data: ${dataFile})`);
  });
}

function send(res, code, body) {
  const data = JSON.stringify(body);
  res.writeHead(code, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data),
    'Cache-Control': 'no-store',
  });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('payload too large'));
        req.destroy();
      } else {
        chunks.push(chunk);
      }
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isBoard(value) {
  if (!isPlainObject(value)) return false;
  if (!Array.isArray(value.columns)) return false;
  for (const col of value.columns) {
    if (
      !isPlainObject(col) ||
      typeof col.id !== 'string' ||
      typeof col.title !== 'string' ||
      !Array.isArray(col.cardIds)
    ) {
      return false;
    }
  }
  if (!isPlainObject(value.cards)) return false;
  if (value.tags !== undefined && !isPlainObject(value.tags)) return false;
  return true;
}


