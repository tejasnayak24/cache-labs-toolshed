import http from 'node:http';
import { now as clockNow } from './clock.js';
import { openDb } from './db.js';
import { HttpError, createRouter, forbidden, readJson, send, unauthorized } from './http.js';
import { seedIfEmpty } from './seed.js';
import { authRoutes } from './routes/auth.js';
import { toolRoutes } from './routes/tools.js';
import { reservationRoutes } from './routes/reservations.js';
import { meRoutes } from './routes/me.js';
import { staffRoutes } from './routes/staff.js';
import { damageRoutes, ensureDamageSchema, removeOldPhotos } from './routes/damage.js';
import { availabilityWatchRoutes } from './routes/availabilityWatches.js';
import { waitlistRoutes } from './routes/waitlist.js';

export async function createApp({ dbFile, seed = true }) {
  const db = openDb(dbFile);
  await ensureDamageSchema(db);
  if (seed) await seedIfEmpty(db);
  await removeOldPhotos(db, new Date());

  const router = createRouter();
  const context = { db };
  authRoutes(router, context);
  toolRoutes(router, context);
  reservationRoutes(router, context);
  meRoutes(router, context);
  staffRoutes(router, context);
  damageRoutes(router, context);
  availabilityWatchRoutes(router, context);
  waitlistRoutes(router, context);

  async function currentUser(req) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw unauthorized();
    const user = await db.get(
      'SELECT u.id, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?', [token]);
    if (!user) throw unauthorized('Your session has ended. Please sign in again.');
    return user;
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') return send(res, 204);
      const url = new URL(req.url, 'http://localhost');
      const { route, params, pathMatched } = router.match(req.method, url.pathname);
      if (!route) {
        return send(res, pathMatched ? 405 : 404, { error: pathMatched ? 'That method is not allowed here.' : 'Not found.' });
      }
      let user = null;
      if (route.auth !== 'none') {
        user = await currentUser(req);
        if (route.auth === 'member' && user.role !== 'member') throw forbidden('Only members can do that.');
        if (route.auth === 'staff' && user.role !== 'staff') throw forbidden('Only staff can do that.');
      }
      const body = req.method === 'POST' ? await readJson(req) : {};
      const result = await route.handler({ req, params, query: url.searchParams, body, user, now: clockNow(req) });
      if (result && typeof result.status === 'number' && 'body' in result) send(res, result.status, result.body);
      else send(res, 200, result);
    } catch (err) {
      if (err instanceof HttpError) return send(res, err.status, { error: err.message });
      console.error(err);
      send(res, 500, { error: 'Something went wrong on the server.' });
    }
  });

  return { server, db };
}
