import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, ClipboardCheck, FileText, LineChart, RefreshCw, Scale, Target, Users } from 'lucide-react';
import { api } from '../api.js';
import { PageHeader, Tabs } from '../components/common.jsx';
import { CalibrationTab, ProgressTab } from './ReportsExtra.jsx';
import { HubRecords, SubmissionTable, SubmissionsPage } from './Submissions.jsx';
import { canSee, reportTabVisible } from '../nav.js';

const canSeeForm = (user, access, form) => canSee(user, access, form.id);

const TABS = [
  { id: 'dash', label: 'Dashboard', icon: BarChart3 },
  { id: 'sub', label: 'Submissions', icon: FileText },
  { id: 'site', label: 'Site analysis', icon: LineChart },
  { id: 'progress', label: 'Progress', icon: Target },
  { id: 'calib', label: 'Calibration', icon: Scale },
];

export function weeklyCounts(rows, weeks = 5) {
  const now = new Date();
  return Array.from({ length: weeks }, (_, index) => {
    const back = weeks - 1 - index;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (back * 7 + 6)).getTime();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back * 7, 23, 59, 59, 999).getTime();
    const count = rows.filter((row) => {
      const time = new Date(row.timestamp || row.createdAt).getTime();
      return time >= start && time <= end;
    }).length;
    return { label: back === 0 ? 'Now' : `${back}w`, count };
  });
}

export function average(rows) {
  const scores = rows.map((row) => Number(row.scorePct)).filter((value) => value > 0);
  return scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
}

