import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Save, Trash2 } from 'lucide-react';
import { api, titleCase } from '../../api.js';
import { Tabs } from '../../components/common.jsx';
import Select from '../../components/Select.jsx';
import { confirmDialog } from '../../components/Confirm.jsx';

const TYPES = ['rating', 'yesno', 'select', 'multiselect', 'text', 'textarea', 'email', 'number', 'date', 'time', 'url'];
const MODULES = [
  ['tof', 'New evaluation'], ['demoRequest', 'Demo requests'], ['material', 'Material submission'], ['activities', "Trainer's activities"],
  ['rosterRequest', 'Team changes'], ['rosterReview', 'Roster review'], ['dash', 'Reports · Dashboard'], ['sub', 'Reports · Submissions'],
  ['siteAnalysis', 'Reports · Site analysis'], ['typing', 'Typing practice'], ['userManagement', 'Settings · Users'],
];
const slug = (value) => String(value || '').replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : '')).replace(/^[^A-Za-z]+/, '');

function ListEditor({ title, hint, items, setItems, hidden, setHidden }) {
  const [draft, setDraft] = useState('');
  const add = () => { const v = draft.trim(); if (v && !items.includes(v)) setItems([...items, v]); setDraft(''); };
  return (
    <section className="panel">
      <div className="panel-heading"><div><h3>{title}</h3><p>{hint}</p></div></div>
      <div className="chip-wrap">
        {items.map((item) => (
          <span key={item} className={`mini-chip ${hidden?.includes(item) ? 'off' : ''}`}>
            {item}
            {setHidden && <button type="button" title="Hide / show" onClick={() => setHidden(hidden.includes(item) ? hidden.filter((h) => h !== item) : [...hidden, item])}>{hidden.includes(item) ? 'show' : 'hide'}</button>}
            <button type="button" title="Remove" onClick={() => { setItems(items.filter((i) => i !== item)); setHidden?.(hidden.filter((h) => h !== item)); }}>×</button>
          </span>
        ))}
      </div>
      <div className="import-row section-gap-top">
        <input value={draft} placeholder={`Add ${title.toLowerCase().replace(/s$/, '')}…`} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button className="button secondary" type="button" onClick={add}><Plus size={15} /> Add</button>
      </div>
    </section>
  );
}

