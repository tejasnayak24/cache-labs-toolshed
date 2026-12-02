import { mkdirSync } from 'node:fs';
import path from 'node:path';

// node:sqlite prints an "experimental" warning on some Node versions. Hide only that one.
const emit = process.emit;
process.emit = function (name, data, ...rest) {
  if (name === 'warning' && data && data.name === 'ExperimentalWarning' && /sqlite/i.test(data.message)) {
    return false;
  }
  return emit.call(this, name, data, ...rest);
};
const { DatabaseSync } = await import('node:sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('member', 'staff'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tools (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  units INTEGER NOT NULL,
  daily_fee_paise INTEGER NOT NULL,
  deposit_paise INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tool_id TEXT NOT NULL REFERENCES tools(id),
  member_id TEXT NOT NULL REFERENCES users(id),
  start_day TEXT NOT NULL,
  end_day TEXT NOT NULL,
  status TEXT NOT NULL,
  deposit_paise INTEGER NOT NULL,
  daily_fee_paise INTEGER NOT NULL,
  late_days INTEGER NOT NULL DEFAULT 0,
  collected_at TEXT,
  returned_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS reservations_tool ON reservations(tool_id, status);
CREATE INDEX IF NOT EXISTS reservations_member ON reservations(member_id, status);
CREATE TABLE IF NOT EXISTS fees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id INTEGER NOT NULL REFERENCES reservations(id),
  member_id TEXT NOT NULL REFERENCES users(id),
  amount_paise INTEGER NOT NULL,
  waived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS fees_reservation ON fees(reservation_id);
CREATE TABLE IF NOT EXISTS availability_watches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tool_id TEXT NOT NULL REFERENCES tools(id),
  member_id TEXT NOT NULL REFERENCES users(id),
  start_day TEXT NOT NULL,
  end_day TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('watching', 'available', 'handled', 'closed')),
  created_at TEXT NOT NULL,
  available_at TEXT,
  handled_at TEXT,
  closed_at TEXT
);
CREATE INDEX IF NOT EXISTS availability_watches_active
  ON availability_watches(tool_id, status, start_day, end_day);
CREATE INDEX IF NOT EXISTS availability_watches_member
  ON availability_watches(member_id, status);
CREATE TABLE IF NOT EXISTS waitlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tool_id TEXT NOT NULL REFERENCES tools(id),
  member_id TEXT NOT NULL REFERENCES users(id),
  start_day TEXT NOT NULL,
  end_day TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'offered', 'accepted', 'declined', 'expired', 'left')),
  created_at TEXT NOT NULL,
  offer_expires_at TEXT,
  reservation_id INTEGER REFERENCES reservations(id)
);
CREATE INDEX IF NOT EXISTS waitlist_queue ON waitlist(tool_id, status, created_at, id);
CREATE INDEX IF NOT EXISTS waitlist_member ON waitlist(member_id, created_at, id);
CREATE UNIQUE INDEX IF NOT EXISTS waitlist_active_member_range
  ON waitlist(member_id, tool_id, start_day, end_day) WHERE status IN ('waiting', 'offered');
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id TEXT NOT NULL REFERENCES users(id),
  amount_paise INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
`;

const tick = () => new Promise((resolve) => setImmediate(resolve));

function plain(row) {
  return row ? { ...row } : undefined;
}

// A small async wrapper around one SQLite connection.
// Every call yields to the event loop first, so two requests can interleave
// between a read and the write that follows it, as they would with a networked database.
// Inside db.tx(fn), work is done in a transaction and other calls wait their turn.
export function openDb(file) {
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
  const sql = new DatabaseSync(file);
  sql.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  sql.exec(SCHEMA);

  let queue = Promise.resolve();
  function exclusive(job) {
    const result = queue.then(job);
    queue = result.catch(() => {});
    return result;
  }

  const raw = {
    async get(text, params = []) {
      await tick();
      return plain(sql.prepare(text).get(...params));
    },
    async all(text, params = []) {
      await tick();
      return sql.prepare(text).all(...params).map(plain);
    },
    async run(text, params = []) {
      await tick();
      const info = sql.prepare(text).run(...params);
      return { changes: Number(info.changes), lastInsertRowid: Number(info.lastInsertRowid) };
    },
  };

  return {
    get: (text, params) => exclusive(() => raw.get(text, params)),
    all: (text, params) => exclusive(() => raw.all(text, params)),
    run: (text, params) => exclusive(() => raw.run(text, params)),
    tx(fn) {
      return exclusive(async () => {
        sql.exec('BEGIN IMMEDIATE');
        try {
          const result = await fn(raw);
          sql.exec('COMMIT');
          return result;
        } catch (err) {
          sql.exec('ROLLBACK');
          throw err;
        }
      });
    },
    async close() {
      await queue;
      sql.close();
    },
  };
}