export function BarChart({ weeks }) {
  const max = Math.max(1, ...weeks.map((week) => week.count));
  return (
    <div className="bars" role="img" aria-label="Evaluations submitted over the last five weeks">
      {weeks.map((week) => (
        <div className="bar-col" key={week.label}>
          <span className="bar-value">{week.count}</span>
          <span className="bar-track"><span className="bar-fill" style={{ height: `${Math.max(6, Math.round((week.count / max) * 100))}%` }} /></span>
          <span className="bar-label">{week.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Fetches up to `pages` pages of submissions (API caps pageSize at 100). */
export function useSubmissions(pages = 3) {
  const [state, setState] = useState({ rows: [], total: 0, error: '', loading: true });
  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    try {
      const first = await api('/submissions?page=1&pageSize=100');
      let rows = first.rows || [];
      for (let page = 2; page <= Math.min(pages, first.totalPages || 1); page += 1) {
        rows = rows.concat((await api(`/submissions?page=${page}&pageSize=100`)).rows || []);
      }
      setState({ rows, total: first.total ?? rows.length, error: '', loading: false });
    } catch (reason) {
      setState({ rows: [], total: 0, error: reason.message, loading: false });
    }
  }, [pages]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

function Dashboard({ data }) {
  const { rows, total } = data;
  const avg = average(rows);
  const byType = useMemo(() => {
    const map = new Map();
    rows.forEach((row) => map.set(row.assessmentType || 'Other', (map.get(row.assessmentType || 'Other') || 0) + 1));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);
  const max = Math.max(1, ...byType.map(([, count]) => count));
  return (
    <>
      <div className="stat-grid">
        <article className="stat-card"><span className="stat-icon orange-bg"><ClipboardCheck size={19} /></span><span className="stat-label">SUBMISSIONS</span><strong>{total}</strong><small>Visible to your role</small></article>
        <article className="stat-card"><span className="stat-icon purple-bg"><BarChart3 size={19} /></span><span className="stat-label">AVG. SCORE</span><strong>{avg === null ? '—' : `${avg}%`}</strong><small>Across the latest {rows.length} records</small></article>
        <article className="stat-card"><span className="stat-icon brown-bg"><Users size={19} /></span><span className="stat-label">TRAINERS EVALUATED</span><strong>{new Set(rows.map((row) => row.trainerEmail).filter(Boolean)).size}</strong><small>Distinct in the latest records</small></article>
      </div>
      <div className="two-col">
        <section className="panel"><div className="panel-heading"><div><h3>Weekly activity</h3><p>Evaluations over the last five weeks.</p></div></div><BarChart weeks={weeklyCounts(rows)} /></section>
        <section className="panel"><div className="panel-heading"><div><h3>By assessment type</h3><p>Share of the latest records.</p></div></div>
          {byType.length ? <ul className="hbars">{byType.map(([name, count]) => <li key={name}><span>{name}</span><span className="hbar"><span style={{ width: `${(count / max) * 100}%` }} /></span><strong>{count}</strong></li>)}</ul>
            : <div className="empty-state">No data yet.</div>}
        </section>
      </div>
      <section className="panel section-gap-top"><div className="panel-heading"><div><h3>Recent evaluations</h3><p>Latest submissions you are permitted to view.</p></div></div><SubmissionTable rows={rows.slice(0, 8)} /></section>
    </>
  );
}

function SiteAnalysis({ rows }) {
  const sites = useMemo(() => {
    const map = new Map();
    rows.forEach((row) => {
      const key = row.site || 'Unassigned';
      const entry = map.get(key) || { site: key, count: 0, scores: [], trainers: new Set() };
      entry.count += 1;
      if (Number(row.scorePct) > 0) entry.scores.push(Number(row.scorePct));
      if (row.trainerEmail) entry.trainers.add(row.trainerEmail);
      map.set(key, entry);
    });
    return [...map.values()].map((entry) => ({ ...entry, avg: entry.scores.length ? Math.round(entry.scores.reduce((a, b) => a + b, 0) / entry.scores.length) : null, trainers: entry.trainers.size }))
      .sort((a, b) => b.count - a.count);
  }, [rows]);
  return (
    <section className="panel">
      <div className="panel-heading"><div><h3>Performance by site</h3><p>Based on the latest {rows.length} records you can view.</p></div></div>
      {sites.length ? <div className="table-scroll"><table><thead><tr><th>Site</th><th>Evaluations</th><th>Trainers</th><th>Avg. score</th></tr></thead>
        <tbody>{sites.map((entry) => <tr key={entry.site}><td><strong>{entry.site}</strong></td><td>{entry.count}</td><td>{entry.trainers}</td><td>{entry.avg === null ? '—' : <span className="score-pill">{entry.avg}%</span>}</td></tr>)}</tbody></table></div>
        : <div className="empty-state"><LineChart size={25} /><strong>No site data yet</strong></div>}
    </section>
  );
}

export default function Reports({ onSelect, initialTab = 'dash', user, access, structure, portalPermissions }) {
  const order = (access?.reportTabOrder || []).map((id) => (id === 'siteAnalysis' ? 'site' : id));
  const rank = (id) => (order.includes(id) ? order.indexOf(id) : 99);
  const tabs = TABS.filter((item) => reportTabVisible(user, access, item.id)).sort((a, b) => rank(a.id) - rank(b.id));
  const [chosen, setTab] = useState(initialTab);
  const tab = tabs.some((item) => item.id === chosen) ? chosen : tabs[0]?.id;
  const data = useSubmissions();
  const hubForms = (structure?.forms || []).filter((form) => form.id !== 'tof' && !form.id.startsWith('_') && (!form.builtin) && canSeeForm(user, access, form));
  const [source, setSource] = useState('tof');
  const activeForm = hubForms.find((form) => form.id === source);
  return (
    <>
      <PageHeader eyebrow="REPORTS" title="Dashboard & submissions" description="Analytics and submission tracking for your scope."
        action={<button className="button secondary" onClick={data.reload}><RefreshCw size={15} /> Refresh</button>} />
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {data.error && <div className="notice error">{data.error}</div>}
      {tab === 'dash' && <Dashboard data={data} />}
      {tab === 'sub' && <>
        {hubForms.length > 0 && <div className="chip-row source-switch" role="tablist" aria-label="Submission type">
          {[{ id: 'tof', label: 'Evaluations' }, ...hubForms].map((item) => <button key={item.id} type="button" role="tab" aria-selected={source === item.id} className={`chip ${source === item.id ? 'active' : ''}`} onClick={() => setSource(item.id)}>{item.label || item.id}</button>)}
        </div>}
        {activeForm ? <HubRecords form={activeForm} user={user} portalPermissions={portalPermissions} /> : <SubmissionsPage onSelect={onSelect} embedded user={user} />}
      </>}
      {tab === 'site' && <SiteAnalysis rows={data.rows} />}
      {tab === 'progress' && <ProgressTab user={user} portalPermissions={portalPermissions} />}
      {tab === 'calib' && <CalibrationTab />}
    </>
  );
}
