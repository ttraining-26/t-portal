import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Save, RotateCcw, Send, UserPlus } from 'lucide-react';
import { api } from '../api.js';
import { Field } from '../components/Field.jsx';
import { Combo, trainerOption, useEvalSources } from '../components/Combo.jsx';
import { PageHeader, SectionHeader, Stepper } from '../components/common.jsx';
import {
  ASSESSMENT_TYPES, DELIVERY_TYPES, LIVE_TASK_DAYS, LT_NESTING_STAGES, NESTING_WEEKS, PATH_TITLES,
  TRAINING_STAGES, buildSteps, calculateScore, evaluationPath, groupQuestions, mainQuestions,
  needsCoachingEval, validateStep,
} from '../lib/evaluation.js';
import { confirmDialog } from '../components/Confirm.jsx';

const DRAFT_PREFIX = 'tp_eval_draft:';
const LESSON_PLANS = ['Classic', 'Gamified'];

function blankForm(user) {
  return {
    site: user.site || '', lob: '', assessmentType: '', trainingStage: '', trainerEmail: '',
    trainerName: '', managerEmail: '', agentEmail: '', batchNumber: '', conductedSbs: '', coachingObserved: '',
  };
}

function QuestionBlocks({ questions, fallbackGroup, data, set }) {
  const groups = groupQuestions(questions, fallbackGroup);
  return groups.map(([group, items]) => (
    <section className="question-group" key={group}>
      {groups.length > 1 || items[0]?.group ? <h4>{group}</h4> : null}
      <div className="question-list">
        {items.map((question) => (
          <Field key={question.id} field={question} value={data[question.id]} onChange={(value) => set(question.id, value)} />
        ))}
      </div>
    </section>
  ));
}

function ReviewSection({ title, rows }) {
  const filled = rows.filter(([, value]) => value !== undefined && value !== null && value !== '');
  if (!filled.length) return null;
  return (
    <section className="review-section">
      <h4>{title}</h4>
      {filled.map(([label, value]) => (
        <div className="review-row" key={label}><span>{label}</span><strong>{Array.isArray(value) ? value.join(', ') : String(value)}</strong></div>
      ))}
    </section>
  );
}

