export type SpreadsheetCells = Record<string, string>;
export type SpreadsheetValue = string | number;

const CELL = /^[A-Z]+[1-9][0-9]*$/;

export function columnName(index: number) {
  let value = index + 1;
  let result = '';
  while (value > 0) {
    value -= 1;
    result = String.fromCharCode(65 + (value % 26)) + result;
    value = Math.floor(value / 26);
  }
  return result;
}

export function cellAddress(row: number, column: number) {
  return `${columnName(column)}${row + 1}`;
}

function parseAddress(address: string) {
  const match = /^([A-Z]+)([1-9][0-9]*)$/.exec(address.toUpperCase());
  if (!match) throw new Error('#REF!');
  let column = 0;
  for (const char of match[1]) column = column * 26 + char.charCodeAt(0) - 64;
  return { row: Number(match[2]) - 1, column: column - 1 };
}

function rangeAddresses(start: string, end: string) {
  const first = parseAddress(start);
  const last = parseAddress(end);
  const addresses: string[] = [];
  for (let row = Math.min(first.row, last.row); row <= Math.max(first.row, last.row); row += 1) {
    for (let column = Math.min(first.column, last.column); column <= Math.max(first.column, last.column); column += 1) addresses.push(cellAddress(row, column));
  }
  return addresses;
}

type Token = { kind: 'number' | 'cell' | 'name' | 'operator' | 'punctuation' | 'eof'; value: string };

function tokenize(formula: string) {
  const tokens: Token[] = [];
  let index = 0;
  while (index < formula.length) {
    const rest = formula.slice(index);
    const whitespace = /^\s+/.exec(rest);
    if (whitespace) { index += whitespace[0].length; continue; }
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(rest);
    if (number) { tokens.push({ kind: 'number', value: number[0] }); index += number[0].length; continue; }
    const word = /^[A-Za-z]+[0-9]*/.exec(rest);
    if (word) {
      const value = word[0].toUpperCase();
      tokens.push({ kind: CELL.test(value) ? 'cell' : 'name', value });
      index += word[0].length;
      continue;
    }
    const char = formula[index];
    if ('+-*/^'.includes(char)) tokens.push({ kind: 'operator', value: char });
    else if ('(),:'.includes(char)) tokens.push({ kind: 'punctuation', value: char });
    else throw new Error('#VALUE!');
    index += 1;
  }
  tokens.push({ kind: 'eof', value: '' });
  return tokens;
}

export function evaluateCell(address: string, cells: SpreadsheetCells, trail = new Set<string>()): SpreadsheetValue {
  const normalized = address.toUpperCase();
  if (trail.has(normalized)) throw new Error('#CIRC!');
  const raw = cells[normalized] ?? '';
  if (!raw.startsWith('=')) {
    const trimmed = raw.trim();
    if (!trimmed) return 0;
    const numeric = Number(trimmed);
    return Number.isFinite(numeric) ? numeric : raw;
  }
  const nextTrail = new Set(trail);
  nextTrail.add(normalized);
  return evaluateFormula(raw.slice(1), cells, nextTrail);
}

export function evaluateFormula(formula: string, cells: SpreadsheetCells, trail = new Set<string>()): number {
  const tokens = tokenize(formula);
  let cursor = 0;
  const peek = () => tokens[cursor];
  const take = () => tokens[cursor++];
  const expect = (value: string) => { if (peek().value !== value) throw new Error('#VALUE!'); take(); };
  const numericCell = (address: string) => {
    const result = evaluateCell(address, cells, trail);
    if (typeof result !== 'number' || !Number.isFinite(result)) throw new Error('#VALUE!');
    return result;
  };
  const primary = (): number => {
    const token = take();
    if (token.kind === 'number') return Number(token.value);
    if (token.kind === 'cell') return numericCell(token.value);
    if (token.value === '(') { const value = expression(); expect(')'); return value; }
    if (token.kind === 'name') {
      const name = token.value;
      expect('(');
      const values: number[] = [];
      if (peek().value !== ')') {
        while (true) {
          if (peek().kind === 'cell' && tokens[cursor + 1]?.value === ':') {
            const start = take().value; take();
            const end = take();
            if (end.kind !== 'cell') throw new Error('#REF!');
            values.push(...rangeAddresses(start, end.value).map(numericCell));
          } else values.push(expression());
          if (peek().value !== ',') break;
          take();
        }
      }
      expect(')');
      if (name === 'SUM') return values.reduce((sum, value) => sum + value, 0);
      if (name === 'AVERAGE') return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
      if (name === 'MIN') return values.length ? Math.min(...values) : 0;
      if (name === 'MAX') return values.length ? Math.max(...values) : 0;
      if (name === 'COUNT') return values.length;
      throw new Error('#NAME?');
    }
    throw new Error('#VALUE!');
  };
  const unary = (): number => {
    if (peek().value === '+') { take(); return unary(); }
    if (peek().value === '-') { take(); return -unary(); }
    return primary();
  };
  const power = (): number => { let value = unary(); while (peek().value === '^') { take(); value **= unary(); } return value; };
  const product = (): number => {
    let value = power();
    while (peek().value === '*' || peek().value === '/') {
      const operator = take().value;
      const right = power();
      if (operator === '/' && right === 0) throw new Error('#DIV/0!');
      value = operator === '*' ? value * right : value / right;
    }
    return value;
  };
  const expression = (): number => {
    let value = product();
    while (peek().value === '+' || peek().value === '-') {
      const operator = take().value;
      const right = product();
      value = operator === '+' ? value + right : value - right;
    }
    return value;
  };
  const result = expression();
  if (peek().kind !== 'eof') throw new Error('#VALUE!');
  if (!Number.isFinite(result)) throw new Error('#NUM!');
  return result;
}

export function displayCell(address: string, cells: SpreadsheetCells) {
  try {
    const value = evaluateCell(address, cells);
    if (typeof value === 'number') return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(8)));
    return value;
  } catch (reason) {
    return reason instanceof Error ? reason.message : '#ERROR!';
  }
}
