import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, BarChart3, Building2, CalendarCheck, ClipboardCheck, Eye, FilterX, Lightbulb, MapPin, Search, User, Users } from 'lucide-react';
import { dateLabel } from '../api.js';
import Select from '../components/Select.jsx';
import DateRange from '../components/DateRange.jsx';
import { Pagination } from '../components/common.jsx';
import { assessorOf, average, demoStats, distinct, filterRows, gradeFor, groupStats, profileStats, sortRows } from '../lib/dashboardStats.js';

const EMPTY = { search: '', site: '', type: '', lob: '', assessor: '', scope: '', from: '', to: '' };
const PAGE_SIZE = 10;
const initials = (name = '') => name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('') || '?';
const pct = (value) => (value === null || value === undefined ? '—' : `${Math.round(value * 10) / 10}%`);
const ROLE_LABELS = { admin: 'Admin', supervisor: 'Supervisor', site_supervisor: 'Site supervisor', training_lead: 'Training lead', sr_trainer: 'Senior trainer', trainer: 'Trainer' };

function GradePill({ value }) {
  const grade = gradeFor(value);
  return grade ? <span className={`grade-pill ${grade.tone}`}>{grade.label}</span> : <span className="muted">—</span>;
}

function FilterSelect({ label, value, onChange, options, all }) {
  return <Select size="sm" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
    <option value="">{all}</option>
    {options.map((option) => <option key={option} value={option}>{option}</option>)}
  </Select>;
}

function SummaryPanel({ title, icon: Icon, children, empty }) {
  return <section className="panel summary-panel">
    <div className="panel-heading"><h3>{title}</h3><Icon size={18} aria-hidden="true" className="panel-icon" /></div>
    {empty ? <div className="empty-state compact"><span>Nothing to show for these filters.</span></div> : <div className="table-scroll summary-scroll">{children}</div>}
  </section>;
}

