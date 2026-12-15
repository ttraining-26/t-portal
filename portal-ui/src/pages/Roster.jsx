import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, History, Pencil, RefreshCw, Search, UserMinus, UserPlus, Users, Check, X } from 'lucide-react';
import { api, dateLabel, titleCase } from '../api.js';
import { Field } from '../components/Field.jsx';
import { PageHeader, Pagination } from '../components/common.jsx';
import { useEvalSources } from '../components/Combo.jsx';

const ACTIONS = [
  { id: 'add', label: 'Add trainer', hint: 'Bring a new trainer onto the roster', icon: UserPlus, tone: 'green' },
  { id: 'change', label: 'Change details', hint: 'Update name, site, LOB or manager', icon: Pencil, tone: 'orange' },
  { id: 'terminate', label: 'Terminate', hint: 'Remove a trainer from the roster', icon: UserMinus, tone: 'red' },
  { id: 'reassign', label: 'Reassign team', hint: 'Move a trainer to a new manager', icon: ArrowLeftRight, tone: 'purple' },
];
const actionLabel = (id) => ACTIONS.find((action) => action.id === String(id || '').toLowerCase())?.label || titleCase(id || '');

function useManagers() {
  const [rows, setRows] = useState([]);
  useEffect(() => { api('/managers').then((result) => setRows(result.rows || [])).catch(() => setRows([])); }, []);
  return rows;
}

/** "Trainer roster": read-only list for the user's site / team. */
export function TrainerRoster({ onNavigate, canRequest }) {
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setError('');
      const result = await api(`/roster?page=${page}&pageSize=50&search=${encodeURIComponent(search)}`);
      setRows(result.rows);
      setTotal(result.total ?? result.rows.length);
      setTotalPages(result.totalPages);
    } catch (reason) { setError(reason.message); }
  }, [page, search]);
  useEffect(() => { load(); }, [load]);
  return (
    <>
      <PageHeader eyebrow="TEAM" title="Trainer roster" description="Trainers in your authorized site or team."
        action={canRequest && <button className="button primary" onClick={() => onNavigate('team-changes')}><UserPlus size={16} /> Request a change</button>} />
      <section className="panel">
        <div className="toolbar"><label className="searchbox"><Search size={16} /><input placeholder="Find a trainer" value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} /></label><span className="muted">{total} trainers</span></div>
        {error && <div className="notice error">{error}</div>}
        <div className="table-scroll"><table><thead><tr><th>Trainer</th><th>Site</th><th>LOB</th><th>Manager</th><th>Status</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.id}><td><strong>{row.trainerName || row.name || '—'}</strong><small>{row.trainerEmail || row.email}</small></td><td>{row.site || '—'}</td><td>{row.lob || '—'}</td><td>{row.managerName || row.managerEmail || '—'}{row.managerName && <small>{row.managerEmail}</small>}</td><td><span className="status-tag active">{row.status || 'Active'}</span></td></tr>)}</tbody>
        </table></div>
        {!rows.length && <div className="empty-state"><Users size={25} /><strong>No trainers found</strong></div>}
        <Pagination page={page} totalPages={totalPages} onPage={setPage} />
      </section>
    </>
  );
}

