import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Lock, Save } from 'lucide-react';
import { api } from '../../api.js';
import { ROLE_LABELS } from './UsersSection.jsx';
import Select from '../../components/Select.jsx';

const VIS_KEYS = [
  ['tof', 'TOF'], ['demoRequest', 'Demo'], ['material', 'Material'], ['activities', 'Activities'], ['dash', 'Dashboard'],
  ['sub', 'Submissions'], ['siteAnalysis', 'Site analysis'], ['progress', 'Progress'], ['calib', 'Calibration'],
  ['rosterRequest', 'Team changes'], ['rosterReview', 'Roster review'], ['typing', 'Typing practice'], ['userManagement', 'User mgmt'],
];
const HUB_LABELS = { tof: 'Trainer Observation', demoRequest: 'Demo Request', material: 'Material Submission', activities: "Trainer's Activities", reports: 'Dashboard & Submissions', rosterRequest: 'Team Changes', rosterReview: 'Roster Review', contactValidation: 'Contact Validation', briefingDebrief: 'Briefing & Debrief' };
const TAB_LABELS = { dash: 'Dashboard', sub: 'Submissions', siteAnalysis: 'Site Analysis', progress: 'Progress', calib: 'Calibration' };
const SCOPES = [['global', 'Global — all data'], ['site', 'Site — own site'], ['team', 'Team — direct reports'], ['own', 'Own — own records only']];

function OrderList({ title, ids, labels, onMove }) {
  return (
    <div className="order-box"><h4>{title}</h4><ol>{ids.map((id, index) => (
      <li key={id}><span>{labels[id] || id}</span>
        <button className="icon-button" aria-label={`Move ${labels[id] || id} up`} disabled={index === 0} onClick={() => onMove(index, -1)}><ArrowUp size={14} /></button>
        <button className="icon-button" aria-label={`Move ${labels[id] || id} down`} disabled={index === ids.length - 1} onClick={() => onMove(index, 1)}><ArrowDown size={14} /></button></li>
    ))}</ol></div>
  );
}

export function AccessSection({ notice, readOnly, onSaved }) {
  const [config, setConfig] = useState(null);
  const [forms, setForms] = useState([]);
  const [role, setRole] = useState('training_lead');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/settings/access').then((result) => { setConfig(result.config); setForms(result.forms); }).catch((reason) => setError(reason.message)); }, []);
  if (!config) return error ? <div className="notice error">{error}</div> : <div className="empty-state"><span className="loader" /> Loading access configuration…</div>;

  const roles = Object.keys(config.visibility);
  const extraKeys = forms.filter((form) => !VIS_KEYS.some(([key]) => key === form.id) && !['tof', 'demoRequest', 'material', 'activities'].includes(form.id)).map((form) => [form.id, form.label || form.id]);
  const columns = [...VIS_KEYS, ...extraKeys];
  const isAdminRole = role === 'admin';
  const labels = { ...HUB_LABELS, ...Object.fromEntries(forms.map((form) => [form.id, form.label || form.id])) };
  const toggle = (key, on) => setConfig({ ...config, visibility: { ...config.visibility, [role]: { ...config.visibility[role], [key]: on } } });
  const move = (field, index, delta) => {
    const list = [...config[field]];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    setConfig({ ...config, [field]: list });
  };
  async function save() {
    setBusy(true); setError('');
    try { const result = await api('/settings/access', { method: 'PUT', body: JSON.stringify({ config }) }); setConfig(result.config); notice('Access & layout saved.'); onSaved?.(); } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }
  return (
    <>
      <div className="settings-head"><div><h3>Access &amp; layout</h3><p>Choose what each role can open, how much data it sees, and how hub cards and report tabs are ordered.</p></div>
        <button className="button primary" onClick={save} disabled={busy || readOnly}><Save size={15} /> {busy ? 'Saving…' : 'Save changes'}</button></div>
      {readOnly && <div className="notice info">Only an admin can save changes here.</div>}
      {error && <div className="notice error">{error}</div>}
      <div className="chip-row">{roles.map((name) => <button key={name} className={`chip ${role === name ? 'active' : ''}`} onClick={() => setRole(name)}>{name === 'admin' ? 'Super Admin' : ROLE_LABELS[name] || name}</button>)}</div>
      <section className="panel">
        {isAdminRole && <p className="access-note"><Lock size={14} /> Super Admin access is always enabled and cannot be changed here.</p>}
        <div className="panel-heading"><div><h3>Visible modules</h3><p>Tick what this role may see.</p></div>
          <label className="field inline"><span className="field-label">Data scope</span>
            <Select value={config.dataScopes[role]} disabled={isAdminRole || readOnly} onChange={(event) => setConfig({ ...config, dataScopes: { ...config.dataScopes, [role]: event.target.value } })}>{SCOPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></label></div>
        <div className="vis-grid">{columns.map(([key, label]) => (
          <label key={key} className="flag-item"><input type="checkbox" checked={config.visibility[role][key] !== false} disabled={isAdminRole || readOnly} onChange={(event) => toggle(key, event.target.checked)} /><span><strong>{label}</strong></span></label>
        ))}</div>
      </section>
      <div className="two-col section-gap-top">
        <section className="panel"><OrderList title="Hub card order" ids={config.hubOrder} labels={labels} onMove={(i, d) => !readOnly && move('hubOrder', i, d)} /></section>
        <section className="panel"><OrderList title="Report tab order" ids={config.reportTabOrder} labels={TAB_LABELS} onMove={(i, d) => !readOnly && move('reportTabOrder', i, d)} /></section>
      </div>
    </>
  );
}