function FieldRow({ field, index, count, onChange, onMove, onDup, onDelete }) {
  const hasOptions = field.type === 'select' || field.type === 'multiselect';
  return (
    <div className="field-edit-row">
      <div className="form-grid three">
        <label className="field"><span className="field-label">Label</span><input value={field.label || ''} onChange={(e) => onChange({ ...field, label: e.target.value })} /></label>
        <label className="field"><span className="field-label">Type</span>
          <Select value={field.type || 'text'} onChange={(e) => onChange({ ...field, type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select></label>
        <label className="field"><span className="field-label">Help text</span><input value={field.sub || ''} onChange={(e) => onChange({ ...field, sub: e.target.value })} /></label>
      </div>
      {hasOptions && <label className="field"><span className="field-label">Options (one per line)</span>
        <textarea rows={3} value={(field.options || []).map((o) => (typeof o === 'object' ? o.value ?? o.label : o)).join('\n')} onChange={(e) => onChange({ ...field, options: e.target.value.split('\n') })} /></label>}
      <div className="row-actions wrap">
        <label className="choice-item"><input type="checkbox" checked={field.required === true} onChange={(e) => onChange({ ...field, required: e.target.checked })} /><span>Required</span></label>
        {field.type === 'rating' && <label className="choice-item"><input type="checkbox" checked={field.scored !== false} onChange={(e) => onChange({ ...field, scored: e.target.checked })} /><span>Scored</span></label>}
        <code className="org-id">{field.id}</code>
        <button type="button" className="button ghost" disabled={index === 0} onClick={() => onMove(-1)} title="Move up"><ArrowUp size={14} /></button>
        <button type="button" className="button ghost" disabled={index === count - 1} onClick={() => onMove(1)} title="Move down"><ArrowDown size={14} /></button>
        <button type="button" className="button ghost" onClick={onDup} title="Duplicate"><Copy size={14} /></button>
        <button type="button" className="button ghost danger" onClick={onDelete} title="Delete"><Trash2 size={14} /></button>
      </div>
    </div>
  );
}

function FieldList({ fields, setFields }) {
  const update = (i, next) => setFields(fields.map((f, idx) => (idx === i ? next : f)));
  const move = (i, d) => { const copy = [...fields]; const [item] = copy.splice(i, 1); copy.splice(i + d, 0, item); setFields(copy); };
  const uniqueId = (base) => { let id = base || 'field'; let n = 1; while (fields.some((f) => f.id === id)) id = `${base}${++n}`; return id; };
  return (
    <>
      {fields.map((field, i) => (
        <FieldRow key={field.id} field={field} index={i} count={fields.length} onChange={(f) => update(i, f)} onMove={(d) => move(i, d)}
          onDup={() => setFields([...fields.slice(0, i + 1), { ...field, id: uniqueId(`${field.id}Copy`), label: `${field.label} (copy)` }, ...fields.slice(i + 1)])}
          onDelete={async () => { if (await confirmDialog('Existing submissions keep their saved answers.', { title: `Delete "${field.label}"?`, confirmLabel: 'Delete question', danger: true })) setFields(fields.filter((_, idx) => idx !== i)); }} />
      ))}
      <button type="button" className="button secondary" onClick={() => setFields([...fields, { id: uniqueId('newField'), label: 'New question', type: 'text', required: false }])}><Plus size={15} /> Add question</button>
    </>
  );
}

export function SuperAdminSection({ notice, readOnly, onSaved }) {
  const [structure, setStructure] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('lists');
  const [sectionKey, setSectionKey] = useState('');
  const [formId, setFormId] = useState('');
  const [newForm, setNewForm] = useState('');
  useEffect(() => {
    api('/settings/structure').then((r) => { setStructure(r.structure); setSectionKey(Object.keys(r.structure.sections || {})[0] || ''); }).catch((reason) => setError(reason.message));
  }, []);
  const customForms = useMemo(() => (structure?.forms || []).filter((f) => !['tof', 'demoRequest', 'material', 'activities'].includes(f.id)), [structure]);
  if (!structure) return error ? <div className="notice error">{error}</div> : <div className="empty-state"><span className="loader" /> Loading structure…</div>;
  const patch = (changes) => setStructure({ ...structure, ...changes });
  const setSection = (fields) => patch({ sections: { ...structure.sections, [sectionKey]: fields } });
  const updateForm = (id, change) => patch({ forms: structure.forms.map((f) => (f.id === id ? { ...f, ...change } : f)) });
  const activeForm = structure.forms.find((f) => f.id === formId);
  const formFields = (form) => (Array.isArray(form?.fields) ? form.fields : []);
  async function save() {
    setBusy(true); setError('');
    try {
      const result = await api('/settings/structure', { method: 'PUT', body: JSON.stringify({ structure }) });
      setStructure(result.structure); notice('Portal structure saved.'); onSaved?.();
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }
  function createForm() {
    const id = slug(newForm);
    if (!id || structure.forms.some((f) => f.id === id)) { setError('Enter a unique form name.'); return; }
    patch({ forms: [...structure.forms, { id, label: newForm.trim(), collection: `custom_${id}`, card: true, order: structure.forms.length, icon: 'description', badge: 'Custom', fields: [] }] });
    setFormId(id); setNewForm(''); setError('');
  }
  const toggleModule = (id) => patch({ hiddenModules: structure.hiddenModules.includes(id) ? structure.hiddenModules.filter((m) => m !== id) : [...structure.hiddenModules, id] });
  return (
    <>
      <div className="settings-head"><div><h3>Super Admin</h3><p>Sites, LOBs, module kill switches and the question schema behind every form.</p></div>
        <button className="button primary" onClick={save} disabled={busy || readOnly}><Save size={15} /> {busy ? 'Saving…' : 'Save structure'}</button></div>
      {readOnly && <div className="notice info">Only an admin can change the portal structure.</div>}
      {error && <div className="notice error">{error}</div>}
      <Tabs active={tab} onChange={setTab} tabs={[{ id: 'lists', label: 'Sites & LOBs' }, { id: 'modules', label: 'Modules' }, { id: 'questions', label: 'Evaluation questions' }, { id: 'forms', label: 'Custom forms' }]} />
      <fieldset disabled={readOnly} className="plain-fieldset">
        {tab === 'lists' && <div className="stack">
          <ListEditor title="Sites" hint="Hidden sites disappear from pickers but keep their history." items={structure.sites} setItems={(sites) => patch({ sites })} hidden={structure.hiddenSites} setHidden={(hiddenSites) => patch({ hiddenSites })} />
          <ListEditor title="LOBs" hint="Lines of business used across forms." items={structure.lobs} setItems={(lobs) => patch({ lobs })} />
        </div>}
        {tab === 'modules' && <section className="panel"><div className="panel-heading"><div><h3>Module kill switches</h3><p>A switched-off module is hidden for everyone, admins included.</p></div></div>
          <div className="flag-grid">{MODULES.concat(customForms.map((f) => [f.id, f.label])).map(([id, label]) => (
            <label className="flag-item" key={id}><input type="checkbox" checked={!structure.hiddenModules.includes(id)} onChange={() => toggleModule(id)} /><span>{label}</span></label>))}</div></section>}
        {tab === 'questions' && <section className="panel"><div className="panel-heading"><div><h3>Evaluation questions</h3><p>Edit the questions of each evaluation path.</p></div></div>
          <label className="field"><span className="field-label">Section</span><Select value={sectionKey} onChange={(e) => setSectionKey(e.target.value)}>{Object.keys(structure.sections).map((k) => <option key={k} value={k}>{titleCase(k)} ({structure.sections[k].length})</option>)}</Select></label>
          <p className="field-help">Scoring and routing use question ids; renaming labels is safe, deleting scored questions changes future percentages only.</p>
          {sectionKey && <FieldList fields={structure.sections[sectionKey] || []} setFields={setSection} />}</section>}
        {tab === 'forms' && <section className="panel"><div className="panel-heading"><div><h3>Custom forms</h3><p>Create extra hub forms; they appear in the Forms hub and the access matrix.</p></div></div>
          <div className="import-row"><input value={newForm} placeholder="New form name" onChange={(e) => setNewForm(e.target.value)} /><button type="button" className="button secondary" onClick={createForm}><Plus size={15} /> Create form</button></div>
          {!!customForms.length && <label className="field section-gap-top"><span className="field-label">Edit form</span><Select value={formId} onChange={(e) => setFormId(e.target.value)}><option value="">Select…</option>{customForms.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</Select></label>}
          {activeForm && <>
            <label className="field"><span className="field-label">Form name</span><input value={activeForm.label} onChange={(e) => updateForm(activeForm.id, { label: e.target.value })} /></label>
            <FieldList fields={formFields(activeForm)} setFields={(fields) => updateForm(activeForm.id, { fields })} />
            <button type="button" className="button ghost danger section-gap-top" onClick={async () => { if (await confirmDialog('Saved submissions stay in the database.', { title: 'Remove this form?', confirmLabel: 'Remove form', danger: true })) { patch({ forms: structure.forms.filter((f) => f.id !== activeForm.id) }); setFormId(''); } }}><Trash2 size={14} /> Remove form</button></>}
        </section>}
      </fieldset>
    </>
  );
}
