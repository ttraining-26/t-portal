// Built-in hub form schemas (ported from Apps Script seedBuiltinSchemas) + conditional-visibility helpers.
import { DEFAULT_STRUCTURE } from './default-structure.js';

const QUALITY = ['Operations Sample', 'Extra Sample', 'Raise Flag', 'Internal Audit', 'Side By Side'];
const KPI = ['Adherence', 'Absenteeism', 'Monthly Quiz'];
const MEETING_TYPES = ['Coaching', 'One to One', 'Monthly Connect', 'Side By Side', 'Extra Sample', 'Action Plan'];
const COACHING_TYPES = [...QUALITY.slice(0, 4), 'Side By Side', 'Adherence', 'Absenteeism', 'Monthly Quiz', 'House Rules', 'Productivity', 'CSAT']
  .filter((value, index, list) => list.indexOf(value) === index);
const TXN = ['Pass with error', 'Fail', 'Pass'];
const ROOT = ['Skill', 'Knowledge', 'Behavior', 'Pass Transaction'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const all = QUALITY.concat(KPI, ['Productivity', 'CSAT']);
const q = QUALITY;
const when = (field, list) => ({ field, in: list });
const t = (id, label, extra = {}) => ({ id, label, type: 'text', required: false, ...extra });
const ta = (id, label, extra = {}) => ({ id, label, type: 'textarea', required: false, ...extra });
const sel = (id, label, options, extra = {}) => ({ id, label, type: 'select', required: false, options, ...extra });

export function builtinHubSchemas(structure = DEFAULT_STRUCTURE) {
  const sites = structure.sites || DEFAULT_STRUCTURE.sites;
  const lobs = structure.lobs || DEFAULT_STRUCTURE.lobs;
  return {
    demoRequest: {
      sectionOrder: ['details'],
      sections: {
        details: [
          sel('site', 'Site', sites, { required: true }),
          t('candidateEmail', 'Candidate Email', { required: true, sub: 'candidate@example.com' }),
          sel('currentLob', 'Candidate Current LOB', lobs, { required: true }),
          { id: 'tenure', label: 'Tenure in Current LOB (months)', type: 'number', required: false },
          { id: 'requestedDate', label: 'Requested Demo Date', type: 'date', required: true },
          sel('demoLob', 'Demo LOB', lobs, { required: true }),
          { id: 'batchStart', label: 'Upcoming Batch Start Date', type: 'date', required: false },
        ],
      },
    },
    material: {
      sectionOrder: ['submission'],
      sections: {
        submission: [
          sel('site', 'Site', sites),
          sel('materialType', 'Material Type', ['Presentation (PPT)', 'Script', 'Sheet', 'Training Plan', 'Document', 'Other'], { required: true }),
          t('title', 'Title', { required: true, sub: 'e.g. Onboarding Deck v2' }),
          sel('lob', 'Related LOB (optional)', lobs),
          ta('description', 'Description / Notes', { sub: 'What is this material for?' }),
          { id: 'file', label: 'File', type: 'url', upload: true, required: true, sub: 'Upload a file (max 25 MB) or paste a Google Drive share link.' },
          { id: 'fileName', label: 'File name', type: 'text', required: false, hidden: true },
        ],
      },
    },
    activities: {
      sectionOrder: ['core', 'coaching', 'oneToOne', 'monthlyConnect', 'sideBySide', 'actionPlan', 'consequences'],
      sectionRules: {
        coaching: when('meetingType', ['Coaching']),
        oneToOne: when('meetingType', ['One to One']),
        monthlyConnect: when('meetingType', ['Monthly Connect']),
        sideBySide: when('meetingType', ['Side By Side', 'Extra Sample']),
        actionPlan: when('meetingType', ['Action Plan']),
      },
      sections: {
        core: [
          t('trainerEmail', 'Trainer Email', { required: true, sub: 'trainer@example.com' }),
          sel('site', 'Site', sites, { required: true }),
          sel('lob', 'LOB', lobs, { required: true }),
          t('agentName', 'Agent Name', { required: true }),
          t('agentEmail', 'Agent Email', { required: true, sub: 'agent@example.com' }),
          sel('meetingType', 'Meeting Type', MEETING_TYPES, { required: true }),
          t('ticketNumber', 'Ticket Number', { sub: 'Enter ticket number', showIf: when('meetingType', ['Coaching', 'Side By Side', 'Extra Sample']) }),
        ],
        coaching: [
          sel('coachingType', 'Coaching Type', COACHING_TYPES, { required: true }),
          t('transactionId', 'Transaction ID', { showIf: when('coachingType', q.concat(['Productivity', 'CSAT'])) }),
          sel('transactionResult', 'Transaction Result', TXN, { showIf: when('coachingType', q) }),
          sel('rootCause', 'Root Cause', ROOT, { showIf: when('coachingType', q.concat(KPI)) }),
          ...[1, 2, 3, 4].map((n) => t(`failedAttr${n}`, `Failed Attribute #${n}`, { showIf: when('coachingType', q.concat(['CSAT'])) })),
          t('contactDriver', 'Contact Driver', { showIf: when('coachingType', q.concat(['CSAT'])) }),
          t('currentScore', 'Current Score', { showIf: when('coachingType', KPI.concat(['Productivity'])) }),
          t('ruleBreached', 'Rule Breached', { showIf: when('coachingType', ['House Rules']) }),
          sel('rootCauseHouse', 'Root Cause (House Rules)', ['Knowledge', 'Behavior'], { showIf: when('coachingType', ['House Rules']) }),
          ta('nextActions', 'Next Actions', { showIf: when('coachingType', ['House Rules']) }),
          sel('transactionResultAht', 'Transaction Result (AHT)', ['Meets the Target', "Doesn't meet the target"], { showIf: when('coachingType', ['Productivity']) }),
          sel('rootCauseAht', 'Root Cause (AHT)', ['Skill', 'Knowledge', 'Behavior', 'Meets the target'], { showIf: when('coachingType', ['Productivity']) }),
          sel('transactionResultCsat', 'Transaction Result (1-5)', ['1', '2', '3', '4', '5'], { showIf: when('coachingType', ['CSAT']) }),
          sel('rootCauseCsat', 'Root Cause (CSAT)', ['Skill', 'Knowledge', 'Behavior'], { showIf: when('coachingType', ['CSAT']) }),
          ta('improvementPlan', 'Improvement Plan', { showIf: when('coachingType', all) }),
          ta('smartTarget', 'Smart Target', { showIf: when('coachingType', all) }),
        ],
        oneToOne: [ta('meetingMinutes', 'Meeting Minutes'), ta('movingForward', 'Moving Forward')],
        monthlyConnect: [
          sel('month', 'Month', MONTHS),
          ta('kpisAchievement', 'KPIs Achievement'),
          ta('smartTargetMC', 'Smart Target'),
          sel('kpiNeeds', 'KPI Needs Improvement', ['Quality', 'AHT', 'Absenteeism', 'Adherence', 'NA']),
          ta('rootCauseMC', 'Root Cause'),
          ta('improvementPlanMC', 'Improvement Plan'),
        ],
        sideBySide: [
          t('transactionIdSBS', 'Transaction ID'),
          sel('transactionResultSBS', 'Transaction Result', TXN),
          sel('rootCauseSBS', 'Root Cause', ROOT),
          ...[1, 2, 3, 4].map((n) => t(`failedAttrSBS${n}`, `Failed Attribute #${n}`)),
          t('contactDriverSBS', 'Contact Driver'),
          ta('improvementPlanSBS', 'Improvement Plan'),
          ta('smartTargetSBS', 'Smart Target'),
        ],
        actionPlan: [
          sel('checkpointNum', 'Checkpoint Number', ['Initiation', '1', '2', '3', '4']),
          sel('apType', 'Action Plan Type', ['Quality', 'Productivity', 'Behavior', 'Commitment', 'Adherence', 'ABS', 'Conformance']),
          t('currentScoreAP', 'Current Score'),
          ta('smartTargetAP', 'Smart Target "Next week"'),
          ta('actionsSpecialist', 'Actions "specialist"'),
          ta('actionsTL', 'Actions "TL"'),
          sel('cpResult', 'Checkpoint Result', ['Pass', 'Fail']),
        ],
        consequences: [
          sel('consequencesApplied', 'Consequences Matrix Applied', ['Yes', 'No'], { required: true }),
          t('attributeName', 'Attribute Name', { showIf: when('consequencesApplied', ['Yes']) }),
        ],
      },
    },
  };
}

/** Fill schema onto built-in forms that have no fields (keeps admin edits when fields exist). */
export function withBuiltinHubSchemas(structure) {
  const defaults = builtinHubSchemas(structure);
  const forms = (structure.forms || []).map((form) => {
    const base = defaults[form.id];
    const has = (Array.isArray(form.fields) && form.fields.length) || (form.sections && Object.keys(form.sections).length);
    return base && !has ? { ...form, ...base } : form;
  });
  return { ...structure, forms };
}

const matches = (rule, data) => !rule || (Array.isArray(rule.in) ? rule.in.includes(String(data?.[rule.field] ?? '')) : true);

/** Fields visible for the current values (section rules + per-field showIf). */
export function visibleHubFields(form, data = {}) {
  if (!form) return [];
  if (Array.isArray(form.fields)) return form.fields.filter((field) => matches(field.showIf, data));
  const sections = form.sections && typeof form.sections === 'object' ? form.sections : {};
  const order = Array.isArray(form.sectionOrder) ? form.sectionOrder : Object.keys(sections);
  const out = [];
  for (const key of order) {
    if (!Array.isArray(sections[key]) || !matches(form.sectionRules?.[key], data)) continue;
    for (const field of sections[key]) if (matches(field.showIf, data)) out.push({ ...field, section: key });
  }
  return out;
}
