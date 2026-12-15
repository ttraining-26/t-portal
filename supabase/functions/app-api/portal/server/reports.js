// Calibration and Progress reports (ported from Apps Script getCalibration / getTrainerProgress). Pure functions: rows in, report out.
const lc = (value) => String(value || '').trim().toLowerCase();
export const CALIB_ATTR_THRESHOLD = 80;
export const CALIB_BAND_TOLERANCE = 10;

export function gradeFor(pct) {
  if (!pct) return '';
  if (pct >= 90) return 'Excellent';
  if (pct >= 76) return 'Meets Expectations';
  if (pct >= 56) return 'Developing';
  if (pct >= 36) return 'Needs Improvement';
  return 'Unsatisfactory';
}

export const normalizeScopeName = (scope) => {
  const s = lc(scope);
  if (!s) return '';
  if (s.includes('bpo')) return 'BPOs';
  if (s.includes('house') || s === 'inhouse') return 'In-House';
  return String(scope).trim();
};

export const monthKey = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

/** Rating answers (1-5) on a submission, labelled by the question text from the schema. */
export function extractRatings(row, sections = {}) {
  const out = new Map();
  for (const questions of Object.values(sections || {})) {
    for (const question of Array.isArray(questions) ? questions : []) {
      if (question.type !== 'rating') continue;
      const n = Number(row[question.id]);
      if (n >= 1 && n <= 5) out.set(question.label || question.id, n);
    }
  }
  return [...out].map(([label, score]) => ({ label, score }));
}

export function canViewCalibration(user) {
  return user?.role === 'admin' || user?.role === 'supervisor' || normalizeScopeName(user?.scope) === 'In-House';
}

export function compareEvaluations(a, b) {
  const mapA = new Map(a.ratings.map((r) => [r.label, r.score]));
  const mapB = new Map(b.ratings.map((r) => [r.label, r.score]));
  let shared = 0; let match = 0; const mismatches = [];
  for (const [label, score] of mapA) {
    if (!mapB.has(label)) continue;
    shared += 1;
    if (score === mapB.get(label)) match += 1; else mismatches.push({ label, a: score, b: mapB.get(label) });
  }
  const attrAgreementPct = shared ? Math.round((match / shared) * 100) : 0;
  const sameBand = a.grade === b.grade || Math.abs(a.pct - b.pct) <= CALIB_BAND_TOLERANCE;
  return {
    overallDelta: Math.round(Math.abs(a.pct - b.pct) * 10) / 10, sameBand, attrShared: shared, attrAgreementPct, mismatches,
    calibrated: sameBand && shared > 0 && attrAgreementPct >= CALIB_ATTR_THRESHOLD,
  };
}

export function buildCalibration({ submissions, scopeByEmail = {}, sections = {}, filters = {} }) {
  const mode = filters.mode === 'inhouse_vs_inhouse' ? 'inhouse_vs_inhouse' : 'inhouse_vs_bpos';
  const evals = [];
  for (const row of submissions) {
    const trainer = lc(row.trainerEmail);
    const assessor = lc(row.assessorEmail || row.submittedBy || row.email);
    const type = String(row.assessmentType || '').trim();
    const month = monthKey(row.timestamp || row.createdAt);
    if (!trainer || !assessor || !type || !month) continue;
    const ratings = extractRatings(row, sections);
    if (!ratings.length) continue;
    const pct = Number(row.scorePct) || 0;
    evals.push({ trainerEmail: trainer, assessor, scope: normalizeScopeName(scopeByEmail[assessor] || row.scope), type, month, site: String(row.site || ''), pct, grade: row.grade || gradeFor(pct), ratings });
  }
  const groups = new Map();
  for (const item of evals) {
    const key = `${item.trainerEmail}|${item.type.toLowerCase()}|${item.month}`;
    groups.set(key, [...(groups.get(key) || []), item]);
  }
  const assessors = new Set();
  let rows = [];
  for (const group of groups.values()) {
    for (let x = 0; x < group.length; x += 1) {
      for (let y = x + 1; y < group.length; y += 1) {
        const A = group[x]; const B = group[y];
        let inHouse; let other;
        if (mode === 'inhouse_vs_inhouse') {
          if (!(A.scope === 'In-House' && B.scope === 'In-House' && A.assessor !== B.assessor)) continue;
          inHouse = A; other = B;
        } else if (A.scope === 'In-House' && B.scope === 'BPOs') { inHouse = A; other = B; }
        else if (B.scope === 'In-House' && A.scope === 'BPOs') { inHouse = B; other = A; }
        else continue;
        const cmp = compareEvaluations(inHouse, other);
        assessors.add(inHouse.assessor); assessors.add(other.assessor);
        rows.push({
          trainerEmail: inHouse.trainerEmail, type: inHouse.type, month: inHouse.month, site: inHouse.site,
          aAssessor: inHouse.assessor, aScope: inHouse.scope, aPct: inHouse.pct, aGrade: inHouse.grade,
          bAssessor: other.assessor, bScope: other.scope, bPct: other.pct, bGrade: other.grade, ...cmp,
        });
      }
    }
  }
  if (filters.month) rows = rows.filter((r) => r.month === filters.month);
  if (filters.site) rows = rows.filter((r) => r.site === filters.site);
  if (filters.assessor) rows = rows.filter((r) => r.aAssessor === lc(filters.assessor) || r.bAssessor === lc(filters.assessor));
  rows.sort((a, b) => (a.calibrated === b.calibrated ? b.month.localeCompare(a.month) : a.calibrated ? 1 : -1));
  const calibrated = rows.filter((r) => r.calibrated).length;
  return {
    mode, rows, summary: { total: rows.length, calibrated, notCalibrated: rows.length - calibrated },
    options: { months: [...new Set(rows.map((r) => r.month))].sort().reverse(), sites: [...new Set(rows.map((r) => r.site).filter(Boolean))].sort(), assessors: [...assessors].sort() },
  };
}

