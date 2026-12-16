import { File, Paths } from 'expo-file-system';
import { cleanWebFileOutput, completionText, diagnoseUnsafeWebProject, evaluateWebProjectQuality, parseExplorerCopilotOutput, parseStructuredDataOutput } from './llm-output';
import type { StructuredDataResult, WebProject } from './llm-output';
import { diagnoseWebFile, diagnoseWebProject, formatDiagnostics } from './code-diagnostics';
import { isGeneralLanEngineEnabled, runLanCompletion } from './lan-llm';
import { recommendDeterministicWinampEq, type WinampEqAnalysis, type WinampEqRecommendation } from './winamp-equalizer';
export type { ExplorerCopilotPlan, StructuredDataResult } from './llm-output';
export type { WinampEqAnalysis, WinampEqRecommendation } from './winamp-equalizer';

const stopWords = ['</s>', '<|end|>', '<|im_start|>', '<|im_end|>', '<|endoftext|>'];
let visionContextPromise: Promise<import('llama.rn').LlamaContext> | null = null;
let textContextPromise: Promise<import('llama.rn').LlamaContext> | null = null;
let activeContext: import('llama.rn').LlamaContext | null = null;
let experimentalTextEngine = false;
let generationQueue: Promise<void> = Promise.resolve();
const visionModelFilename = 'Qwen3VL-2B-Instruct-Q4_K_M.gguf';
const textModelFilename = 'qwen2.5-3b-instruct-q4_k_m.gguf';
const projectorFilename = 'mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf';

export type LocalModelPhase = 'unloaded' | 'loading' | 'idle' | 'generating' | 'stopping' | 'releasing' | 'error';
export type LocalModelStatus = { phase: LocalModelPhase; model: string; contextSize: number; loadProgress: number; generations: number; lastDurationMs: number; loadedAt: number | null; error?: string };
let modelStatus: LocalModelStatus = { phase: 'unloaded', model: visionModelFilename, contextSize: 4096, loadProgress: 0, generations: 0, lastDurationMs: 0, loadedAt: null };
const statusListeners = new Set<(status: LocalModelStatus) => void>();
function updateModelStatus(patch: Partial<LocalModelStatus>) { modelStatus = { ...modelStatus, ...patch }; statusListeners.forEach((listener) => listener(modelStatus)); }
export function getLocalModelStatus() { return modelStatus; }
export function subscribeLocalModelStatus(listener: (status: LocalModelStatus) => void) { statusListeners.add(listener); listener(modelStatus); return () => { statusListeners.delete(listener); }; }

function serializeGeneration<T>(work: () => Promise<T>) {
  const next = generationQueue.then(work, work);
  generationQueue = next.then(() => undefined, () => undefined);
  return next;
}

async function loadContext(kind: 'vision' | 'text', onProgress?: (progress: number) => void) {
  if (kind === 'text' && visionContextPromise) {
    const previous = visionContextPromise;
    visionContextPromise = null;
    await previous.then((context) => context.release());
  } else if (kind === 'vision' && textContextPromise) {
    const previous = textContextPromise;
    textContextPromise = null;
    await previous.then((context) => context.release());
  }
  const filename = kind === 'text' ? textModelFilename : visionModelFilename;
  let promise = kind === 'text' ? textContextPromise : visionContextPromise;
  if (!promise) {
    updateModelStatus({ phase: 'loading', model: filename, loadProgress: 0, error: undefined });
    promise = (async () => {
      const { initLlama } = await import('llama.rn');
      const context = await initLlama({
        model: filename,
        is_model_asset: true,
        n_ctx: 4096,
        n_batch: 256,
        n_gpu_layers: 99,
        use_mlock: false,
        ctx_shift: false,
      }, (progress) => { updateModelStatus({ phase: 'loading', loadProgress: progress }); onProgress?.(progress); });
      updateModelStatus({ phase: 'idle', model: filename, loadProgress: 100, loadedAt: Date.now(), error: undefined });
      return context;
    })().catch((error) => {
      if (kind === 'text') textContextPromise = null; else visionContextPromise = null;
      updateModelStatus({ phase: 'error', model: filename, error: error instanceof Error ? error.message : String(error) });
      throw error;
    });
    if (kind === 'text') textContextPromise = promise; else visionContextPromise = promise;
  }
  return promise;
}

function getTextContext(onProgress?: (progress: number) => void) { return loadContext(experimentalTextEngine ? 'text' : 'vision', onProgress); }
function getVisionContext(onProgress?: (progress: number) => void) { return loadContext('vision', onProgress); }

