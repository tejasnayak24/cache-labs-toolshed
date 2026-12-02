import { badRequest, conflict, notFound } from '../http.js';
import { daysBetween, isClosed, isValidDay, MAX_ACTIVE_RESERVATIONS } from '../rules.js';
import { rangeIsAvailable } from '../availability.js';

const ACTIVE = "('booked', 'collected')";
const ACTIVE_WAITLIST = "('waiting', 'offered')";
const OFFER_MS = 2 * 60 * 60 * 1000;

function validateRange(start, end) {
  if (!isValidDay(start) || !isValidDay(end)) throw badRequest('Dates must look like 2026-12-31.');
  if (start > end) throw badRequest('The end date cannot be before the start date.');
  if (daysBetween(start, end) > 92) throw badRequest('Please ask for at most 93 days at a time.');
  for (const day of [start, end]) {
    if (isClosed(day)) throw badRequest(`The library is closed on ${day}, so a waitlist range cannot start or end on it.`);
  }
}

function waitlistJson(row) {
  return {
    id: row.id,
    toolId: row.tool_id,
    start: row.start_day,
    end: row.end_day,
    status: row.status,
    offerExpiresAt: row.status === 'offered' ? row.offer_expires_at : null,
  };
}

async function matchingEntries(db, toolId) {
  return db.all(
    `SELECT id, start_day, end_day FROM waitlist
     WHERE tool_id = ? AND status = 'waiting' ORDER BY created_at, id`, [toolId]);
}

// Expiry and promotion are deliberately request-driven: the project has no job runner.
export async function refreshWaitlist(db, now, toolId = null) {
  const tools = toolId
    ? [{ id: toolId }]
    : await db.all(`SELECT DISTINCT tool_id AS id FROM waitlist WHERE status IN ${ACTIVE_WAITLIST}`);
  for (const candidate of tools) {
    const tool = await db.get('SELECT id, units FROM tools WHERE id = ?', [candidate.id]);
    if (!tool) continue;
    await db.run(
      `UPDATE waitlist SET status = 'expired', offer_expires_at = NULL
       WHERE tool_id = ? AND status = 'offered' AND offer_expires_at <= ?`,
      [tool.id, now.toISOString()],
    );
    for (const entry of await matchingEntries(db, tool.id)) {
      if (await rangeIsAvailable(db, tool, entry.start_day, entry.end_day, now)) {
        const expires = new Date(now.getTime() + OFFER_MS).toISOString();
        await db.run(
          "UPDATE waitlist SET status = 'offered', offer_expires_at = ? WHERE id = ? AND status = 'waiting'",
          [expires, entry.id],
        );
      }
    }
  }
}

async function loadOwned(db, id, memberId) {
  if (!/^\d+$/.test(String(id))) throw notFound('There is no such waitlist entry.');
  const row = await db.get('SELECT * FROM waitlist WHERE id = ? AND member_id = ?', [Number(id), memberId]);
  if (!row) throw notFound('There is no such waitlist entry.');
  return row;
}

async function activePosition(db, row) {
  const result = await db.get(
    `SELECT COUNT(*) AS position FROM waitlist
     WHERE tool_id = ? AND status IN ${ACTIVE_WAITLIST}
       AND (created_at < ? OR (created_at = ? AND id <= ?))`,
    [row.tool_id, row.created_at, row.created_at, row.id],
  );
  return result.position;
}

