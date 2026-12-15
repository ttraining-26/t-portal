import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STRUCTURE } from './default-structure.js';
import { normalizeStructure } from './structure.js';

test('missing portal configuration restores the full built-in form schema', () => {
  const structure = normalizeStructure(null);

  assert.equal(structure.sections.floorSupport.length, DEFAULT_STRUCTURE.sections.floorSupport.length);
  assert.ok(structure.sections.sideBySideOjt.some((question) => question.id === 'sbojtPlayvoxDocumentation'));
  assert.equal(structure.forms.length, DEFAULT_STRUCTURE.forms.length + 2); // + RCA & Validation, Briefing / Debriefing
  assert.ok(structure.sites.length > 0);
});

test('partial portal configuration preserves custom sections and fills missing defaults', () => {
  const customSections = { custom: [{ id: 'prompt', label: 'Custom prompt', type: 'text' }] };
  const structure = normalizeStructure({ sections: customSections, hiddenModules: ['reports'] });

  assert.deepEqual(structure.sections, customSections);
  assert.deepEqual(structure.hiddenModules, ['reports']);
  assert.equal(structure.forms.length, DEFAULT_STRUCTURE.forms.length + 2); // + RCA & Validation, Briefing / Debriefing
  assert.deepEqual(structure.sites, DEFAULT_STRUCTURE.sites);
});
