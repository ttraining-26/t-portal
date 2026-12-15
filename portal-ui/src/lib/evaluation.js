// Evaluation routing + scoring shared by the wizard. Mirrors server/index.js
// (evaluationPath / validateEvaluation) and the Apps Script WizardEngine.

export const ASSESSMENT_TYPES = [
  'Demo', 'Re-demo', 'Trainer Evaluation', 'Action Plan Evaluation', 'Coaching',
  'Training Session', 'Side-by-Side (OJT)',
];
export const TRAINING_STAGES = ['Knowledge Delivery', 'Shadowing', 'Live Task', 'Nesting', 'Certification', 'Summative'];
export const LT_NESTING_STAGES = ['Briefing', 'Login Hours', 'Debriefing'];
export const LIVE_TASK_DAYS = Array.from({ length: 10 }, (_, index) => `Day ${index + 1}`);
export const NESTING_WEEKS = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
export const DELIVERY_TYPES = ['Classic', 'Gamification'];

export const PATH_TITLES = {
  briefing: ['Briefing Evaluation', "Rate the trainer's briefing performance"],
  floorSupport: ['Floor Support Evaluation', "Rate the trainer's floor support competency"],
  debriefing: ['Debriefing Evaluation', "Rate the trainer's debriefing quality"],
  knowledgeDelivery: ['Knowledge Delivery Evaluation', 'Rate the knowledge delivery session'],
  demo: ['Demo Evaluation', 'Rate the demo/training session delivery'],
  gamification: ['Gamification Evaluation', 'Rate the gamification activity execution'],
  summative: ['Summative Evaluation', 'Provide summative assessment feedback'],
  coaching: ['Coaching Competency Evaluation', 'Rate the coaching session competency'],
  trainingSession: ['Training Session Evaluation', 'Rate each attribute from 1 to 5'],
  sideBySideOjt: ['Side-by-Side (OJT) Evaluation', 'Rate each attribute from 1 to 5 and answer the Playvox documentation question'],
};

export function evaluationPath(form) {
  if (['Demo', 'Re-demo'].includes(form.assessmentType)) return 'demo';
  if (form.assessmentType === 'Coaching') return 'coaching';
  if (form.assessmentType === 'Training Session') return 'trainingSession';
  if (form.assessmentType === 'Side-by-Side (OJT)') return 'sideBySideOjt';
  if (form.trainingStage === 'Knowledge Delivery') {
    return form.deliveryType === 'Gamification' ? 'gamification' : 'knowledgeDelivery';
  }
  if (form.trainingStage === 'Shadowing') return 'debriefing';
  if (['Certification', 'Summative'].includes(form.trainingStage)) return 'summative';
  if (['Live Task', 'Nesting'].includes(form.trainingStage)) {
    return { Briefing: 'briefing', 'Login Hours': 'floorSupport', Debriefing: 'debriefing' }[form.ltNestingStage] || 'demo';
  }
  return 'demo';
}

export const needsTrainingStage = (form) => ['Trainer Evaluation', 'Action Plan Evaluation'].includes(form.assessmentType);
export const needsSubStage = (form) => needsTrainingStage(form) && ['Live Task', 'Nesting', 'Knowledge Delivery'].includes(form.trainingStage);
export const needsCoachingCheck = (form) => needsTrainingStage(form) && ['Live Task', 'Nesting'].includes(form.trainingStage);
export const needsCoachingEval = (form) => form.assessmentType === 'Coaching' || (needsCoachingCheck(form) && form.coachingObserved === 'Yes');

/** Questions the main evaluation step should show for the current form state. */
export function mainQuestions(structure, form) {
  const path = evaluationPath(form);
  const all = structure.sections?.[path] || [];
  return path === 'floorSupport'
    ? all.filter((question) => !['floorSbs', 'floorSbsDocs', 'conductedSbs'].includes(question.id))
    : all;
}

export const showSbsStep = (form) => evaluationPath(form) === 'floorSupport' && form.conductedSbs === 'Yes';

