// Turns database rows into the JSON the API returns.

export function toolJson(row) {
  return {
    id: row.id,
    name: row.name,
    units: row.units,
    dailyFeePaise: row.daily_fee_paise,
    depositPaise: row.deposit_paise,
  };
}

export function reservationJson(row) {
  return {
    id: row.id,
    toolId: row.tool_id,
    toolName: row.tool_name,
    memberId: row.member_id,
    memberName: row.member_name,
    start: row.start_day,
    end: row.end_day,
    status: row.status,
    depositPaise: row.deposit_paise,
    dailyFeePaise: row.daily_fee_paise,
    lateDays: row.late_days,
    collectedAt: row.collected_at,
    returnedAt: row.returned_at,
    createdAt: row.created_at,
  };
}

export const RESERVATION_SELECT = `
  SELECT r.*, t.name AS tool_name, u.name AS member_name
  FROM reservations r
  JOIN tools t ON t.id = r.tool_id
  JOIN users u ON u.id = r.member_id`;
