import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, usersFromCsv } from './csv.js';

test('parses quoted cells and detects the delimiter', () => {
  assert.deepEqual(parseCsv('a,b\n"x,1","y ""q"""\n'), [['a', 'b'], ['x,1', 'y "q"']]);
  const { kind, records } = usersFromCsv('Name;Email;Role;Site;Manager Email\nAna;ANA@x.com;trainer;Octopus;lead@x.com\n');
  assert.equal(kind, 'users');
  assert.equal(records[0].email, 'ana@x.com');
  assert.equal(records[0].managerEmail, 'lead@x.com');
  assert.equal(records[0].managerProvided, true);
});

test('routes email + assessor title files to the title sync and rejects roster files', () => {
  assert.equal(usersFromCsv('Email,Assessor Title\na@x.com,Site Training Manager').kind, 'titles');
  assert.throws(() => usersFromCsv('Trainer Email,Trainer Name\na@x.com,A'), /roster/i);
  assert.throws(() => usersFromCsv('Name,Email\nA,a@x.com'), /Name", "Email", and "Role/);
});
