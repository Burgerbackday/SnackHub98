import { cleanWebFileOutput, evaluateWebProjectQuality } from '../src/lib/llm-output.ts';

const model = process.env.WEB_STUDIO_TEST_MODEL || 'qwen2.5-coder:7b-instruct-q4_K_M';
const brief = 'Create a polished responsive landing page for Northstar Builders with navigation, a strong hero, trust metrics, three service cards, featured projects, a process section, testimonials, contact and footer. Use a warm industrial palette, clear hierarchy, mobile behavior and useful interactions. Never create Form1.';

async function ask(system, prompt, maxTokens) {
  const response = await fetch('http://127.0.0.1:11434/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      options: { temperature: 0.2, num_ctx: 4096, num_predict: maxTokens, repeat_penalty: 1.05 },
      messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
    }),
  });
  if (!response.ok) throw new Error(`Ollama returned ${response.status}: ${await response.text()}`);
  const result = await response.json();
  return String(result.message?.content || '');
}

const plan = await ask('You are the Mini Codex Web architect. Produce a concrete blueprint covering structure, sections, palette, responsive composition and interaction. Reject Form1 and generic content. Do not write code. Use at most 170 words.', brief, 260);
const common = `ORIGINAL REQUEST:\n${brief}\n\nAUDITED BLUEPRINT:\n${plan}`;
const html = cleanWebFileOutput(await ask('Build compact semantic HTML with navigation, hero, one h1, at least three substantial sections and a footer. Close main and footer before adding optional detail; a complete document has priority. Use specific copy, descriptive classes and accessibility. Return only the complete HTML fragment without CSS, JavaScript, Markdown, remote images or explanations.', common, 1500), 'html');
const css = cleanWebFileOutput(await ask('Create polished complete CSS for the supplied HTML using variables, hierarchy, spacing, grid/flex, interactive states and a mobile media query. Use gradients and CSS shapes instead of remote images. Return only CSS.', `${common}\n\nHTML:\n${html}`, 1050), 'css');
const js = cleanWebFileOutput(await ask('Add concise useful browser JavaScript interactions for the supplied HTML. Guard missing selectors. Return only JavaScript without script tags, Markdown, libraries or explanations.', `${common}\n\nHTML:\n${html}`, 420), 'js');
const quality = evaluateWebProjectQuality({ html, css, js });

console.log(JSON.stringify({ model, score: quality.score, issues: quality.issues, sizes: { html: html.length, css: css.length, js: js.length }, plan }, null, 2));
if (/\b(?:Form1|Label1|Text1)\b/i.test(`${html}\n${css}\n${js}`)) throw new Error('The generated project contains forbidden generic placeholders.');
if (quality.issues.includes('missing primary heading') || quality.issues.includes('missing footer')) throw new Error(`Web Studio omitted a required page landmark: ${quality.issues.join(', ')}.`);
if (quality.score < 80) throw new Error(`Web Studio quality score ${quality.score}/100 is below 80.`);
