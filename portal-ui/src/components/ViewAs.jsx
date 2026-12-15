import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { api, titleCase } from '../api.js';
import { Modal } from './common.jsx';
import { Combo } from './Combo.jsx';
import { setViewAs } from '../lib/viewAs.js';

export function startViewAs(email) { setViewAs(email); window.location.reload(); }
export function exitViewAs() { setViewAs(''); window.location.reload(); }

export function ViewAsButton({ user }) {
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState([]);
  const [value, setValue] = useState('');
  useEffect(() => {
    if (open && !people.length) api('/directory').then((result) => setPeople(result.rows || [])).catch(() => {});
  }, [open, people.length]);
  const options = people.filter((person) => person.email !== user.email)
    .map((person) => ({ value: person.email, label: person.name || person.email, sub: `${titleCase(person.role)}${person.site ? ` · ${person.site}` : ''}` }));
  const known = options.some((option) => option.value === value.trim().toLowerCase());
  return (
    <>
      <button className="button quiet" onClick={() => setOpen(true)} title="Preview the portal as another user"><Eye size={16} /><span className="hide-narrow">View as</span></button>
      {open && <Modal title="View as another user" onClose={() => setOpen(false)}>
        <div className="modal-form">
          <p className="field-help">Opens a read-only preview with that person's tabs, scope and site. Nothing you do in preview can change data.</p>
          <label className="field"><span className="field-label">User (name or email)</span><Combo value={value} onChange={setValue} options={options} placeholder="Search a user" /></label>
          <div className="form-actions"><button className="button secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button className="button primary" disabled={!known} onClick={() => startViewAs(value.trim().toLowerCase())}>Open preview</button></div>
        </div>
      </Modal>}
    </>
  );
}

export function ViewAsBanner({ user }) {
  if (!user.viewAs) return null;
  return (
    <div className="viewas-banner" role="status">
      <Eye size={16} /> <span>Previewing as <strong>{user.viewAs.target.name}</strong> ({titleCase(user.viewAs.target.role)}). Read-only — you are signed in as {user.viewAs.admin.name}.</span>
      <button className="button secondary" onClick={exitViewAs}><EyeOff size={15} /> Back to my admin view</button>
    </div>
  );
}
