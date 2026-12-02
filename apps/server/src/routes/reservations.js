import { badRequest, conflict, notFound } from '../http.js';
import { reservationJson, RESERVATION_SELECT } from '../format.js';
import {
  MAX_ACTIVE_RESERVATIONS, eachDay, isClosed, isValidDay, lateDays, lateFee,
} from '../rules.js';
import { refreshWatchAvailability } from '../availability.js';
import { refreshWaitlist } from './waitlist.js';

const ACTIVE = "('booked', 'collected')";

async function loadReservation(db, id) {
  if (!/^\d+$/.test(String(id))) throw notFound('There is no such reservation.');
  const row = await db.get(`${RESERVATION_SELECT} WHERE r.id = ?`, [Number(id)]);
  if (!row) throw notFound('There is no such reservation.');
  return row;
}

// Members only see their own reservations; a missing and a foreign one look the same.
function mustBeVisible(row, user) {
  if (user.role === 'member' && row.member_id !== user.id) throw notFound('There is no such reservation.');
}

export function reservationRoutes(router, { db }) {
  router.add('POST', '/api/reservations', { auth: 'member' }, async ({ body, user, now }) => {
    const { toolId, start, end } = body;
    if (typeof toolId !== 'string') throw badRequest('Please choose a tool.');
    if (!isValidDay(start) || !isValidDay(end)) throw badRequest('Dates must look like 2026-12-31.');
    if (start > end) throw badRequest('The end date cannot be before the start date.');
    for (const day of [start, end]) {
      if (isClosed(day)) throw badRequest(`The library is closed on ${day}, so a reservation cannot start or end on it.`);
    }

    await db.tx((t) => refreshWaitlist(t, now, toolId));
    const id = await db.tx(async (t) => {
      const tool = await t.get('SELECT * FROM tools WHERE id = ?', [toolId]);
      if (!tool) throw notFound('There is no such tool.');
      const mine = await t.get(
        `SELECT COUNT(*) AS n FROM reservations WHERE member_id = ? AND status IN ${ACTIVE}`, [user.id]);
      if (mine.n >= MAX_ACTIVE_RESERVATIONS) {
        throw conflict(`You already have ${MAX_ACTIVE_RESERVATIONS} active reservations. Return or cancel one first.`);
      }
      const taken = await t.all(
        `SELECT start_day, end_day FROM reservations
         WHERE tool_id = ? AND status IN ${ACTIVE} AND start_day <= ? AND end_day >= ?`,
        [tool.id, end, start],
      );
      const offers = await t.all(
        `SELECT start_day, end_day FROM waitlist
         WHERE tool_id = ? AND status = 'offered' AND offer_expires_at > ? AND start_day <= ? AND end_day >= ?`,
        [tool.id, now.toISOString(), end, start],
      );
      const occupied = taken.concat(offers);
      for (const day of eachDay(start, end)) {
        const used = occupied.filter((r) => r.start_day <= day && r.end_day >= day).length;
        if (used >= tool.units) throw conflict('No unit of this tool is free for all of those days.');
      }
      const result = await t.run(
        `INSERT INTO reservations (tool_id, member_id, start_day, end_day, status, deposit_paise, daily_fee_paise, created_at)
         VALUES (?, ?, ?, ?, 'booked', ?, ?, ?)`,
        [tool.id, user.id, start, end, tool.deposit_paise, tool.daily_fee_paise, now.toISOString()],
      );
      await refreshWaitlist(t, now, tool.id);
      await refreshWatchAvailability(t, tool.id, now);
      return result.lastInsertRowid;
    });
    return { status: 201, body: reservationJson(await loadReservation(db, id)) };
  });

  router.add('GET', '/api/reservations/:id', { auth: 'any' }, async ({ params, user }) => {
    const row = await loadReservation(db, params.id);
    mustBeVisible(row, user);
    return reservationJson(row);
  });

  router.add('POST', '/api/reservations/:id/cancel', { auth: 'member' }, async ({ params, user, now }) => {
    const row = await loadReservation(db, params.id);
    mustBeVisible(row, user);
    await db.tx(async (t) => {
      const result = await t.run(
        "UPDATE reservations SET status = 'cancelled' WHERE id = ? AND status = 'booked'", [row.id]);
      if (result.changes === 0) throw conflict('Only a reservation that has not been collected can be cancelled.');
      await refreshWaitlist(t, now, row.tool_id);
      await refreshWatchAvailability(t, row.tool_id, now);
    });
    return reservationJson(await loadReservation(db, row.id));
  });

  router.add('POST', '/api/reservations/:id/collect', { auth: 'staff' }, async ({ params, now }) => {
    const row = await loadReservation(db, params.id);
    await db.tx(async (t) => {
      const result = await t.run(
        "UPDATE reservations SET status = 'collected', collected_at = ? WHERE id = ? AND status = 'booked'",
        [now.toISOString(), row.id],
      );
      if (result.changes === 0) throw conflict('Only a booked reservation can be collected.');
    });
    return reservationJson(await loadReservation(db, row.id));
  });

  router.add('POST', '/api/reservations/:id/return', { auth: 'any' }, async ({ params, user, now }) => {
    const result = await db.tx(async (t) => {
      const row = /^\d+$/.test(String(params.id))
        ? await t.get(`${RESERVATION_SELECT} WHERE r.id = ?`, [Number(params.id)])
        : undefined;
      if (!row) throw notFound('There is no such reservation.');
      mustBeVisible(row, user);
      if (row.status === 'cancelled') throw conflict('This reservation was cancelled.');
      if (row.status === 'booked') throw conflict('This tool has not been collected yet.');
      if (row.status === 'returned') return { row, fee: 0 };

      const days = lateDays({ end: row.end_day, returnedAt: now });
      const calculatedFee = lateFee({
        end: row.end_day, returnedAt: now, dailyFeePaise: row.daily_fee_paise, depositPaise: row.deposit_paise,
      });
      const fees = await t.get(
        'SELECT COALESCE(SUM(CASE WHEN waived = 0 THEN amount_paise ELSE 0 END), 0) AS total FROM fees WHERE reservation_id = ?',
        [row.id],
      );
      const fee = Math.min(calculatedFee, Math.max(0, row.deposit_paise - fees.total));
      await t.run(
        "UPDATE reservations SET status = 'returned', returned_at = ?, late_days = ? WHERE id = ?",
        [now.toISOString(), days, row.id],
      );
      if (fee > 0) {
        await t.run(
          'INSERT INTO fees (reservation_id, member_id, amount_paise, waived, created_at) VALUES (?, ?, ?, 0, ?)',
          [row.id, row.member_id, fee, now.toISOString()],
        );
      }
      await refreshWaitlist(t, now, row.tool_id);
      await refreshWatchAvailability(t, row.tool_id, now);
      return { row: { ...row, status: 'returned', returned_at: now.toISOString(), late_days: days }, fee };
    });
    return { reservation: reservationJson(result.row), feePaise: result.fee };
  });
}
