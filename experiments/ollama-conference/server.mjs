import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
const port = Number(process.env.PORT || 4174);
const host = process.env.HOST || '127.0.0.1';
const ollamaUrl = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const defaultModel = process.env.OLLAMA_MODEL || 'qwen3-vl:2b';
const enableThinking = String(process.env.OLLAMA_THINKING || 'false').toLowerCase() === 'true';
const directory = path.dirname(fileURLToPath(import.meta.url));

app.use(express.json({ limit: '24mb' }));
app.use((_request, response, next) => {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Headers', 'content-type');
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (_request.method === 'OPTIONS') return response.sendStatus(204);
  next();
});
app.use(express.static(path.join(directory, 'public')));

app.get('/api/config', (_request, response) => {
  response.json({ model: defaultModel, ollamaUrl, thinking: enableThinking });
});

app.get('/api/health', async (_request, response) => {
  try {
    const result = await fetch(`${ollamaUrl}/api/tags`);
    if (!result.ok) throw new Error(`Ollama respondió ${result.status}`);
    const data = await result.json();
    response.json({ ok: true, model: defaultModel, installed: data.models?.some((item) => item.name === defaultModel) ?? false, thinking: enableThinking });
  } catch (error) {
    response.status(503).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

app.post('/api/conference-turn', async (request, response) => {
  const { model = defaultModel, system, prompt, choices, temperature = 0.2 } = request.body ?? {};
  if (typeof system !== 'string' || typeof prompt !== 'string') {
    return response.status(400).json({ error: 'system y prompt son obligatorios' });
  }

  try {
    const result = await fetch(`${ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        think: enableThinking,
        keep_alive: '10m',
        format: Array.isArray(choices) && choices.length > 1 ? {
          type: 'object',
          properties: {
            choice: { type: 'string', enum: choices },
            confidence: { type: 'number', minimum: 0, maximum: 1 },
            reason: { type: 'string' },
            risk: { type: 'string' },
          },
          required: ['choice', 'confidence', 'reason', 'risk'],
          additionalProperties: false,
        } : 'json',
        options: { temperature, num_ctx: 2048, num_predict: 190, top_p: 0.9 },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
      }),
    });
    const data = await result.json();
    if (!result.ok) throw new Error(data.error || `Ollama respondió ${result.status}`);
    response.json({ content: data.message?.content ?? '', metrics: { totalDuration: data.total_duration, promptTokens: data.prompt_eval_count, outputTokens: data.eval_count } });
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

app.post('/api/chat', async (request, response) => {
  const { model = defaultModel, messages, language = 'es', system: requestedSystem } = request.body ?? {};
  if (!Array.isArray(messages) || messages.length === 0) return response.status(400).json({ error: 'messages es obligatorio' });
  const cleanMessages = messages.slice(-8).filter((item) => item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string').map((item) => ({ role: item.role, content: item.content.slice(0, 2000) }));
  const system = typeof requestedSystem === 'string' && requestedSystem.trim() ? requestedSystem.trim().slice(0, 4000) : language === 'en'
    ? 'You are Mini GPT, a tiny assistant inside a 1998 computer. Answer clearly and briefly. Admit when you do not know and do not invent facts.'
    : 'Eres Mini GPT, un asistente pequeño dentro de una computadora de 1998. Responde en español, con claridad y brevedad. Admite cuando no sabes algo y no inventes datos.';
  try {
    const result = await fetch(`${ollamaUrl}/api/chat`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model, stream: false, think: enableThinking, keep_alive: '10m', options: { temperature: 0.45, num_ctx: 1536, num_predict: 220, top_p: 0.9, repeat_penalty: 1.12 }, messages: [{ role: 'system', content: system }, ...cleanMessages] }),
    });
    const data = await result.json();
    if (!result.ok) throw new Error(data.error || `Ollama respondió ${result.status}`);
    response.json({ content: data.message?.content ?? '', metrics: { totalDuration: data.total_duration, promptTokens: data.prompt_eval_count, outputTokens: data.eval_count } });
  } catch (error) {
    response.status(502).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

app.post('/api/generate', async (request, response) => {
  const { model = defaultModel, system, prompt, image, options = {} } = request.body ?? {};
  if (typeof system !== 'string' || typeof prompt !== 'string') return response.status(400).json({ error: 'system and prompt are required' });
  const userMessage = { role: 'user', content: prompt.slice(0, 14_000), ...(typeof image === 'string' && image.length ? { images: [image] } : {}) };
  try {
    const result = await fetch(`${ollamaUrl}/api/chat`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model, stream: false, think: enableThinking, keep_alive: '10m', options: { temperature: Number(options.temperature ?? 0.2), num_ctx: Math.min(8192, Number(options.num_ctx ?? 4096)), num_predict: Math.min(2200, Number(options.num_predict ?? 600)), top_p: 0.9, repeat_penalty: 1.05 }, messages: [{ role: 'system', content: system.slice(0, 8000) }, userMessage] }),
    });
    const data = await result.json();
    if (!result.ok) throw new Error(data.error || `Ollama responded ${result.status}`);
    response.json({ content: data.message?.content ?? '', metrics: { totalDuration: data.total_duration, promptTokens: data.prompt_eval_count, outputTokens: data.eval_count } });
  } catch (error) { response.status(502).json({ error: error instanceof Error ? error.message : String(error) }); }
});

app.listen(port, host, () => {
  console.log(`Qwen conference wrapper: http://${host}:${port}`);
  console.log(`Modelo: ${defaultModel} · Ollama: ${ollamaUrl} · Razonamiento: ${enableThinking ? 'activado' : 'desactivado'}`);
});