/**
 * trainers: [{ email, name, manager, managerName, site }] already scoped for the viewer.
 * Counts evaluations/coachings the trainer's own MANAGER filed that month.
 */
export function buildProgress({ trainers, submissions, settings, filters = {}, now = new Date(), viewerEmail = '', lockToOwn = false }) {
  const ym = /^\d{4}-\d{2}$/.test(filters.month || '') ? filters.month : monthKey(now);
  const [yr, mo] = ym.split('-').map(Number);
  const start = new Date(yr, mo - 1, 1).getTime();
  const end = new Date(yr, mo, 1).getTime();
  const weeks = Math.ceil(new Date(yr, mo, 0).getDate() / 7);
  const done = new Map();
  for (const row of submissions) {
    const ts = new Date(row.timestamp || row.createdAt).getTime();
    if (!ts || ts < start || ts >= end) continue;
    const trainer = lc(row.trainerEmail);
    if (!trainer) continue;
    const key = `${trainer}|${lc(row.assessorEmail || row.submittedBy || row.email)}|${lc(row.assessmentType)}`;
    done.set(key, (done.get(key) || 0) + 1);
  }
  const targets = (manager) => {
    const override = settings.supervisorTargets?.[lc(manager)];
    let tof = Number(override?.tofTarget) > 0 ? Number(override.tofTarget) : settings.tofTarget;
    let coaching = Number(override?.coachingTarget) > 0 ? Number(override.coachingTarget) : settings.coachingTarget;
    if (override?.cadence === 'weekly') { tof *= weeks; coaching *= weeks; }
    return { tof, coaching };
  };
  const visible = lockToOwn ? trainers.filter((t) => lc(t.manager) === lc(viewerEmail)) : trainers;
  const options = {
    sites: [...new Set(visible.map((t) => t.site).filter(Boolean))].sort(),
    supervisors: [...new Map(visible.filter((t) => t.manager).map((t) => [lc(t.manager), t.managerName || t.manager])).entries()].map(([email, name]) => ({ email, name })).sort((a, b) => a.name.localeCompare(b.name)),
  };
  const rows = visible.filter((t) => (!filters.site || t.site === filters.site) && (!filters.managerEmail || lc(t.manager) === lc(filters.managerEmail)));
  const managers = new Map();
  const list = rows.map((t) => {
    const target = targets(t.manager);
    const tofCount = done.get(`${lc(t.email)}|${lc(t.manager)}|trainer evaluation`) || 0;
    const coachCount = done.get(`${lc(t.email)}|${lc(t.manager)}|coaching`) || 0;
    const tofDone = tofCount >= target.tof; const coachDone = coachCount >= target.coaching;
    const fulfilled = tofDone && coachDone;
    const key = lc(t.manager) || '(unassigned)';
    const m = managers.get(key) || { managerEmail: t.manager || '', managerName: t.managerName || 'Unassigned', total: 0, done: 0, pending: 0 };
    m.total += 1; if (fulfilled) m.done += 1; else m.pending += 1;
    managers.set(key, m);
    return { trainerEmail: t.email, trainerName: t.name, managerEmail: t.manager, managerName: t.managerName, site: t.site, tofDone, coachDone, fulfilled, tofCount, coachCount, tofTarget: target.tof, coachTarget: target.coaching };
  }).sort((a, b) => String(a.managerName).localeCompare(String(b.managerName)) || String(a.trainerName).localeCompare(String(b.trainerName)));
  const supervisors = [...managers.values()].map((m) => ({ ...m, pct: m.total ? Math.round((m.done / m.total) * 100) : 0 })).sort((a, b) => b.pct - a.pct);
  const nowYm = monthKey(now);
  const dueDay = Math.min(settings.deadlineDay || 25, new Date(yr, mo, 0).getDate());
  let deadline;
  if (ym < nowYm) deadline = { current: false, elapsedPct: 100, daysLeft: 0, dueDay, label: 'Month closed' };
  else if (ym > nowYm) deadline = { current: false, elapsedPct: 0, daysLeft: dueDay, dueDay, label: `Due by day ${dueDay}` };
  else {
    const left = dueDay - now.getDate();
    deadline = { current: true, dueDay, elapsedPct: Math.max(0, Math.min(100, Math.round((now.getDate() / dueDay) * 100))), daysLeft: left,
      label: left > 0 ? `${left} day${left === 1 ? '' : 's'} to day ${dueDay}` : left === 0 ? `Due today (day ${dueDay})` : `Past due (day ${dueDay})` };
  }
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return { value: monthKey(d), label: d.toLocaleString('en-US', { month: 'long', year: 'numeric' }) };
  });
  const totalDone = list.filter((t) => t.fulfilled).length;
  return {
    month: ym, monthLabel: new Date(yr, mo - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' }),
    overallPct: list.length ? Math.round((totalDone / list.length) * 100) : 0, totalTrainers: list.length, totalDone, totalPending: list.length - totalDone,
    deadline, supervisors, trainers: list, options: { ...options, months },
  };
}
