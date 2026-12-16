export type CInputRequest = { format: string; variables: string[] };
export type MiniCDiagnosticKind = 'syntax' | 'unsupported' | 'runtime';
export type CRunResult = { output: string; exitCode: number; diagnostics: string[]; diagnosticKind?: MiniCDiagnosticKind; inputRequest?: CInputRequest };

export function classifyMiniCDiagnostic(message: string): MiniCDiagnosticKind {
  if (/unsupported|does not support|user-defined function|array|struct|pointer|malloc|file i\/o/i.test(message)) return 'unsupported';
  if (/expected|unexpected|unterminated|requires 'int main|before '\}'|end of statement/i.test(message)) return 'syntax';
  return 'runtime';
}

type Value = number | string;
type Token = { kind: 'number' | 'string' | 'char' | 'name' | 'operator' | 'eof'; value: string };

function expressionTokens(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (/\s/.test(char)) { index += 1; continue; }
    if (/\d/.test(char) || (char === '.' && /\d/.test(source[index + 1] ?? ''))) {
      const match = source.slice(index).match(/^\d+(?:\.\d+)?|^\.\d+/)![0];
      tokens.push({ kind: 'number', value: match }); index += match.length; continue;
    }
    if (/[A-Za-z_]/.test(char)) {
      const match = source.slice(index).match(/^[A-Za-z_]\w*/)![0];
      tokens.push({ kind: 'name', value: match }); index += match.length; continue;
    }
    if (char === '"' || char === "'") {
      const quote = char; let value = ''; index += 1;
      while (index < source.length && source[index] !== quote) {
        if (source[index] === '\\') {
          const escaped = source[++index]; value += escaped === 'n' ? '\n' : escaped === 't' ? '\t' : escaped === 'r' ? '\r' : escaped ?? '';
        } else value += source[index];
        index += 1;
      }
      if (source[index] !== quote) throw new Error('Unterminated string literal.');
      index += 1; tokens.push({ kind: quote === '"' ? 'string' : 'char', value }); continue;
    }
    const pair = source.slice(index, index + 2);
    if (['==', '!=', '<=', '>=', '&&', '||'].includes(pair)) { tokens.push({ kind: 'operator', value: pair }); index += 2; continue; }
    if ('+-*/%()!<>,&|^'.includes(char)) { tokens.push({ kind: 'operator', value: char }); index += 1; continue; }
    throw new Error(`Unexpected character '${char}' in expression.`);
  }
  tokens.push({ kind: 'eof', value: '' });
  return tokens;
}

class ExpressionParser {
  private index = 0;
  private tokens: Token[];
  private variables: Map<string, Value>;
  constructor(tokens: Token[], variables: Map<string, Value>) { this.tokens = tokens; this.variables = variables; }
  parse(): Value { const value = this.binary(0); if (this.peek().kind !== 'eof') throw new Error(`Unexpected token '${this.peek().value}'.`); return value; }
  private peek() { return this.tokens[this.index]; }
  private take() { return this.tokens[this.index++]; }
  private binary(minimum: number): Value {
    let left = this.unary();
    const priority: Record<string, number> = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '+': 8, '-': 8, '*': 9, '/': 9, '%': 9 };
    while (this.peek().kind === 'operator' && (priority[this.peek().value] ?? -1) >= minimum) {
      const operator = this.take().value; const level = priority[operator]; const right = this.binary(level + 1); left = calculate(left, operator, right);
    }
    return left;
  }
  private unary(): Value {
    if (this.peek().kind === 'operator' && ['-', '+', '!'].includes(this.peek().value)) {
      const operator = this.take().value; const value = Number(this.unary()); return operator === '-' ? -value : operator === '!' ? Number(!value) : value;
    }
    const token = this.take();
    if (token.kind === 'number') return Number(token.value);
    if (token.kind === 'string') return token.value;
    if (token.kind === 'char') return token.value.charCodeAt(0) || 0;
    if (token.kind === 'name') {
      if (this.peek().value === '(') {
        this.take(); const args: Value[] = [];
        if (this.peek().value !== ')') {
          while (true) { args.push(this.binary(0)); if (this.peek().value !== ',') break; this.take(); }
        }
        if (this.take().value !== ')') throw new Error("Expected ')' after function arguments.");
        return callBuiltin(token.value, args);
      }
      if (!this.variables.has(token.value)) throw new Error(`'${token.value}' is undeclared.`); return this.variables.get(token.value)!;
    }
    if (token.value === '(') { const value = this.binary(0); if (this.take().value !== ')') throw new Error("Expected ')'."); return value; }
    throw new Error(`Expected expression, found '${token.value}'.`);
  }
}

