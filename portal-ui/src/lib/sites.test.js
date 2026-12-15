import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllSites, siteOptionsFor } from './sites.js';
import { hasContent, draftKey } from './draft.js';

const structure = { sites: ['Octopus', 'Transcom', 'Sutherland'], hiddenSites: ['Sutherland'] };

test('admins and site "All" may use every visible site', () => {
  assert.equal(isAllSites({ role: 'admin', site: 'Octopus' }), true);
  assert.equal(isAllSites({ role: 'supervisor', site: ' ALL ' }), true);
  assert.deepEqual(siteOptionsFor({ role: 'admin', site: 'Octopus' }, structure), ['Octopus', 'Transcom']);
  assert.deepEqual(siteOptionsFor({ role: 'supervisor', site: 'all' }, structure), ['Octopus', 'Transcom']);
});

test('site-scoped users only get their own site / allowed sites', () => {
  assert.deepEqual(siteOptionsFor({ role: 'training_lead', site: 'transcom' }, structure), ['Transcom']);
  assert.deepEqual(siteOptionsFor({ role: 'supervisor', site: '', allowedSites: ['Octopus'] }, structure), ['Octopus']);
});

test('draft helpers key per user and form and ignore empty drafts', () => {
  assert.equal(draftKey('hub', 'A@x.com', 'demoRequest'), 'tp_draft:hub:a@x.com:demoRequest');
  assert.equal(hasContent({ site: 'Octopus' }, ['site']), false);
  assert.equal(hasContent({ site: 'Octopus', title: ' x ' }, ['site']), true);
  assert.equal(hasContent({ tags: [] }), false);
});
