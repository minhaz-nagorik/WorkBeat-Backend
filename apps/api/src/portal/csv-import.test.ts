import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLines, departmentList, employeeCells, importLines } from './csv-import';
import { uniqueDepts } from './employees.controller';

const read = ([p = '']: string[]) => ({ row: { p }, key: p.toLowerCase(), reasons: p ? [] : ['pattern_required'] });

test('import lines drop the header and blank lines, and trim cells', () => {
  assert.deepEqual(importLines('Website\r\n a.com \r\n\r\nb.com\n', 'website'), [['a.com'], ['b.com']]);
  assert.throws(() => importLines('website\n', 'website'), /no lines/);
  assert.throws(() => importLines({}, 'website'), /text\/csv/);
});

test('a line is repeated, already listed, or wrong; lines are 1-based', () => {
  const { rows, invalid } = checkLines([['A.com'], ['a.com'], ['b.com'], [''], ['c.com']], read, new Set(['b.com']));
  assert.equal(rows.length, 5);
  assert.deepEqual(invalid, [
    { line: 1, reasons: ['repeated'] }, { line: 2, reasons: ['repeated'] },
    { line: 3, reasons: ['exists'] }, { line: 4, reasons: ['pattern_required'] },
  ]);
});

test('a department cell lists several departments, quoted or spilling into later cells', () => {
  assert.deepEqual(departmentList(['website', 'a.com', 'productive', 'Sales, Marketing'], 3), ['Sales', 'Marketing']);
  assert.deepEqual(departmentList(['website', 'a.com', 'productive', 'Sales', ' Marketing '], 3), ['Sales', 'Marketing']);
  assert.deepEqual(departmentList(['a.com', '', 'Sales,, sales ,Support,'], 2), ['Sales', 'Support']);
  assert.deepEqual(departmentList(['a.com', 'reason'], 2), []);
});

test('a line with several departments gives a row and key each, and clashes on any of them', () => {
  const multi = ([p = '', ...ds]: string[]) => ({ row: ds.map((d) => ({ p, d })), key: ds.map((d) => `${d}|${p}`), reasons: [] });
  const { rows, invalid } = checkLines([['a.com', 'sales', 'support'], ['a.com', 'hr'], ['b.com', 'hr', 'sales']], multi, new Set(['sales|b.com']));
  assert.equal(rows.length, 5);
  assert.deepEqual(invalid, [{ line: 3, reasons: ['exists'] }]);
  const again = checkLines([['a.com', 'sales', 'support'], ['a.com', 'support']], multi, new Set());
  assert.deepEqual(again.invalid, [{ line: 1, reasons: ['repeated'] }, { line: 2, reasons: ['repeated'] }]);
});

test('employee CSV: departments by comma, quoted or not; a last cell with @ is the manager (several-departments)', () => {
  assert.deepEqual(employeeCells(['Sara', 'sara@x.com', 'Sales, Design', 'boss@x.com']),
    { name: 'Sara', mail: 'sara@x.com', departments: ['Sales', 'Design'], mgr: 'boss@x.com' });
  assert.deepEqual(employeeCells(['Sara', 'sara@x.com', 'Sales', ' Design ', 'boss@x.com']).departments, ['Sales', 'Design']);
  assert.deepEqual(employeeCells(['Sara', 'sara@x.com', 'Sales', 'Design']), { name: 'Sara', mail: 'sara@x.com', departments: ['Sales', 'Design'], mgr: '' });
  assert.deepEqual(employeeCells(['Sara', 'sara@x.com', '', 'boss@x.com']), { name: 'Sara', mail: 'sara@x.com', departments: [], mgr: 'boss@x.com' });
  assert.deepEqual(employeeCells(['Sara', 'sara@x.com', 'Sales', '']).departments, ['Sales']);
  assert.deepEqual(employeeCells(['Sara', 'sara@x.com']), { name: 'Sara', mail: 'sara@x.com', departments: [], mgr: '' });
});

test('employee departments: trimmed, blanks dropped, a repeat in any case kept once', () => {
  assert.deepEqual(uniqueDepts(['Sales', '', 'sales', 'Design']), ['Sales', 'Design']);
});
