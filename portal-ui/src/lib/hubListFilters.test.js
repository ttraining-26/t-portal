import test from 'node:test';
import assert from 'node:assert/strict';
import { hubListQuery } from './hubListFilters.js';

test('hub list query carries demo filters and an inclusive local date range', () => {
  const params = new URLSearchParams(hubListQuery({
    page: 2,
    search: 'candidate@example.com',
    filters: { site: 'Octopus', demoLob: 'Live Chat', status: 'Pending', from: '2026-12-01', to: '2026-12-10' },
  }));
  assert.equal(params.get('page'), '2');
  assert.equal(params.get('search'), 'candidate@example.com');
  assert.equal(params.get('site'), 'Octopus');
  assert.equal(params.get('demoLob'), 'Live Chat');
  assert.equal(params.get('status'), 'Pending');
  assert.equal(new Date(params.get('to')).getTime() - new Date(params.get('from')).getTime(), 10 * 24 * 60 * 60 * 1000);
});

test('hub list query rejects malformed date filters', () => {
  assert.throws(() => hubListQuery({ filters: { from: 'not-a-date' } }), /YYYY-MM-DD/);
});
