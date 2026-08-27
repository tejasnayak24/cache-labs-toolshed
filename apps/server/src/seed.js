import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FIRST = ['Aarav', 'Diya', 'Kabir', 'Meera', 'Rohan', 'Isha', 'Neel', 'Anaya', 'Vihaan', 'Tanvi',
  'Arjun', 'Sana', 'Dhruv', 'Kiara', 'Yash', 'Nisha', 'Ishaan', 'Pooja', 'Rahul', 'Zoya'];
const LAST = ['Rao', 'Kapoor', 'Bhat', 'Iyer', 'Sethi', 'Pillai', 'Joshi', 'Mehta', 'Das', 'Naidu',
  'Gill', 'Shah', 'Menon', 'Reddy', 'Khan', 'Bose', 'Patil', 'Nambiar', 'Sood', 'Varma'];

// name, units, daily fee (paise), deposit (paise)
const TOOLS = [
  ['Cordless Drill', 3, 4000, 40000], ['Circular Saw', 2, 6000, 60000], ['Carpet Cleaner', 1, 6500, 60000],
  ['Step Ladder', 2, 2000, 20000], ['Wet Tile Saw', 1, 9000, 120000], ['Orbital Sander', 2, 3000, 30000],
  ['Hedge Trimmer', 3, 3500, 35000], ['Lawn Mower', 2, 7000, 80000], ['Pressure Washer', 2, 8000, 90000],
  ['Post Hole Digger', 2, 4000, 30000], ['Paint Sprayer', 1, 5000, 50000], ['Wallpaper Steamer', 1, 2500, 25000],
  ['Stud Finder Kit', 1, 1000, 10000], ['Soldering Station', 1, 3000, 30000], ['Bike Repair Stand', 1, 2000, 20000],
  ['Sewing Machine', 1, 5000, 70000], ['Wheelbarrow', 2, 1500, 15000], ['Folding Table', 2, 1000, 10000],
  ['Gazebo Tent', 1, 9000, 100000], ['Camping Stove', 3, 2000, 20000], ['Jigsaw', 2, 3500, 35000],
  ['Angle Grinder', 2, 4500, 45000], ['Extension Ladder', 2, 6000, 60000], ['Heat Gun', 1, 2500, 25000],
];

const pad = (n, width) => String(n).padStart(width, '0');
const toolId = (n) => `t${pad(n, 2)}`;
const memberId = (n) => `m${pad(n, 3)}`;

// Past reservations, fees and payments as recorded: fixed values, loaded as they are.
const records = JSON.parse(readFileSync(new URL('./seed_records.json', import.meta.url), 'utf8'));

export function buildSeed() {
  const users = [];
  for (let i = 1; i <= 40; i++) {
    const name = `${FIRST[(i - 1) % 20]} ${LAST[((i - 1) * 7 + 3) % 20]}`;
    users.push({ id: memberId(i), name, email: `${memberId(i)}@example.com`, role: 'member' });
  }
  [['s01', 'Rhea Kulkarni'], ['s02', 'Dev Malhotra'], ['s03', 'Tara Menon']].forEach(([id, name]) => {
    users.push({ id, name, email: `${id}@example.com`, role: 'staff' });
  });
  const tools = TOOLS.map(([name, units, dailyFeePaise, depositPaise], i) => ({
    id: toolId(i + 1), name, units, dailyFeePaise, depositPaise,
  }));
  return { users, tools, reservations: records.reservations, payments: records.payments };
}

export async function seedIfEmpty(db) {
  const existing = await db.get('SELECT COUNT(*) AS n FROM users');
  if (existing.n > 0) return;
  const data = buildSeed();
  await db.tx(async (t) => {
    for (const u of data.users) {
      await t.run('INSERT INTO users (id, name, email, role) VALUES (?, ?, ?, ?)', [u.id, u.name, u.email, u.role]);
    }
    for (const x of data.tools) {
      await t.run('INSERT INTO tools (id, name, units, daily_fee_paise, deposit_paise) VALUES (?, ?, ?, ?, ?)',
        [x.id, x.name, x.units, x.dailyFeePaise, x.depositPaise]);
    }
    for (const r of data.reservations) {
      const result = await t.run(
        `INSERT INTO reservations (tool_id, member_id, start_day, end_day, status, deposit_paise, daily_fee_paise,
           late_days, collected_at, returned_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.toolId, r.memberId, r.start, r.end, r.status, r.depositPaise, r.dailyFeePaise, r.lateDays,
          r.collectedAt, r.returnedAt, r.createdAt],
      );
      if (r.fee) {
        await t.run('INSERT INTO fees (reservation_id, member_id, amount_paise, waived, created_at) VALUES (?, ?, ?, ?, ?)',
          [result.lastInsertRowid, r.memberId, r.fee.amountPaise, r.fee.waived ? 1 : 0, r.returnedAt]);
      }
    }
    for (const p of data.payments) {
      await t.run('INSERT INTO payments (member_id, amount_paise, created_at) VALUES (?, ?, ?)',
        [p.memberId, p.amountPaise, p.createdAt]);
    }
  });
}

// `npm run seed` starts again from the sample data.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { openDb } = await import('./db.js');
  const here = path.dirname(fileURLToPath(import.meta.url));
  const file = process.env.TOOLSHED_DB || path.join(here, '..', 'data', 'toolshed.db');
  for (const suffix of ['', '-wal', '-shm']) if (existsSync(file + suffix)) rmSync(file + suffix);
  const db = openDb(file);
  await seedIfEmpty(db);
  await db.close();
  console.log(`Sample data written to ${file}`);
}
