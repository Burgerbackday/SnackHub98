import { parse } from 'acorn';

export type CodeDiagnostic = { source: 'html' | 'css' | 'js' | 'c'; message: string; line?: number; column?: number };

const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

export function diagnoseJavaScript(source: string): CodeDiagnostic[] {
  try { parse(source, { ecmaVersion: 'latest', sourceType: 'script', allowAwaitOutsideFunction: true }); return []; }
  catch (reason) {
    const error = reason as Error & { loc?: { line: number; column: number } };
    return [{ source: 'js', message: error.message, line: error.loc?.line, column: error.loc?.column }];
  }
}

export function diagnoseHtml(source: string): CodeDiagnostic[] {
  const diagnostics: CodeDiagnostic[] = [];
  const stack: string[] = [];
  const tags = source.matchAll(/<\s*(\/?)\s*([a-z][\w:-]*)(?:\s[^<>]*?)?(\/?)\s*>/gi);
  for (const match of tags) {
    const closing = Boolean(match[1]); const name = match[2].toLowerCase(); const selfClosing = Boolean(match[3]) || voidTags.has(name);
    if (selfClosing) continue;
    if (!closing) { stack.push(name); continue; }
    const expected = stack.pop();
    if (expected !== name) diagnostics.push({ source: 'html', message: expected ? `Closing </${name}> does not match open <${expected}>.` : `Closing </${name}> has no matching opening tag.` });
  }
  if (stack.length) diagnostics.push({ source: 'html', message: `Unclosed element(s): ${stack.map((tag) => `<${tag}>`).join(', ')}.` });
  if (!/<(?:main|body)\b/i.test(source)) diagnostics.push({ source: 'html', message: 'Missing a main content landmark (<main> or <body>).' });
  return diagnostics;
}

export function diagnoseCss(source: string): CodeDiagnostic[] {
  const diagnostics: CodeDiagnostic[] = []; let braces = 0; let quote = ''; let comment = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]; const next = source[index + 1];
    if (comment) { if (char === '*' && next === '/') { comment = false; index += 1; } continue; }
    if (!quote && char === '/' && next === '*') { comment = true; index += 1; continue; }
    if (quote) { if (char === '\\') index += 1; else if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === '{') braces += 1;
    if (char === '}') { braces -= 1; if (braces < 0) { diagnostics.push({ source: 'css', message: 'Unexpected closing brace }.' }); braces = 0; } }
  }
  if (comment) diagnostics.push({ source: 'css', message: 'Unclosed CSS comment.' });
  if (quote) diagnostics.push({ source: 'css', message: 'Unclosed CSS string.' });
  if (braces) diagnostics.push({ source: 'css', message: `${braces} CSS block(s) are missing a closing brace.` });
  return diagnostics;
}

export function diagnoseWebFile(kind: 'html' | 'css' | 'js', source: string) {
  return kind === 'html' ? diagnoseHtml(source) : kind === 'css' ? diagnoseCss(source) : diagnoseJavaScript(source);
}

export function diagnoseWebProject(project: { html: string; css: string; js: string }): CodeDiagnostic[] {
  const diagnostics = [...diagnoseHtml(project.html), ...diagnoseCss(project.css), ...diagnoseJavaScript(project.js)];
  const htmlIds = [...project.html.matchAll(/\bid\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]);
  const knownIds = new Set(htmlIds);
  const duplicates = [...new Set(htmlIds.filter((id, index) => htmlIds.indexOf(id) !== index))];
  duplicates.forEach((id) => diagnostics.push({ source: 'html', message: `Duplicate id "${id}".` }));

  const referencedIds = new Set<string>();
  for (const match of project.js.matchAll(/getElementById\(\s*["']([^"']+)["']\s*\)/g)) referencedIds.add(match[1]);
  for (const match of project.js.matchAll(/querySelector(?:All)?\(\s*["']#([\w:-]+)["']\s*\)/g)) referencedIds.add(match[1]);
  referencedIds.forEach((id) => {
    if (!knownIds.has(id)) diagnostics.push({ source: 'js', message: `Selector references missing HTML id "${id}".` });
  });
  return diagnostics;
}

export function formatDiagnostics(diagnostics: CodeDiagnostic[]) {
  return diagnostics.map((item) => `${item.source.toUpperCase()}${item.line ? ` ${item.line}:${item.column ?? 0}` : ''}: ${item.message}`).join('\n');
}
