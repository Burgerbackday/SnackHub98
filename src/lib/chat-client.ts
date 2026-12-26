import type { LocalChatMessage } from './local-llm';
import { getAiEngineConfig } from './network-config';
import { anomalySystemPrompt } from './burning-one-anomaly';

export async function runMiniChat(input: {
  endpoint: string;
  model: string;
  messages: LocalChatMessage[];
  language: 'es' | 'en';
  imageUri?: string;
  systemPrompt?: string;
  onLoadProgress?: (progress: number) => void;
  anomalyExposure?: number;
}) {
  const anomaly = anomalySystemPrompt(input.anomalyExposure ?? 0, input.language);
  if (anomaly) input = { ...input, systemPrompt: [input.systemPrompt, anomaly].filter(Boolean).join('\n\n') };
  const general = getAiEngineConfig();
  if (general.mode === 'lan' && general.lanEndpoint) input = { ...input, endpoint: general.lanEndpoint };
  if (input.endpoint.startsWith('local://')) {
    const { generateLocalChat } = await import('./local-llm');
    return generateLocalChat({ messages: input.messages, language: input.language, imageUri: input.imageUri, systemPrompt: input.systemPrompt, onLoadProgress: input.onLoadProgress });
  }

  if (input.imageUri) {
    const { runLanCompletion } = await import('./lan-llm');
    const recent = input.messages.slice(-8).map((message) => `${message.role.toUpperCase()}: ${message.content}`).join('\n');
    return runLanCompletion({ system: [input.language === 'es' ? 'Eres Mini GPT. Responde en español y analiza fielmente la imagen.' : 'You are Mini GPT. Answer in English and analyze the image faithfully.', input.systemPrompt].filter(Boolean).join('\n\n'), prompt: recent, imageUri: input.imageUri, model: input.model, language: input.language });
  }

  let endpoint = input.endpoint.trim().replace(/\/$/, '');
  if (!/^https?:\/\//i.test(endpoint)) endpoint = `http://${endpoint}`;
  let requestUrl: string;
  try {
    requestUrl = new URL('/api/chat', `${endpoint}/`).toString();
  } catch {
    throw new Error(input.language === 'es' ? 'Dirección LAN inválida. Usa, por ejemplo, http://192.168.1.25:4173' : 'Invalid LAN address. For example: http://192.168.1.25:4173');
  }
  const response = await fetch(requestUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages: input.messages, language: input.language, system: input.systemPrompt }),
  });
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) throw new Error(input.language === 'es' ? `El wrapper LAN no respondió como Mini GPT (${response.status}). Revisa ${endpoint}.` : `The LAN wrapper did not answer as Mini GPT (${response.status}). Check ${endpoint}.`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `El wrapper respondió ${response.status}`);
  return String(data.content || '').trim();
}
