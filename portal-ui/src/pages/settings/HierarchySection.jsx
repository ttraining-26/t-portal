import { useCallback, useEffect, useMemo, useState } from 'react';
import { Info, Network, Save, TriangleAlert } from 'lucide-react';
import { api } from '../../api.js';
import { ROLE_LABELS } from './UsersSection.jsx';
import Select from '../../components/Select.jsx';

export function HierarchySection({ notice }) {
  const [users, setUsers] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');
  const load = useCallback(async () => {
    try { setError(''); setUsers((await api('/users/all')).rows.filter((u) => u.status === 'Active')); setDrafts({}); } catch (reason) { setError(reason.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const { roots, children, orphans } = useMemo(() => {
    const emails = new Set(users.map((u) => u.email));
    const kids = {};
    const top = [];
    const sort = (list) => list.sort((a, b) => String(a.name || a.email).localeCompare(String(b.name || b.email)));
    users.forEach((u) => {
      if (u.reportsToEmail && emails.has(u.reportsToEmail)) (kids[u.reportsToEmail] ||= []).push(u); else top.push(u);
    });
    Object.values(kids).forEach(sort); sort(top);
    const seen = new Set();
    const walk = (u) => { if (seen.has(u.email)) return; seen.add(u.email); (kids[u.email] || []).forEach(walk); };
    top.forEach(walk);
    return { roots: top, children: kids, orphans: users.filter((u) => !seen.has(u.email)) };
  }, [users]);

  async function save(target) {
    const managerEmail = drafts[target.email] ?? target.reportsToEmail;
    setSaving(target.email); setError('');
    try { await api(`/users/${encodeURIComponent(target.email)}/manager`, { method: 'PUT', body: JSON.stringify({ managerEmail }) }); notice(`Reporting line saved for ${target.name || target.email}.`); load(); } catch (reason) { setError(reason.message); } finally { setSaving(''); }
  }

  const sorted = [...users].sort((a, b) => String(a.name || a.email).localeCompare(String(b.name || b.email)));
  const visited = new Set();
  function Node({ person, depth }) {
    if (visited.has(person.email)) return null;
    visited.add(person.email);
    const reports = children[person.email] || [];
    const current = drafts[person.email] ?? person.reportsToEmail;
    return (
      <article className="org-node" style={{ '--depth': Math.min(depth, 8) }}>
        <div className="org-main">
          <span className="avatar">{String(person.name || person.email).charAt(0).toUpperCase()}</span>
          <div className="org-id"><strong>{person.name || person.email}</strong><small>{person.assessorTitle || ROLE_LABELS[person.role] || person.role} · {person.email}</small><span className="mini-chip">{person.team || 'Team not set'}</span></div>
          <span className="count-pill">{reports.length} direct report{reports.length === 1 ? '' : 's'}</span>
        </div>
        <div className="org-manager">
          <label htmlFor={`mgr-${person.email}`}>Reports to</label>
          <Select id={`mgr-${person.email}`} value={current} onChange={(event) => setDrafts({ ...drafts, [person.email]: event.target.value })}>
            <option value="">Root leader / no manager</option>
            {sorted.filter((candidate) => candidate.email !== person.email).map((candidate) => <option key={candidate.email} value={candidate.email}>{`${candidate.name || candidate.email} — ${candidate.email}${candidate.team ? ` · ${candidate.team}` : ''}`}</option>)}
          </Select>
          <button className="button secondary small" disabled={saving === person.email || current === person.reportsToEmail} onClick={() => save(person)}><Save size={13} /> Save</button>
        </div>
        {reports.length > 0 && <div className="org-children">{reports.map((report) => <Node key={report.email} person={report} depth={depth + 1} />)}</div>}
      </article>
    );
  }

  return (
    <>
      <div className="settings-head"><div><h3><Network size={18} /> Reporting hierarchy</h3><p>Assign direct managers and review each team at a glance.</p></div><span className="count-pill">{users.length} active users</span></div>
      <div className="notice info"><Info size={14} /> Users inherit their direct manager’s Team value for team-data access. Set a manager’s Team in Edit Authority before assigning direct reports.</div>
      {error && <div className="notice error">{error}</div>}
      <div className="org-tree">
        {roots.map((root) => <Node key={root.email} person={root} depth={0} />)}
        {orphans.filter((person) => !visited.has(person.email)).length > 0 && <div className="notice error"><TriangleAlert size={14} /> These reporting chains are disconnected or contain a cycle. Review the assignments below.</div>}
        {orphans.map((person) => <Node key={person.email} person={person} depth={0} />)}
        {!users.length && <div className="empty-state">No users are available to build the hierarchy.</div>}
      </div>
    </>
  );
}
