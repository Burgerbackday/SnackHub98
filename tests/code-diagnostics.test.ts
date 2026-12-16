import assert from 'node:assert/strict';
import { diagnoseCss, diagnoseHtml, diagnoseJavaScript, diagnoseWebProject } from '../src/lib/code-diagnostics.ts';

assert.equal(diagnoseJavaScript('document.querySelector("button")?.addEventListener("click", () => {});').length, 0);
assert.match(diagnoseJavaScript('const broken = ;')[0]?.message ?? '', /Unexpected token/);
assert.equal(diagnoseHtml('<main><section>OK</section></main>').length, 0);
assert.match(diagnoseHtml('<main><section>broken</main>')[0]?.message ?? '', /does not match/);
assert.equal(diagnoseCss('body { color: red; } @media(max-width:600px){body{display:block}}').length, 0);
assert.match(diagnoseCss('body { color: red;')[0]?.message ?? '', /missing a closing brace/);
assert.equal(diagnoseWebProject({ html: '<main><button id="go">Go</button></main>', css: '#go { color: red; }', js: "document.querySelector('#go')" }).length, 0);
assert.match(diagnoseWebProject({ html: '<main><button id="go">Go</button></main>', css: '', js: "document.getElementById('missing')" })[0]?.message ?? '', /missing HTML id/);
console.log('PASS deterministic code diagnostics');