export default function EvaluationWizard({ user, structure, defaults, onSubmitted }) {
  const draftKey = `${DRAFT_PREFIX}${user.email}`;
  const [data, setData] = useState(() => blankForm(user));
  const [stepIndex, setStepIndex] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [restored, setRestored] = useState(false);
  const sources = useEvalSources();
  const loaded = useRef(false);
  const submitted = useRef(false);

  // Restore a draft once (the Apps Script portal autosaves the same way).
  useEffect(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) || 'null');
      if (draft?.data && Object.keys(draft.data).length) {
        setData({ ...blankForm(user), ...draft.data, site: user.site || draft.data.site || '' });
        setStepIndex(Number(draft.stepIndex) || 0);
        setRestored(true);
      }
    } catch { /* ignore a corrupt draft */ }
    loaded.current = true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  // Keep the newest answers so they are written even if the user leaves before the debounce fires.
  const latest = useRef({});
  latest.current = { data, stepIndex, draftKey };
  useEffect(() => {
    const flush = () => {
      const current = latest.current;
      if (!loaded.current || submitted.current) return;
      if (Object.entries(current.data).some(([key, value]) => value && key !== 'site')) localStorage.setItem(current.draftKey, JSON.stringify({ data: current.data, stepIndex: current.stepIndex }));
    };
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, []);

  useEffect(() => {
    if (!loaded.current) return undefined;
    const timer = window.setTimeout(() => {
      const hasAnswers = Object.entries(data).some(([key, value]) => value && !['site'].includes(key));
      if (hasAnswers) {
        localStorage.setItem(draftKey, JSON.stringify({ data, stepIndex }));
        setSaved(true);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [data, stepIndex, draftKey]);

  const set = (key, value) => setData((current) => ({ ...current, [key]: value }));
  const steps = useMemo(() => buildSteps(data), [data]);
  const safeIndex = Math.min(stepIndex, steps.length - 1);
  const step = steps[safeIndex];
  const route = evaluationPath(data);
  const score = useMemo(() => calculateScore(structure, data), [structure, data]);
  const demo = ['Demo', 'Re-demo'].includes(data.assessmentType);

  const candidatePool = data.assessmentType === 'Re-demo' ? sources.redemoPool : sources.demoPending;
  const personOptions = demo
    ? candidatePool.map((candidate) => ({ value: candidate.email, label: candidate.email, sub: [candidate.demoLob, candidate.site].filter(Boolean).join(' · ') }))
    : sources.trainers.map(trainerOption);

  // Typing or picking an email auto-fills name / site / LOB / manager from the matching trainer or candidate.
  function setPerson(email) {
    const key = email.trim().toLowerCase();
    setData((current) => {
      const next = { ...current, trainerEmail: email };
      if (demo) {
        const candidate = candidatePool.find((item) => String(item.email).toLowerCase() === key);
        if (candidate) {
          if (!user.site && candidate.site) next.site = candidate.site;
          if (candidate.demoLob) next.lob = candidate.demoLob;
        }
      } else {
        const trainer = sources.trainers.find((item) => item.email === key);
        if (trainer) {
          next.trainerName = trainer.name || next.trainerName;
          next.managerEmail = trainer.manager || '';
          if (!user.site && trainer.site) next.site = trainer.site;
          if (trainer.lob) next.lob = trainer.lob;
        }
      }
      return next;
    });
  }
  const knownPerson = personOptions.some((option) => option.value.toLowerCase() === data.trainerEmail.trim().toLowerCase());

  function go(delta) {
    setError('');
    if (delta > 0) {
      const problem = validateStep(step.id, data, structure);
      if (problem) return setError(problem);
    }
    setStepIndex(Math.max(0, Math.min(steps.length - 1, safeIndex + delta)));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function startOver() {
    if (!(await confirmDialog('All answers in this evaluation will be cleared.', { title: 'Start over?', confirmLabel: 'Clear answers', danger: true }))) return;
    localStorage.removeItem(draftKey);
    setData(blankForm(user));
    setStepIndex(0);
    setSaved(false);
    setRestored(false);
    setError('');
  }

  async function submit() {
    setError('');
    for (const item of steps.slice(0, -1)) {
      const problem = validateStep(item.id, data, structure);
      if (problem) {
        setStepIndex(steps.findIndex((candidate) => candidate.id === item.id));
        return setError(problem);
      }
    }
    setBusy(true);
    try {
      const result = await api('/submissions', { method: 'POST', body: JSON.stringify({ data }) });
      localStorage.removeItem(draftKey);
      onSubmitted(`Evaluation saved (${result.row.id}).`);
      setData(blankForm(user));
      setStepIndex(0);
      setSaved(false);
      setRestored(false);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  const [evalTitle, evalSubtitle] = PATH_TITLES[route] || ['Evaluation', ''];
  const sbsQuestions = structure.sections?.sideBySideOjt || [];
  const coachingQuestions = structure.sections?.coaching || [];
  const siteOptions = user.site ? [user.site] : defaults.sites;

  function renderStep() {
    switch (step.id) {
      case 'basicInfo': return (
        <>
          <SectionHeader title="Basic Information" subtitle="Enter the evaluation details" />
          <div className="form-grid">
            <label className="field"><span className="field-label">Your email address</span><input value={user.email} disabled /><span className="field-help">Recorded automatically from your sign-in</span></label>
            <label className="field"><span className="field-label">Assessor Title</span><input value={user.assessorTitle || ''} disabled placeholder="Not set" /><span className="field-help">{user.assessorTitle ? 'From your account' : 'Not set — ask an admin to add your title in User Management'}</span></label>
            <Field field={{ id: 'assessmentType', label: 'Assessment type', type: 'select', options: ASSESSMENT_TYPES }} value={data.assessmentType}
              onChange={(value) => setData((current) => ({ ...current, assessmentType: value, trainingStage: '', deliveryType: '', ltNestingStage: '', liveTaskDay: '', nestingWeek: '', conductedSbs: '', coachingObserved: '' }))} required />
            <div className="field">
              <span className="field-label">{demo ? (data.assessmentType === 'Re-demo' ? 'Candidate — re-demo (not accepted before)' : 'Candidate — from demo requests') : 'Trainer'} <em>*</em></span>
              <Combo type="email" value={data.trainerEmail} onChange={setPerson} options={personOptions} required allowFree
                placeholder={demo ? 'Select from the list or type candidate@example.com' : 'Search by name or email…'}
                freeNote={demo ? 'Not in the list — the typed email will be used as a new candidate.' : 'New trainer — not in our records yet. It will be saved as a new trainer.'} />
              {!sources.loaded && <span className="field-help">Loading people…</span>}
              {sources.loaded && !personOptions.length && !knownPerson && <span className="field-help">{demo ? 'No pending demo requests — type the candidate email.' : 'No trainers found for your scope — type the trainer email.'}</span>}
            </div>
            <Field field={{ id: 'trainerName', label: demo ? 'Candidate name' : 'Trainer name', type: 'text' }} value={data.trainerName} onChange={(value) => set('trainerName', value)} />
            <Field field={{ id: 'site', label: 'Site', type: 'select', options: siteOptions }} value={data.site} onChange={(value) => set('site', value)} required />
            <Field field={{ id: 'lob', label: 'Line of Business (LOB)', type: 'select', options: defaults.lobs }} value={data.lob} onChange={(value) => set('lob', value)} required />
            {!demo && <label className="field"><span className="field-label">Manager (auto-filled)</span><input value={data.managerEmail} readOnly placeholder="Fills in when you pick a trainer" /></label>}
            {data.assessmentType === 'Coaching' && <Field field={{ id: 'agentEmail', label: 'Agent email (optional)', type: 'email' }} value={data.agentEmail} onChange={(value) => set('agentEmail', value)} />}
            {data.assessmentType === 'Side-by-Side (OJT)' && <Field field={{ id: 'batchNumber', label: 'Batch number (optional)', type: 'text' }} value={data.batchNumber} onChange={(value) => set('batchNumber', value)} />}
          </div>
        </>
      );
      case 'trainingStage': return (
        <>
          <SectionHeader title="Training Stage" subtitle="Select the stage being evaluated" />
          <div className="form-grid">
            <Field field={{ id: 'trainingStage', label: 'Training stage', type: 'select', options: TRAINING_STAGES }} value={data.trainingStage}
              onChange={(value) => setData((current) => ({ ...current, trainingStage: value, deliveryType: '', ltNestingStage: '', liveTaskDay: '', nestingWeek: '', coachingObserved: '' }))} required />
            <Field field={{ id: 'batchNumber', label: 'Batch number (optional)', type: 'text' }} value={data.batchNumber} onChange={(value) => set('batchNumber', value)} />
          </div>
        </>
      );
      case 'subStage': return (
        <>
          {data.trainingStage === 'Knowledge Delivery' ? <SectionHeader title="Delivery Type" subtitle="Select the knowledge delivery method" />
            : <SectionHeader title={`${data.trainingStage} Setup`} subtitle={data.trainingStage === 'Live Task' ? 'Select the day and stage' : 'Select the week and stage'} />}
          <div className="form-grid">
            {data.trainingStage === 'Live Task' && <Field field={{ id: 'liveTaskDay', label: 'Live task day', type: 'select', options: LIVE_TASK_DAYS }} value={data.liveTaskDay} onChange={(value) => set('liveTaskDay', value)} required />}
            {data.trainingStage === 'Nesting' && <Field field={{ id: 'nestingWeek', label: 'Nesting week', type: 'select', options: NESTING_WEEKS }} value={data.nestingWeek} onChange={(value) => set('nestingWeek', value)} required />}
            {['Live Task', 'Nesting'].includes(data.trainingStage) && <Field field={{ id: 'ltNestingStage', label: 'Evaluation stage', type: 'select', options: LT_NESTING_STAGES }} value={data.ltNestingStage} onChange={(value) => setData((current) => ({ ...current, ltNestingStage: value, conductedSbs: '' }))} required />}
            {data.trainingStage === 'Knowledge Delivery' && <Field field={{ id: 'deliveryType', label: 'Delivery type', type: 'select', options: DELIVERY_TYPES }} value={data.deliveryType} onChange={(value) => set('deliveryType', value)} required />}
          </div>
        </>
      );
      case 'evaluation': {
        const questions = mainQuestions(structure, data);
        return (
          <>
            <SectionHeader title={evalTitle} subtitle={evalSubtitle} />
            {['demo', 'knowledgeDelivery', 'gamification'].includes(route) &&
              <div className="form-grid single"><Field field={{ id: 'trainingPlan', label: 'Lesson plan', type: 'select', options: LESSON_PLANS }} value={data.trainingPlan} onChange={(value) => set('trainingPlan', value)} /></div>}
            {route === 'floorSupport' &&
              <div className="form-grid single route-question"><Field field={{ id: 'conductedSbs', label: 'Did the trainer conduct a Side-by-Side (SBS)?', type: 'yesno' }} value={data.conductedSbs} onChange={(value) => set('conductedSbs', value)} required /><span className="field-help">Answering Yes adds a Side-by-Side (OJT) step after this one.</span></div>}
            {questions.length ? <QuestionBlocks questions={questions} fallbackGroup={evalTitle} data={data} set={set} />
              : <div className="notice">No questions are configured for this path.</div>}
          </>
        );
      }
      case 'sbsEval': return (
        <>
          <SectionHeader title={PATH_TITLES.sideBySideOjt[0]} subtitle={PATH_TITLES.sideBySideOjt[1]} />
          <QuestionBlocks questions={sbsQuestions} fallbackGroup="Side-by-Side (OJT)" data={data} set={set} />
        </>
      );
      case 'coachingCheck': return (
        <>
          <SectionHeader title="Coaching" subtitle="Was a coaching session observed during this evaluation?" />
          <div className="form-grid single"><Field field={{ id: 'coachingObserved', label: 'Did you observe a coaching session?', type: 'yesno' }} value={data.coachingObserved} onChange={(value) => set('coachingObserved', value)} required /><span className="field-help">Answering Yes adds a Coaching Eval step.</span></div>
        </>
      );
      case 'coachingEval': return (
        <>
          <SectionHeader title={PATH_TITLES.coaching[0]} subtitle="Rate the coaching session quality" />
          <QuestionBlocks questions={coachingQuestions} fallbackGroup="Coaching" data={data} set={set} />
        </>
      );
      default: {
        const rowsFor = (questions) => questions.map((question) => [question.label || question.id, data[question.id]]);
        return (
          <>
            <SectionHeader title="Review & Submit" subtitle="Check your answers before submitting" />
            {score && (
              <div className="score-card">
                <div className="score-ring" style={{ '--pct': `${score.pct}%` }}><strong>{score.pct}%</strong></div>
                <div><span className="page-eyebrow">OVERALL SCORE</span><h4>{score.grade}</h4>
                  <p>{score.count} rated items{score.trainerStatus ? ` · Outcome: ${score.trainerStatus}` : ''}{score.coaching ? ` · Coaching ${score.coaching.pct}% (${score.coaching.grade})` : ''}</p></div>
              </div>
            )}
            <div className="review-grid">
              <ReviewSection title="Basic Information" rows={[
                ['Email', user.email], ['Assessor Title', user.assessorTitle], ['Assessment Type', data.assessmentType],
                [demo ? 'Candidate' : 'Trainer', data.trainerName ? `${data.trainerName} (${data.trainerEmail})` : data.trainerEmail],
                ['Site', data.site], ['LOB', data.lob], ['Manager', data.managerEmail], ['Agent Email', data.agentEmail],
                ['Training Stage', data.trainingStage], ['Live Task Day', data.liveTaskDay], ['Nesting Week', data.nestingWeek],
                ['LT/Nesting Stage', data.ltNestingStage], ['Delivery Type', data.deliveryType], ['Lesson Plan', data.trainingPlan], ['Batch Number', data.batchNumber],
              ]} />
              {data.assessmentType !== 'Coaching' && groupQuestions(mainQuestions(structure, data), evalTitle).map(([group, items]) => <ReviewSection key={group} title={group} rows={rowsFor(items)} />)}
              {steps.some((item) => item.id === 'sbsEval') && groupQuestions(sbsQuestions, 'Side-by-Side (OJT)').map(([group, items]) => <ReviewSection key={`sbs-${group}`} title={group} rows={rowsFor(items)} />)}
              {needsCoachingEval(data) && <ReviewSection title="Coaching Evaluation" rows={rowsFor(coachingQuestions)} />}
            </div>
          </>
        );
      }
    }
  }

  const last = step.id === 'review';
  return (
    <>
      <PageHeader eyebrow="TRAINER OBSERVATION" title="New evaluation" description="Complete the observation and coaching record step by step."
        action={<button type="button" className="button secondary" onClick={startOver}><RotateCcw size={15} /> Start over</button>} />
      {restored && <div className="notice draft-notice">Saved draft restored. Continue where you left off, or use Start over to clear it.</div>}
      <Stepper steps={steps} current={safeIndex} onJump={(index) => { setError(''); setStepIndex(index); }} />
      <section className="panel wizard-card">
        <div className="step-content" key={step.id}>{renderStep()}</div>
        {error && <div className="notice error" role="alert">{error}</div>}
        <div className="wizard-nav">
          <button type="button" className="button secondary" disabled={safeIndex === 0} onClick={() => go(-1)}><ArrowLeft size={15} /> Back</button>
          <span className={`autosave ${saved ? 'on' : ''}`}><Save size={15} /> {saved ? 'Draft saved' : 'Draft autosaves as you type'}</span>
          {last
            ? <button type="button" className="button primary" disabled={busy} onClick={submit}><Send size={15} /> {busy ? 'Submitting…' : 'Submit evaluation'}</button>
            : <button type="button" className="button primary" onClick={() => go(1)}>Next <ArrowRight size={15} /></button>}
        </div>
      </section>
    </>
  );
}