function calculate(left: Value, operator: string, right: Value): Value {
  if (operator === '+' && (typeof left === 'string' || typeof right === 'string')) return String(left) + String(right);
  const a = Number(left); const b = Number(right);
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error(`Operator '${operator}' requires numbers.`);
  if (operator === '+') return a + b; if (operator === '-') return a - b; if (operator === '*') return a * b;
  if (operator === '/') { if (b === 0) throw new Error('Division by zero.'); return a / b; }
  if (operator === '%') { if (b === 0) throw new Error('Division by zero.'); return a % b; }
  if (operator === '==') return Number(a === b); if (operator === '!=') return Number(a !== b);
  if (operator === '<') return Number(a < b); if (operator === '>') return Number(a > b); if (operator === '<=') return Number(a <= b); if (operator === '>=') return Number(a >= b);
  if (operator === '&&') return Number(Boolean(a) && Boolean(b)); if (operator === '||') return Number(Boolean(a) || Boolean(b));
  if (operator === '&') return Math.trunc(a) & Math.trunc(b); if (operator === '|') return Math.trunc(a) | Math.trunc(b); if (operator === '^') return Math.trunc(a) ^ Math.trunc(b);
  throw new Error(`Unsupported operator '${operator}'.`);
}

function callBuiltin(name: string, values: Value[]): Value {
  const numbers = values.map(Number);
  if (name === 'abs') return Math.abs(numbers[0]);
  if (name === 'sqrt') return Math.sqrt(numbers[0]);
  if (name === 'pow') return Math.pow(numbers[0], numbers[1]);
  if (name === 'floor') return Math.floor(numbers[0]);
  if (name === 'ceil') return Math.ceil(numbers[0]);
  if (name === 'round') return Math.round(numbers[0]);
  if (name === 'strlen') return String(values[0] ?? '').length;
  if (name === 'toupper') return String.fromCharCode(numbers[0]).toUpperCase().charCodeAt(0);
  if (name === 'tolower') return String.fromCharCode(numbers[0]).toLowerCase().charCodeAt(0);
  throw new Error(`Call to unsupported function '${name}'.`);
}

function splitArguments(source: string) {
  const result: string[] = []; let start = 0; let quote = ''; let depth = 0;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quote) { if (char === '\\') index += 1; else if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") quote = char; else if (char === '(') depth += 1; else if (char === ')') depth -= 1;
    else if (char === ',' && depth === 0) { result.push(source.slice(start, index).trim()); start = index + 1; }
  }
  result.push(source.slice(start).trim()); return result.filter(Boolean);
}

type CStatement =
  | { kind: 'simple'; source: string }
  | { kind: 'block'; statements: CStatement[] }
  | { kind: 'if'; condition: string; then: CStatement; otherwise?: CStatement }
  | { kind: 'while'; condition: string; body: CStatement }
  | { kind: 'for'; initializer: string; condition: string; increment: string; body: CStatement };

