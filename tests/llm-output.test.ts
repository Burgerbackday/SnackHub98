import assert from 'node:assert/strict';
import {
  completionText,
  cleanWebFileOutput,
  diagnoseUnsafeWebProject,
  evaluateWebProjectQuality,
  parseConferenceOpinionOutput,
  parseExplorerCopilotOutput,
  parseMiniCOutput,
  parseStructuredDataOutput,
  parseWebAuditReport,
  parseWebProjectOutput,
  recoverWebProjectOutput,
} from '../src/lib/llm-output.ts';

let passed = 0;
function test(name: string, run: () => void) {
  run();
  passed += 1;
  console.log(`PASS ${name}`);
}

test('Qwen filtered content takes precedence over raw text', () => {
  assert.equal(completionText({ text: '<think>hidden</think>', content: 'final answer' }), 'final answer');
});

test('Explorer Copilot parses line protocol and operations', () => {
  const plan = parseExplorerCopilotOutput('SUMMARY::Two files can be normalized\nNOTE::Extensions are preserved\nOP::rename::Report 1.txt::report_01.txt::Consistent numbering');
  assert.equal(plan.summary, 'Two files can be normalized');
  assert.equal(plan.operations[0]?.action, 'rename');
  assert.equal(plan.operations[0]?.source, 'Report 1.txt');
});

test('Explorer Copilot keeps legacy JSON compatibility', () => {
  const plan = parseExplorerCopilotOutput('{"summary":"Read only","notes":[],"comparisons":[],"operations":[]}');
  assert.equal(plan.summary, 'Read only');
});

test('Explorer Copilot accepts useful plain text safely as read-only', () => {
  const plan = parseExplorerCopilotOutput('Only one file is selected, so no duplicates can be established.');
  assert.equal(plan.operations.length, 0);
  assert.match(plan.summary, /one file/i);
});

test('Explorer Copilot discards an ambiguous mutation', () => {
  const plan = parseExplorerCopilotOutput('SUMMARY::Rename suggested\nOP::rename::welcome.txt::This field is not a complete operation');
  assert.equal(plan.operations.length, 0);
});

test('Explorer Copilot rejects an incomplete legacy object', () => {
  assert.throws(() => parseExplorerCopilotOutput('{"summary":"cut off"'), /incomplete-plan/);
});

test('OCR parses structured line protocol', () => {
  const table = parseStructuredDataOutput('TITLE::Tasks\nCOLUMNS::Task::Owner::Due\nROW::Ship build::Ana::Friday');
  assert.deepEqual(table.columns, ['Task', 'Owner', 'Due']);
  assert.deepEqual(table.rows[0], ['Ship build', 'Ana', 'Friday']);
});

test('OCR accepts a Markdown table fallback', () => {
  const table = parseStructuredDataOutput('| Name | Email |\n| --- | --- |\n| Ada | ada@example.com |');
  assert.deepEqual(table.columns, ['Name', 'Email']);
  assert.deepEqual(table.rows[0], ['Ada', 'ada@example.com']);
});

test('OCR keeps legacy JSON compatibility', () => {
  const table = parseStructuredDataOutput('{"title":"Events","columns":["Event","Date"],"rows":[["Demo","2026-11-02"]]}');
  assert.equal(table.title, 'Events');
  assert.equal(table.rows.length, 1);
});

test('OCR rejects truncated structured output', () => {
  assert.throws(() => parseStructuredDataOutput('TITLE::Tasks\nROW::Missing columns'), /incomplete-table/);
});

test('Web Studio parses section protocol without escaping code', () => {
  const project = parseWebProjectOutput('<<<HTML\n<main>Hello</main>\nHTML>>>\n<<<CSS\nmain { color: red; }\nCSS>>>\n<<<JS\nconsole.log("ok");\nJS>>>');
  assert.equal(project.html, '<main>Hello</main>');
  assert.match(project.css, /color: red/);
  assert.match(project.js, /console\.log/);
});

test('Web Studio accepts fenced blocks from a small model', () => {
  const project = parseWebProjectOutput('```html\n<h1>Hi</h1>\n```\n```css\nh1{color:blue}\n```\n```js\nvoid 0\n```');
  assert.equal(project.html, '<h1>Hi</h1>');
});

