import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeStructure } from './structure.js';
import { visibleHubFields } from './hub-forms.js';

test('built-in hub forms get their Apps Script fields', () => {
  const forms = normalizeStructure({}).forms;
  const demo = forms.find((form) => form.id === 'demoRequest');
  assert.ok(visibleHubFields(demo, {}).some((field) => field.id === 'candidateEmail' && field.required));
});

test('activities sections and fields follow meeting/coaching type', () => {
  const activities = normalizeStructure({}).forms.find((form) => form.id === 'activities');
  const ids = (data) => visibleHubFields(activities, data).map((field) => field.id);
  assert.ok(!ids({}).includes('coachingType'));
  assert.ok(ids({ meetingType: 'Coaching' }).includes('coachingType'));
  assert.ok(!ids({ meetingType: 'Coaching', coachingType: 'CSAT' }).includes('ruleBreached'));
  assert.ok(ids({ meetingType: 'Coaching', coachingType: 'House Rules' }).includes('ruleBreached'));
  assert.ok(ids({ meetingType: 'Action Plan' }).includes('apType'));
  assert.ok(ids({ consequencesApplied: 'Yes' }).includes('attributeName'));
});

test('RCA & Validation and Briefing / Debriefing forms are added to every structure', async () => {
  const forms = normalizeStructure({ forms: [{ id: 'material', label: 'Material' }] }).forms;
  const rca = forms.find((form) => form.id === 'contactValidation');
  const brief = forms.find((form) => form.id === 'briefingDebrief');
  assert.equal(rca.collection, 'cf_contactValidation');
  assert.equal(brief.collection, 'cf_briefingDebrief');
  assert.ok(brief.roles.includes('trainer') && !rca.roles);
  const ids = (data) => visibleHubFields(rca, data).map((field) => field.id);
  assert.ok(ids({ kpi: 'AHT' }).includes('aht_opportunity') && !ids({ kpi: 'AHT' }).includes('sat_rca'));
  assert.ok(ids({ kpi: 'SAT', sat_rca: 'Skill' }).includes('sat_skillArea'));
  assert.ok(ids({ kpi: 'Quality', q_rcaLevel: 'Behavior', q_behavior: 'Discipline' }).includes('q_behaviorDetail'));
  assert.ok(ids({ lob: 'Rider Support' }).includes('contactDriverRS'));
  assert.ok(visibleHubFields(brief, {}).some((field) => field.id === 'attachment' && field.upload));
});

test('saved definitions of the validation forms are not overwritten', () => {
  const saved = { id: 'briefingDebrief', label: 'My briefing', collection: 'cf_briefingDebrief', sections: { session: [] } };
  const forms = normalizeStructure({ forms: [saved] }).forms;
  assert.equal(forms.find((form) => form.id === 'briefingDebrief').label, 'My briefing');
});