class StatementParser {
  private index = 0;
  private source: string;
  constructor(source: string) { this.source = source; }
  parseProgram() { const statements: CStatement[] = []; while (this.skip(), this.index < this.source.length) statements.push(this.statement()); return statements; }
  private skip() { while (/\s/.test(this.source[this.index] ?? '')) this.index += 1; }
  private keyword(word: string) {
    this.skip();
    if (!this.source.startsWith(word, this.index) || /\w/.test(this.source[this.index + word.length] ?? '')) return false;
    this.index += word.length; return true;
  }
  private statement(): CStatement {
    this.skip();
    if (this.source[this.index] === '{') return this.block();
    if (this.keyword('if')) {
      const condition = this.parenthesized(); const then = this.statement(); this.skip();
      return this.keyword('else') ? { kind: 'if', condition, then, otherwise: this.statement() } : { kind: 'if', condition, then };
    }
    if (this.keyword('while')) return { kind: 'while', condition: this.parenthesized(), body: this.statement() };
    if (this.keyword('for')) {
      const parts = splitHeader(this.parenthesized());
      if (parts.length !== 3) throw new Error("A for loop requires 'initializer; condition; increment'.");
      return { kind: 'for', initializer: parts[0], condition: parts[1], increment: parts[2], body: this.statement() };
    }
    return { kind: 'simple', source: this.untilSemicolon() };
  }
  private block(): CStatement {
    this.index += 1; const statements: CStatement[] = [];
    while (true) {
      this.skip();
      if (this.index >= this.source.length) throw new Error("Expected '}' to close block.");
      if (this.source[this.index] === '}') { this.index += 1; break; }
      statements.push(this.statement());
    }
    return { kind: 'block', statements };
  }
  private parenthesized() {
    this.skip(); if (this.source[this.index] !== '(') throw new Error("Expected '('.");
    this.index += 1; const start = this.index; let depth = 1; let quote = '';
    while (this.index < this.source.length) {
      const char = this.source[this.index];
      if (quote) { if (char === '\\') this.index += 1; else if (char === quote) quote = ''; }
      else if (char === '"' || char === "'") quote = char;
      else if (char === '(') depth += 1;
      else if (char === ')' && --depth === 0) { const value = this.source.slice(start, this.index); this.index += 1; return value.trim(); }
      this.index += 1;
    }
    throw new Error("Expected ')' to close expression.");
  }
  private untilSemicolon() {
    const start = this.index; let quote = ''; let depth = 0;
    while (this.index < this.source.length) {
      const char = this.source[this.index];
      if (quote) { if (char === '\\') this.index += 1; else if (char === quote) quote = ''; }
      else if (char === '"' || char === "'") quote = char;
      else if (char === '(') depth += 1;
      else if (char === ')') depth -= 1;
      else if (char === ';' && depth === 0) { const value = this.source.slice(start, this.index).trim(); this.index += 1; return value; }
      else if (char === '}' && depth === 0) throw new Error("Expected ';' before '}'.");
      this.index += 1;
    }
    throw new Error("Expected ';' at end of statement.");
  }
}

function splitHeader(source: string) {
  const parts: string[] = []; let start = 0; let quote = ''; let depth = 0;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quote) { if (char === '\\') index += 1; else if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") quote = char; else if (char === '(') depth += 1; else if (char === ')') depth -= 1;
    else if (char === ';' && depth === 0) { parts.push(source.slice(start, index).trim()); start = index + 1; }
  }
  parts.push(source.slice(start).trim()); return parts;
}

function evaluate(source: string, variables: Map<string, Value>) { return new ExpressionParser(expressionTokens(source), variables).parse(); }

function formatPrintf(format: string, values: Value[]) {
  let index = 0;
  return format.replace(/%%|%(?:\.\d+)?[difcs]/g, (specifier) => {
    if (specifier === '%%') return '%';
    if (index >= values.length) throw new Error('printf has fewer values than format specifiers.');
    const value = values[index++];
    if (specifier.endsWith('s')) return String(value);
    if (specifier.endsWith('c')) return String.fromCharCode(Number(value));
    if (specifier.endsWith('f')) { const precision = specifier.match(/\.(\d+)/)?.[1]; return Number(value).toFixed(precision ? Number(precision) : 6); }
    return String(Math.trunc(Number(value)));
  });
}

