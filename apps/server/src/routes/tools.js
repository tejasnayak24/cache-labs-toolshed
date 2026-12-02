import { badRequest, notFound } from '../http.js';
import { addDays, daysBetween, isClosed, isValidDay, libraryDay } from '../rules.js';
import { toolJson } from '../format.js';
import { availabilityFor } from '../availability.js';
import { refreshWaitlist } from './waitlist.js';

export function toolRoutes(router, { db }) {
  router.add('GET', '/api/tools', { auth: 'any' }, async () => {
    const rows = await db.all('SELECT * FROM tools ORDER BY id');
    return rows.map(toolJson);
  });

  router.add('GET', '/api/tools/:id/availability', { auth: 'any' }, async ({ params, query, now }) => {
    const tool = await db.get('SELECT * FROM tools WHERE id = ?', [params.id]);
    if (!tool) throw notFound('There is no such tool.');
    const from = query.get('from') || libraryDay(now);
    const to = query.get('to') || addDays(from, 13);
    if (!isValidDay(from) || !isValidDay(to) || from > to) throw badRequest('Please give a valid from and to date.');
    if (daysBetween(from, to) > 92) throw badRequest('Please ask for at most 93 days at a time.');
    await db.tx((t) => refreshWaitlist(t, now, tool.id));
    return (await availabilityFor(db, tool, from, to, now)).map((day) => ({ ...day, closed: isClosed(day.date) }));
  });
}
