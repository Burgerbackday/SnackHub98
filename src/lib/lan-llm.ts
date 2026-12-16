import { File } from 'expo-file-system';
import { getAiEngineConfig } from './network-config';

export function isGeneralLanEngineEnabled() {
  const config = getAiEngineConfig();
  return config.mode === 'lan' && !!config.lanEndpoint;
}

export async function runLanCompletion(input: { system: string; prompt: string; model?: string; imageUri?: string; maxTokens?: number; temperature?: number; language?: 'es' | 'en' }) {
  const { lanEndpoint } = getAiEngineConfig();
  if (!lanEndpoint) throw new Error(input.language === 'es' ? 'Configura la dirección del wrapper LAN en AI Engine Wizard.' : 'Configure the LAN wrapper address in AI Engine Wizard.');
  const image = input.imageUri ? await new File(input.imageUri).base64() : undefined;
  const response = await fetch(`${lanEndpoint}/api/generate`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: input.model, system: input.system, prompt: input.prompt, image, options: { temperature: input.temperature ?? 0.2, num_predict: input.maxTokens ?? 600, num_ctx: 4096 } }),
  });
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) throw new Error(`LAN wrapper returned ${response.status} without JSON.`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `LAN wrapper returned ${response.status}.`);
  return String(data.content || '').trim();
}