/** Wizard steps in the same order as the Apps Script portal. */
export function buildSteps(form) {
  const steps = [{ id: 'basicInfo', title: 'Basic Information' }];
  if (needsTrainingStage(form)) steps.push({ id: 'trainingStage', title: 'Training Stage' });
  if (needsSubStage(form)) steps.push({ id: 'subStage', title: 'Sub-Stage' });
  if (form.assessmentType !== 'Coaching') steps.push({ id: 'evaluation', title: 'Evaluation' });
  if (showSbsStep(form)) steps.push({ id: 'sbsEval', title: 'Side-by-Side (OJT)' });
  if (needsCoachingCheck(form)) steps.push({ id: 'coachingCheck', title: 'Coaching' });
  if (needsCoachingEval(form)) steps.push({ id: 'coachingEval', title: 'Coaching Eval' });
  steps.push({ id: 'review', title: 'Review' });
  return steps;
}

export function groupQuestions(questions, fallback) {
  const groups = new Map();
  for (const question of questions) {
    const key = question.group || fallback;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(question);
  }
  return [...groups.entries()];
}

export function grade(pct) {
  if (!pct) return '';
  if (pct >= 90) return 'Excellent';
  if (pct >= 76) return 'Meets Expectations';
  if (pct >= 56) return 'Developing';
  if (pct >= 36) return 'Needs Improvement';
  return 'Unsatisfactory';
}

function ratingPct(questions, form) {
  const values = questions.filter((q) => q.type === 'rating' && form[q.id]).map((q) => Number(form[q.id]))
    .filter((value) => value >= 1 && value <= 5);
  if (!values.length) return null;
  const pct = Math.round((values.reduce((a, b) => a + b, 0) / (values.length * 5)) * 100);
  return { pct, count: values.length };
}

export function calculateScore(structure, form) {
  let questions = mainQuestions(structure, form);
  if (showSbsStep(form)) questions = questions.concat(structure.sections?.sideBySideOjt || []);
  const main = ratingPct(questions, form);
  if (!main) return null;
  const coaching = needsCoachingEval(form) && evaluationPath(form) !== 'coaching' ? ratingPct(structure.sections?.coaching || [], form) : null;
  const demo = ['Demo', 'Re-demo'].includes(form.assessmentType);
  return {
    ...main,
    grade: grade(main.pct),
    trainerStatus: demo ? (main.pct >= 76 ? 'Accepted' : main.pct >= 56 ? 'Re-demo' : 'Rejected') : '',
    coaching: coaching && { ...coaching, grade: grade(coaching.pct) },
  };
}

/** Required-field check for the step the user is leaving. Returns an error string or ''. */
export function validateStep(stepId, form, structure) {
  const need = (key, label) => (String(form[key] || '').trim() ? '' : `${label} is required.`);
  if (stepId === 'basicInfo') {
    return need('assessmentType', 'Assessment type') || need('trainerEmail', 'Trainer email') ||
      (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.trainerEmail) ? '' : 'Enter a valid trainer email.') ||
      need('site', 'Site') || need('lob', 'LOB');
  }
  if (stepId === 'trainingStage') return need('trainingStage', 'Training stage');
  if (stepId === 'subStage') {
    if (form.trainingStage === 'Live Task') return need('liveTaskDay', 'Live task day') || need('ltNestingStage', 'Evaluation stage');
    if (form.trainingStage === 'Nesting') return need('nestingWeek', 'Nesting week') || need('ltNestingStage', 'Evaluation stage');
    return need('deliveryType', 'Delivery type');
  }
  if (stepId === 'evaluation' || stepId === 'sbsEval' || stepId === 'coachingEval') {
    const list = stepId === 'evaluation' ? mainQuestions(structure, form)
      : stepId === 'sbsEval' ? structure.sections?.sideBySideOjt || [] : structure.sections?.coaching || [];
    if (stepId === 'evaluation' && evaluationPath(form) === 'floorSupport' && !['Yes', 'No'].includes(form.conductedSbs)) {
      return 'Select Yes or No for the Side-by-Side question.';
    }
    for (const q of list) {
      const empty = form[q.id] === undefined || form[q.id] === '' || (Array.isArray(form[q.id]) && !form[q.id].length);
      const required = q.type === 'rating' ? q.required !== false : q.required === true;
      if (required && empty) return `${q.label || q.id} is required.`;
    }
  }
  if (stepId === 'coachingCheck') return need('coachingObserved', 'Coaching observation answer');
  return '';
}
