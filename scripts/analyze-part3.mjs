import { readFileSync } from 'node:fs';

const parseCsv = (text) => {
  const lines = text.trim().split(/\r?\n/);
  const headers = lines.shift().split(',');
  return lines.map((line) => {
    const values = line.split(',');
    return Object.fromEntries(headers.map((header, i) => [header, values[i] ?? '']));
  });
};

const normalizeStatus = (value) => value.trim().toLowerCase().replace(/[-_ ]/g, '');
const rows = parseCsv(readFileSync(new URL('../data/bookings.csv', import.meta.url), 'utf8'))
  .filter((row) => row.start >= '2026-05-01' && row.start < '2026-11-01');
const comments = JSON.parse(readFileSync(new URL('../data/comments.json', import.meta.url), 'utf8'));
const tools = [
  ['Cordless Drill', 3], ['Circular Saw', 2], ['Carpet Cleaner', 1], ['Step Ladder', 2],
  ['Wet Tile Saw', 1], ['Orbital Sander', 2], ['Hedge Trimmer', 3], ['Lawn Mower', 2],
  ['Pressure Washer', 2], ['Post Hole Digger', 2], ['Paint Sprayer', 1], ['Wallpaper Steamer', 1],
  ['Stud Finder Kit', 1], ['Soldering Station', 1], ['Bike Repair Stand', 1], ['Sewing Machine', 1],
  ['Wheelbarrow', 2], ['Folding Table', 2], ['Gazebo Tent', 1], ['Camping Stove', 3],
  ['Jigsaw', 2], ['Angle Grinder', 2], ['Extension Ladder', 2], ['Heat Gun', 1],
];

const statusCount = (name) => rows.filter((row) => normalizeStatus(row.status) === name).length;
const dayOfWeek = (day) => new Date(`${day}T00:00:00Z`).getUTCDay();
const availabilityComments = comments.filter((comment) => /no unit|no units|always taken|more ladders|more to go around|back in stock|who has the thing|second carpet|booked out|sitting in the shed/i.test(comment.text));
const toolStats = tools.map(([name, units], i) => {
  const id = `t${String(i + 1).padStart(2, '0')}`;
  const bookings = rows.filter((row) => row.tool_id === id).length;
  return { id, name, units, bookings, bookingsPerUnit: bookings / units };
}).sort((a, b) => b.bookingsPerUnit - a.bookingsPerUnit);

console.log(`Period: ${rows.at(0).start} to ${rows.map((row) => row.start).sort().at(-1)}`);
console.log(`Bookings: ${rows.length} unique bookings`);
console.log(`Statuses: returned=${statusCount('returned')}, cancelled=${statusCount('cancelled') + statusCount('canceled')}, no-show=${statusCount('noshow')}, booked/collected=${statusCount('booked') + statusCount('collected')}`);
console.log(`Saturday starts: ${rows.filter((row) => dayOfWeek(row.start) === 6).length}`);
console.log(`Availability comments: ${availabilityComments.length} of ${comments.length}`);
console.log('Top tools by bookings per unit:');
for (const stat of toolStats.slice(0, 10)) console.log(`- ${stat.name}: ${stat.bookings} bookings, ${stat.units} unit(s), ${stat.bookingsPerUnit.toFixed(1)} per unit`);
