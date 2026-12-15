import { useCallback, useEffect, useState } from 'react';
import { Bot, KeyRound, Plus, RefreshCw } from 'lucide-react';
import { PageHeader, Tabs } from '../components/common.jsx';
import { simApi } from '../lib/simApi.js';
import { SCENARIO_CHANNELS, SCENARIO_DEPARTMENTS, geminiPrompt, validateScenario } from '../lib/scenarioForm.js';
import Select from '../components/Select.jsx';

const KEY_STORAGE = 'tp_gemini_key';
const blank = { dept: 'Customer Care', channel: 'customer_app', lang: 'EN', driver: '', partner: '', greeting: '',
  turns: [1, 2, 3, 4].map(() => ({ incoming: '', target: '' })) };

/** Chat generator and scenario bank. Uses the portal login; the Gemini key never leaves this browser tab. */
export default function SimBank({ notice }) {
  const [bank, setBank] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('bank');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(blank);
  const [ai, setAi] = useState({ dept: 'Customer Care', channel: 'customer_app', lang: 'EN', driver: '' });
  const [key, setKey] = useState(() => { try { return sessionStorage.getItem(KEY_STORAGE) || ''; } catch { return ''; } });

  const refresh = useCallback(async () => {
    try { setError(''); setBank((await simApi('bootstrap')).bank || []); } catch (reason) { setError(reason.message); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const setTurn = (index, field, value) => setForm((current) => ({ ...current, turns: current.turns.map((turn, i) => (i === index ? { ...turn, [field]: value } : turn)) }));

  async function save(scenario, done) {
    setBusy(true);
    try {
      const state = await simApi('save-scenario', validateScenario(scenario));
      setBank(state.bank || []);
      notice(done);
      return true;
    } catch (reason) { setError(reason.message); return false; } finally { setBusy(false); }
  }

  async function addManual(event) {
    event.preventDefault();
    setError('');
    if (await save(form, 'Scenario added to the bank.')) setForm(blank);
  }

  function saveKey() {
    try { if (key.trim()) sessionStorage.setItem(KEY_STORAGE, key.trim()); else sessionStorage.removeItem(KEY_STORAGE); } catch { /* storage blocked */ }
    notice(key.trim() ? 'Gemini key kept for this browser tab only.' : 'Gemini key cleared.');
  }

  async function generate(event) {
    event.preventDefault();
    setError('');
    const apiKey = key.trim();
    if (!apiKey) return setError('Save your Gemini API key first.');
    setBusy(true);
    try {
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ contents: [{ parts: [{ text: geminiPrompt(ai) }] }], generationConfig: { responseMimeType: 'application/json' } }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message || `Gemini returned HTTP ${response.status}`);
      const raw = body.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) throw new Error('Gemini returned no scenario.');
      const scenario = validateScenario({ ...JSON.parse(raw), dept: ai.dept, channel: ai.channel, lang: ai.lang });
      const state = await simApi('save-scenario', scenario);
      setBank(state.bank || []);
      notice('Generated scenario added to the bank.');
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  }

  const select = (value, onChange, options) => <Select value={value} onChange={(event) => onChange(event.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>;
  const departments = SCENARIO_DEPARTMENTS.map((name) => [name, name]);
  const languages = [['EN', 'English'], ['AR', 'Arabic']];

  return (
    <>
      <PageHeader eyebrow="TYPING SIMULATOR" title="Chat generator and bank" description="Add conversations trainees practise on. Each one has a greeting and exactly four customer messages with the target replies."
        action={<button className="button quiet" onClick={refresh}><RefreshCw size={16} /> Refresh</button>} />
      {error && <div className="notice error" role="alert">{error}</div>}
      <Tabs tabs={[{ id: 'bank', label: `Bank${bank ? ` (${bank.length})` : ''}` }, { id: 'manual', label: 'Add manually', icon: Plus }, { id: 'ai', label: 'Generate with AI', icon: Bot }]} active={tab} onChange={setTab} />
      <section className="panel">
        {tab === 'bank' && (bank ? <div className="table-scroll"><table>
          <thead><tr><th>ID</th><th>Department</th><th>Channel</th><th>Language</th><th>Topic</th><th>Partner</th></tr></thead>
          <tbody>{bank.map((item) => <tr key={item.id}><td><code>{item.id}</code></td><td>{item.dept}</td><td>{item.channel}</td><td>{item.lang}</td><td>{item.driver}</td><td>{item.partner || '—'}</td></tr>)}</tbody>
        </table>{!bank.length && <div className="empty-state"><Bot size={25} /><strong>No custom scenarios yet</strong><span>Built-in conversations are always available. Add your own here.</span></div>}</div>
          : !error && <div className="loading-screen"><span className="loader" /> Loading bank…</div>)}

        {tab === 'manual' && <form className="form-grid" onSubmit={addManual}>
          <label className="field"><span className="field-label">Department</span>{select(form.dept, (v) => setForm({ ...form, dept: v }), departments)}</label>
          <label className="field"><span className="field-label">Channel</span>{select(form.channel, (v) => setForm({ ...form, channel: v }), SCENARIO_CHANNELS)}</label>
          <label className="field"><span className="field-label">Language</span>{select(form.lang, (v) => setForm({ ...form, lang: v }), languages)}</label>
          <label className="field"><span className="field-label">Topic <em>*</em></span><input value={form.driver} maxLength={160} onChange={(event) => setForm({ ...form, driver: event.target.value })} required /></label>
          <label className="field"><span className="field-label">Partner (optional)</span><input value={form.partner} maxLength={160} onChange={(event) => setForm({ ...form, partner: event.target.value })} /></label>
          <label className="field wide"><span className="field-label">Greeting <em>*</em></span><textarea rows={2} value={form.greeting} maxLength={2000} onChange={(event) => setForm({ ...form, greeting: event.target.value })} required dir={form.lang === 'AR' ? 'rtl' : 'ltr'} /></label>
          {form.turns.map((turn, index) => <fieldset className="plain-fieldset wide" key={index}><legend>Turn {index + 1}</legend>
            <label className="field"><span className="field-label">Customer message <em>*</em></span><textarea rows={2} value={turn.incoming} maxLength={2000} onChange={(event) => setTurn(index, 'incoming', event.target.value)} required dir={form.lang === 'AR' ? 'rtl' : 'ltr'} /></label>
            <label className="field"><span className="field-label">Target reply <em>*</em></span><textarea rows={2} value={turn.target} maxLength={3000} onChange={(event) => setTurn(index, 'target', event.target.value)} required dir={form.lang === 'AR' ? 'rtl' : 'ltr'} /></label>
          </fieldset>)}
          <div className="form-actions"><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Add to bank'}</button></div>
        </form>}

        {tab === 'ai' && <div className="form-grid">
          <div className="field wide"><span className="field-label"><KeyRound size={14} /> Gemini API key</span>
            <div className="trainee-join-row"><input type="password" value={key} autoComplete="off" placeholder="Paste a Gemini API key" onChange={(event) => setKey(event.target.value)} />
              <button type="button" className="button quiet" onClick={saveKey}>Save key</button></div>
            <small className="field-help">Kept only in this browser tab. It is sent straight to Google, never to our server.</small></div>
          <form className="form-grid wide" onSubmit={generate}>
            <label className="field"><span className="field-label">Department</span>{select(ai.dept, (v) => setAi({ ...ai, dept: v }), departments)}</label>
            <label className="field"><span className="field-label">Channel</span>{select(ai.channel, (v) => setAi({ ...ai, channel: v }), SCENARIO_CHANNELS)}</label>
            <label className="field"><span className="field-label">Language</span>{select(ai.lang, (v) => setAi({ ...ai, lang: v }), languages)}</label>
            <label className="field"><span className="field-label">Topic</span><input value={ai.driver} maxLength={160} placeholder="Order support inquiry" onChange={(event) => setAi({ ...ai, driver: event.target.value })} /></label>
            <div className="form-actions"><button className="button primary" disabled={busy}><Bot size={16} /> {busy ? 'Generating…' : 'Generate and add'}</button></div>
          </form>
        </div>}
      </section>
    </>
  );
}