export function setExperimentalTextEngineEnabled(enabled: boolean) {
  experimentalTextEngine = enabled;
  if (!enabled && textContextPromise && modelStatus.phase !== 'generating') {
    const pending = textContextPromise;
    textContextPromise = null;
    void pending.then((context) => context.release()).catch(() => undefined);
    updateModelStatus({ phase: visionContextPromise ? 'idle' : 'unloaded', model: visionModelFilename, loadProgress: visionContextPromise ? 100 : 0, loadedAt: visionContextPromise ? modelStatus.loadedAt : null });
  }
}

export function isExperimentalTextEngineEnabled() { return experimentalTextEngine; }

export async function generateLocalOpinion(input: { system: string; prompt: string; choices: string[]; onLoadProgress?: (progress: number) => void }) {
  return serializeGeneration(async () => {
    const started = Date.now();
    const context = await getTextContext(input.onLoadProgress);
    activeContext = context;
    updateModelStatus({ phase: 'generating', model: experimentalTextEngine ? textModelFilename : visionModelFilename });
    await context.clearCache(false);
    const outputRules = 'Return only this line protocol: CHOICE::exact option, CONFIDENCE::number from 0 to 1, REASON::two short sentences, RISK::one short risk. Put each record on its own line.';
    try {
      const result = await context.completion({ messages: [{ role: 'system', content: `${input.system}\n${outputRules}` }, { role: 'user', content: input.prompt }], enable_thinking: false, n_predict: 190, temperature: 0.2, top_p: 0.9, stop: stopWords });
      return completionText(result);
    } finally { activeContext = null; updateModelStatus({ phase: 'idle', generations: modelStatus.generations + 1, lastDurationMs: Date.now() - started }); }
  });
}

export async function recommendWinampEqualizer(input: WinampEqAnalysis): Promise<WinampEqRecommendation> {
  const fallback = recommendDeterministicWinampEq(input);
  return serializeGeneration(async () => {
    const started = Date.now();
    const useLan = isGeneralLanEngineEnabled();
    let context: import('llama.rn').LlamaContext | null = null;
    try {
      context = useLan ? null : await getTextContext();
      activeContext = context;
      updateModelStatus({ phase: 'generating', model: useLan ? 'LAN wrapper' : experimentalTextEngine ? textModelFilename : visionModelFilename });
      if (context) await context.clearCache(false);
      const system = 'You tune a ten-band Winamp equalizer for faithful playback, not maximum loudness. Use the measured post-EQ spectrum as evidence and the filename only as a weak genre hint. Avoid extreme V curves, preserve vocals, and keep enough preamp headroom to prevent clipping. Return exactly two lines: GAINS::11 comma-separated dB values ordered preamp,60,170,310,600,1000,3000,6000,12000,14000,16000; REASON::one short sentence. Every gain must be from -12 to 12.';
      const prompt = `TRACK::${input.trackName.slice(0, 180)}\nFORMAT::${input.format || 'unknown'}\nSAMPLE_RATE::${Math.round(input.sampleRate || 0)}\nCHANNELS::${input.channels || 0}\nPEAK::${input.peak.toFixed(6)}\nSPECTRUM_20::${input.spectrum.slice(0, 20).map(value => value.toFixed(3)).join(',')}\nDSP_FALLBACK_GAINS::${fallback.gains.join(',')}`;
      const raw = useLan
        ? await runLanCompletion({ system, prompt, maxTokens: 130, temperature: 0.1, language: 'en' })
        : completionText(await context!.completion({ messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }], enable_thinking: false, n_predict: 130, temperature: 0.1, top_p: 0.8, stop: stopWords }));
      const gainsLine = raw.split(/\r?\n/).find(line => line.trim().toUpperCase().startsWith('GAINS::'))?.split('::').slice(1).join('::') ?? '';
      const gains = gainsLine.split(',').map(value => Number(value.trim()));
      if (gains.length !== 11 || gains.some(value => !Number.isFinite(value) || value < -12 || value > 12)) return fallback;
      const reason = raw.split(/\r?\n/).find(line => line.trim().toUpperCase().startsWith('REASON::'))?.split('::').slice(1).join('::').trim() || 'Local AI recommendation based on the measured spectrum.';
      return { gains: gains.map(value => Math.round(value * 10) / 10), reason, source: 'llm' };
    } catch {
      return fallback;
    } finally {
      activeContext = null;
      if (context || useLan) updateModelStatus({ phase: 'idle', generations: modelStatus.generations + 1, lastDurationMs: Date.now() - started });
    }
  });
}

