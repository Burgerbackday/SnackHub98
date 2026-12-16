export type StructuredDataResult = { title: string; columns: string[]; rows: string[][] };
export type ExplorerCopilotPlan = {
  summary: string;
  notes: string[];
  comparisons: { files: string; finding: string }[];
  operations: { action: 'mkdir' | 'move' | 'rename' | 'recycle'; source: string; destination: string; reason: string }[];
};
export type WebProject = { html: string; css: string; js: string };
export type WebProjectQuality = { score: number; issues: string[] };

export function completionText(result: { content?: string; text?: string }) {
  return String(result.content || result.text || '').trim();
}

function cleanEnvelope(raw: string) {
  return raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
}

export function parseExplorerCopilotOutput(raw: string): ExplorerCopilotPlan {
  const plan: ExplorerCopilotPlan = { summary: '', notes: [], comparisons: [], operations: [] };
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^[-*]\s*/, '');
    const parts = line.split('::').map((part) => part.trim());
    const record = parts[0]?.toUpperCase();
    if (record === 'SUMMARY' && parts[1]) plan.summary = parts.slice(1).join('::');
    else if (record === 'NOTE' && parts[1] && plan.notes.length < 6) plan.notes.push(parts.slice(1).join('::'));
    else if (record === 'COMPARE' && parts[1] && parts[2] && plan.comparisons.length < 12) plan.comparisons.push({ files: parts[1], finding: parts.slice(2).join('::') });
    else if (record === 'OP' && ['mkdir', 'move', 'rename', 'recycle'].includes(parts[1]?.toLowerCase()) && parts.length >= 5 && parts.slice(4).join('::').trim() && plan.operations.length < 20) {
      const action = parts[1].toLowerCase() as ExplorerCopilotPlan['operations'][number]['action'];
      const source = parts[2] || '';
      const destination = parts[3] || '';
      if ((action === 'mkdir' && destination) || (action === 'recycle' && source) || ((action === 'move' || action === 'rename') && source && destination)) plan.operations.push({ action, source, destination, reason: parts.slice(4).join('::') });
    }
  }
  if (!plan.summary) {
    const clean = cleanEnvelope(raw);
    if (clean.startsWith('{')) {
      const end = clean.lastIndexOf('}');
      if (end < 1) throw new Error('incomplete-plan');
      const legacy = JSON.parse(clean.slice(0, end + 1)) as Partial<ExplorerCopilotPlan>;
      if (!legacy.summary) throw new Error('incomplete-plan');
      return { summary: String(legacy.summary), notes: Array.isArray(legacy.notes) ? legacy.notes.slice(0, 6).map(String) : [], comparisons: Array.isArray(legacy.comparisons) ? legacy.comparisons.slice(0, 12) : [], operations: Array.isArray(legacy.operations) ? legacy.operations.slice(0, 20) : [] };
    }
    if (clean) plan.summary = clean.slice(0, 1200);
  }
  if (!plan.summary) throw new Error('incomplete-plan');
  return plan;
}

export function parseStructuredDataOutput(raw: string): StructuredDataResult {
  let title = '';
  let columns: string[] = [];
  const rows: string[][] = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^[-*]\s*/, '');
    const parts = line.split('::').map((part) => part.trim());
    const record = parts[0]?.toUpperCase();
    if (record === 'TITLE' && parts[1]) title = parts.slice(1).join('::');
    else if (record === 'COLUMNS' && parts.length > 1 && !columns.length) columns = parts.slice(1, 11);
    else if (record === 'ROW' && parts.length > 1 && rows.length < 40) rows.push(parts.slice(1, 11));
  }
  if (!columns.length) {
    const clean = cleanEnvelope(raw);
    if (clean.startsWith('{')) {
      const end = clean.lastIndexOf('}');
      if (end > 0) {
        const legacy = JSON.parse(clean.slice(0, end + 1)) as StructuredDataResult;
        if (Array.isArray(legacy.columns) && legacy.columns.length) return legacy;
      }
    }
    const tableLines = clean.split(/\r?\n/).filter((line) => line.includes('|') && !/^\s*\|?\s*:?-{3,}/.test(line));
    if (tableLines.length) {
      const cells = (line: string) => line.replace(/^\s*\||\|\s*$/g, '').split('|').map((cell) => cell.trim());
      columns = cells(tableLines[0]).slice(0, 10);
      rows.push(...tableLines.slice(1, 41).map(cells));
    }
  }
  if (!columns.length) throw new Error('incomplete-table');
  return { title: title || 'OCR Data', columns, rows };
}

