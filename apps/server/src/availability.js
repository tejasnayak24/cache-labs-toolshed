import { eachDay } from './rules.js';

export async function availabilityFor(db, tool, from, to) {
  const taken = await db.all(
    `SELECT start_day, end_day FROM reservations
     WHERE tool_id = ? AND status IN ('booked', 'collected') AND start_day <= ? AND end_day >= ?`,
    [tool.id, to, from],
  );
  return eachDay(from, to).map((date) => {
    const used = taken.filter((r) => r.start_day <= date && r.end_day >= date).length;
    return { date, free: Math.max(0, tool.units - used) };
  });
}

export async function rangeIsAvailable(db, tool, from, to) {
  const days = await availabilityFor(db, tool, from, to);
  return days.every((day) => day.free > 0);
}

export async function refreshWatchAvailability(db, toolId, now) {
  const watches = await db.all(
    "SELECT id, start_day, end_day, status FROM availability_watches WHERE tool_id = ? AND status IN ('watching', 'available')",
    [toolId],
  );
  const tool = await db.get('SELECT id, units FROM tools WHERE id = ?', [toolId]);
  if (!tool) return;
  for (const watch of watches) {
    const available = await rangeIsAvailable(db, tool, watch.start_day, watch.end_day);
    if (available && watch.status === 'watching') {
      await db.run(
        "UPDATE availability_watches SET status = 'available', available_at = ? WHERE id = ? AND status = 'watching'",
        [now.toISOString(), watch.id],
      );
    } else if (!available && watch.status === 'available') {
      await db.run(
        "UPDATE availability_watches SET status = 'watching', available_at = NULL WHERE id = ? AND status = 'available'",
        [watch.id],
      );
    }
  }
}
