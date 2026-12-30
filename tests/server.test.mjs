import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server.mjs';

test('startServer sirve la app en loopback', async (t) => {
  const { server, port } = await startServer(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const response = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Animation PNG/);
});