type Execution = { variables: Map<string, Value>; output: string[]; steps: number; inputs: string[]; inputIndex: number };
type ReturnSignal = { kind: 'return'; exitCode: number } | { kind: 'break' | 'continue' } | null;
const MAX_STEPS = 1_000_000;

class InputRequired extends Error {
  request: CInputRequest;
  constructor(request: CInputRequest) { super('Program is waiting for input.'); this.request = request; }
}

function parseScanfValue(specifier: string, raw: string): Value {
  if (specifier.endsWith('c')) return (raw[0] ?? '\0').charCodeAt(0);
  if (specifier.endsWith('s')) return raw;
  const value = specifier.endsWith('f') ? Number(raw) : Number.parseInt(raw, 10);
  if (!Number.isFinite(value)) throw new Error(`scanf expected a valid ${specifier.endsWith('f') ? 'number' : 'integer'}, received '${raw}'.`);
  return value;
}

function executeSimple(statement: string, state: Execution): ReturnSignal {
  if (!statement) return null;
  const declaration = statement.match(/^(?:(?:const|signed|unsigned|short|long)\s+)*(?:int|float|double|char)\s+([\s\S]+)$/);
  if (declaration) {
    for (const item of splitArguments(declaration[1])) {
      const part = item.match(/^([A-Za-z_]\w*)(?:\s*=\s*([\s\S]+))?$/);
      if (!part) throw new Error(`Unsupported declaration: ${item}`);
      state.variables.set(part[1], part[2] ? evaluate(part[2], state.variables) : 0);
    }
    return null;
  }
  const increment = statement.match(/^(?:([A-Za-z_]\w*)(\+\+|--)|(\+\+|--)([A-Za-z_]\w*))$/);
  if (increment) {
    const name = increment[1] ?? increment[4]; const operator = increment[2] ?? increment[3];
    if (!state.variables.has(name)) throw new Error(`'${name}' is undeclared.`);
    state.variables.set(name, Number(state.variables.get(name)) + (operator === '++' ? 1 : -1)); return null;
  }
  const assignment = statement.match(/^([A-Za-z_]\w*)\s*(=|\+=|-=|\*=|\/=|%=)\s*([\s\S]+)$/);
  if (assignment) {
    if (!state.variables.has(assignment[1])) throw new Error(`'${assignment[1]}' is undeclared.`);
    const right = evaluate(assignment[3], state.variables); const operator = assignment[2];
    state.variables.set(assignment[1], operator === '=' ? right : calculate(state.variables.get(assignment[1])!, operator[0], right)); return null;
  }
  const print = statement.match(/^printf\s*\(([\s\S]*)\)$/);
  if (print) {
    const args = splitArguments(print[1]); if (!args.length) throw new Error('printf requires a format string.');
    const format = evaluate(args[0], state.variables); state.output.push(formatPrintf(String(format), args.slice(1).map((arg) => evaluate(arg, state.variables)))); return null;
  }
  const puts = statement.match(/^puts\s*\(([\s\S]*)\)$/);
  if (puts) { state.output.push(`${String(evaluate(puts[1], state.variables))}\n`); return null; }
  const scanf = statement.match(/^scanf\s*\(([\s\S]*)\)$/);
  if (scanf) {
    const args = splitArguments(scanf[1]);
    if (args.length < 2) throw new Error('scanf requires a format and at least one destination.');
    const format = String(evaluate(args[0], state.variables));
    const specifiers = [...format.matchAll(/%(?:\d+)?[difcs]/g)].map((match) => match[0]);
    const variables = args.slice(1).map((arg) => {
      const match = arg.match(/^&\s*([A-Za-z_]\w*)$/);
      if (!match) throw new Error(`scanf destination '${arg}' must use &variable.`);
      if (!state.variables.has(match[1])) throw new Error(`'${match[1]}' is undeclared.`);
      return match[1];
    });
    if (specifiers.length !== variables.length) throw new Error('scanf format count does not match its destinations.');
    if (state.inputIndex >= state.inputs.length) throw new InputRequired({ format, variables });
    const fields = state.inputs[state.inputIndex++].trim().match(/"[^"]*"|'[^']*'|\S+/g)?.map((value) => value.replace(/^['"]|['"]$/g, '')) ?? [];
    if (fields.length < variables.length) throw new Error(`scanf expected ${variables.length} value(s), received ${fields.length}.`);
    variables.forEach((name, index) => state.variables.set(name, parseScanfValue(specifiers[index], fields[index])));
    return null;
  }
  if (statement === 'break') return { kind: 'break' };
  if (statement === 'continue') return { kind: 'continue' };
  const returned = statement.match(/^return(?:\s+([\s\S]+))?$/);
  if (returned) return { kind: 'return', exitCode: returned[1] ? Math.trunc(Number(evaluate(returned[1], state.variables))) : 0 };
  throw new Error(`Unsupported statement: ${statement}`);
}

