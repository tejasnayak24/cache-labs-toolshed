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
    "SELECT id, start_day, end_day FROM availability_watches WHERE tool_id = ? AND status = 'watching'",
    [toolId],
  );
  const tool = await db.get('SELECT id, units FROM tools WHERE id = ?', [toolId]);
  if (!tool) return;
  for (const watch of watches) {
    if (await rangeIsAvailable(db, tool, watch.start_day, watch.end_day)) {
      await db.run(
        "UPDATE availability_watches SET status = 'available', available_at = ? WHERE id = ? AND status = 'watching'",
        [now.toISOString(), watch.id],
      );
    }
  }
}
