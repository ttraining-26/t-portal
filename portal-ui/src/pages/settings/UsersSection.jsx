import { useCallback, useEffect, useMemo, useState } from 'react';
import { History, KeyRound, Mail, Pencil, Plus, Search, ShieldCheck, Upload, UserX, Send } from 'lucide-react';
import { api, dateLabel, titleCase } from '../../api.js';
import { Field } from '../../components/Field.jsx';
import { Modal } from '../../components/common.jsx';
import { usersFromCsv } from '../../lib/csv.js';
import { confirmDialog } from '../../components/Confirm.jsx';

export const ROLE_LABELS = { admin: 'Admin', supervisor: 'Supervisor', site_supervisor: 'Site Supervisor', training_lead: 'Training Lead', sr_trainer: 'SR Trainer', trainer: 'Trainer' };
const SITE_SCOPED = ['training_lead', 'site_supervisor', 'sr_trainer'];
const SCOPE_LABEL = { global: 'All data', site: 'Site data', team: 'Team data', own: 'Own data' };
const FLAGS = [
  ['canManageUsers', 'Manage users', 'Open User Management and edit authority.'],
  ['canSubmitTOF', 'Submit evaluations', 'Can file Trainer Observation Forms.'],
  ['canSendEmail', 'Send emails', 'Can send feedback and reminder emails (opt-out).'],
  ['canExportCSV', 'Export CSV', 'Can export submissions.'],
  ['canViewAllData', 'View all data', 'Sees every site and team.'],
  ['canViewTeamData', 'View team data', 'Sees submissions from the direct reporting line.'],
  ['canViewOwnDataOnly', 'View own data only', 'Restricted to their own submissions.'],
];

