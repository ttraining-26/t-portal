import assert from 'node:assert/strict';
import test from 'node:test';
import { applyDemoRequestListFilters } from './hub-list-filters.js';

const form = {
  sections: { details: [
    { id: 'site', options: ['Octopus', 'Mind Bridge'] },
    { id: 'demoLob', options: ['Live Chat', 'Rider Support'] },
  ] },
};

test('demo request filters preserve scope and apply valid filters and date bounds', () => {
  const result = applyDemoRequestListFilters(
    { collection: 'eq.demoRequests', created_by: 'eq.manager@example.com' },
    { site: 'Octopus', demoLob: 'Live Chat', status: 'Pending', from: '2026-12-01T00:00:00.000Z', to: '2026-12-11T00:00:00.000Z' },
    { role: 'supervisor', allowedSites: ['Octopus'] },
    form,
  );
  assert.equal(result.error, '');
  assert.equal(result.filters.collection, 'eq.demoRequests');
  assert.equal(result.filters.created_by, 'eq.manager@example.com');
  assert.equal(result.filters.site, 'eq.Octopus');
  assert.equal(result.filters['data->>demoLob'], 'eq.Live Chat');
  assert.equal(result.filters.status, 'eq.Pending');
  assert.equal(result.filters.and, '(created_at.gte.2026-12-01T00:00:00.000Z,created_at.lt.2026-12-11T00:00:00.000Z)');
});

test('demo request filters reject unknown and out-of-scope options', () => {
  assert.match(applyDemoRequestListFilters({}, { site: 'Not a site' }, { role: 'admin' }, form).error, /Invalid site/);
  assert.match(applyDemoRequestListFilters({}, { site: 'Mind Bridge' }, { role: 'supervisor', allowedSites: ['Octopus'] }, form).error, /not authorized/);
  assert.match(applyDemoRequestListFilters({}, { demoLob: 'Rider Support' }, { role: 'trainer', allowedLOBs: ['Live Chat'] }, form).error, /not authorized/);
});

test('demo request filters reject invalid or reversed date ranges', () => {
  assert.match(applyDemoRequestListFilters({}, { from: 'yesterday' }, { role: 'admin' }, form).error, /Invalid demo request/);
  assert.match(applyDemoRequestListFilters({}, { from: '2026-12-12T00:00:00Z', to: '2026-12-11T00:00:00Z' }, { role: 'admin' }, form).error, /date range/);
});