/** "Team Changes": pick an action, fill the request, follow request history. */
export function TeamChanges({ user, structure, notice }) {
  const [action, setAction] = useState('');
  const blank = { trainerEmail: '', trainerName: '', site: user.site || '', lob: '', newManagerEmail: '', reason: '' };
  const [form, setForm] = useState(blank);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const sources = useEvalSources();
  const managers = useManagers();
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const loadHistory = useCallback(async () => {
    try { setHistory((await api('/roster-requests')).rows); } catch (reason) { setError(reason.message); }
  }, []);
  useEffect(() => { loadHistory(); }, [loadHistory]);

  const trainerOptions = sources.trainers.map((trainer) => ({ value: trainer.email, label: `${trainer.name || trainer.email} — ${trainer.email}${trainer.site ? ` (${trainer.site})` : ''}` }));
  const managerOptions = managers.map((manager) => ({ value: manager.email, label: `${manager.name || manager.email} — ${manager.email}${manager.site ? ` (${manager.site})` : ''}` }));

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/roster-requests', { method: 'POST', body: JSON.stringify({ ...form, action }) });
      notice('Team change request submitted.');
      setForm(blank);
      setAction('');
      loadHistory();
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }

  const needsSite = !user.site && ['add', 'change'].includes(action);
  return (
    <>
      <PageHeader eyebrow="TEAM" title="Team changes" description="Request to add, change, reassign or remove trainers." />
      <section className="panel">
        <div className="panel-heading"><div><h3>New team change request</h3><p>Choose what you need to change.</p></div></div>
        <div className="action-cards">
          {ACTIONS.map(({ id, label, hint, icon: Icon, tone }) => (
            <button type="button" key={id} className={`action-card ${tone} ${action === id ? 'active' : ''}`} onClick={() => { setAction(id); setError(''); }}>
              <span className="action-icon"><Icon size={18} /></span><strong>{label}</strong><small>{hint}</small>
            </button>
          ))}
        </div>
        {action && (
          <form className="request-form" onSubmit={submit}>
            <div className="form-grid">
              {action === 'add'
                ? <>
                  <Field field={{ id: 'trainerName', label: 'Trainer name' }} value={form.trainerName} onChange={(value) => set('trainerName', value)} required />
                  <Field field={{ id: 'trainerEmail', label: 'Trainer email', type: 'email' }} value={form.trainerEmail} onChange={(value) => set('trainerEmail', value)} required />
                </>
                : <Field field={{ id: 'trainerEmail', label: 'Select trainer', type: 'select', options: trainerOptions }} value={form.trainerEmail} onChange={(value) => set('trainerEmail', value)} required />}
              {action === 'change' && <Field field={{ id: 'trainerName', label: 'New trainer name (optional)' }} value={form.trainerName} onChange={(value) => set('trainerName', value)} />}
              {needsSite && <Field field={{ id: 'site', label: 'Site', type: 'select', options: structure.sites }} value={form.site} onChange={(value) => set('site', value)} required={action === 'add'} />}
              {user.site && ['add', 'change'].includes(action) && <label className="field"><span className="field-label">Site</span><input value={user.site} disabled /></label>}
              {['add', 'change'].includes(action) && <Field field={{ id: 'lob', label: 'LOB', type: 'select', options: structure.lobs }} value={form.lob} onChange={(value) => set('lob', value)} />}
              {['reassign', 'change'].includes(action) && (managerOptions.length
                ? <Field field={{ id: 'newManagerEmail', label: action === 'reassign' ? 'New manager / team lead' : 'New manager (optional)', type: 'select', options: managerOptions }} value={form.newManagerEmail} onChange={(value) => set('newManagerEmail', value)} required={action === 'reassign'} />
                : <Field field={{ id: 'newManagerEmail', label: action === 'reassign' ? 'New manager email' : 'New manager email (optional)', type: 'email' }} value={form.newManagerEmail} onChange={(value) => set('newManagerEmail', value)} required={action === 'reassign'} />)}
            </div>
            {action === 'terminate' && <Field field={{ id: 'reason', label: 'Reason', type: 'textarea' }} value={form.reason} onChange={(value) => set('reason', value)} required />}
            {error && <div className="notice error" role="alert">{error}</div>}
            <div className="form-actions"><span className="muted">Requests are reviewed by an administrator.</span><button className="button primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</button></div>
          </form>
        )}
      </section>
      <section className="panel section-gap-top">
        <div className="panel-heading"><div><h3><History size={15} /> {['admin', 'supervisor'].includes(user.role) ? 'All requests' : 'My requests'}</h3><p>Status of the requests you can see.</p></div><button className="button secondary small" onClick={loadHistory}><RefreshCw size={13} /> Refresh</button></div>
        {!action && error && <div className="notice error">{error}</div>}
        <div className="table-scroll"><table><thead><tr><th>Requested</th><th>Action</th><th>Trainer</th><th>Site</th><th>Status</th></tr></thead>
          <tbody>{history.map((row) => <tr key={row.id}><td>{dateLabel(row.createdAt)}</td><td>{actionLabel(row.action)}</td><td>{row.trainerName || row.trainerEmail}<small>{row.trainerEmail}</small></td><td>{row.site || '—'}</td><td><span className={`status-tag ${String(row.status).toLowerCase()}`}>{row.status || 'Pending'}</span></td></tr>)}</tbody>
        </table></div>
        {!history.length && <div className="empty-state">No requests yet.</div>}
      </section>
    </>
  );
}

/** "Roster Review": admin approval queue with status filters. */
export function RosterReview({ user, notice }) {
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('Pending');
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setError(''); setRows((await api('/roster-requests')).rows); } catch (reason) { setError(reason.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  async function decide(row, decision) {
    setError('');
    try {
      await api(`/roster-requests/${encodeURIComponent(row.id)}/decision`, { method: 'POST', body: JSON.stringify({ decision }) });
      notice(`Request ${decision.toLowerCase()}.`);
      load();
    } catch (reason) { setError(reason.message); }
  }
  const filters = ['Pending', 'Approved', 'Rejected', 'All'];
  const count = (name) => name === 'All' ? rows.length : rows.filter((row) => (row.status || 'Pending') === name).length;
  const visible = rows.filter((row) => filter === 'All' || (row.status || 'Pending') === filter);
  return (
    <>
      <PageHeader eyebrow="TEAM" title="Roster review" description="Review and approve team change requests."
        action={<button className="button secondary" onClick={load}><RefreshCw size={15} /> Refresh</button>} />
      <div className="chip-row">{filters.map((name) => <button key={name} className={`chip ${filter === name ? 'active' : ''}`} onClick={() => setFilter(name)}>{name} <span>{count(name)}</span></button>)}</div>
      <section className="panel">
        {error && <div className="notice error">{error}</div>}
        <div className="table-scroll"><table><thead><tr><th>Requested</th><th>Action</th><th>Trainer</th><th>Site</th><th>Details</th><th>Status</th><th /></tr></thead>
          <tbody>{visible.map((row) => <tr key={row.id}><td>{dateLabel(row.createdAt)}<small>{row.requestedBy}</small></td><td>{actionLabel(row.action)}</td><td>{row.trainerName || row.trainerEmail}<small>{row.trainerEmail}</small></td><td>{row.site || '—'}</td><td className="wrap-cell">{row.reason || row.newManagerEmail || row.lob || '—'}</td><td><span className={`status-tag ${String(row.status).toLowerCase()}`}>{row.status || 'Pending'}</span></td>
            <td>{user.role === 'admin' && (row.status || 'Pending') === 'Pending' && <div className="row-actions"><button title="Approve" aria-label="Approve" className="icon-button good" onClick={() => decide(row, 'Approved')}><Check size={15} /></button><button title="Reject" aria-label="Reject" className="icon-button danger" onClick={() => decide(row, 'Rejected')}><X size={15} /></button></div>}</td></tr>)}</tbody>
        </table></div>
        {!visible.length && <div className="empty-state">No {filter === 'All' ? '' : filter.toLowerCase()} requests.</div>}
      </section>
    </>
  );
}
