import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { addDays, weekday } from '../src/rules.js';

process.env.TOOLSHED_TEST = '1';

export async function startServer() {
  const dir = mkdtempSync(path.join(tmpdir(), 'toolshed-test-'));
  const app = await createApp({ dbFile: path.join(dir, 'test.db'), seed: true });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  return {
    base,
    async stop() {
      await new Promise((resolve) => app.server.close(resolve));
      app.server.closeAllConnections?.();
      await app.db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function client(base) {
  async function call(method, url, { token, body, now } = {}) {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    if (now) headers['x-test-now'] = now;
    const res = await fetch(base + url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }
  return {
    call,
    async login(email) {
      const r = await call('POST', '/api/login', { body: { email } });
      return r.body.token;
    },
  };
}

export const memberEmail = (id) => `${id}@example.com`;
export const staffEmail = (id) => `${id}@example.com`;

// The first open (not Monday) day on or after `day`.
export function openDayOnOrAfter(day) {
  let d = day;
  while (weekday(d) === 1) d = addDays(d, 1);
  return d;
}
