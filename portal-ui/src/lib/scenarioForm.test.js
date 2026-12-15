import test from 'node:test';
import assert from 'node:assert/strict';
import { geminiPrompt, validateScenario } from './scenarioForm.js';

const turns = [1, 2, 3, 4].map((n) => ({ incoming: ` in ${n} `, target: ` out ${n} ` }));
const good = { dept: 'Customer Care', channel: 'rider', lang: 'EN', driver: ' Late order ', partner: '', greeting: ' Hello ', turns };

test('accepts a complete scenario and trims every text field', () => {
  const clean = validateScenario(good);
  assert.equal(clean.driver, 'Late order');
  assert.equal(clean.greeting, 'Hello');
  assert.deepEqual(clean.turns[0], { incoming: 'in 1', target: 'out 1' });
});

test('rejects bad department, channel, language, turn count and empty turns', () => {
  assert.throws(() => validateScenario({ ...good, dept: 'Finance' }), /department/);
  assert.throws(() => validateScenario({ ...good, channel: 'fax' }), /channel/);
  assert.throws(() => validateScenario({ ...good, lang: 'FR' }), /AR or EN/);
  assert.throws(() => validateScenario({ ...good, turns: turns.slice(0, 3) }), /four turns/);
  assert.throws(() => validateScenario({ ...good, driver: ' ' }), /four turns/);
  assert.throws(() => validateScenario({ ...good, turns: [...turns.slice(0, 3), { incoming: 'x', target: ' ' }] }), /target reply/);
});

test('the AI prompt asks for Egyptian Arabic only for AR', () => {
  assert.match(geminiPrompt({ dept: 'Universal', channel: 'rider', lang: 'AR', driver: 'x' }), /Egyptian Arabic/);
  assert.match(geminiPrompt({ dept: 'Universal', channel: 'rider', lang: 'EN', driver: '' }), /in English, about Order support inquiry/);
});
