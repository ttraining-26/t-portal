import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, CalendarDays, CheckCircle2, Clock3, Download, FileText, MoreHorizontal, Printer, RotateCcw, Search, Users, XCircle } from 'lucide-react';
import { api, dateLabel, titleCase } from '../api.js';
import { Modal, PageHeader, Pagination } from '../components/common.jsx';
import { ApproveModal, ResendModal, ScheduleModal } from '../components/HubActions.jsx';
import { EXPORT_ROW_CAP, rowsToCsv } from '../lib/csvExport.js';
import { canDo, canExport, statusesFor } from '../lib/hubActions.js';
import DateRange from '../components/DateRange.jsx';
import Select from '../components/Select.jsx';
import { hubListQuery } from '../lib/hubListFilters.js';

export function SubmissionTable({ rows, onSelect }) {
  if (!rows.length) return <div className="empty-state"><FileText size={25} /><strong>No submissions to show</strong><span>New evaluations will appear here.</span></div>;
  return (
    <div className="table-scroll"><table>
      <thead><tr><th>Date</th><th>Trainer</th><th>Site / LOB</th><th>Assessment</th><th>Score</th></tr></thead>
      <tbody>{rows.map((row) => (
        <tr key={row.id} onClick={() => onSelect?.(row)} className={onSelect ? 'clickable-row' : ''}>
          <td>{dateLabel(row.timestamp || row.createdAt)}</td>
          <td><strong>{row.trainerName || row.trainerEmail || '—'}</strong><small>{row.trainerEmail || ''}</small></td>
          <td>{row.site || '—'}<small>{row.lob || ''}</small></td>
          <td>{row.assessmentType || '—'}<small>{row.trainingStage || ''}</small></td>
          <td><span className="score-pill">{row.scorePct === null || row.scorePct === undefined ? '—' : `${Math.round(Number(row.scorePct))}%`}</span></td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}

const HIDDEN_KEYS = new Set(['id', 'collection', 'createdBy', 'submittedBy', 'createdAt', 'updatedAt', 'status', 'emailStatus', 'timestamp']);
const EMPTY_DEMO_FILTERS = { from: '', to: '', site: '', demoLob: '', status: '' };

/** Records submitted through hub forms (Demo Request, Material, Activities, custom forms). */
function DemoStats() {
  const [state, setState] = useState({ stats: null, error: '' });
  useEffect(() => {
    let live = true;
    api('/stats/demo').then((stats) => { if (live) setState({ stats, error: '' }); })
      .catch((reason) => { if (live) setState({ stats: null, error: reason.message }); });
    return () => { live = false; };
  }, []);
  const cards = [
    ['Candidates', 'total', Users, 'tone-blue'],
    ['Accepted', 'accepted', CheckCircle2, 'tone-green'],
    ['Re-demo', 'redemo', RotateCcw, 'tone-amber'],
    ['Rejected', 'rejected', XCircle, 'tone-orange'],
    ['Pending', 'pending', Clock3, 'tone-plum'],
  ];
  return <>
    {state.error && <div className="notice error" role="alert">Demo statistics could not be loaded: {state.error}</div>}
    <div className="stat-grid five">{cards.map(([label, key, Icon, tone]) => <article className="stat-card tile demo-stat" key={key}>
      <span className={`stat-icon ${tone}`} aria-hidden="true"><Icon size={18} /></span>
      <span className="stat-label">{label}</span><strong>{state.stats ? state.stats[key] : '…'}</strong>
    </article>)}</div>
  </>;
}

export function HubRecords({ form, user, portalPermissions }) {
  const collection = ({ demoRequest: 'demoRequests', material: 'materials', activities: 'activities' })[form.id] || form.id;
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const [menu, setMenu] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [note, setNote] = useState(null);
  const [tick, setTick] = useState(0);
  const [statsKey, setStatsKey] = useState(0);
  const [filters, setFilters] = useState(EMPTY_DEMO_FILTERS);
  const mayEdit = canDo(portalPermissions, user, 'editStatus');
  const mayApprove = collection === 'materials' && canDo(portalPermissions, user, 'approveMaterials');
  const maySchedule = collection === 'demoRequests' && canDo(portalPermissions, user, 'scheduleDemos');
  const mayResend = Boolean(form.postSubmit?.email) && canDo(portalPermissions, user, 'resendEmail');
  const statuses = statusesFor(collection, form);
  const demoView = collection === 'demoRequests';
  useEffect(() => { setPage(1); setSearch(''); setFilters(EMPTY_DEMO_FILTERS); setNote(null); }, [collection]);
  useEffect(() => {
    let live = true;
    setError('');
    const query = hubListQuery({ page, pageSize: 25, search, filters: demoView ? filters : {} });
    api(`/hub/${encodeURIComponent(collection)}?${query}`)
      .then((data) => { if (live) setResult(data); }).catch((reason) => { if (live) setError(reason.message); });
    return () => { live = false; };
  }, [collection, page, search, filters, tick, demoView]);
  const done = (_row, text, warn) => { setDialog(null); setNote({ ok: !warn, text }); setTick((n) => n + 1); setStatsKey((n) => n + 1); };
  async function changeStatus(row, status) {
    setNote(null);
    try { await api(`/hub/${encodeURIComponent(collection)}/${encodeURIComponent(row.id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); done(row, `Status set to ${status}.`, false); } catch (reason) { setNote({ ok: false, text: reason.message }); }
  }
  const rows = result?.rows || [];
  const title = (row) => row.title || row.candidateEmail || row.agentName || row.meetingType || titleCase(form.id);
  const labels = Object.fromEntries(Object.values(form.sections || {}).flat().concat(form.fields || []).map((field) => [field.id, field.label]));
  const formFields = Object.values(form.sections || {}).flat().concat(form.fields || []);
  const filterOptions = (id) => formFields.find((field) => field.id === id)?.options || [];
  const options = (values) => values.map((value) => typeof value === 'object' ? value.value ?? value.label : value).filter(Boolean);
  const filterActive = Object.values(filters).some(Boolean);
  const changeFilter = (key, value) => { setPage(1); setFilters((current) => ({ ...current, [key]: value })); };
  return (
    <section className="panel">
      <div className="toolbar"><label className="searchbox"><Search size={16} /><input placeholder={`Search ${form.label || form.id}`} value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} /></label><span className="muted">{result?.total ?? rows.length} records</span></div>
      {collection === 'demoRequests' && <DemoStats key={statsKey} />}
      {demoView && <div className="filter-row hub-filter-row" aria-label="Filter demo requests">
        <DateRange label="Submitted date" value={{ from: filters.from, to: filters.to }} onChange={({ from, to }) => { setPage(1); setFilters((current) => ({ ...current, from, to })); }} />
        <Select size="sm" aria-label="Filter by site" value={filters.site} onChange={(event) => changeFilter('site', event.target.value)}>
          <option value="">All sites</option>{options(filterOptions('site')).map((value) => <option key={value} value={value}>{value}</option>)}
        </Select>
        <Select size="sm" aria-label="Filter by demo LOB" value={filters.demoLob} onChange={(event) => changeFilter('demoLob', event.target.value)}>
          <option value="">All demo LOBs</option>{options(filterOptions('demoLob')).map((value) => <option key={value} value={value}>{value}</option>)}
        </Select>
        <Select size="sm" aria-label="Filter by status" value={filters.status} onChange={(event) => changeFilter('status', event.target.value)}>
          <option value="">All statuses</option>{statuses.map((value) => <option key={value} value={value}>{value}</option>)}
        </Select>
        <button type="button" className="button quiet small" disabled={!filterActive} onClick={() => { setPage(1); setFilters(EMPTY_DEMO_FILTERS); }}>
          <RotateCcw size={14} /> Reset filters
        </button>
      </div>}
      {error && <div className="notice error">{error}</div>}
      {note && <div className={`notice ${note.ok ? '' : 'error'}`} role="status">{note.text}</div>}
      {!rows.length ? <div className="empty-state"><FileText size={25} /><strong>No records yet</strong><span>Submissions of this form appear here.</span></div> : (
        <div className="table-scroll"><table>
          <thead>{demoView
            ? <tr><th>Date</th><th>Submitted by</th><th>Site</th><th>Candidate</th><th>Demo LOB</th><th>Requested</th><th>Result</th><th className="num">Score</th><th>Status</th><th>Schedule</th><th><span className="sr-only">Actions</span></th></tr>
            : <tr><th>Date</th><th>Record</th><th>Site</th><th>Submitted by</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>}</thead>
          <tbody>{rows.map((row) => (
            <tr key={row.id} className="clickable-row" onClick={() => setOpen(row)}>
              <td>{dateLabel(row.createdAt)}</td>
              {demoView ? <>
                <td>{row.submittedBy || row.createdBy || '—'}</td><td>{row.site || '—'}</td><td><strong>{row.candidateEmail || '—'}</strong></td>
                <td>{row.demoLob || '—'}</td><td>{row.requestedDate ? dateLabel(row.requestedDate) : '—'}</td>
                <td>{row.demoResult ? <span className={`result-tag ${String(row.demoResult).toLowerCase().replace(/[^a-z]/g, '')}`}>{row.demoResult}</span> : '—'}</td>
                <td className="num">{row.demoScore || row.scorePct ? `${Math.round(Number(row.demoScore || row.scorePct) * 10) / 10}%` : '—'}</td>
              </> : <><td><strong>{title(row)}</strong></td><td>{row.site || '—'}<small>{row.lob || ''}</small></td><td>{row.submittedBy || row.createdBy || '—'}</td></>}
              <td onClick={(event) => event.stopPropagation()}>{mayEdit
                ? <Select size="sm" className="status-select" aria-label="Status" value={row.status || statuses[0]} onChange={(event) => changeStatus(row, event.target.value)}>{[...new Set([row.status, ...statuses].filter(Boolean))].map((item) => <option key={item}>{item}</option>)}</Select>
                : <span className="status-tag">{row.status || 'Submitted'}</span>}{row.scheduledDate && <small>{row.scheduledDate} {row.scheduledTime}</small>}</td>
              {demoView && <td onClick={(event) => event.stopPropagation()}>{maySchedule
                ? <button type="button" className="button quiet small schedule-action" onClick={() => setDialog({ type: 'schedule', row })}>
                  {row.scheduledDate ? <CalendarClock size={14} /> : <CalendarDays size={14} />}{row.scheduledDate ? 'Reschedule' : 'Schedule'}
                </button> : '—'}</td>}
              <td className="row-menu" onClick={(event) => event.stopPropagation()}>
                <button className="icon-button" aria-label="Row actions" aria-haspopup="menu" aria-expanded={menu === row.id} onClick={() => setMenu(menu === row.id ? null : row.id)}><MoreHorizontal size={17} /></button>
                {menu === row.id && <div className="action-menu" role="menu" onMouseLeave={() => setMenu(null)}>
                  <button role="menuitem" onClick={() => { setMenu(null); setOpen(row); }}>View details</button>
                  {maySchedule && <button role="menuitem" onClick={() => { setMenu(null); setDialog({ type: 'schedule', row }); }}>{row.scheduledDate ? 'Reschedule demo…' : 'Schedule demo…'}</button>}
                  {mayApprove && row.status !== 'Approved' && <button role="menuitem" onClick={() => { setMenu(null); setDialog({ type: 'approve', row }); }}>Approve material…</button>}
                  {mayResend && <button role="menuitem" onClick={() => { setMenu(null); setDialog({ type: 'resend', row }); }}>Resend email…</button>}
                </div>}
              </td>
            </tr>))}</tbody>
        </table></div>)}
      <Pagination page={result?.page || page} totalPages={result?.totalPages || 1} onPage={setPage} />
      {dialog?.type === 'approve' && <ApproveModal row={dialog.row} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.type === 'schedule' && <ScheduleModal row={dialog.row} canInvite={canDo(portalPermissions, user, 'sendReminders')} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.type === 'resend' && <ResendModal collection={collection} row={dialog.row} onClose={() => setDialog(null)} onDone={done} />}
      {open && <Modal title={title(open)} onClose={() => setOpen(null)}>
        <dl className="detail-grid">{Object.entries(open).filter(([key, value]) => !HIDDEN_KEYS.has(key) && value !== '' && value !== null && typeof value !== 'object')
          .map(([key, value]) => <div className="detail-item" key={key}><dt>{labels[key] || titleCase(key)}</dt><dd>{String(value)}</dd></div>)}
          <div className="detail-item"><dt>Submitted</dt><dd>{dateLabel(open.createdAt)} · {open.submittedBy || open.createdBy || '—'}</dd></div>
          {open.emailStatus && <div className="detail-item"><dt>Confirmation email</dt><dd>{open.emailStatus}</dd></div>}</dl>
      </Modal>}
    </section>
  );
}

export function SubmissionsPage({ onSelect, embedded = false, user }) {
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setError('');
      setResult(await api(`/submissions?page=${page}&pageSize=25&search=${encodeURIComponent(search)}`));
    } catch (reason) {
      setError(reason.message);
    }
  }, [page, search]);
  useEffect(() => { load(); }, [load]);
  async function exportCsv() {
    setExporting(true); setError('');
    try {
      if ((result?.total || 0) > EXPORT_ROW_CAP) throw new Error('Export is capped at 5,000 rows — narrow your filters and try again.');
      const all = [];
      for (let p = 1; all.length < (result?.total || 0) && p <= Math.ceil(EXPORT_ROW_CAP / 100); p += 1) {
        const chunk = await api(`/submissions?export=1&page=${p}&pageSize=100&search=${encodeURIComponent(search)}`);
        all.push(...chunk.rows);
        if (p >= chunk.totalPages) break;
      }
      const url = URL.createObjectURL(new Blob([rowsToCsv(all)], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url; link.download = `submissions-${new Date().toISOString().slice(0, 10)}.csv`; link.click();
      URL.revokeObjectURL(url);
    } catch (reason) { setError(reason.message); } finally { setExporting(false); }
  }
  return (
    <>
      {!embedded && <PageHeader eyebrow="REPORTS" title="Submissions" description="Review role-scoped observation records." />}
      <section className="panel">
        <div className="toolbar"><label className="searchbox"><Search size={16} /><input placeholder="Search trainer, site, or assessment" value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} /></label><span className="muted">{result?.total ?? 0} records</span>
          {canExport(user) && <button className="button secondary" onClick={exportCsv} disabled={exporting || !result?.total}><Download size={15} /> {exporting ? 'Exporting…' : 'Export CSV'}</button>}</div>
        {error && <div className="notice error">{error}</div>}
        <SubmissionTable rows={result?.rows || []} onSelect={onSelect} />
        <Pagination page={result?.page || page} totalPages={result?.totalPages || 1} onPage={setPage} />
      </section>
    </>
  );
}

export function SubmissionDetail({ row, user, onClose }) {
  const excluded = new Set(['id', '_id', 'data', 'scorePct']);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const canSendFeedback = ['admin', 'supervisor'].includes(user.role) && user.permissions?.canSendEmail !== false;
  async function sendFeedback() {
    setError('');
    setBusy(true);
    try {
      await api(`/submissions/${encodeURIComponent(row.id)}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ message: feedback }),
      });
      setFeedback('');
      setError('Feedback email sent.');
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }
  return <Modal title="Evaluation details" onClose={onClose}>
    <div className="print-sheet">
      <div className="print-heading"><span className="eyebrow red">TRAINING TEAM</span><h2>{row.assessmentType || 'Evaluation'}</h2><p>{row.site} · {row.lob} · {dateLabel(row.timestamp)}</p></div>
      <div className="detail-grid">
        {Object.entries(row).filter(([key, value]) => !excluded.has(key) && value !== undefined && value !== null && value !== '')
          .map(([key, value]) => <div className="detail-item" key={key}><small>{titleCase(key)}</small><span>{typeof value === 'object' ? JSON.stringify(value) : String(value)}</span></div>)}
      </div>
    </div>
    {canSendFeedback && <div className="feedback-compose">
      <label className="field"><span className="field-label">Send feedback to {row.trainerEmail || 'trainer'}</span><textarea rows={3} value={feedback} onChange={(event) => setFeedback(event.target.value)} placeholder="Write coaching feedback…" /></label>
      {error && <div className={`notice ${error.includes('sent') ? '' : 'error'}`}>{error}</div>}
      <button className="button secondary" onClick={sendFeedback} disabled={busy || !feedback.trim()}>{busy ? 'Sending…' : 'Send feedback email'}</button>
    </div>}
    <div className="modal-actions"><button className="button secondary" onClick={onClose}>Close</button><button className="button primary" onClick={() => window.print()}><Printer size={15} /> Print / Save PDF</button></div>
  </Modal>;
}
