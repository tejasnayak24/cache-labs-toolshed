import { reservationJson, RESERVATION_SELECT } from '../format.js';
import { balanceOf } from '../rules.js';

export async function loadFees(db, memberId) {
  const rows = await db.all(
    `SELECT f.id, f.reservation_id, f.amount_paise, f.waived, f.kind, f.created_at,
            r.late_days, r.daily_fee_paise, r.deposit_paise
     FROM fees f JOIN reservations r ON r.id = f.reservation_id
     WHERE f.member_id = ? ORDER BY f.id`,
    [memberId],
  );
  return rows.map((row) => ({
    id: row.id,
    reservationId: row.reservation_id,
    amountPaise: row.amount_paise,
    waived: row.waived === 1,
    kind: row.kind,
    lateDays: row.late_days,
    dailyFeePaise: row.daily_fee_paise,
    depositPaise: row.deposit_paise,
    createdAt: row.created_at,
  }));
}

export async function loadPaid(db, memberId) {
  const row = await db.get('SELECT COALESCE(SUM(amount_paise), 0) AS total FROM payments WHERE member_id = ?', [memberId]);
  return row.total;
}

export async function balanceFor(db, memberId) {
  const fees = await loadFees(db, memberId);
  const paidPaise = await loadPaid(db, memberId);
  return { balancePaise: balanceOf(fees, paidPaise), paidPaise, fees };
}

export function meRoutes(router, { db }) {
  router.add('GET', '/api/me/reservations', { auth: 'member' }, async ({ user }) => {
    const rows = await db.all(`${RESERVATION_SELECT} WHERE r.member_id = ? ORDER BY r.start_day DESC, r.id DESC`, [user.id]);
    return rows.map(reservationJson);
  });

  router.add('GET', '/api/me/balance', { auth: 'member' }, async ({ user }) => {
    const { balancePaise, paidPaise, fees } = await balanceFor(db, user.id);
    return {
      balancePaise,
      paidPaise,
      fees: fees.map((f) => ({ id: f.id, reservationId: f.reservationId, amountPaise: f.amountPaise, waived: f.waived, kind: f.kind })),
    };
  });
}
