// Same grouping and counting rules as computeDailyScores() in the classic simulator (app.js).
export const COUNTED_STATUSES = ['verified', 'unknown', 'flagged', 'expired'];

export function computeDailyScores(rows) {
  const groups = new Map();
  for (const row of rows || []) {
    const key = `${row.session_date}|${row.trainee_id || `${row.room_code}|${row.full_name}`}`;
    if (!groups.has(key)) {
      groups.set(key, {
        date: row.session_date, trainee_id: row.trainee_id, name: row.full_name, room_code: row.room_code,
        team_name: row.team_name, department: row.department,
        counted: 0, accuracy: 0, score: 0, flagged: 0, expired: 0, anomalous: 0, abandoned: 0, reasons: new Set(),
      });
    }
    const group = groups.get(key);
    const status = row.verification_status || 'unknown';
    if (COUNTED_STATUSES.includes(status)) {
      group.counted += 1;
      group.accuracy += Number(row.accuracy) || 0;
      group.score += Number(row.score) || 0;
    }
    if (status === 'flagged') group.flagged += 1;
    if (status === 'expired') group.expired += 1;
    if (status === 'anomalous') group.anomalous += 1;
    if (status === 'abandoned') group.abandoned += 1;
    if (row.anomalous_reason && status !== 'verified') group.reasons.add(row.anomalous_reason);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    chats: group.counted,
    avgAccuracy: group.counted ? Number((group.accuracy / group.counted).toFixed(1)) : null,
    dailyScore: group.counted ? Number((group.score / group.counted).toFixed(1)) : null,
    reason: [...group.reasons].join('; '),
  })).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(a.name).localeCompare(String(b.name)));
}
