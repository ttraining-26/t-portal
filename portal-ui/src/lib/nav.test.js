import assert from 'node:assert/strict';
import test from 'node:test';
import { visibleRoutes } from '../nav.js';

const structure = { forms: [] };
const routesFor = (role, access) => visibleRoutes({ role }, structure, access).map((route) => route.id);

test('typing practice follows role visibility and the global module switch', () => {
  assert.ok(routesFor('trainer', { visibility: { typing: true } }).includes('typing'));
  assert.ok(!routesFor('trainer', { visibility: { typing: false } }).includes('typing'));
  assert.ok(!routesFor('admin', { hiddenModules: ['typing'] }).includes('typing'));
});
