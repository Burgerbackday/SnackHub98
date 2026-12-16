import assert from 'node:assert/strict';
import { displayCell, evaluateCell } from '../src/lib/spreadsheet-formulas';

const cells = {
  A1: '10',
  A2: '20',
  B1: '=A1+A2*2',
  B2: '=SUM(A1:A2)',
  B3: '=AVERAGE(A1:A2)',
  B4: '=MIN(A1:A2)+MAX(A1:A2)',
  B5: '=COUNT(A1:A2)',
  C1: '=C2',
  C2: '=C1',
  D1: '=1/0',
};

assert.equal(evaluateCell('B1', cells), 50);
assert.equal(evaluateCell('B2', cells), 30);
assert.equal(evaluateCell('B3', cells), 15);
assert.equal(evaluateCell('B4', cells), 30);
assert.equal(evaluateCell('B5', cells), 2);
assert.equal(displayCell('C1', cells), '#CIRC!');
assert.equal(displayCell('D1', cells), '#DIV/0!');
assert.equal(displayCell('A3', cells), '0');

console.log('spreadsheet formula tests passed');
