import {
  respondToSnackHubHostRequest,
  startSnackHubHost,
  stopSnackHubHost,
  subscribeSnackHubHostActivity,
  subscribeSnackHubHostRequests,
  type SnackHubHostRequest,
} from 'apple-lan-discovery';
import { generateLocalChat, getLocalModelStatus } from './local-llm';
import type { LocalChatMessage } from './local-llm';
import { playSystemSound, type SystemSound } from './system-sounds';

type WireMessage = { role?: unknown; content?: unknown };
type WireRequest = {
  messages?: WireMessage[];
  prompt?: unknown;
  system?: unknown;
  systemPrompt?: unknown;
  language?: unknown;
};

let active = false;
let requestSubscription: { remove(): void } | null = null;
let activitySubscription: { remove(): void } | null = null;
const lastCue = new Map<string, number>();

function playLanCue(key: string, sound: SystemSound, cooldownMs = 1200) {
  const now = Date.now();
  if (now - (lastCue.get(key) ?? 0) < cooldownMs) return;
  lastCue.set(key, now);
  void playSystemSound(sound);
}

function response(id: string, status: number, value: object) {
  respondToSnackHubHostRequest(id, status, JSON.stringify(value));
}

async function handleRequest(event: SnackHubHostRequest) {
  try {
    const wire = JSON.parse(event.body || '{}') as WireRequest;
    const messages: LocalChatMessage[] = event.path === '/api/generate'
      ? [{ role: 'user' as const, content: String(wire.prompt ?? '') }]
      : (Array.isArray(wire.messages) ? wire.messages : []).flatMap((message) => {
          if (message.role !== 'user' && message.role !== 'assistant') return [];
          if (typeof message.content !== 'string') return [];
          return [{ role: message.role, content: message.content } as LocalChatMessage];
        });
    if (!messages.length || !messages.some((message) => message.role === 'user' && message.content.trim())) {
      response(event.id, 400, { error: 'A user message is required.' });
      return;
    }
    const content = await generateLocalChat({
      messages,
      language: wire.language === 'es' ? 'es' : 'en',
      systemPrompt: typeof wire.system === 'string' ? wire.system : typeof wire.systemPrompt === 'string' ? wire.systemPrompt : undefined,
    });
    response(event.id, 200, {
      content,
      model: getLocalModelStatus().model,
      shared: true,
      protocolVersion: 1,
    });
    playLanCue('request-complete', 'notify', 1400);
  } catch (error) {
    response(event.id, 500, { error: error instanceof Error ? error.message : String(error) });
    playLanCue('request-error', 'error', 1600);
  }
}

export async function activateSnackHubLLMHost() {
  if (active) return () => undefined;
  active = true;
  requestSubscription = subscribeSnackHubHostRequests((request) => { void handleRequest(request); });
  activitySubscription = subscribeSnackHubHostActivity((activity) => {
    if (activity.kind === 'handshake') playLanCue('handshake', 'tada', 1800);
    else playLanCue('lan-error', 'error', 1800);
  });
  try {
    await startSnackHubHost({ name: 'Panes98 Plus! LLM', model: getLocalModelStatus().model });
    playLanCue('host-published', 'notify', 2500);
  } catch (error) {
    active = false;
    requestSubscription?.remove();
    requestSubscription = null;
    activitySubscription?.remove();
    activitySubscription = null;
    playLanCue('host-start-error', 'error', 2500);
    throw error;
  }
  return () => {
    if (!active) return;
    active = false;
    requestSubscription?.remove();
    requestSubscription = null;
    activitySubscription?.remove();
    activitySubscription = null;
    stopSnackHubHost();
  };
}
