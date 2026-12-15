// CSV export helpers for Reports → Submissions (Apps Script exportSubmissionsForCsv parity).
export const EXPORT_ROW_CAP = 5000;
export const EXPORT_COLUMNS = [
  ['timestamp', 'Date'], ['trainerName', 'Trainer'], ['trainerEmail', 'Trainer email'], ['assessorEmail', 'Assessor'], ['site', 'Site'], ['lob', 'LOB'],
  ['assessmentType', 'Assessment'], ['trainingStage', 'Stage'], ['scorePct', 'Score %'], ['status', 'Status'],
];

/** Escapes one cell. Leading = + - @ (and tab/CR) are neutralised so spreadsheets do not run them as formulas. */
export function csvCell(value) {
  let text = value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function rowsToCsv(rows, columns = EXPORT_COLUMNS) {
  const lines = [columns.map(([, label]) => csvCell(label)).join(',')];
  for (const row of rows) lines.push(columns.map(([key]) => csvCell(row[key])).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
