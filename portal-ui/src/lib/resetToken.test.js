import assert from 'node:assert/strict';
import test from 'node:test';
import { takeResetToken } from './resetToken.js';

test('reads reset tokens safely and removes them from the URL immediately', () => {
  let replaced = '';
  const token = takeResetToken(
    { href: 'https://example.test/portal/?resetToken=abc.def_123&tab=users#top' },
    { replaceState: (_state, _title, url) => { replaced = url; } },
  );
  assert.equal(token, 'abc.def_123');
  assert.equal(replaced, '/portal/?tab=users#top');
});

test('rejects unsafe reset-token characters and strips the query value', () => {
  let replaced = '';
  const token = takeResetToken(
    { href: 'https://example.test/portal/?token=%3Cscript%3E' },
    { replaceState: (_state, _title, url) => { replaced = url; } },
  );
  assert.equal(token, '');
  assert.equal(replaced, '/portal/');
});
