import { useEffect, useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { api } from '../../api.js';
import { confirmDialog } from '../../components/Confirm.jsx';

export function EmailsSection({ notice, readOnly }) {
  const [templates, setTemplates] = useState(null);
  const [key, setKey] = useState('');
  const [draft, setDraft] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mail, setMail] = useState(null);
  async function checkMail() {
    setMail({ checking: true });
    try { setMail(await api('/settings/email-status')); } catch (reason) { setMail({ ok: false, message: reason.message }); }
  }

  async function load(selectKey) {
    try {
      const result = await api('/settings/email-templates');
      setTemplates(result.templates);
      const target = result.templates.find((item) => item.key === (selectKey || key)) || result.templates[0];
      if (target) { setKey(target.key); setDraft({ ...target.current }); }
    } catch (reason) { setError(reason.message); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => {
    if (!key || !draft) return undefined;
    const timer = setTimeout(() => {
      api(`/settings/email-templates/${key}/preview`, { method: 'POST', body: JSON.stringify({ draft }) }).then(setPreview).catch(() => setPreview(null));
    }, 400);
    return () => clearTimeout(timer);
  }, [key, draft]);

  if (!templates) return error ? <div className="notice error">{error}</div> : <div className="empty-state"><span className="loader" /> Loading templates…</div>;
  const current = templates.find((item) => item.key === key);
  const set = (field, value) => setDraft({ ...draft, [field]: value });
  const text = (label, field, extra = {}) => (
    <label className="field"><span className="field-label">{label}</span>
      {extra.area ? <textarea rows={extra.rows || 3} value={draft[field] ?? ''} onChange={(e) => set(field, e.target.value)} />
        : <input value={draft[field] ?? ''} placeholder={extra.placeholder} onChange={(e) => set(field, e.target.value)} />}</label>
  );
  async function save() {
    setBusy(true); setError('');
    try { await api('/settings/email-templates', { method: 'PUT', body: JSON.stringify({ templates: { [key]: draft } }) }); notice('Email template saved.'); await load(key); }
    catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }
  async function reset() {
    if (!(await confirmDialog('The saved wording will be replaced by the default text.', { title: 'Reset this email?', confirmLabel: 'Reset email', danger: true }))) return;
    setBusy(true); setError('');
    try { await api(`/settings/email-templates/${key}/reset`, { method: 'POST' }); notice('Template reset to default.'); await load(key); }
    catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }
  return (
    <>
      <div className="settings-head"><div><h3>Emails</h3><p>Wording, recipients and branding of every email the portal sends.</p></div>
        <div className="row-actions">
          <button className="button secondary" onClick={reset} disabled={busy || readOnly}><RotateCcw size={15} /> Reset</button>
          <button className="button primary" onClick={save} disabled={busy || readOnly}><Save size={15} /> {busy ? 'Saving…' : 'Save'}</button></div></div>
      {error && <div className="notice error">{error}</div>}
      <div className={`notice ${mail && !mail.checking ? (mail.ok ? 'info' : 'error') : 'info'}`}>
        <button type="button" className="button secondary" onClick={checkMail} disabled={mail?.checking}>{mail?.checking ? 'Checking…' : 'Test mail server'}</button>{' '}
        {mail && !mail.checking ? <span>{mail.message}{mail.summary?.hints?.length ? ` ${mail.summary.hints.join(' ')}` : ''}{mail.summary?.host ? ` (${mail.summary.host}:${mail.summary.port})` : ''}</span> : <span>Checks the SMTP connection and sign-in without sending an email.</span>}
      </div>
      <div className="email-layout">
        <aside className="panel email-list">{templates.map((item) => (
          <button key={item.key} className={`email-item ${item.key === key ? 'active' : ''}`} onClick={() => { setKey(item.key); setDraft({ ...item.current }); }}>
            <strong>{item.label}</strong><small>{item.current.enabled === false ? 'Disabled' : 'Enabled'}</small></button>))}</aside>
        {current && draft && <section className="panel email-edit">
          <p className="field-help">{current.description}</p>
          <label className="choice-item"><input type="checkbox" checked={draft.enabled !== false} onChange={(e) => set('enabled', e.target.checked)} /><span>Send this email</span></label>
          <fieldset disabled={readOnly} className="plain-fieldset">
            {!current.subjectCcOnly && <>{text('Subject', 'subject')}{text('Title', 'title')}{text('Lead paragraph', 'lead', { area: true })}{text('Extra paragraph', 'extra', { area: true })}</>}
            {current.subjectCcOnly && text('Subject', 'subject')}
            <div className="form-grid">{text('Cc', 'cc', { placeholder: 'a@talabat.com, b@talabat.com' })}{text('Bcc', 'bcc')}
              {!current.subjectCcOnly && <>{text('Signature name', 'signatureName')}{text('Signature title', 'signatureTitle')}{text('Button label', 'buttonLabel')}
                <label className="field"><span className="field-label">Header colour</span><input type="color" value={draft.headerColor || '#ff5900'} onChange={(e) => set('headerColor', e.target.value)} /></label></>}</div>
          </fieldset>
          {!!current.placeholders?.length && <p className="field-help">Placeholders: {current.placeholders.map((p) => `{{${p}}}`).join('  ')}</p>}
          <h4>Preview</h4>
          {preview ? <><p className="field-help">Subject: <strong>{preview.subject}</strong></p><iframe title="Email preview" className="email-preview" sandbox="" srcDoc={preview.html} /></> : <div className="empty-state">Preview unavailable.</div>}
        </section>}
      </div>
    </>
  );
}
