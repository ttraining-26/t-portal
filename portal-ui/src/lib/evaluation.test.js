import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STRUCTURE as structure } from '../../../supabase/functions/app-api/portal/server/default-structure.js';
import { buildSteps, calculateScore, evaluationPath, mainQuestions, validateStep } from './evaluation.js';

const ids = (form) => buildSteps(form).map((step) => step.id);

test('step list mirrors the Apps Script wizard for each assessment type', () => {
  assert.deepEqual(ids({ assessmentType: 'Demo' }), ['basicInfo', 'evaluation', 'review']);
  assert.deepEqual(ids({ assessmentType: 'Coaching' }), ['basicInfo', 'coachingEval', 'review']);
  assert.deepEqual(ids({ assessmentType: 'Trainer Evaluation', trainingStage: 'Summative' }), ['basicInfo', 'trainingStage', 'evaluation', 'review']);
  assert.deepEqual(
    ids({ assessmentType: 'Trainer Evaluation', trainingStage: 'Live Task', ltNestingStage: 'Login Hours', conductedSbs: 'Yes', coachingObserved: 'Yes' }),
    ['basicInfo', 'trainingStage', 'subStage', 'evaluation', 'sbsEval', 'coachingCheck', 'coachingEval', 'review'],
  );
});

test('routing matches the server evaluation path', () => {
  assert.equal(evaluationPath({ assessmentType: 'Trainer Evaluation', trainingStage: 'Nesting', ltNestingStage: 'Briefing' }), 'briefing');
  assert.equal(evaluationPath({ assessmentType: 'Trainer Evaluation', trainingStage: 'Knowledge Delivery', deliveryType: 'Gamification' }), 'gamification');
  assert.equal(evaluationPath({ assessmentType: 'Side-by-Side (OJT)' }), 'sideBySideOjt');
});

test('floor support hides the embedded SBS routing questions', () => {
  const form = { assessmentType: 'Trainer Evaluation', trainingStage: 'Live Task', ltNestingStage: 'Login Hours' };
  assert.ok(mainQuestions(structure, form).every((q) => !['floorSbs', 'floorSbsDocs', 'conductedSbs'].includes(q.id)));
  assert.match(validateStep('evaluation', form, structure), /Side-by-Side/);
});

test('score and demo outcome come from rating answers', () => {
  const questions = structure.sections.demo.filter((q) => q.type === 'rating');
  const form = { assessmentType: 'Demo', ...Object.fromEntries(questions.map((q) => [q.id, '4'])) };
  const score = calculateScore(structure, form);
  assert.equal(score.pct, 80);
  assert.equal(score.trainerStatus, 'Accepted');
});

test('basic info requires a valid trainer email, site and LOB', () => {
  assert.match(validateStep('basicInfo', { assessmentType: 'Demo', trainerEmail: 'nope', site: 'x', lob: 'y' }, structure), /valid trainer email/);
  assert.equal(validateStep('basicInfo', { assessmentType: 'Demo', trainerEmail: 'a@b.co', site: 'x', lob: 'y' }, structure), '');
});
