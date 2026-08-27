import { badRequest, notFound } from '../http.js';
import { reservationJson, RESERVATION_SELECT } from '../format.js';
import { balanceFor } from './me.js';

const STATUSES = ['booked', 'collected', 'returned', 'cancelled'];

export function staffRoutes(router, { db }) {
  router.add('GET', '/api/staff/members', { auth: 'staff' }, async ({ query }) => {
    const q = (query.get('q') || '').trim().toLowerCase();
    const rows = await db.all("SELECT id, name, email FROM users WHERE role = 'member' ORDER BY id");
    return rows.filter((m) => !q || m.name.toLowerCase().includes(q) || m.id.includes(q) || m.email.includes(q));
  });

  router.add('GET', '/api/staff/members/:id', { auth: 'staff' }, async ({ params }) => {
    const member = await db.get("SELECT id, name, email FROM users WHERE id = ? AND role = 'member'", [params.id]);
    if (!member) throw notFound('There is no such member.');
    const { balancePaise, paidPaise, fees } = await balanceFor(db, member.id);
    const rows = await db.all(`${RESERVATION_SELECT} WHERE r.member_id = ? ORDER BY r.start_day DESC, r.id DESC`, [member.id]);
    return { ...member, balancePaise, paidPaise, fees, reservations: rows.map(reservationJson) };
  });

  router.add('GET', '/api/staff/reservations', { auth: 'staff' }, async ({ query }) => {
    const status = query.get('status');
    if (status && !STATUSES.includes(status)) throw badRequest('Unknown status.');
    const rows = status
      ? await db.all(`${RESERVATION_SELECT} WHERE r.status = ? ORDER BY r.start_day, r.id`, [status])
      : await db.all(`${RESERVATION_SELECT} ORDER BY r.start_day DESC, r.id DESC LIMIT 200`);
    return rows.map(reservationJson);
  });

  router.add('POST', '/api/staff/fees/:id/waive', { auth: 'staff' }, async ({ params }) => {
    const fee = /^\d+$/.test(params.id) ? await db.get('SELECT id FROM fees WHERE id = ?', [Number(params.id)]) : null;
    if (!fee) throw notFound('There is no such fee.');
    await db.run('UPDATE fees SET waived = 1 WHERE id = ?', [fee.id]);
    return { id: fee.id, waived: true };
  });

  router.add('POST', '/api/staff/members/:id/payments', { auth: 'staff' }, async ({ params, body, now }) => {
    const member = await db.get("SELECT id FROM users WHERE id = ? AND role = 'member'", [params.id]);
    if (!member) throw notFound('There is no such member.');
    const { amountPaise } = body;
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
      throw badRequest('The amount must be a whole number of paise, above zero.');
    }
    const result = await db.run(
      'INSERT INTO payments (member_id, amount_paise, created_at) VALUES (?, ?, ?)',
      [member.id, amountPaise, now.toISOString()],
    );
    const { balancePaise } = await balanceFor(db, member.id);
    return { status: 201, body: { id: result.lastInsertRowid, amountPaise, balancePaise } };
  });
}