test('Web Studio parses the low-friction file protocol', () => {
  const project = parseWebProjectOutput('FILE::HTML\n<main><h1>Hi</h1></main>\nFILE::CSS\nmain{display:grid}\nFILE::JS\ndocument.body.addEventListener("click",()=>{})\nEND::PROJECT');
  assert.match(project.html, /<h1>Hi/);
  assert.equal(project.css, 'main{display:grid}');
});

test('Web Studio cleans individual audited files', () => {
  assert.equal(cleanWebFileOutput('```js\n<script>\nalert("ok")\n</script>\n```', 'js'), 'alert("ok")');
});

test('Web Studio quality gate rejects Form1 and rewards complete pages', () => {
  const generic = evaluateWebProjectQuality({ html: '<main><h1>Form1</h1><label>Label1</label></main>', css: 'body{color:#000}', js: '' });
  const complete = evaluateWebProjectQuality({ html: `<header><nav>Menu</nav></header><main><h1>Studio</h1><section>${'Useful content '.repeat(14)}</section><section>Services</section><section>Work</section></main><footer>Contact</footer>`, css: `body{display:grid;gap:1rem}${'.card{padding:1rem}'.repeat(60)}@media(max-width:600px){body{display:block}}`, js: 'document.body.addEventListener("click",()=>{})' });
  assert.ok(generic.score < 20);
  assert.ok(complete.score >= 80);
});

test('Web Studio deterministic rules prohibit remote dependencies without demanding extra features', () => {
  const simple = { html: '<main><h1>Explanation</h1><p>A concise static explanation requested by the user.</p></main>', css: 'main{display:grid;max-width:40rem;margin:auto;padding:2rem;color:#222}', js: '// no interaction requested' };
  assert.equal(diagnoseUnsafeWebProject(simple).length, 0);
  assert.ok(!evaluateWebProjectQuality(simple, 'Create a static explanatory page').issues.includes('requested interaction is missing'));
  assert.match(diagnoseUnsafeWebProject({ ...simple, html: '<script src="https://cdn.example/app.js"></script>' }).join(' '), /remote packages/);
});

test('Web Studio rejects a truncated project', () => {
  assert.throws(() => parseWebProjectOutput('<<<HTML\n<main>cut off'), /incomplete-web-project/);
});

test('Web Studio rejects fenced output missing CSS or JavaScript', () => {
  assert.throws(() => parseWebProjectOutput('```html\n<main>Only HTML</main>\n```'), /incomplete-web-project/);
});

test('Web Studio recovers completed files and preserves missing files', () => {
  const current = { html: '<p>old</p>', css: 'body{color:black}', js: 'old()' };
  const recovered = recoverWebProjectOutput('<<<HTML\n<main>new</main>\nHTML>>>\n<<<CSS\nmain{color:red}\nCSS>>>', current);
  assert.equal(recovered.project.html, '<main>new</main>');
  assert.equal(recovered.project.js, 'old()');
  assert.deepEqual(recovered.preserved, ['JavaScript']);
});

test('Web Studio extracts the auditor report', () => {
  assert.equal(parseWebAuditReport('<<<REPORT\nImplemented the requested card.\nREPORT>>>\n<<<HTML\n<p>x</p>\nHTML>>>'), 'Implemented the requested card.');
});

test('Mini Codex extracts complete C from explanatory output', () => {
  const source = parseMiniCOutput('Here is the result:\n```c\n#include <stdio.h>\nint main(){return 0;}\n```');
  assert.match(source, /^#include/);
  assert.match(source, /int main/);
});

test('Conference parses line protocol', () => {
  const opinion = parseConferenceOpinionOutput('CHOICE::Option B\nCONFIDENCE::0.75\nREASON::It is feasible.\nRISK::Schedule.', ['Option A', 'Option B']);
  assert.equal(opinion.choice, 'Option B');
  assert.equal(opinion.confidence, 0.75);
});

test('Conference keeps legacy JSON compatibility', () => {
  const opinion = parseConferenceOpinionOutput('{"choice":"A","confidence":0.4,"reason":"Reason","risk":"Risk"}', ['A', 'B']);
  assert.equal(opinion.choice, 'A');
});

console.log(`\n${passed} LLM output contract tests passed.`);
