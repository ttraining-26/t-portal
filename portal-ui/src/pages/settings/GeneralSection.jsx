import { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { api } from '../../api.js';
import { ROLE_LABELS } from './UsersSection.jsx';
import Select from '../../components/Select.jsx';

const ACTIONS = [
  ['editStatus', 'Edit submission status'], ['approveMaterials', 'Approve materials'], ['scheduleDemos', 'Schedule demos'],
  ['sendReminders', 'Send reminders'], ['sendFeedbackEmail', 'Send feedback email'],
];
const PERM_ROLES = ['supervisor', 'site_supervisor', 'training_lead', 'sr_trainer'];

export function GeneralSection({ notice, readOnly }) {
  const [cfg, setCfg] = useState(null);
  const [supervisors, setSupervisors] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api('/settings/portal').then((result) => {
      const settings = result.settings;
      setCfg(settings);
      setSupervisors(Object.entries(settings.supervisorTargets || {}).map(([email, value]) => ({ email, ...value })));
    }).catch((reason) => setError(reason.message));
  }, []);
  if (!cfg) return error ? <div className="notice error">{error}</div> : <div className="empty-state"><span className="loader" /> Loading settings…</div>;
  const set = (field, value) => setCfg({ ...cfg, [field]: value });
  const togglePerm = (action, role, on) => {
    const roles = new Set(cfg.permissions[action]);
    if (on) roles.add(role); else roles.delete(role);
    roles.add('admin');
    setCfg({ ...cfg, permissions: { ...cfg.permissions, [action]: [...roles] } });
  };
  const setSup = (index, field, value) => setSupervisors(supervisors.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  async function save() {
    setBusy(true); setError('');
    try {
      const supervisorTargets = Object.fromEntries(supervisors.filter((item) => item.email.trim()).map(({ email, ...rest }) => [email.trim().toLowerCase(), rest]));
      const result = await api('/settings/portal', { method: 'PUT', body: JSON.stringify({ settings: { ...cfg, supervisorTargets } }) });
      setCfg(result.settings); notice('General settings saved.');
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }
  const num = (label, field, hint, max) => (
    <label className="field"><span className="field-label">{label}</span><input type="number" min="1" max={max} value={cfg[field]} disabled={readOnly} onChange={(event) => set(field, Number(event.target.value))} /><span className="field-help">{hint}</span></label>
  );
  return (
    <>
      <div className="settings-head"><div><h3>General</h3><p>Monthly targets, who may perform sensitive actions, and email defaults.</p></div>
        <button className="button primary" onClick={save} disabled={busy || readOnly}><Save size={15} /> {busy ? 'Saving…' : 'Save changes'}</button></div>
      {readOnly && <div className="notice info">Only an admin can save changes here.</div>}
      {error && <div className="notice error">{error}</div>}
      <section className="panel">
        <div className="panel-heading"><div><h3>Targets &amp; deadline</h3><p>Used by progress and reminder tracking.</p></div></div>
        <div className="form-grid three">
          {num('Evaluations per trainer / month', 'tofTarget', 'Trainer Evaluations required.')}
          {num('Coachings per trainer / month', 'coachingTarget', 'Coachings required.')}
          {num('Deadline day of month', 'deadlineDay', 'Capped at day 28.', 28)}
        </div>
        <label className="field section-gap-top"><span className="field-label">Global CC on portal emails</span><input value={cfg.ccEmail} disabled={readOnly} placeholder="a@talabat.com, b@talabat.com" onChange={(event) => set('ccEmail', event.target.value)} /><span className="field-help">Optional fallback; per-email Cc/Bcc live under Settings → Emails.</span></label>
      </section>
      <section className="panel section-gap-top">
        <div className="panel-heading"><div><h3>Action permissions</h3><p>Admins can always perform every action.</p></div></div>
        <div className="table-scroll"><table><thead><tr><th>Action</th>{PERM_ROLES.map((role) => <th key={role}>{ROLE_LABELS[role]}</th>)}</tr></thead>
          <tbody>{ACTIONS.map(([action, label]) => <tr key={action}><td><strong>{label}</strong></td>{PERM_ROLES.map((role) => <td key={role}><input type="checkbox" aria-label={`${label} for ${ROLE_LABELS[role]}`} checked={cfg.permissions[action].includes(role)} disabled={readOnly} onChange={(event) => togglePerm(action, role, event.target.checked)} /></td>)}</tr>)}</tbody></table></div>
      </section>
      <section className="panel section-gap-top">
        <div className="panel-heading"><div><h3>Supervisor targets</h3><p>Override the global targets for a specific manager.</p></div>
          <button className="button secondary small" disabled={readOnly} onClick={() => setSupervisors([...supervisors, { email: '', tofTarget: cfg.tofTarget, coachingTarget: cfg.coachingTarget, cadence: 'monthly' }])}><Plus size={13} /> Add</button></div>
        {supervisors.length ? <div className="table-scroll"><table><thead><tr><th>Manager email</th><th>Evaluations</th><th>Coachings</th><th>Cadence</th><th /></tr></thead>
          <tbody>{supervisors.map((item, index) => <tr key={index}>
            <td><input className="cell-input" type="email" value={item.email} disabled={readOnly} onChange={(event) => setSup(index, 'email', event.target.value)} /></td>
            <td><input className="cell-input narrow" type="number" min="0" value={item.tofTarget} disabled={readOnly} onChange={(event) => setSup(index, 'tofTarget', Number(event.target.value))} /></td>
            <td><input className="cell-input narrow" type="number" min="0" value={item.coachingTarget} disabled={readOnly} onChange={(event) => setSup(index, 'coachingTarget', Number(event.target.value))} /></td>
            <td><Select size="sm" className="cell-input" value={item.cadence} disabled={readOnly} onChange={(event) => setSup(index, 'cadence', event.target.value)}><option value="monthly">Monthly</option><option value="weekly">Weekly</option></Select></td>
            <td><button className="icon-button danger" aria-label="Remove" disabled={readOnly} onClick={() => setSupervisors(supervisors.filter((_, i) => i !== index))}><Trash2 size={15} /></button></td></tr>)}</tbody></table></div>
          : <div className="empty-state">No per-manager overrides.</div>}
      </section>
    </>
  );
}