export function waitlistRoutes(router, { db }) {
  router.add('POST', '/api/tools/:id/waitlist', { auth: 'member' }, async ({ params, body, user, now }) => {
    const { start, end } = body;
    validateRange(start, end);
    const tool = await db.get('SELECT id FROM tools WHERE id = ?', [params.id]);
    if (!tool) throw notFound('There is no such tool.');
    await db.tx((t) => refreshWaitlist(t, now, tool.id));
    const row = await db.tx(async (t) => {
      const currentTool = await t.get('SELECT id, units FROM tools WHERE id = ?', [params.id]);
      if (!currentTool) throw notFound('There is no such tool.');
      if (await rangeIsAvailable(t, currentTool, start, end, now)) {
        throw conflict('Those dates are currently available, so you can reserve them instead.');
      }
      const duplicate = await t.get(
        `SELECT id FROM waitlist WHERE member_id = ? AND tool_id = ? AND start_day = ? AND end_day = ? AND status IN ${ACTIVE_WAITLIST}`,
        [user.id, currentTool.id, start, end],
      );
      if (duplicate) throw conflict('You are already watching those dates for this tool.');
      const result = await t.run(
        `INSERT INTO waitlist (tool_id, member_id, start_day, end_day, status, created_at)
         VALUES (?, ?, ?, ?, 'waiting', ?)`, [currentTool.id, user.id, start, end, now.toISOString()],
      );
      const inserted = await t.get('SELECT * FROM waitlist WHERE id = ?', [result.lastInsertRowid]);
      return { id: inserted.id, position: await activePosition(t, inserted) };
    });
    return { status: 201, body: row };
  });

  router.add('GET', '/api/me/waitlist', { auth: 'member' }, async ({ user, now }) => {
    await db.tx((t) => refreshWaitlist(t, now));
    const rows = await db.all('SELECT * FROM waitlist WHERE member_id = ? ORDER BY created_at, id', [user.id]);
    return rows.map(waitlistJson);
  });

  router.add('POST', '/api/waitlist/:id/accept', { auth: 'member' }, async ({ params, user, now }) => {
    const before = await loadOwned(db, params.id, user.id);
    await db.tx((t) => refreshWaitlist(t, now, before.tool_id));
    const reservationId = await db.tx(async (t) => {
      const row = await loadOwned(t, params.id, user.id);
      if (row.status !== 'offered') throw conflict('This waitlist offer is no longer live.');
      const tool = await t.get('SELECT * FROM tools WHERE id = ?', [row.tool_id]);
      const mine = await t.get(`SELECT COUNT(*) AS n FROM reservations WHERE member_id = ? AND status IN ${ACTIVE}`, [user.id]);
      if (mine.n >= MAX_ACTIVE_RESERVATIONS) {
        throw conflict(`You already have ${MAX_ACTIVE_RESERVATIONS} active reservations. Return or cancel one first.`);
      }
      if (!(await rangeIsAvailable(t, tool, row.start_day, row.end_day, now, row.id))) {
        throw conflict('This waitlist offer is no longer available.');
      }
      const result = await t.run(
        `INSERT INTO reservations (tool_id, member_id, start_day, end_day, status, deposit_paise, daily_fee_paise, created_at)
         VALUES (?, ?, ?, ?, 'booked', ?, ?, ?)`,
        [tool.id, user.id, row.start_day, row.end_day, tool.deposit_paise, tool.daily_fee_paise, now.toISOString()],
      );
      await t.run(
        "UPDATE waitlist SET status = 'accepted', offer_expires_at = NULL, reservation_id = ? WHERE id = ? AND status = 'offered'",
        [result.lastInsertRowid, row.id],
      );
      await refreshWaitlist(t, now, tool.id);
      return result.lastInsertRowid;
    });
    return { status: 201, body: { reservationId } };
  });

  router.add('POST', '/api/waitlist/:id/decline', { auth: 'member' }, async ({ params, user, now }) => {
    const before = await loadOwned(db, params.id, user.id);
    await db.tx((t) => refreshWaitlist(t, now, before.tool_id));
    await db.tx(async (t) => {
      const row = await loadOwned(t, params.id, user.id);
      if (row.status !== 'offered') throw conflict('This waitlist offer is no longer live.');
      await t.run("UPDATE waitlist SET status = 'declined', offer_expires_at = NULL WHERE id = ? AND status = 'offered'", [row.id]);
      await refreshWaitlist(t, now, row.tool_id);
    });
    return { id: Number(params.id), status: 'declined' };
  });

  router.add('DELETE', '/api/waitlist/:id', { auth: 'member' }, async ({ params, user, now }) => {
    const before = await loadOwned(db, params.id, user.id);
    await db.tx((t) => refreshWaitlist(t, now, before.tool_id));
    await db.tx(async (t) => {
      const row = await loadOwned(t, params.id, user.id);
      if (!['waiting', 'offered'].includes(row.status)) throw conflict('This waitlist entry is no longer active.');
      await t.run("UPDATE waitlist SET status = 'left', offer_expires_at = NULL WHERE id = ?", [row.id]);
      await refreshWaitlist(t, now, row.tool_id);
    });
    return { id: Number(params.id), status: 'left' };
  });

  router.add('GET', '/api/staff/waitlist', { auth: 'staff' }, async ({ query, now }) => {
    const toolId = query.get('toolId');
    await db.tx((t) => refreshWaitlist(t, now, toolId || null));
    const rows = await db.all(
        `SELECT w.*, t.name AS tool_name, u.name AS member_name
         FROM waitlist w JOIN tools t ON t.id = w.tool_id JOIN users u ON u.id = w.member_id
         WHERE w.status IN ${ACTIVE_WAITLIST} ${toolId ? 'AND w.tool_id = ?' : ''}
         ORDER BY w.created_at, w.id`, toolId ? [toolId] : [],
    );
    return rows.map((row) => ({ ...waitlistJson(row), toolName: row.tool_name, memberId: row.member_id, memberName: row.member_name, createdAt: row.created_at }));
  });

  router.add('DELETE', '/api/staff/waitlist/:id', { auth: 'staff' }, async ({ params, now }) => {
    if (!/^\d+$/.test(String(params.id))) throw notFound('There is no such waitlist entry.');
    const before = await db.get('SELECT * FROM waitlist WHERE id = ?', [Number(params.id)]);
    if (!before) throw notFound('There is no such waitlist entry.');
    await db.tx((t) => refreshWaitlist(t, now, before.tool_id));
    await db.tx(async (t) => {
      const row = await t.get('SELECT * FROM waitlist WHERE id = ?', [before.id]);
      if (!['waiting', 'offered'].includes(row.status)) throw conflict('This waitlist entry is no longer active.');
      await t.run("UPDATE waitlist SET status = 'left', offer_expires_at = NULL WHERE id = ?", [row.id]);
      await refreshWaitlist(t, now, row.tool_id);
    });
    return { id: Number(params.id), status: 'left' };
  });
}
