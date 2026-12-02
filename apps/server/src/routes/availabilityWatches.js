import { badRequest, conflict, notFound } from '../http.js';
import { daysBetween, isClosed, isValidDay } from '../rules.js';
import { rangeIsAvailable } from '../availability.js';

const ACTIVE = "('watching', 'available')";

function watchJson(row) {
  return {
    id: row.id,
    toolId: row.tool_id,
    toolName: row.tool_name,
    memberId: row.member_id,
    memberName: row.member_name,
    start: row.start_day,
    end: row.end_day,
    status: row.status,
    createdAt: row.created_at,
    availableAt: row.available_at,
    handledAt: row.handled_at,
    closedAt: row.closed_at,
  };
}

const WATCH_SELECT = `
  SELECT w.*, t.name AS tool_name, u.name AS member_name
  FROM availability_watches w
  JOIN tools t ON t.id = w.tool_id
  JOIN users u ON u.id = w.member_id`;

function validateRange(body) {
  const { start, end } = body;
  if (!isValidDay(start) || !isValidDay(end)) throw badRequest('Dates must look like 2026-12-31.');
  if (start > end) throw badRequest('The end date cannot be before the start date.');
  for (const day of [start, end]) {
    if (isClosed(day)) throw badRequest(`The library is closed on ${day}, so a watch cannot start or end on it.`);
  }
  if (daysBetween(start, end) > 92) throw badRequest('Please ask for at most 93 days at a time.');
  return { start, end };
}

async function loadWatch(db, id) {
  if (!/^\d+$/.test(String(id))) throw notFound('There is no such availability watch.');
  const row = await db.get(`${WATCH_SELECT} WHERE w.id = ?`, [Number(id)]);
  if (!row) throw notFound('There is no such availability watch.');
  return row;
}

function mustOwn(row, user) {
  if (user.role === 'member' && row.member_id !== user.id) {
    throw notFound('There is no such availability watch.');
  }
}

export function availabilityWatchRoutes(router, { db }) {
  router.add('POST', '/api/tools/:id/availability-watches', { auth: 'member' }, async ({ params, body, user, now }) => {
    const { start, end } = validateRange(body);
    const id = await db.tx(async (t) => {
      const tool = await t.get('SELECT id, units FROM tools WHERE id = ?', [params.id]);
      if (!tool) throw notFound('There is no such tool.');
      if (await rangeIsAvailable(t, tool, start, end, now)) {
        throw conflict('A unit is already available for those dates.');
      }
      const duplicate = await t.get(
        `SELECT id FROM availability_watches
         WHERE member_id = ? AND tool_id = ? AND start_day = ? AND end_day = ? AND status IN ${ACTIVE}`,
        [user.id, tool.id, start, end],
      );
      if (duplicate) throw conflict('You are already watching those dates.');
      const result = await t.run(
        `INSERT INTO availability_watches
          (tool_id, member_id, start_day, end_day, status, created_at)
         VALUES (?, ?, ?, ?, 'watching', ?)`,
        [tool.id, user.id, start, end, now.toISOString()],
      );
      return result.lastInsertRowid;
    });
    return { status: 201, body: watchJson(await loadWatch(db, id)) };
  });

  router.add('GET', '/api/me/availability-watches', { auth: 'member' }, async ({ user }) => {
    const rows = await db.all(`${WATCH_SELECT} WHERE w.member_id = ? AND w.status IN ${ACTIVE} ORDER BY w.start_day, w.id`, [user.id]);
    return rows.map(watchJson);
  });

  router.add('POST', '/api/availability-watches/:id/close', { auth: 'member' }, async ({ params, user, now }) => {
    const row = await loadWatch(db, params.id);
    mustOwn(row, user);
    const result = await db.run(
      `UPDATE availability_watches SET status = 'closed', closed_at = ?
       WHERE id = ? AND member_id = ? AND status IN ${ACTIVE}`,
      [now.toISOString(), row.id, user.id],
    );
    if (result.changes === 0) throw conflict('This availability watch is already closed or handled.');
    return watchJson(await loadWatch(db, row.id));
  });

  router.add('GET', '/api/staff/availability-watches', { auth: 'staff' }, async () => {
    const rows = await db.all(`${WATCH_SELECT} WHERE w.status IN ${ACTIVE} ORDER BY w.tool_id, w.start_day, w.end_day, w.id`);
    const groups = [];
    for (const row of rows) {
      const last = groups.at(-1);
      if (!last || last.toolId !== row.tool_id || last.start !== row.start_day || last.end !== row.end_day) {
        groups.push({ toolId: row.tool_id, toolName: row.tool_name, start: row.start_day, end: row.end_day, count: 0, requests: [] });
      }
      const group = groups.at(-1);
      group.count += 1;
      group.requests.push(watchJson(row));
    }
    return groups;
  });

  async function staffUpdate(params, now, status) {
    const row = await loadWatch(db, params.id);
    const timestamp = status === 'handled' ? 'handled_at' : 'closed_at';
    const result = await db.run(
      `UPDATE availability_watches SET status = ?, ${timestamp} = ? WHERE id = ? AND status IN ${ACTIVE}`,
      [status, now.toISOString(), row.id],
    );
    if (result.changes === 0) throw conflict('This availability watch is already closed or handled.');
    return watchJson(await loadWatch(db, row.id));
  }

  router.add('POST', '/api/staff/availability-watches/:id/handle', { auth: 'staff' }, ({ params, now }) => staffUpdate(params, now, 'handled'));
  router.add('POST', '/api/staff/availability-watches/:id/close', { auth: 'staff' }, ({ params, now }) => staffUpdate(params, now, 'closed'));
}