export function UsersSection({ user, structure, defaults, notice, readOnly }) {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [authority, setAuthority] = useState(null);
  const [audit, setAudit] = useState(null);
  const [status, setStatus] = useState('');
  const [issuedPassword, setIssuedPassword] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isAdmin = user.role === 'admin';

  const load = useCallback(async () => {
    try { setError(''); setUsers((await api('/users/all')).rows); } catch (reason) { setError(reason.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => [u.name, u.email, u.title, ROLE_LABELS[u.role], u.site, u.team, u.reportsToName, u.reportsToEmail].some((value) => String(value || '').toLowerCase().includes(q)));
  }, [users, search]);

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const result = await api('/users', { method: 'POST', body: JSON.stringify(editing) });
      setEditing(null);
      setIssuedPassword(result.initialPassword ? {
        email: result.user.email,
        password: result.initialPassword,
        warning: result.emailWarning || '',
      } : null);
      notice(`Saved ${result.user.email}.`);
      load();
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }
  async function saveAuthority(event) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      await api(`/users/${encodeURIComponent(authority.email)}/permissions`, { method: 'PUT', body: JSON.stringify({ permissions: authority.permissions, team: authority.team, allowedSites: authority.allowedSites, allowedLOBs: authority.allowedLOBs }) });
      setAuthority(null); notice('Authority saved.'); load();
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }
  async function act(target, path, message, confirmText) {
    if (confirmText && !(await confirmDialog(confirmText, { confirmLabel: 'Continue', danger: true }))) return;
    try {
      const result = await api(`/users/${encodeURIComponent(target.email)}/${path}`, { method: 'POST', body: '{}' });
      if (result.initialPassword) setIssuedPassword({ email: target.email, password: result.initialPassword, warning: result.emailWarning || '' });
      notice(result.emailWarning || message);
      load();
    } catch (reason) { setError(reason.message); }
  }
  async function showAudit(target) {
    try { setAudit({ target, ...(await api(`/users/${encodeURIComponent(target.email)}/password-audit`)).audit }); } catch (reason) { setError(reason.message); }
  }
  async function importFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setStatus('Reading CSV…'); setError('');
    try {
      const { kind, records } = usersFromCsv(await file.text());
      if (kind === 'titles' && !isAdmin) throw new Error('Only admins can sync assessor titles.');
      setStatus(`${kind === 'titles' ? 'Syncing titles for' : 'Importing'} ${records.length} user(s)…`);
      const result = await api(kind === 'titles' ? '/users/sync-titles' : '/users/import', { method: 'POST', body: JSON.stringify({ records }) });
      const details = (result.errors || []).map((item) => `Row ${item.row}: ${item.error}`);
      const message = kind === 'titles'
        ? `Updated ${result.updated} title(s); skipped inactive ${result.skippedInactive}, not found ${result.notFound}.`
        : `Created ${result.created}, updated ${result.updated}.`;
      setStatus(message + (details.length ? ` ${details.join('; ')}` : ''));
      notice(message); load();
    } catch (reason) { setStatus(''); setError(reason.message); }
  }

  const blank = { email: '', name: '', role: 'trainer', site: '', scope: '', status: 'Active', assessorTitle: '', managerName: '', managerEmail: '' };
  return (
    <>
      <div className="settings-head">
        <div><h3>User management</h3><p>Manage profiles, data visibility and reporting access in one place.</p></div>
        {!readOnly && <button className="button primary" onClick={() => { setError(''); setEditing(blank); }}><Plus size={16} /> Add user</button>}
      </div>
      {issuedPassword && <div className="notice info" role="status">
        <strong>One-time initial password for {issuedPassword.email}</strong>
        <p><code>{issuedPassword.password}</code></p>
        <p>It expires in 24 hours and works for one sign-in. The user must choose a new password immediately.</p>
        {issuedPassword.warning && <p>{issuedPassword.warning}</p>}
        <button className="button secondary small" onClick={() => setIssuedPassword(null)}>Dismiss</button>
      </div>}
      {isAdmin && <div className="import-row">
        <label className="button secondary" htmlFor="users-csv"><Upload size={15} /> Import CSV</label>
        <input id="users-csv" type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values" onChange={importFile} hidden />
        <small>One upload for everything: <b>Name, Email, Role</b> (+ Site, Assessor Title, Scope, Manager Email / Manager Name) creates or updates users; <b>Email, Assessor Title</b> only syncs titles.</small>
        {status && <span className="import-status" role="status">{status}</span>}
      </div>}
      <div className="toolbar"><label className="searchbox"><Search size={16} /><input placeholder="Search by name, email, team, role or site…" value={search} onChange={(event) => setSearch(event.target.value)} /></label><span className="muted">{filtered.length} of {users.length} users</span></div>
      {error && !editing && !authority && <div className="notice error">{error}</div>}
      <div className="table-scroll"><table className="user-table">
        <thead><tr><th>User &amp; title</th><th>Role</th><th>Visibility</th><th>Reports to</th><th>Authority</th><th /></tr></thead>
        <tbody>{filtered.map((record) => {
          const enabled = FLAGS.filter(([flag]) => record.permissions[flag] && !(flag === 'canSubmitTOF' || flag === 'canSendEmail')).map(([, label]) => label);
          return (
            <tr key={record.email} className={record.status === 'Active' ? '' : 'inactive-row'}>
              <td><strong>{record.name}</strong><small>{record.email}</small><small>{record.assessorTitle || 'No assessor title'}</small></td>
              <td><span className={`role-badge role-${record.role}`}>{ROLE_LABELS[record.role] || titleCase(record.role)}</span><small>{record.status}</small></td>
              <td>{record.site || 'All sites'}<small>{record.scope ? titleCase(record.scope) : '—'}{record.allowedSites.length ? ` · ${record.allowedSites.length} site limit` : ''}{record.allowedLOBs.length ? ` · ${record.allowedLOBs.length} LOB limit` : ''}</small></td>
              <td>{record.reportsToName || '—'}<small>{record.reportsToEmail}</small><small>{record.team ? `Team: ${record.team}` : ''}</small></td>
              <td><div className="chip-wrap">{enabled.length ? enabled.map((label) => <span key={label} className="mini-chip">{label}</span>) : <span className="muted">Standard</span>}{!record.permissions.canSubmitTOF && <span className="mini-chip off">No TOF</span>}{!record.permissions.canSendEmail && <span className="mini-chip off">No email</span>}</div></td>
              <td><div className="row-actions wrap">
                <button className="icon-button" title="Edit authority" aria-label="Edit authority" onClick={() => { setError(''); setAuthority({ email: record.email, name: record.name, permissions: { ...record.permissions }, team: record.team, allowedSites: [...record.allowedSites], allowedLOBs: [...record.allowedLOBs], reportsToEmail: record.reportsToEmail }); }}><ShieldCheck size={16} /></button>
                {!readOnly && (isAdmin || record.role !== 'admin') && <button className="icon-button" title="Edit profile" aria-label="Edit profile" onClick={() => { setError(''); setEditing({ ...record, previousEmail: record.email, managerEmail: record.reportsToEmail || record.managerEmail || '' }); }}><Pencil size={16} /></button>}
                <button className="icon-button" title="Send invitation email" aria-label="Send invitation email" onClick={() => act(record, 'invite', `Invitation sent to ${record.email}.`)}><Mail size={16} /></button>
                <button className="icon-button" title="Email password reset link" aria-label="Email password reset link" onClick={() => act(record, 'reset-link', `Reset link emailed to ${record.email}.`)}><Send size={16} /></button>
                {isAdmin && <button className="icon-button" title="Issue one-time password" aria-label="Issue one-time password" onClick={() => act(record, 'reset-password', `One-time password emailed to ${record.email}.`, `Email a one-time password to ${record.email}? Their current password stops working.`)}><KeyRound size={16} /></button>}
                {isAdmin && <button className="icon-button" title="Password audit" aria-label="Password audit" onClick={() => showAudit(record)}><History size={16} /></button>}
                {isAdmin && !readOnly && record.status === 'Active' && record.email !== user.email && <button className="icon-button danger" title="Deactivate" aria-label="Deactivate" onClick={() => act(record, 'deactivate', `Deactivated ${record.email}.`, `Deactivate ${record.email}?`)}><UserX size={16} /></button>}
              </div></td>
            </tr>
          );
        })}</tbody>
      </table></div>
      {!filtered.length && <div className="empty-state">No users match.</div>}

      {editing && <Modal title={editing.previousEmail ? 'Edit user' : 'Add user'} onClose={() => setEditing(null)}>
        <form className="modal-form" onSubmit={saveProfile}>
          <div className="form-grid">
            <Field field={{ id: 'name', label: 'Full name' }} value={editing.name} onChange={(value) => setEditing({ ...editing, name: value })} required />
            <label className="field"><span className="field-label">Work email <em>*</em></span><input type="email" value={editing.email} onChange={(event) => setEditing({ ...editing, email: event.target.value })} required /></label>
            <Field field={{ id: 'role', label: 'Role', type: 'select', options: Object.keys(ROLE_LABELS).filter((role) => isAdmin || role !== 'admin') }} value={editing.role} onChange={(value) => setEditing({ ...editing, role: value })} required />
            <Field field={{ id: 'site', label: 'Site', type: 'select', options: structure.sites }} value={editing.site} onChange={(value) => setEditing({ ...editing, site: value })} required={SITE_SCOPED.includes(editing.role)} />
            <Field field={{ id: 'assessorTitle', label: 'Assessor Title', type: 'select', options: [...new Set([...(defaults.assessorTitles || []), editing.assessorTitle].filter(Boolean))] }} value={editing.assessorTitle} onChange={(value) => setEditing({ ...editing, assessorTitle: value })} />
            <Field field={{ id: 'scope', label: 'Scope', type: 'select', options: [...new Set(['In-House', 'BPOs', editing.scope].filter(Boolean))] }} value={editing.scope} onChange={(value) => setEditing({ ...editing, scope: value })} />
            <Field field={{ id: 'managerName', label: 'Manager name' }} value={editing.managerName} onChange={(value) => setEditing({ ...editing, managerName: value })} />
            <Field field={{ id: 'managerEmail', label: 'Manager email', type: 'email' }} value={editing.managerEmail} onChange={(value) => setEditing({ ...editing, managerEmail: value })} />
            <Field field={{ id: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] }} value={editing.status || 'Active'} onChange={(value) => setEditing({ ...editing, status: value })} required />
          </div>
          {error && <div className="notice error">{error}</div>}
          <div className="form-actions"><button type="button" className="button secondary" onClick={() => setEditing(null)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save user'}</button></div>
        </form>
      </Modal>}

      {authority && <Modal title={`Authority — ${authority.name}`} onClose={() => setAuthority(null)} wide>
        <form className="modal-form" onSubmit={saveAuthority}>
          <div className="flag-grid">{FLAGS.map(([flag, label, hint]) => (
            <label key={flag} className="flag-item"><input type="checkbox" checked={authority.permissions[flag]} disabled={flag === 'canManageUsers' && !isAdmin}
              onChange={(event) => setAuthority({ ...authority, permissions: { ...authority.permissions, [flag]: event.target.checked } })} />
              <span><strong>{label}</strong><small>{hint}</small></span></label>
          ))}</div>
          <Field field={{ id: 'team', label: authority.reportsToEmail ? 'Team (inherited from the manager)' : 'Team' }} value={authority.team} onChange={(value) => setAuthority({ ...authority, team: value })} />
          <fieldset className="limit-box"><legend>Limit to sites <small>(none selected = no extra limit)</small></legend>
            <div className="choice-list">{structure.sites.map((site) => <label key={site} className="choice-item"><input type="checkbox" checked={authority.allowedSites.includes(site)} onChange={(event) => setAuthority({ ...authority, allowedSites: event.target.checked ? [...authority.allowedSites, site] : authority.allowedSites.filter((item) => item !== site) })} /><span>{site}</span></label>)}</div></fieldset>
          <fieldset className="limit-box"><legend>Limit to LOBs <small>(none selected = no extra limit)</small></legend>
            <div className="choice-list">{structure.lobs.map((lob) => <label key={lob} className="choice-item"><input type="checkbox" checked={authority.allowedLOBs.includes(lob)} onChange={(event) => setAuthority({ ...authority, allowedLOBs: event.target.checked ? [...authority.allowedLOBs, lob] : authority.allowedLOBs.filter((item) => item !== lob) })} /><span>{lob}</span></label>)}</div></fieldset>
          {error && <div className="notice error">{error}</div>}
          <div className="form-actions"><button type="button" className="button secondary" onClick={() => setAuthority(null)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save authority'}</button></div>
        </form>
      </Modal>}

      {audit && <Modal title={`Password audit — ${audit.target.email}`} onClose={() => setAudit(null)}>
        <div className="detail-grid">
          <div className="detail-item"><small>Password set</small><span>{audit.passwordSet ? 'Yes' : 'No (initial password)'}</span></div>
          <div className="detail-item"><small>Must change password</small><span>{audit.mustChangePassword ? 'Yes' : 'No'}</span></div>
          <div className="detail-item"><small>Last sign-in</small><span>{audit.lastLoginAt ? dateLabel(audit.lastLoginAt) : 'Never'}</span></div>
          <div className="detail-item"><small>Locked / failed attempts</small><span>{audit.locked ? 'Locked' : 'No'} · {audit.failedAttempts}</span></div>
          <div className="detail-item"><small>One-time password pending</small><span>{audit.pendingResetCode ? 'Yes' : 'No'}</span></div>
        </div>
        <h4 className="audit-title">Recent admin events</h4>
        {audit.events.length ? <ul className="audit-list">{[...audit.events].reverse().map((event, index) => <li key={index}><strong>{titleCase(event.type)}</strong><span>{dateLabel(event.at)}{event.by ? ` · ${event.by}` : ''}</span></li>)}</ul> : <p className="muted">No recorded events.</p>}
      </Modal>}
    </>
  );
}
