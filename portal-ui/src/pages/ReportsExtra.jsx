import { Fragment, useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { api } from '../api.js';
import { canDo } from '../lib/hubActions.js';
import Select from '../components/Select.jsx';

const Loading = () => <div className="empty-state"><span className="loader" /> Loading…</div>;
const Empty = ({ text }) => <div className="empty-state"><strong>Nothing to show</strong><span>{text}</span></div>;

function useReport(path, params) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value)).toString();
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const load = useCallback(() => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    api(`${path}${query ? `?${query}` : ''}`).then((data) => setState({ data, error: '', loading: false }))
      .catch((reason) => setState({ data: null, error: reason.message, loading: false }));
  }, [path, query]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

const FilterSelect = ({ label, value, onChange, options, any = 'All' }) => (
  <label className="field"><span className="field-label">{label}</span>
    <Select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{any}</option>
      {options.map((option) => (typeof option === 'object' ? <option key={option.value || option.email} value={option.value ?? option.email}>{option.label ?? option.name}</option> : <option key={option}>{option}</option>))}
    </Select></label>
);

export function CalibrationTab() {
  const [filters, setFilters] = useState({ mode: 'inhouse_vs_bpos', month: '', site: '', assessor: '' });
  const [open, setOpen] = useState(null);
  const { data, error, loading } = useReport('/reports/calibration', filters);
  const set = (key) => (value) => { setOpen(null); setFilters((current) => ({ ...current, [key]: value })); };
  return (
    <section className="panel">
      <div className="panel-heading"><div><h3>Calibration</h3><p>Compares evaluations of the same trainer, type and month across assessors. Calibrated = same score band and at least 80% matching attribute ratings.</p></div></div>
      <div className="cal-modes">
        {[['inhouse_vs_bpos', 'In-House vs BPOs'], ['inhouse_vs_inhouse', 'In-House vs In-House']].map(([id, label]) => (
          <button key={id} type="button" className={`chip ${filters.mode === id ? 'active' : ''}`} onClick={() => set('mode')(id)}>{label}</button>))}
      </div>
      <div className="report-filters">
        <FilterSelect label="Month" value={filters.month} onChange={set('month')} options={data?.options.months || []} />
        <FilterSelect label="Site" value={filters.site} onChange={set('site')} options={data?.options.sites || []} />
        <FilterSelect label="Assessor" value={filters.assessor} onChange={set('assessor')} options={data?.options.assessors || []} />
      </div>
      {error && <div className="notice error">{error}</div>}
      {loading && !data ? <Loading /> : data && (
        <>
          <div className="stat-grid">
            <article className="stat-card"><span className="stat-label">PAIRS COMPARED</span><strong>{data.summary.total}</strong></article>
            <article className="stat-card"><span className="stat-label">CALIBRATED</span><strong>{data.summary.calibrated}</strong></article>
            <article className="stat-card"><span className="stat-label">NOT CALIBRATED</span><strong>{data.summary.notCalibrated}</strong></article>
          </div>
          {!data.rows.length ? <Empty text="No trainer has been evaluated by two assessors of these scopes in the same month yet." /> : (
            <div className="table-scroll"><table>
              <thead><tr><th /><th>Trainer</th><th>Month · type</th><th>Assessor A</th><th>Assessor B</th><th>Δ score</th><th>Attributes</th><th>Result</th></tr></thead>
              <tbody>{data.rows.map((row, index) => (
                <Fragment key={`${row.trainerEmail}-${row.aAssessor}-${row.bAssessor}-${row.month}-${row.type}`}>
                  <tr className="clickable-row" onClick={() => setOpen(open === index ? null : index)}>
                    <td>{open === index ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                    <td><strong>{row.trainerEmail}</strong><small>{row.site}</small></td>
                    <td>{row.month}<small>{row.type}</small></td>
                    <td>{row.aAssessor}<small>{Math.round(row.aPct)}% · {row.aGrade}</small></td>
                    <td>{row.bAssessor}<small>{Math.round(row.bPct)}% · {row.bGrade}</small></td>
                    <td>{row.overallDelta}</td>
                    <td>{row.attrAgreementPct}%<small>{row.attrShared} shared</small></td>
                    <td><span className={row.calibrated ? 'pill-ok' : 'pill-bad'}>{row.calibrated ? 'Calibrated' : 'Not calibrated'}</span></td>
                  </tr>
                  {open === index && <tr className="cal-row-detail"><td colSpan={8}>
                    {row.mismatches.length ? <ul className="mismatch-list">{row.mismatches.map((item) => <li key={item.label}><strong>{item.label}</strong>: A rated {item.a}, B rated {item.b}</li>)}</ul> : <span>All shared attributes match.</span>}
                  </td></tr>}
                </Fragment>))}</tbody>
            </table></div>)}
        </>)}
    </section>
  );
}

export function ProgressTab({ user, portalPermissions }) {
  const [note, setNote] = useState(null);
  const [reminding, setReminding] = useState('');
  const canRemind = canDo(portalPermissions, user, 'sendReminders');
  const [filters, setFilters] = useState({ month: '', site: '', managerEmail: '' });
  const { data, error, loading } = useReport('/reports/progress', filters);
  async function remind(row) {
    setReminding(row.managerEmail); setNote(null);
    try {
      const result = await api('/reports/progress/remind', { method: 'POST', body: JSON.stringify({ managerEmail: row.managerEmail, month: data.month }) });
      setNote({ ok: true, text: `Reminder sent to ${result.to} (${result.pending} pending trainer${result.pending === 1 ? '' : 's'}).` });
    } catch (reason) { setNote({ ok: false, text: reason.message }); } finally { setReminding(''); }
  }
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));
  return (
    <section className="panel">
      <div className="panel-heading"><div><h3>Progress</h3><p>Did each training manager file their own Trainer Evaluation and Coaching for their trainers this month? Evaluations by other assessors do not count here.</p></div></div>
      <div className="report-filters">
        <FilterSelect label="Month" value={filters.month} onChange={set('month')} options={data?.options.months || []} any="Current month" />
        <FilterSelect label="Site" value={filters.site} onChange={set('site')} options={data?.options.sites || []} />
        <FilterSelect label="Supervisor" value={filters.managerEmail} onChange={set('managerEmail')} options={data?.options.supervisors || []} />
      </div>
      {error && <div className="notice error">{error}</div>}
      {note && <div className={`notice ${note.ok ? '' : 'error'}`} role="status">{note.text}</div>}
      {loading && !data ? <Loading /> : data && (
        <>
          <div className="stat-grid">
            <article className="stat-card"><span className="stat-label">{data.monthLabel.toUpperCase()}</span><strong>{data.overallPct}%</strong><small>{data.totalDone} of {data.totalTrainers} trainers fulfilled</small></article>
            <article className="stat-card"><span className="stat-label">PENDING</span><strong>{data.totalPending}</strong></article>
            <article className="stat-card"><span className="stat-label">DEADLINE</span><strong>Day {data.deadline.dueDay}</strong><small>{data.deadline.label}</small></article>
          </div>
          {!data.trainers.length ? <Empty text="No trainers are assigned to you for this filter." /> : (
            <>
              <h4>By supervisor</h4>
              <div className="table-scroll"><table>
                <thead><tr><th>Supervisor</th><th>Fulfilled</th><th>Pending</th><th style={{ width: '30%' }}>Progress</th>{canRemind && <th />}</tr></thead>
                <tbody>{data.supervisors.map((row) => (
                  <tr key={row.managerEmail || 'none'}><td><strong>{row.managerName}</strong><small>{row.managerEmail}</small></td><td>{row.done} / {row.total}</td><td>{row.pending}</td>
                    <td><div className="progress-meter" aria-label={`${row.pct}%`}><span style={{ width: `${row.pct}%` }} /></div><small>{row.pct}%</small></td>
                    {canRemind && <td>{row.pending > 0 && row.managerEmail ? <button className="button secondary small" disabled={reminding === row.managerEmail} onClick={() => remind(row)}>{reminding === row.managerEmail ? 'Sending…' : 'Remind'}</button> : null}</td>}</tr>))}</tbody>
              </table></div>
              <h4 className="section-gap-top">By trainer</h4>
              <div className="table-scroll"><table>
                <thead><tr><th>Trainer</th><th>Supervisor</th><th>Site</th><th>Evaluations</th><th>Coaching</th><th>Status</th></tr></thead>
                <tbody>{data.trainers.map((row) => (
                  <tr key={row.trainerEmail}><td><strong>{row.trainerName || row.trainerEmail}</strong><small>{row.trainerEmail}</small></td><td>{row.managerName || '—'}</td><td>{row.site || '—'}</td>
                    <td>{row.tofCount} / {row.tofTarget}</td><td>{row.coachCount} / {row.coachTarget}</td>
                    <td><span className={row.fulfilled ? 'pill-ok' : 'pill-bad'}>{row.fulfilled ? 'Fulfilled' : 'Pending'}</span></td></tr>))}</tbody>
              </table></div>
            </>)}
        </>)}
    </section>
  );
}
