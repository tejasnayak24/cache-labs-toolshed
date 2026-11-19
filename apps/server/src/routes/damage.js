import { badRequest, conflict, notFound } from '../http.js';

const PHOTO_PATTERN = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
const MAX_PHOTO_BYTES = 150_000;
const MAX_NOTE_LENGTH = 1000;
const PHOTO_KEEP_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

// Adds the damage report table and marks which fee rows are damage charges.
export async function ensureDamageSchema(db) {
  await db.run(`
    CREATE TABLE IF NOT EXISTS damage_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reservation_id INTEGER NOT NULL REFERENCES reservations(id),
      member_id TEXT NOT NULL REFERENCES users(id),
      note TEXT NOT NULL,
      photo TEXT,
      photo_removed_at TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      charge_paise INTEGER,
      settled_at TEXT,
      created_at TEXT NOT NULL
    )`);
  await db.run('CREATE INDEX IF NOT EXISTS damage_reports_member ON damage_reports(member_id)');
  const columns = await db.all('PRAGMA table_info(fees)');
  if (!columns.some((c) => c.name === 'kind')) {
    await db.run("ALTER TABLE fees ADD COLUMN kind TEXT NOT NULL DEFAULT 'late'");
  }
}

const REPORT_SELECT = `
  SELECT d.*, r.tool_id, r.deposit_paise, t.name AS tool_name, u.name AS member_name
  FROM damage_reports d
  JOIN reservations r ON r.id = d.reservation_id
  JOIN tools t ON t.id = r.tool_id
  JOIN users u ON u.id = d.member_id`;

function reportJson(row) {
  return {
    id: row.id,
    reservationId: row.reservation_id,
    memberId: row.member_id,
    memberName: row.member_name,
    toolName: row.tool_name,
    note: row.note,
    photo: row.photo,
    photoRemovedAt: row.photo_removed_at,
    status: row.status,
    chargePaise: row.charge_paise,
    depositPaise: row.deposit_paise,
    createdAt: row.created_at,
    settledAt: row.settled_at,
  };
}

// Photos are kept for 30 days after a report is settled, then removed.
async function removeOldPhotos(db, now) {
  const cutoff = new Date(now.getTime() - PHOTO_KEEP_DAYS * DAY_MS).toISOString();
  await db.run(
    `UPDATE damage_reports SET photo = NULL, photo_removed_at = ?
     WHERE photo IS NOT NULL AND status = 'settled' AND settled_at <= ?`,
    [now.toISOString(), cutoff],
  );
}

function checkPhoto(photo) {
  if (photo === undefined || photo === null) return null;
  const match = typeof photo === 'string' ? PHOTO_PATTERN.exec(photo) : null;
  if (!match) throw badRequest('The photo must be a PNG, JPEG or WebP image.');
  if (Buffer.from(match[2], 'base64').length > MAX_PHOTO_BYTES) {
    throw badRequest('The photo is too large. Please use one under 150 KB.');
  }
  return photo;
}

async function loadReport(db, id) {
  if (!/^\d+$/.test(String(id))) throw notFound('There is no such damage report.');
  const row = await db.get(`${REPORT_SELECT} WHERE d.id = ?`, [Number(id)]);
  if (!row) throw notFound('There is no such damage report.');
  return row;
}

export function damageRoutes(router, { db }) {
  router.add('POST', '/api/reservations/:id/damage-reports', { auth: 'member' }, async ({ params, body, user, now }) => {
    const input = body && typeof body === 'object' ? body : {};
    const note = typeof input.note === 'string' ? input.note.trim() : '';
    if (!note) throw badRequest('Please describe the damage.');
    if (note.length > MAX_NOTE_LENGTH) throw badRequest(`The note can be at most ${MAX_NOTE_LENGTH} characters.`);
    const photo = checkPhoto(input.photo);
    if (!/^\d+$/.test(params.id)) throw notFound('There is no such reservation.');

    const id = await db.tx(async (t) => {
      const reservation = await t.get('SELECT id, member_id, status FROM reservations WHERE id = ?', [Number(params.id)]);
      if (!reservation || reservation.member_id !== user.id) throw notFound('There is no such reservation.');
      if (reservation.status !== 'collected' && reservation.status !== 'returned') {
        throw conflict('A damage report can only be filed for a tool you have collected.');
      }
      const existing = await t.get('SELECT id FROM damage_reports WHERE reservation_id = ?', [reservation.id]);
      if (existing) throw conflict('A damage report was already filed for this reservation.');
      const result = await t.run(
        'INSERT INTO damage_reports (reservation_id, member_id, note, photo, status, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [reservation.id, user.id, note, photo, 'open', now.toISOString()],
      );
      return result.lastInsertRowid;
    });
    return { status: 201, body: reportJson(await loadReport(db, id)) };
  });

  router.add('GET', '/api/damage-reports/:id', { auth: 'any' }, async ({ params, now }) => {
    await removeOldPhotos(db, now);
    return reportJson(await loadReport(db, params.id));
  });

  router.add('GET', '/api/me/damage-reports', { auth: 'member' }, async ({ user, now }) => {
    await removeOldPhotos(db, now);
    const rows = await db.all(`${REPORT_SELECT} WHERE d.member_id = ? ORDER BY d.id DESC`, [user.id]);
    return rows.map(reportJson);
  });

  router.add('GET', '/api/staff/damage-reports', { auth: 'staff' }, async ({ query, now }) => {
    const status = query.get('status');
    if (status && status !== 'open' && status !== 'settled') throw badRequest('Unknown status.');
    await removeOldPhotos(db, now);
    const rows = status
      ? await db.all(`${REPORT_SELECT} WHERE d.status = ? ORDER BY d.id DESC LIMIT 100`, [status])
      : await db.all(`${REPORT_SELECT} ORDER BY d.id DESC LIMIT 100`);
    return rows.map(reportJson);
  });

  router.add('POST', '/api/staff/damage-reports/:id/settle', { auth: 'staff' }, async ({ params, body, now }) => {
    const { chargePaise } = body && typeof body === 'object' ? body : {};
    if (!Number.isInteger(chargePaise) || chargePaise < 0) {
      throw badRequest('The charge must be a whole number of paise, zero or more.');
    }
    if (!/^\d+$/.test(params.id)) throw notFound('There is no such damage report.');

    await db.tx(async (t) => {
      const report = await t.get(`${REPORT_SELECT} WHERE d.id = ?`, [Number(params.id)]);
      if (!report) throw notFound('There is no such damage report.');
      if (report.status !== 'open') throw conflict('This report has already been settled.');
      if (chargePaise > report.deposit_paise) {
        throw badRequest(`The charge cannot be more than the deposit (${report.deposit_paise} paise).`);
      }
      await t.run(
        "UPDATE damage_reports SET status = 'settled', charge_paise = ?, settled_at = ? WHERE id = ?",
        [chargePaise, now.toISOString(), report.id],
      );
      if (chargePaise > 0) {
        await t.run(
          "INSERT INTO fees (reservation_id, member_id, amount_paise, waived, created_at, kind) VALUES (?, ?, ?, 0, ?, 'damage')",
          [report.reservation_id, report.member_id, chargePaise, now.toISOString()],
        );
      }
    });
    return reportJson(await loadReport(db, params.id));
  });
}
