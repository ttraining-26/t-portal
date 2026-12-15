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
