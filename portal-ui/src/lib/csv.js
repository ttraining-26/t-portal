// CSV helpers for Settings → Users import (ported from the Apps Script Settings module).
export function csvDelimiter(text) {
  const counts = { ',': 0, '\t': 0, ';': 0 };
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') i += 1;
      else if (ch === '"') quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === '\n' || ch === '\r') break;
    else if (ch in counts) counts[ch] += 1;
  }
  if (counts['\t'] > counts[','] && counts['\t'] >= counts[';']) return '\t';
  if (counts[';'] > counts[',']) return ';';
  return ',';
}

export function parseCsv(text, delimiter = ',') {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const flush = () => { row.push(cell); cell = ''; if (row.some((value) => String(value).trim())) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      flush();
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((value) => String(value).trim())) rows.push(row);
  if (quoted) throw new Error('CSV contains an unclosed quoted field.');
  return rows;
}

const norm = (header) => String(header || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');

/** Returns { kind: 'users' | 'titles', records } from CSV text. Rejects roster files (not supported here). */
export function usersFromCsv(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const parsed = parseCsv(text, csvDelimiter(text));
  if (parsed.length < 2) throw new Error('CSV must contain a header and at least one user.');
  const idx = {};
  parsed[0].map(norm).forEach((header, i) => { const key = header === 'authtype' ? 'auth type' : header; if (!(key in idx)) idx[key] = i; });
  if ('trainer email' in idx) throw new Error('Trainer roster CSV files are not imported here; use the roster tools.');
  const titleIdx = idx['assessor title'] ?? idx.assessortitle ?? idx.title;
  const titlesOnly = idx.name === undefined && idx.role === undefined && idx.email !== undefined;
  if (titlesOnly && titleIdx === undefined) throw new Error('CSV needs "Email" and "Assessor Title" headers.');
  if (!titlesOnly && (idx.name === undefined || idx.email === undefined || idx.role === undefined)) throw new Error('CSV needs "Name", "Email", and "Role" headers.');
  const managerEmailIdx = idx['manager email'] ?? idx['reports to email'];
  const managerNameIdx = idx['manager name'] ?? idx['reports to name'];
  const managerValueIdx = idx.manager ?? idx['reports to'];
  const managerProvided = [managerEmailIdx, managerNameIdx, managerValueIdx].some((value) => value !== undefined);
  const records = [];
  parsed.slice(1).forEach((row, i) => {
    const cell = (index) => (index === undefined ? '' : String(row[index] ?? '').trim());
    const email = cell(idx.email).toLowerCase();
    if (!email && !row.some((value) => String(value || '').trim())) return;
    let managerEmail = cell(managerEmailIdx).toLowerCase();
    let managerName = cell(managerNameIdx);
    if (!managerEmail && !managerName && managerValueIdx !== undefined) {
      const value = cell(managerValueIdx);
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) managerEmail = value.toLowerCase(); else managerName = value;
    }
    records.push({
      sourceRow: i + 2, email, name: cell(idx.name), role: cell(idx.role), site: cell(idx.site), assessorTitle: cell(titleIdx),
      scope: cell(idx.scope), authType: cell(idx['auth type']), managerEmail, managerName, managerProvided,
    });
  });
  if (!records.length) throw new Error('No user rows found.');
  return { kind: titlesOnly ? 'titles' : 'users', records };
}
