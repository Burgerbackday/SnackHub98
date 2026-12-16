export type AiEngineMode = 'local-standard' | 'local-experimental' | 'lan';
export type AiEngineConfig = { mode: AiEngineMode; lanEndpoint: string };

let config: AiEngineConfig = { mode: 'local-standard', lanEndpoint: '' };
const listeners = new Set<(config: AiEngineConfig) => void>();

function cleanEndpoint(endpoint: string) {
  const value = endpoint.trim().replace(/\/+$/, '');
  if (!value) return '';
  return /^https?:\/\//i.test(value) ? value : `http://${value}`;
}

export function getAiEngineConfig() { return { ...config }; }
export function setAiEngineConfig(next: Partial<AiEngineConfig>) {
  const updated = { ...config, ...next, ...(typeof next.lanEndpoint === 'string' ? { lanEndpoint: cleanEndpoint(next.lanEndpoint) } : {}) };
  if (updated.mode === config.mode && updated.lanEndpoint === config.lanEndpoint) return;
  config = updated;
  listeners.forEach((listener) => listener({ ...config }));
}
export function subscribeAiEngineConfig(listener: (config: AiEngineConfig) => void) {
  listeners.add(listener); listener({ ...config });
  return () => { listeners.delete(listener); };
}

export function getLanEndpoint() { return config.lanEndpoint || null; }
export function setLanEndpoint(endpoint: string) { setAiEngineConfig({ lanEndpoint: endpoint }); }
export function subscribeLanEndpoint(listener: (endpoint: string) => void) {
  return subscribeAiEngineConfig((value) => { if (value.lanEndpoint) listener(value.lanEndpoint); });
}
