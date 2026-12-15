import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, FilePlus2, RotateCcw } from 'lucide-react';
import { api, titleCase } from '../api.js';
import { Field } from '../components/Field.jsx';
import { FileField } from '../components/FileField.jsx';
import { PageHeader } from '../components/common.jsx';
import { clearDraft, draftKey, useDraft } from '../lib/draft.js';
import { visibleHubFields } from '../lib/hubForm.js';
import { isAllSites, siteOptionsFor } from '../lib/sites.js';
import { formRoles } from '../nav.js';
import { confirmDialog } from '../components/Confirm.jsx';

export function flattenFields(form) {
  if (Array.isArray(form.fields)) return form.fields;
  if (Array.isArray(form.questions)) return form.questions;
  if (form.sections && typeof form.sections === 'object') {
    return Object.values(form.sections).flatMap((fields) => Array.isArray(fields) ? fields : []);
  }
  return [];
}

export const HUB_COLLECTIONS = { demoRequest: 'demoRequests', material: 'materials', activities: 'activities' };

export function FormsHub({ structure, user, notice, initialFormId = null }) {
  const forms = useMemo(() => (structure.forms || []).filter((form) =>
    (['demoRequest', 'material', 'activities'].includes(form.id) ||
    (form.id && !form.builtin && form.id !== 'tof' && !form.id.startsWith('_'))) && formRoles(form).includes(user.role),
  ), [structure.forms, user.role]);
  const [picked, setPicked] = useState(null);
  const selected = initialFormId ? forms.find((item) => item.id === initialFormId) || null : picked;
  const [values, setValues] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const collection = selected ? HUB_COLLECTIONS[selected.id] || selected.id : '';
  const sites = useMemo(() => siteOptionsFor(user, structure), [user, structure]);
  const onlySite = !isAllSites(user) && user.site ? user.site : (sites.length === 1 ? sites[0] : '');
  const key = selected ? draftKey('hub', user.email, selected.id) : null;
  const { restored, clear } = useDraft({ key, state: values, setState: (next) => setValues(onlySite && !next.site ? { ...next, site: onlySite } : next), blank: {}, ignore: ['site'] });
  const fields = selected ? visibleHubFields(selected, values).map((field) => (field.id === 'site' ? { ...field, type: 'select', options: sites } : field)) : [];

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api(`/hub/${encodeURIComponent(collection)}`, { method: 'POST', body: JSON.stringify({ data: values }) });
      clear();
      setValues(onlySite ? { site: onlySite } : {});
      notice(result.email?.warning || (result.email?.sent ? 'Form submitted. Confirmation email sent.' : 'Form submitted.') + ' View it under Reports → Submissions.');
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  async function reset() {
    if (!(await confirmDialog('Everything you entered in this form will be cleared.', { title: 'Clear this form?', confirmLabel: 'Clear form', danger: true }))) return;
    clearDraft(key);
    clear();
    setValues(onlySite ? { site: onlySite } : {});
    setError('');
  }
  if (selected) return <div className="form-page">
    <PageHeader title={selected.label || selected.name || titleCase(selected.id)} description={selected.description || 'Fill in the form and submit. Submitted records are listed under Reports → Submissions.'}
      action={!initialFormId && <button className="button secondary" onClick={() => setPicked(null)}><ArrowLeft size={15} /> All forms</button>} />
    <form className="panel hub-form hub-form-single" onSubmit={submit}>
      <div className="section-title"><span><FilePlus2 size={17} /></span><div><h3>New submission</h3><p>Your answers are saved as a draft automatically until you submit.</p></div>
        <button type="button" className="button ghost" onClick={reset}><RotateCcw size={14} /> Reset</button></div>
      {restored && <div className="notice draft-notice">Saved draft restored. Submit it, or use Reset to clear it.</div>}
      <div className="form-grid">{!fields.some((field) => field.id === 'site') && (isAllSites(user) || !user.site) && <Field field={{ id: 'site', label: 'Site', type: 'select', options: sites, required: true }} value={values.site} onChange={(value) => setValues({ ...values, site: value })} required />}
      {fields.filter((field) => !field.hidden).map((field) => field.upload
        ? <FileField key={field.id} field={field} value={values[field.id]} fileName={values.fileName} required={field.required === true}
            onChange={(url, name) => setValues({ ...values, [field.id]: url, fileName: name })} />
        : <Field key={field.id} field={field} value={values[field.id]} onChange={(value) => setValues({ ...values, [field.id]: value })} />)}</div>
      {error && <div className="notice error">{error}</div>}
      <button className="button primary wide" disabled={busy}>{busy ? 'Submitting…' : 'Submit'}</button>
    </form>
  </div>;
  return <>
    <PageHeader eyebrow="FORMS" title="Forms hub" description="Choose a workflow available to your role." />
    <div className="form-cards">{forms.map((form) => <button key={form.id} className="workflow-card" onClick={() => { setPicked(form); setValues({}); }}>
      <span className="workflow-icon"><FilePlus2 size={19} /></span><strong>{form.label || form.name || titleCase(form.id)}</strong><small>{form.description || 'Open this workflow and submit a record.'}</small><span className="workflow-open">Open form <ChevronRight size={14} /></span>
    </button>)}</div>
    {!forms.length && <div className="notice">No configured forms are available. Review the portal structure in Supabase.</div>}
  </>;
}
