import assert from 'node:assert/strict';
import test from 'node:test';
import { csvCell, rowsToCsv } from './csvExport.js';

test('csvCell quotes, doubles quotes and keeps plain values', () => {
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('line\nbreak'), '"line\nbreak"');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(87.5), '87.5');
});

test('csvCell neutralises spreadsheet formulas but keeps negative numbers', () => {
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('+1+1'), "'+1+1");
  assert.equal(csvCell('@cmd'), "'@cmd");
  assert.equal(csvCell('-2+3'), "'-2+3");
  assert.equal(csvCell(-5), '-5');
});

test('rowsToCsv emits BOM, header and CRLF rows', () => {
  const csv = rowsToCsv([{ trainerName: 'A, B', scorePct: 90 }], [['trainerName', 'Trainer'], ['scorePct', 'Score']]);
  assert.equal(csv, '\uFEFFTrainer,Score\r\n"A, B",90\r\n');
});