export function parseWebProjectOutput(raw: string): WebProject {
  const fileProtocol = raw.match(/FILE::HTML\s*\n([\s\S]*?)\nFILE::CSS\s*\n([\s\S]*?)\nFILE::JS\s*\n([\s\S]*?)(?:\nEND::PROJECT|$)/i);
  if (fileProtocol) return normalizeWebProject({ html: fileProtocol[1].trim(), css: fileProtocol[2].trim(), js: fileProtocol[3].trim() });
  const section = (name: string) => raw.match(new RegExp(`<<<${name}\\s*\\n([\\s\\S]*?)\\n${name}>>>`, 'i'))?.[1]?.trim();
  const htmlSection = section('HTML');
  if (htmlSection !== undefined || /<<<(?:HTML|CSS|JS)/i.test(raw)) {
    const cssSection = section('CSS');
    const jsSection = section('JS');
    if (htmlSection === undefined || cssSection === undefined || jsSection === undefined) throw new Error('incomplete-web-project');
    return normalizeWebProject({ html: htmlSection, css: cssSection, js: jsSection });
  }
  const clean = cleanEnvelope(raw);
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(clean.slice(start, end + 1)) as Partial<WebProject>;
      if (typeof parsed.html === 'string' && typeof parsed.css === 'string' && typeof parsed.js === 'string') return normalizeWebProject({ html: parsed.html, css: parsed.css, js: parsed.js });
    } catch { /* Fenced source blocks are handled below. */ }
  }
  const block = (language: string) => raw.match(new RegExp(`\`\`\`(?:${language})\\s*([\\s\\S]*?)\`\`\``, 'i'))?.[1]?.trim();
  const html = block('html');
  const css = block('css');
  const js = block('(?:js|javascript)');
  if (html === undefined || css === undefined || js === undefined) throw new Error('incomplete-web-project');
  return normalizeWebProject({ html, css, js });
}

function normalizeWebProject(project: WebProject): WebProject {
  return {
    html: project.html.replace(/^```(?:html)?\s*/i, '').replace(/\s*```$/i, '').trim(),
    css: project.css.replace(/^```(?:css)?\s*/i, '').replace(/\s*```$/i, '').replace(/^<style[^>]*>|<\/style>$/gi, '').trim(),
    js: project.js.replace(/^```(?:js|javascript)?\s*/i, '').replace(/\s*```$/i, '').replace(/^<script[^>]*>|<\/script>$/gi, '').trim(),
  };
}

export function cleanWebFileOutput(raw: string, kind: keyof WebProject) {
  const language = kind === 'js' ? '(?:js|javascript)' : kind;
  const fenced = raw.match(new RegExp(`\`\`\`(?:${language})?\\s*([\\s\\S]*?)\`\`\``, 'i'))?.[1];
  const value = (fenced ?? raw)
    .replace(/^FILE::(?:HTML|CSS|JS)\s*/i, '')
    .replace(/\s*END::PROJECT\s*$/i, '')
    .trim();
  return normalizeWebProject({ html: kind === 'html' ? value : '', css: kind === 'css' ? value : '', js: kind === 'js' ? value : '' })[kind];
}

export function evaluateWebProjectQuality(project: WebProject, request = ''): WebProjectQuality {
  let score = 0;
  const issues: string[] = [];
  const meaningfulText = project.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const combined = `${project.html}\n${project.css}\n${project.js}`;
  const asksFor = (pattern: RegExp) => pattern.test(request);
  if (/<(?:main|body|section|article|div)\b/i.test(project.html)) score += 18; else issues.push('missing usable document structure');
  if (/<h[1-3]\b/i.test(project.html)) score += 10; else issues.push('missing visible heading');
  if (meaningfulText.length >= 80) score += 14; else issues.push('content is too sparse');
  if (project.css.trim().length >= 120) score += 18; else issues.push('styling is too sparse');
  if (/(?:display\s*:\s*(?:grid|flex)|grid-template|gap\s*:|position\s*:)/i.test(project.css)) score += 10; else issues.push('missing intentional layout');
  if (!diagnoseUnsafeWebProject(project).length) score += 20; else issues.push(...diagnoseUnsafeWebProject(project));
  if (!asksFor(/\b(?:interactive|interaction|button|form|menu|filter|carousel|modal|click|interacti|bot[oó]n|formulario|men[uú]|filtro|clic)\b/i) || /(?:addEventListener|onclick|classList\.|\/\/\s*no interaction)/i.test(project.js)) score += 10;
  else issues.push('requested interaction is missing');
  if (!asksFor(/\b(?:responsive|mobile|phone|tablet|adapt|m[oó]vil|tel[eé]fono)\b/i) || /@media\b/i.test(project.css)) score += 10;
  else issues.push('requested responsive behavior is missing');
  if (/\b(?:Form1|Label1|Text1|Welcome to Form1)\b/i.test(combined)) { score -= 55; issues.push('contains generic Form1 placeholders'); }
  return { score: Math.max(0, Math.min(100, score)), issues };
}