export type LocalChatMessage = { role: 'user' | 'assistant'; content: string };
export type LocalWebProjectResult = {
  project: WebProject;
  report: string;
  audited: boolean;
  recovered: string[];
  preserved: string[];
  qualityScore: number;
  qualityIssues: string[];
};
export type WebStudioSupervision = { refinedBrief: string; blueprint: string; checks: string };
export type WebStudioStage = 'html-build' | 'html-audit' | 'css-build' | 'css-audit' | 'js-build' | 'js-audit' | 'final-audit';
export type WebStudioStageUpdate = { stage: WebStudioStage; state: 'running' | 'passed' | 'warning'; detail: string };

export function compactWebStudioContext(value: string, maxCharacters = 1800) {
  const compact = value
    .replace(/```[a-z]*\s*/gi, '')
    .replace(/```/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (compact.length <= maxCharacters) return compact;
  const head = Math.floor(maxCharacters * 0.72);
  const tail = maxCharacters - head;
  return `${compact.slice(0, head)}\n[context compacted]\n${compact.slice(-tail)}`;
}

export async function superviseLocalWebBrief(input: { brief: string; language: 'es' | 'en'; onLoadProgress?: (progress: number) => void }) {
  return serializeGeneration(async () => {
    const started = Date.now();
    const useLan = isGeneralLanEngineEnabled();
    const context = useLan ? null : await getTextContext(input.onLoadProgress);
    const activeModel = useLan ? 'LAN wrapper' : experimentalTextEngine ? textModelFilename : visionModelFilename;
    activeContext = context;
    updateModelStatus({ phase: 'generating', model: activeModel });
    if (context) await context.clearCache(false);
    const system = input.language === 'es'
      ? 'Eres el supervisor de Mini Codex Web. Reescribe la petición sin ampliar su alcance. No agregues páginas, secciones, formularios, navegación, animaciones, interacciones ni funciones que el usuario no haya pedido. Tus reglas deterministas son sólo prohibiciones: sin Form1/Label1, texto de relleno, dependencias remotas, imágenes remotas, eval ni código fuera del alcance. Conserva nombres, contenido y funciones solicitadas. No escribas código. Responde exactamente con tres líneas: REFINED::instrucción fiel y concreta; BLUEPRINT::estructura y comportamiento solicitados, sin extras; CHECKS::prohibiciones y criterios derivados exclusivamente de la petición.'
      : 'You are the Mini Codex Web supervisor. Rewrite the request without expanding its scope. Do not add pages, sections, forms, navigation, animation, interaction or features the user did not request. Deterministic rules are prohibitions only: no Form1/Label1, filler copy, remote dependencies, remote images, eval or out-of-scope code. Preserve requested names, content and behavior. Do not write code. Reply with exactly three lines: REFINED::faithful concrete instruction; BLUEPRINT::requested structure and behavior without extras; CHECKS::prohibitions and criteria derived only from the request.';
    try {
      const result = useLan
        ? await runLanCompletion({ system, prompt: compactWebStudioContext(input.brief, 1500), maxTokens: 420, temperature: 0.15, language: input.language })
        : completionText(await context!.completion({ messages: [{ role: 'system', content: system }, { role: 'user', content: compactWebStudioContext(input.brief, 1500) }], enable_thinking: false, n_predict: 420, temperature: 0.15, top_p: 0.85, penalty_repeat: 1.05, stop: stopWords }));
      const field = (name: string) => result.split(/\r?\n/).find((line) => line.trim().toUpperCase().startsWith(`${name}::`))?.split('::').slice(1).join('::').trim() || '';
      return {
        refinedBrief: field('REFINED') || input.brief.trim(),
        blueprint: field('BLUEPRINT') || result.slice(0, 1400),
        checks: field('CHECKS') || (input.language === 'es' ? 'Sin marcadores genéricos, dependencias remotas ni funciones no solicitadas.' : 'No generic placeholders, remote dependencies or unrequested features.'),
      } satisfies WebStudioSupervision;
    } finally {
      activeContext = null;
      updateModelStatus({ phase: 'idle', model: activeModel, generations: modelStatus.generations + 1, lastDurationMs: Date.now() - started });
    }
  });
}

export async function generateLocalWebProject(input: {
  brief: string;
  current: { html: string; css: string; js: string };
  language: 'es' | 'en';
  approvedBlueprint?: string;
  onLoadProgress?: (progress: number) => void;
  onStage?: (update: WebStudioStageUpdate) => void;
  onFile?: (kind: keyof WebProject, value: string) => void;
}) {
  return serializeGeneration(async () => {
    const started = Date.now();
    const useLan = isGeneralLanEngineEnabled();
    const context = useLan ? null : await getTextContext(input.onLoadProgress);
    const activeModel = useLan ? 'LAN wrapper' : experimentalTextEngine ? textModelFilename : visionModelFilename;
    activeContext = context;
    updateModelStatus({ phase: 'generating', model: activeModel });
    if (context) await context.clearCache(false);
    const originalBrief = compactWebStudioContext(input.brief, 1200);
    const editRequest = /\b(?:edit|update|modify|change|fix|keep|existing|editar|actualizar|modificar|cambiar|corregir|conservar|existente)\b/i.test(originalBrief);
    try {
      const complete = (system: string, request: string, maxTokens: number) => useLan
        ? runLanCompletion({ system, prompt: request, maxTokens, temperature: 0.2, language: input.language }).then((content) => ({ content }))
        : context!.completion({ messages: [{ role: 'system', content: system }, { role: 'user', content: request }], enable_thinking: false, n_predict: maxTokens, temperature: 0.2, top_p: 0.9, penalty_repeat: 1.05, stop: stopWords });
      const planningSystem = input.language === 'es'
        ? 'Eres el arquitecto de Mini Codex Web. Resume únicamente lo solicitado. No inventes secciones, navegación, formularios, contenido, interacciones ni requisitos responsive. Prohíbe Form1, contenido genérico, dependencias e imágenes remotas y eval. No escribas código. Máximo 140 palabras.'
        : 'You are the Mini Codex Web architect. Summarize only what was requested. Do not invent sections, navigation, forms, content, interactions or responsive requirements. Forbid Form1, generic content, remote dependencies and images, and eval. Do not write code. Use at most 140 words.';
      const plan = input.approvedBlueprint?.trim() || completionText(await complete(planningSystem, `${input.language === 'es' ? 'ENCARGO' : 'REQUEST'}:\n${originalBrief}`, 260));
      const editContext = editRequest ? `\n\n${input.language === 'es' ? 'ARCHIVO ACTUAL A MEJORAR' : 'CURRENT FILE TO IMPROVE'}:\n` : '';
      const common = compactWebStudioContext(`${input.language === 'es' ? 'ENCARGO ORIGINAL' : 'ORIGINAL REQUEST'}:\n${originalBrief}\n\n${input.language === 'es' ? 'PLANO AUDITADO' : 'AUDITED BLUEPRINT'}:\n${plan}`, 2300);

      const generated: Partial<WebProject> = {};
      const recovered: string[] = [];
      const preserved: string[] = [];
      const generateFile = async (kind: keyof WebProject, system: string, request: string, maxTokens: number, fallback: string, label: string) => {
        if (context) await context.clearCache(false);
        const buildStage = `${kind}-build` as WebStudioStage;
        const auditStage = `${kind}-audit` as WebStudioStage;
        input.onStage?.({ stage: buildStage, state: 'running', detail: input.language === 'es' ? `Construyendo ${label}…` : `Building ${label}…` });
        try {
          let value = cleanWebFileOutput(completionText(await complete(system, request, maxTokens)), kind);
          if (!value) throw new Error('empty-file');
          const firstDiagnostics = diagnoseWebFile(kind, value);
          if (firstDiagnostics.length) {
            input.onStage?.({ stage: auditStage, state: 'warning', detail: `${label}: ${firstDiagnostics[0].message} ${input.language === 'es' ? 'Solicitando reparación…' : 'Requesting repair…'}` });
            if (context) await context.clearCache(false);
            const repaired = cleanWebFileOutput(completionText(await complete(`${system}\nRepair only the supplied file using the exact deterministic diagnostics. Return the entire corrected file and nothing else.`, `DIAGNOSTICS:\n${formatDiagnostics(firstDiagnostics)}\n\nFILE TO REPAIR:\n${value}`, maxTokens)), kind);
            if (repaired && !diagnoseWebFile(kind, repaired).length) value = repaired;
          }
          generated[kind] = value; recovered.push(label); input.onFile?.(kind, value);
          input.onStage?.({ stage: buildStage, state: 'passed', detail: input.language === 'es' ? `${label} generado.` : `${label} generated.` });
        } catch {
          generated[kind] = fallback; preserved.push(label); input.onFile?.(kind, fallback);
          input.onStage?.({ stage: buildStage, state: 'warning', detail: input.language === 'es' ? `${label} no terminó; se conservó el archivo anterior.` : `${label} did not finish; the previous file was preserved.` });
        }
        input.onStage?.({ stage: auditStage, state: 'running', detail: input.language === 'es' ? `Auditando ${label}…` : `Auditing ${label}…` });
        const value = generated[kind] || '';
        const syntaxConcerns = diagnoseWebFile(kind, value).map((item) => item.message);
        const concerns = kind === 'html'
          ? [/\b(?:Form1|Label1|Text1)\b/i.test(value) ? 'generic placeholders are forbidden' : '', /<(?:script|link)[^>]+(?:src|href)\s*=\s*["']https?:/i.test(value) ? 'remote dependencies are forbidden' : '']
          : kind === 'css'
            ? [/@import\b|url\(\s*["']?https?:/i.test(value) ? 'remote CSS resources are forbidden' : '']
            : [/\b(?:eval|new\s+Function)\s*\(/i.test(value) ? 'dynamic code execution is forbidden' : ''];
        const found = [...syntaxConcerns, ...concerns.filter(Boolean)];
        input.onStage?.({ stage: auditStage, state: found.length ? 'warning' : 'passed', detail: found.length ? `${input.language === 'es' ? 'Revisión pendiente' : 'Review warning'}: ${found.join(', ')}.` : (input.language === 'es' ? `${label} pasó la auditoría.` : `${label} passed audit.`) });
      };

      await generateFile('html', input.language === 'es'
        ? 'Eres el constructor HTML. Implementa sólo el alcance autorizado con HTML semántico compacto. No inventes navegación, hero, secciones, formularios, botones o texto. No incluyas CSS, JavaScript, Markdown, dependencias o imágenes remotas, Form1 ni explicaciones. Los recursos locales deben usar rutas assets/nombre.ext. Devuelve sólo HTML completo.'
        : 'You are the HTML builder. Implement only the authorized scope as compact semantic HTML. Do not invent navigation, hero, sections, forms, buttons or copy. Include no CSS, JavaScript, Markdown, remote dependencies or images, Form1 or explanations. Local resources must use assets/name.ext paths. Return only complete HTML.',
        `${common}${editContext}${editRequest ? input.current.html.slice(0, 2200) : ''}`, 1500, input.current.html, 'HTML');

      await generateFile('css', input.language === 'es'
        ? 'Eres el constructor CSS. Estiliza sólo los elementos presentes y respeta el plano. No inventes componentes ni estados no solicitados. No uses imports, URLs remotas, Markdown, HTML ni explicaciones. Devuelve sólo CSS completo y compacto.'
        : 'You are the CSS builder. Style only present elements and follow the blueprint. Do not invent components or unrequested states. Use no imports, remote URLs, Markdown, HTML or explanations. Return only complete compact CSS.',
        `${common}\n\nHTML:\n${generated.html!.slice(0, 4800)}${editContext}${editRequest ? input.current.css.slice(0, 1600) : ''}`, 1050, input.current.css, 'CSS');

      await generateFile('js', input.language === 'es'
        ? 'Eres el constructor y auditor JavaScript. Añade únicamente interacciones útiles solicitadas por el plano usando JavaScript del navegador. No uses librerías, etiquetas script, Markdown ni explicaciones. Protege selectores ausentes. Devuelve sólo JavaScript completo y breve; si no hace falta, devuelve un comentario corto.'
        : 'You are the JavaScript builder and auditor. Add only useful blueprint interactions using browser JavaScript. Use no libraries, script tags, Markdown or explanations. Guard missing selectors. Return only complete concise JavaScript; if none is needed, return a short comment.',
        `${common}\n\nHTML:\n${generated.html!.slice(0, 3600)}`, 420, input.current.js, 'JavaScript');

      const project = generated as WebProject;
      input.onStage?.({ stage: 'final-audit', state: 'running', detail: input.language === 'es' ? 'Ejecutando auditoría final…' : 'Running final audit…' });
      const quality = evaluateWebProjectQuality(project, originalBrief);
      const projectDiagnostics = diagnoseWebProject(project);
      const qualityIssues = [...new Set([...quality.issues, ...diagnoseUnsafeWebProject(project), ...projectDiagnostics.map((item) => item.message)])];
      const qualityScore = Math.max(0, quality.score - Math.min(30, projectDiagnostics.length * 8));
      input.onStage?.({ stage: 'final-audit', state: qualityScore >= 80 && !projectDiagnostics.length ? 'passed' : 'warning', detail: `${input.language === 'es' ? 'Calidad final' : 'Final quality'}: ${qualityScore}/100.${projectDiagnostics.length ? ` ${projectDiagnostics[0].message}` : ''}` });
      return {
        project,
        report: `${plan}\n\n${input.language === 'es' ? 'Resultado de auditoría' : 'Audit result'}: ${qualityScore}/100.${qualityIssues.length ? ` ${input.language === 'es' ? 'Pendiente' : 'Remaining'}: ${qualityIssues.join(', ')}.` : ` ${input.language === 'es' ? 'Se cumplieron todos los criterios automáticos.' : 'All automatic criteria passed.'}`}${preserved.length ? ` ${input.language === 'es' ? 'Se conservó' : 'Preserved'}: ${preserved.join(', ')}.` : ''}`,
        audited: preserved.length === 0 && projectDiagnostics.length === 0,
        recovered,
        preserved,
        qualityScore,
        qualityIssues,
      } satisfies LocalWebProjectResult;
    } finally {
      activeContext = null;
      updateModelStatus({ phase: 'idle', model: activeModel, generations: modelStatus.generations + 1, lastDurationMs: Date.now() - started });
    }
  });
}

async function enableVision(context: import('llama.rn').LlamaContext) {
  const projector = new File(Paths.bundle, projectorFilename);
  if (!projector.exists) throw new Error('The bundled Qwen vision projector could not be located. Rebuild the native app.');
  const ready = await context.initMultimodal({ path: projector.uri, use_gpu: true, image_min_tokens: 128, image_max_tokens: 512 });
  if (!ready) throw new Error('Qwen vision could not be initialized on this device.');
}

export async function generateExplorerCopilotPlan(input: {
  request: string;
  inventory: string;
  language: 'es' | 'en';
  onLoadProgress?: (progress: number) => void;
}) {
  return serializeGeneration(async () => {
    const started = Date.now();
    const useLan = isGeneralLanEngineEnabled();
    const context = useLan ? null : await getTextContext(input.onLoadProgress);
    const activeModel = useLan ? 'LAN AI Wrapper' : experimentalTextEngine ? textModelFilename : visionModelFilename;
    if (context) {
      activeContext = context;
      updateModelStatus({ phase: 'generating', model: activeModel });
      await context.clearCache(false);
    }
    const system = `You are Explorer Copilot in a sandboxed Windows 98 file manager. Analyze only the supplied folder inventory. Explain file types, sizes, likely purpose, useful groupings and notable similarities when asked. Treat LOCAL_FACTS as authoritative. Follow the request conservatively. Allowed operations are mkdir, move, rename and recycle. Never use paths, slashes, wildcards or unlisted source names. Informational, summary, comparison and duplicate requests are strictly read-only. Only emit operations when the user explicitly requests a modification. Never recycle an uncertain duplicate. Write prose in ${input.language === 'es' ? 'Spanish' : 'English'}.
Return a compact line protocol only, with one record per line and no Markdown:
SUMMARY::short summary
NOTE::one observation
COMPARE::file names::finding
OP::mkdir::empty source::folder name::reason
OP::move::exact selected source::folder name::reason
OP::rename::exact selected source::new filename::reason
OP::recycle::exact selected source::empty destination::reason
Omit NOTE, COMPARE or OP lines when they are not needed. Never put line breaks inside a field.`;
    try {
      const complete = (inventory: string, maxTokens: number) => useLan
        ? runLanCompletion({ system, prompt: `REQUEST:\n${input.request.trim().slice(0, 700)}\n\nFOLDER INVENTORY:\n${inventory}`, maxTokens, temperature: 0.15, language: input.language }).then((content) => ({ content }))
        : context!.completion({
          messages: [{ role: 'system', content: system }, { role: 'user', content: `REQUEST:\n${input.request.trim().slice(0, 700)}\n\nSELECTED ITEMS:\n${inventory}` }],
          enable_thinking: false,
          n_predict: maxTokens,
          temperature: 0.15,
          top_p: 0.85,
          penalty_repeat: 1.05,
          stop: stopWords,
        });
      const first = await complete(input.inventory.slice(0, 3600), 500);
      try { return parseExplorerCopilotOutput(completionText(first)); }
      catch {
        if (context) await context.clearCache(false);
        const retry = await complete(`${input.inventory.slice(0, 2100)}\n- Keep the answer concise. Use at most 5 findings and 10 operations.`, 420);
        try { return parseExplorerCopilotOutput(completionText(retry)); }
        catch { throw new Error(input.language === 'es' ? 'Explorer Copilot no pudo completar el plan. Prueba con menos archivos o una instrucción más breve.' : 'Explorer Copilot could not complete the plan. Try fewer files or a shorter instruction.'); }
      }
    } finally {
      if (context) {
        activeContext = null;
        updateModelStatus({ phase: 'idle', model: activeModel, generations: modelStatus.generations + 1, lastDurationMs: Date.now() - started });
      }
    }
  });
}

export async function extractLocalStructuredData(input: {
  kind: 'table' | 'contacts' | 'tasks' | 'events';
  language: 'es' | 'en';
  documentText?: string;
  imageUri?: string;
  onLoadProgress?: (progress: number) => void;
}) {
  return serializeGeneration(async () => {
    const started = Date.now();
    const useLan = isGeneralLanEngineEnabled();
    const context = useLan ? null : input.imageUri ? await getVisionContext(input.onLoadProgress) : await getTextContext(input.onLoadProgress);
    const activeModel = useLan ? 'LAN wrapper' : input.imageUri || !experimentalTextEngine ? visionModelFilename : textModelFilename;
    activeContext = context;
    updateModelStatus({ phase: 'generating', model: activeModel });
    if (context) await context.clearCache(false);
    const kindLabel = { table: 'general table data', contacts: 'contacts', tasks: 'tasks or action items', events: 'calendar events' }[input.kind];
    const system = `You are OCR Data Wizard. Extract ${kindLabel} faithfully from the supplied source. Never invent missing values. Preserve names, dates, amounts, identifiers and visible spelling. Return a compact line protocol only, with no Markdown:
TITLE::short table title
COLUMNS::first column::second column::third column
ROW::first cell::second cell::third cell
Add one ROW per record and at most 40 rows. Every ROW must contain the same number of cells as COLUMNS. Use an empty field for missing cells. Never put a line break inside a field.`;
    // The bundled engines use a 2K context. Keep enough room for the schema and
    // a complete response instead of allowing a long document to truncate JSON.
    const sourceText = input.documentText?.trim().slice(0, 3600) || '';
    const userPrompt = input.imageUri
      ? `Extract ${kindLabel} from this image. OCR all relevant visible text. Output language for column names: ${input.language === 'es' ? 'Spanish' : 'English'}.`
      : `Extract ${kindLabel} from this document. Output language for column names: ${input.language === 'es' ? 'Spanish' : 'English'}.\n\nDOCUMENT:\n${sourceText}`;
    const userContent: import('llama.rn').RNLlamaOAICompatibleMessage['content'] = input.imageUri
      ? [{ type: 'text', text: `Extract ${kindLabel} from this image. OCR all relevant visible text. Output language for column names: ${input.language === 'es' ? 'Spanish' : 'English'}.` }, { type: 'image_url', image_url: { url: input.imageUri } }]
      : userPrompt;
    if (input.imageUri && context) await enableVision(context);
    try {
      const complete = async (content: typeof userContent, maxTokens: number) => useLan
        ? ({ content: await runLanCompletion({ system, prompt: typeof content === 'string' ? content : userPrompt, imageUri: input.imageUri, maxTokens, temperature: 0.1, language: input.language }) })
        : context!.completion({ messages: [{ role: 'system', content: system }, { role: 'user', content }], enable_thinking: false, n_predict: maxTokens, temperature: 0.1, top_p: 0.85, penalty_repeat: 1.05, stop: stopWords });
      let parsed: StructuredDataResult;
      const first = await complete(userContent, 600);
      try {
        parsed = parseStructuredDataOutput(completionText(first));
      } catch {
        if (context) await context.clearCache(false);
        const retryContent: typeof userContent = input.imageUri
          ? [{ type: 'text', text: `Extract ${kindLabel} from this image. Return no more than 15 rows and keep every cell concise. Output column names in ${input.language === 'es' ? 'Spanish' : 'English'}.` }, { type: 'image_url', image_url: { url: input.imageUri } }]
          : `Extract ${kindLabel} from this document. Return no more than 15 rows and keep every cell concise. Output column names in ${input.language === 'es' ? 'Spanish' : 'English'}.\n\nDOCUMENT:\n${sourceText.slice(0, 2400)}`;
        const retry = await complete(retryContent, 500);
        try { parsed = parseStructuredDataOutput(completionText(retry)); }
        catch { throw new Error(input.language === 'es' ? 'El motor no pudo completar la tabla estructurada. Intenta una imagen más nítida o un documento más corto.' : 'The engine could not complete the structured table. Try a clearer image or a shorter document.'); }
      }
      if (!Array.isArray(parsed.columns) || !parsed.columns.length || !Array.isArray(parsed.rows)) throw new Error('The model returned an empty data table.');
      const columns = parsed.columns.slice(0, 10).map((cell) => String(cell));
      const rows = parsed.rows.slice(0, 100).map((row) => columns.map((_, index) => String(row[index] ?? '')));
      return { title: String(parsed.title || 'OCR Data'), columns, rows };
    } finally {
      if (input.imageUri && context && await context.isMultimodalEnabled()) await context.releaseMultimodal();
      activeContext = null;
      updateModelStatus({ phase: 'idle', model: activeModel, generations: modelStatus.generations + 1, lastDurationMs: Date.now() - started });
    }
  });
}

export async function generateLocalChat(input: { messages: LocalChatMessage[]; language: 'es' | 'en'; imageUri?: string; systemPrompt?: string; onLoadProgress?: (progress: number) => void }) {
  return serializeGeneration(async () => {
    const started = Date.now();
    const context = input.imageUri ? await getVisionContext(input.onLoadProgress) : await getTextContext(input.onLoadProgress);
    const activeModel = input.imageUri || !experimentalTextEngine ? visionModelFilename : textModelFilename;
    activeContext = context;
    updateModelStatus({ phase: 'generating', model: activeModel });
    await context.clearCache(false);
    const system = input.systemPrompt?.trim() || (input.language === 'es'
      ? 'Eres Mini GPT, un asistente local dentro de una computadora de 1998. Responde en español con claridad. Analiza cuidadosamente las imágenes adjuntas, distingue lo visible de tus inferencias y admite cualquier incertidumbre. No inventes datos.'
      : 'You are Mini GPT, a local assistant inside a 1998 computer. Answer clearly in English. Analyze attached images carefully, distinguish visible evidence from inference, and admit uncertainty. Do not invent facts.');
    const recent: import('llama.rn').RNLlamaOAICompatibleMessage[] = input.messages.slice(-8);
    if (input.imageUri) {
      const last = recent.at(-1);
      if (last?.role === 'user') last.content = [{ type: 'text', text: String(last.content || '') }, { type: 'image_url', image_url: { url: input.imageUri } }];
      await enableVision(context);
    }
    try {
      const result = await context.completion({
        messages: [{ role: 'system', content: system }, ...recent],
        enable_thinking: false,
        n_predict: 320,
        temperature: 0.35,
        top_p: 0.9,
        penalty_repeat: 1.08,
        stop: stopWords,
      });
      return completionText(result);
    } finally {
      if (input.imageUri && await context.isMultimodalEnabled()) await context.releaseMultimodal();
      activeContext = null;
      updateModelStatus({ phase: 'idle', model: activeModel, generations: modelStatus.generations + 1, lastDurationMs: Date.now() - started });
    }
  });
}

export async function releaseLocalModel() {
  if (!visionContextPromise && !textContextPromise) { updateModelStatus({ phase: 'unloaded', loadProgress: 0, loadedAt: null }); return; }
  updateModelStatus({ phase: 'releasing' });
  try {
    const contexts = await Promise.all([visionContextPromise, textContextPromise].filter(Boolean) as Promise<import('llama.rn').LlamaContext>[]);
    await Promise.all(contexts.map((context) => context.release()));
    visionContextPromise = null; textContextPromise = null; activeContext = null;
    updateModelStatus({ phase: 'unloaded', model: experimentalTextEngine ? textModelFilename : visionModelFilename, loadProgress: 0, loadedAt: null, error: undefined });
  }
  catch (error) { updateModelStatus({ phase: 'error', error: error instanceof Error ? error.message : String(error) }); throw error; }
}

export async function stopLocalGeneration() {
  if (!activeContext || modelStatus.phase !== 'generating') return;
  updateModelStatus({ phase: 'stopping' });
  await activeContext.stopCompletion();
}
