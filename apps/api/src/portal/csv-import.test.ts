import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLines, importLines } from './csv-import';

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