export function diagnoseUnsafeWebProject(project: WebProject) {
  const combined = `${project.html}\n${project.css}\n${project.js}`;
  const issues: string[] = [];
  if (/<script[^>]+src\s*=|<link[^>]+href\s*=\s*["']https?:|@import\s+(?:url\()?\s*["']?https?:/i.test(combined)) issues.push('remote packages or styles are forbidden');
  if (/<img[^>]+src\s*=\s*["']https?:|url\(\s*["']?https?:/i.test(combined)) issues.push('remote assets are forbidden');
  if (/\b(?:eval|new\s+Function)\s*\(/i.test(project.js)) issues.push('dynamic code execution is forbidden');
  return issues;
}

function extractWebSection(raw: string, name: 'HTML' | 'CSS' | 'JS') {
  const fileProtocol = raw.match(/FILE::HTML\s*\n([\s\S]*?)\nFILE::CSS\s*\n([\s\S]*?)\nFILE::JS\s*\n([\s\S]*?)(?:\nEND::PROJECT|$)/i);
  if (fileProtocol) return fileProtocol[name === 'HTML' ? 1 : name === 'CSS' ? 2 : 3]?.trim();
  const section = raw.match(new RegExp(`<<<${name}\\s*\\n([\\s\\S]*?)\\n${name}>>>`, 'i'))?.[1]?.trim();
  if (section !== undefined) return section;
  const language = name === 'JS' ? '(?:js|javascript)' : name.toLowerCase();
  return raw.match(new RegExp(`\`\`\`(?:${language})\\s*([\\s\\S]*?)\`\`\``, 'i'))?.[1]?.trim();
}

export function recoverWebProjectOutput(raw: string, current: WebProject) {
  const html = extractWebSection(raw, 'HTML');
  const css = extractWebSection(raw, 'CSS');
  const js = extractWebSection(raw, 'JS');
  return {
    project: { html: html ?? current.html, css: css ?? current.css, js: js ?? current.js },
    recovered: [html !== undefined ? 'HTML' : '', css !== undefined ? 'CSS' : '', js !== undefined ? 'JavaScript' : ''].filter(Boolean),
    preserved: [html === undefined ? 'HTML' : '', css === undefined ? 'CSS' : '', js === undefined ? 'JavaScript' : ''].filter(Boolean),
  };
}

export function parseWebAuditReport(raw: string) {
  const report = raw.match(/<<<REPORT\s*\n([\s\S]*?)\nREPORT>>>/i)?.[1]?.trim();
  if (report) return report.slice(0, 1400);
  const lines = raw.split(/\r?\n/).filter((line) => /^(REPORT|REQUEST|CHANGES|LIMITATIONS)::/i.test(line.trim()));
  return lines.map((line) => line.replace(/^[A-Z]+::/i, '').trim()).filter(Boolean).join('\n').slice(0, 1400);
}

export function parseMiniCOutput(raw: string) {
  const fenced = raw.match(/```(?:c)?\s*([\s\S]*?)```/i)?.[1];
  const value = (fenced || raw).trim();
  const start = value.search(/(?:#include|(?:int|void)\s+main\s*\()/);
  return start >= 0 ? value.slice(start).trim() : value;
}

export function parseConferenceOpinionOutput(raw: string, choices: string[]) {
  let choice = '';
  let confidence = 0;
  let reason = '';
  let risk = '';
  for (const line of raw.split(/\r?\n/)) {
    const [key, ...rest] = line.trim().split('::');
    const value = rest.join('::').trim();
    if (key?.toUpperCase() === 'CHOICE') choice = value;
    else if (key?.toUpperCase() === 'CONFIDENCE') confidence = Number(value);
    else if (key?.toUpperCase() === 'REASON') reason = value;
    else if (key?.toUpperCase() === 'RISK') risk = value;
  }
  if (!choice) {
    const clean = cleanEnvelope(raw);
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start >= 0 && end > start) {
      const value = JSON.parse(clean.slice(start, end + 1)) as Record<string, unknown>;
      choice = String(value.choice || ''); confidence = Number(value.confidence); reason = String(value.reason || ''); risk = String(value.risk || '');
    }
  }
  const selected = choices.find((item) => item.toLowerCase() === choice.trim().toLowerCase()) ?? choices[0];
  return { choice: selected, confidence: Math.max(0, Math.min(1, Number.isFinite(confidence) ? confidence : 0)), reason, risk };
}
