import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from './index.mjs';

const sampleBoard = {
  columns: [{ id: 'col-1', title: 'To Do', cardIds: ['c1'] }],
  cards: { c1: { id: 'c1', title: 'Hello 🚀', tagIds: [] } },
  tags: {},
};

describe('kando server', () => {
  let dataDir;
  let server;
  let baseUrl;

  beforeEach(async () => {
    dataDir = await mkdtemp(path.join(os.tmpdir(), 'kando-test-'));
    const app = createApp({ dataDir });
    await app.load();
    server = app.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(dataDir, { recursive: true, force: true });
  });

  it('responds to /api/health, /api/version, and empty /api/board', async () => {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true });

    const ver = await fetch(`${baseUrl}/api/version`);
    assert.equal(ver.status, 200);
    assert.deepEqual(await ver.json(), { version: 0 });

    const board = await fetch(`${baseUrl}/api/board`);
    assert.equal(board.status, 200);
    assert.deepEqual(await board.json(), { version: 0, board: null });
  });

  it('rejects invalid JSON and invalid board shapes', async () => {
    const badJson = await fetch(`${baseUrl}/api/board`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad',
    });
    assert.equal(badJson.status, 400);

    const badShape = await fetch(`${baseUrl}/api/board`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ columns: 'not-array', cards: {} }),
    });
    assert.equal(badShape.status, 400);
  });

  it('enforces optimistic locking and persists across reloads', async () => {
    const put1 = await fetch(`${baseUrl}/api/board`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: 0, board: sampleBoard }),
    });
    assert.equal(put1.status, 200);
    const body1 = await put1.json();
    assert.equal(body1.version, 1);

    const conflict = await fetch(`${baseUrl}/api/board`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: 0, board: sampleBoard }),
    });
    assert.equal(conflict.status, 409);
    const conflictBody = await conflict.json();
    assert.equal(conflictBody.version, 1);

    // Reload a fresh server instance against the same dataDir
    const app2 = createApp({ dataDir });
    await app2.load();
    await new Promise((resolve) => app2.server.listen(0, '127.0.0.1', resolve));
    try {
      const port2 = app2.server.address().port;
      const res2 = await fetch(`http://127.0.0.1:${port2}/api/board`);
      const body2 = await res2.json();
      assert.equal(body2.version, 1);
      assert.deepEqual(body2.board, sampleBoard);
    } finally {
      await new Promise((resolve) => app2.server.close(resolve));
    }
  });
});
