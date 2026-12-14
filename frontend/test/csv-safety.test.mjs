import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeCSVCell } from '../src/utils/formatters.js';

test('CSV export protects spreadsheet formulas while preserving numeric values and escaping', () => {
  for (const input of ['=1+1','+1','-1','@SUM(A1)','  =1','\t=cmd']) assert.equal(escapeCSVCell(input), "'"+input);
  assert.equal(escapeCSVCell(-5),'-5');
  assert.equal(escapeCSVCell('Normal'),'Normal');
  assert.equal(escapeCSVCell('one,two'),'"one,two"');
  assert.equal(escapeCSVCell('quote "x"'),'"quote ""x"""');
  assert.equal(escapeCSVCell('a\rb'),'"a\rb"');
});