export default function Dashboard({ data, user, onSelect }) {
  const { rows, total, loading } = data;
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState({ key: 'date', dir: 'desc' });
  const set = (key) => (value) => { setPage(1); setFilters((current) => ({ ...current, [key]: value })); };
  const active = Object.entries(filters).some(([, value]) => value);

  const filtered = useMemo(() => filterRows(rows, filters), [rows, filters]);
  const options = useMemo(() => ({
    sites: distinct(rows, (row) => row.site), types: distinct(rows, (row) => row.assessmentType), lobs: distinct(rows, (row) => row.lob),
    assessors: distinct(rows, assessorOf), scopes: distinct(rows, (row) => row.scope),
  }), [rows]);
  const sorted = useMemo(() => sortRows(filtered, sort.key, sort.dir), [filtered, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const visible = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const profile = useMemo(() => profileStats(rows, user.email), [rows, user.email]);
  const byTrainer = useMemo(() => groupStats(filtered, (row) => row.trainerName || row.trainerEmail), [filtered]);
  const bySite = useMemo(() => groupStats(filtered, (row) => row.site), [filtered]);
  const demos = useMemo(() => demoStats(filtered), [filtered]);
  const coaching = useMemo(() => groupStats(filtered.filter((row) => row.assessmentType === 'Coaching'), (row) => row.trainerName || row.trainerEmail), [filtered]);

  const sortBy = (key) => setSort((current) => ({ key, dir: current.key === key && current.dir === 'desc' ? 'asc' : 'desc' }));
  const Head = ({ id, children }) => <th aria-sort={sort.key === id ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
    <button type="button" className="th-sort" onClick={() => sortBy(id)}>{children}{sort.key === id ? (sort.dir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />) : <ArrowUpDown size={13} className="dim" />}</button></th>;

  return (
    <div className="dash">
      <section className="dash-welcome panel">
        <div><h2>Welcome back, {user.name?.split(' ')[0] || 'there'}</h2><p>Here is your training activity overview.</p></div>
      </section>

      <div className="dash-layout">
        <aside className="dash-side">
          <section className="panel profile-card">
            <span className="profile-avatar" aria-hidden="true">{initials(user.name || user.email)}</span>
            <h3>{user.name || user.email}</h3>
            <span className="role-tag">{ROLE_LABELS[user.role] || user.role}</span>
            <p className="profile-line"><MapPin size={14} aria-hidden="true" />{user.site || 'All sites'}</p>
            <p className="profile-line muted">{user.email}</p>
            <dl className="profile-stats">
              <div><dt>My evaluations</dt><dd>{profile.mine}</dd></div>
              <div><dt>My avg score</dt><dd>{pct(profile.myAvg)}</dd></div>
              <div><dt>This month</dt><dd>{profile.thisMonth}</dd></div>
            </dl>
          </section>
          <div className="stat-grid two">
            <article className="stat-card"><strong>{loading ? '…' : total}</strong><span className="stat-label">Total evaluations</span><span className="stat-icon tone-orange" aria-hidden="true"><ClipboardCheck size={18} /></span></article>
            <article className="stat-card"><strong>{pct(average(rows))}</strong><span className="stat-label">Average score</span><span className="stat-icon tone-plum" aria-hidden="true"><BarChart3 size={18} /></span></article>
            <article className="stat-card"><strong>{new Set(rows.map((row) => row.trainerEmail).filter(Boolean)).size}</strong><span className="stat-label">Trainers evaluated</span><span className="stat-icon tone-green" aria-hidden="true"><Users size={18} /></span></article>
            <article className="stat-card"><strong>{options.sites.length}</strong><span className="stat-label">Sites covered</span><span className="stat-icon tone-teal" aria-hidden="true"><Building2 size={18} /></span></article>
          </div>
        </aside>

        <section className="panel history">
          <div className="panel-heading"><div><h3>Submission history</h3><p>{filtered.length} of {rows.length} records{active ? ' match your filters' : ''}</p></div></div>
          <div className="filter-bar">
            <label className="searchbox grow"><Search size={16} aria-hidden="true" /><input placeholder="Search trainer, agent, batch…" value={filters.search} onChange={(event) => set('search')(event.target.value)} aria-label="Search submissions" /></label>
            <DateRange value={{ from: filters.from, to: filters.to }} onChange={({ from, to }) => { setPage(1); setFilters((current) => ({ ...current, from, to })); }} />
          </div>
          <div className="filter-row">
            <FilterSelect label="Site" all="All sites" value={filters.site} onChange={set('site')} options={options.sites} />
            <FilterSelect label="Assessment type" all="All types" value={filters.type} onChange={set('type')} options={options.types} />
            <FilterSelect label="LOB" all="All LOBs" value={filters.lob} onChange={set('lob')} options={options.lobs} />
            <FilterSelect label="Assessor" all="All assessors" value={filters.assessor} onChange={set('assessor')} options={options.assessors} />
            {options.scopes.length > 0 && <FilterSelect label="Scope" all="All scopes" value={filters.scope} onChange={set('scope')} options={options.scopes} />}
            <button type="button" className="button quiet small" disabled={!active} onClick={() => { setFilters(EMPTY); setPage(1); }}><FilterX size={14} />Reset filters</button>
          </div>
          {loading && !rows.length ? <div className="empty-state"><span className="loader" /><span>Loading evaluations…</span></div>
            : !visible.length ? <div className="empty-state"><ClipboardCheck size={24} /><strong>No evaluations found</strong><span>{active ? 'Try a wider date range or reset the filters.' : 'New evaluations will appear here.'}</span></div>
              : <div className="table-scroll"><table className="roomy">
                <thead><tr><Head id="date">Date</Head><Head id="trainer">Trainer</Head><Head id="site">Site</Head><Head id="type">Type</Head><Head id="score">Score</Head><th>Grade</th><th><span className="sr-only">View</span></th></tr></thead>
                <tbody>{visible.map((row) => <tr key={row.id} className={onSelect ? 'clickable-row' : ''} onClick={() => onSelect?.(row)}>
                  <td>{dateLabel(row.timestamp || row.createdAt)}</td>
                  <td><strong>{row.trainerName || row.trainerEmail || '—'}</strong></td>
                  <td>{row.site || '—'}</td>
                  <td>{row.assessmentType || '—'}</td>
                  <td className="num">{pct(Number(row.scorePct) || null)}</td>
                  <td><GradePill value={row.scorePct} /></td>
                  <td>{onSelect && <button type="button" className="icon-button" aria-label="View evaluation" onClick={(event) => { event.stopPropagation(); onSelect(row); }}><Eye size={16} /></button>}</td>
                </tr>)}</tbody>
              </table></div>}
          <Pagination page={page} totalPages={pages} onPage={setPage} />
        </section>
      </div>

      <div className="summary-grid">
        <SummaryPanel title="Trainer evaluations" icon={User} empty={!byTrainer.length}>
          <table><thead><tr><th>Trainer</th><th className="num">Evals</th><th className="num">Avg rate</th><th>Grade</th></tr></thead>
            <tbody>{byTrainer.map((item) => <tr key={item.key}><td>{item.key}</td><td className="num">{item.count}</td><td className="num">{pct(item.avg)}</td><td><GradePill value={item.avg} /></td></tr>)}</tbody></table>
        </SummaryPanel>
        <SummaryPanel title="Site evaluations" icon={Building2} empty={!bySite.length}>
          <table><thead><tr><th>Site</th><th className="num">Evals</th><th className="num">Avg rate</th><th>Grade</th></tr></thead>
            <tbody>{bySite.map((item) => <tr key={item.key}><td>{item.key}</td><td className="num">{item.count}</td><td className="num">{pct(item.avg)}</td><td><GradePill value={item.avg} /></td></tr>)}</tbody></table>
        </SummaryPanel>
        <SummaryPanel title="Demo evaluations" icon={CalendarCheck} empty={!demos.length}>
          <table><thead><tr><th>Trainer</th><th className="num">Demos</th><th className="num">Accepted</th><th className="num">Re-demo</th><th className="num">Rejected</th><th className="num">Avg</th></tr></thead>
            <tbody>{demos.map((item) => <tr key={item.key}><td>{item.key}</td><td className="num">{item.demos}</td><td className="num ok">{item.accepted}</td><td className="num warn">{item.redemo}</td><td className="num bad">{item.rejected}</td><td className="num">{pct(item.avg)}</td></tr>)}</tbody></table>
        </SummaryPanel>
        <SummaryPanel title="Coaching evaluations" icon={Lightbulb} empty={!coaching.length}>
          <table><thead><tr><th>Trainer</th><th className="num">Sessions</th><th className="num">Avg rate</th><th>Grade</th></tr></thead>
            <tbody>{coaching.map((item) => <tr key={item.key}><td>{item.key}</td><td className="num">{item.count}</td><td className="num">{pct(item.avg)}</td><td><GradePill value={item.avg} /></td></tr>)}</tbody></table>
        </SummaryPanel>
      </div>
    </div>
  );
}