function executeStatement(statement: CStatement, state: Execution): ReturnSignal {
  state.steps += 1;
  if (state.steps > MAX_STEPS) throw new Error(`Execution stopped after ${MAX_STEPS.toLocaleString()} steps. Check for an infinite loop.`);
  if (statement.kind === 'simple') return executeSimple(statement.source, state);
  if (statement.kind === 'block') {
    for (const child of statement.statements) { const signal = executeStatement(child, state); if (signal) return signal; }
    return null;
  }
  if (statement.kind === 'if') return Number(evaluate(statement.condition, state.variables)) ? executeStatement(statement.then, state) : statement.otherwise ? executeStatement(statement.otherwise, state) : null;
  if (statement.kind === 'while') {
    while (Number(evaluate(statement.condition, state.variables))) {
      state.steps += 1; if (state.steps > MAX_STEPS) throw new Error(`Execution stopped after ${MAX_STEPS.toLocaleString()} steps. Check for an infinite loop.`);
      const signal = executeStatement(statement.body, state); if (signal?.kind === 'return') return signal; if (signal?.kind === 'break') break;
    }
    return null;
  }
  if (statement.initializer) executeSimple(statement.initializer, state);
  while (!statement.condition || Number(evaluate(statement.condition, state.variables))) {
    state.steps += 1; if (state.steps > MAX_STEPS) throw new Error(`Execution stopped after ${MAX_STEPS.toLocaleString()} steps. Check for an infinite loop.`);
    const signal = executeStatement(statement.body, state); if (signal?.kind === 'return') return signal; if (signal?.kind === 'break') break;
    if (statement.increment) executeSimple(statement.increment, state);
  }
  return null;
}

export function compileAndRunC(source: string, inputs: string[] = []): CRunResult {
  const diagnostics: string[] = []; const state: Execution = { variables: new Map(), output: [], steps: 0, inputs, inputIndex: 0 };
  try {
    const clean = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/^\s*#.*$/gm, '');
    if (/(?:\b(?:int|float|double|char)\s+\w+\s*\[[^\]]*\]|\b\w+\s*\[[^\]]+\])/.test(clean)) throw new Error('Unsupported feature: arrays and [] indexing are not available in Mini C yet.');
    const main = clean.match(/(?:int|void)\s+main\s*\([^)]*\)\s*\{([\s\S]*)\}\s*$/);
    if (!main) throw new Error("Mini C requires 'int main() { ... }'.");
    const program: CStatement = { kind: 'block', statements: new StatementParser(main[1]).parseProgram() };
    const signal = executeStatement(program, state);
    if (signal && signal.kind !== 'return') throw new Error(`'${signal.kind}' used outside a loop.`);
    return { output: state.output.join(''), exitCode: signal?.kind === 'return' ? signal.exitCode : 0, diagnostics };
  } catch (error) {
    if (error instanceof InputRequired) return { output: state.output.join(''), exitCode: 0, diagnostics, inputRequest: error.request };
    const message = error instanceof Error ? error.message : String(error);
    diagnostics.push(message); return { output: state.output.join(''), exitCode: 1, diagnostics, diagnosticKind: classifyMiniCDiagnostic(message) };
  }
}

