// Journey tests over HTTP. They start their own server with a temporary database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'server');
let child, base, dir;

function freePort() {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

async function waitUntilUp(url) {
  for (let i = 0; i < 100; i++) {
    try { await fetch(`${url}/api/tools`); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('The server did not start.');
}

async function call(method, url, { token, body, now } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (now) headers['x-test-now'] = now;
  const res = await fetch(base + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

test.before(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'toolshed-e2e-'));
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['src/index.js'], {
    cwd: serverDir,
    env: { ...process.env, TOOLSHED_DB: path.join(dir, 'e2e.db'), TOOLSHED_SERVER_PORT: String(port), TOOLSHED_TEST: '1' },
    stdio: 'ignore',
  });
  await waitUntilUp(base);
});

test.after(() => {
  child.kill();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

test('reserve, collect, return late, pay', async () => {
  const member = (await call('POST', '/api/login', { body: { email: 'm025@example.com' } })).body;
  const staff = (await call('POST', '/api/login', { body: { email: 's01@example.com' } })).body;
  assert.equal(member.role, 'member');
  assert.equal(staff.role, 'staff');

  const owedBefore = (await call('GET', '/api/me/balance', { token: member.token })).body.balancePaise;
  const tools = (await call('GET', '/api/tools', { token: member.token })).body;
  const tool = tools[3];

  // 2028-02-08 is a Tuesday and 2028-02-09 a Wednesday.
  const reserved = await call('POST', '/api/reservations', { token: member.token, body: { toolId: tool.id, start: '2028-02-08', end: '2028-02-09' } });
  assert.equal(reserved.status, 201);
  const id = reserved.body.id;

  const early = await call('POST', `/api/reservations/${id}/return`, { token: member.token });
  assert.equal(early.status, 409);

  assert.equal((await call('POST', `/api/reservations/${id}/collect`, { token: staff.token })).status, 200);

  // Returned half an hour into Thursday 2028-02-10, library time: one day late.
  const returned = await call('POST', `/api/reservations/${id}/return`, { token: member.token, now: '2028-02-10T00:30:00+05:30' });
  assert.equal(returned.status, 200);
  assert.equal(returned.body.feePaise, tool.dailyFeePaise);

  const balance = (await call('GET', '/api/me/balance', { token: member.token })).body;
  assert.equal(balance.balancePaise, owedBefore + returned.body.feePaise);

  const view = (await call('GET', '/api/staff/members/m025', { token: staff.token })).body;
  assert.equal(view.balancePaise, balance.balancePaise);

  const paid = await call('POST', '/api/staff/members/m025/payments', { token: staff.token, body: { amountPaise: 1000 } });
  assert.equal(paid.status, 201);
  const after = (await call('GET', '/api/me/balance', { token: member.token })).body;
  assert.equal(after.balancePaise, balance.balancePaise - 1000);
});
