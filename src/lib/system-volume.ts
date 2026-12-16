export type SystemVolume = { level: number; muted: boolean };
let state: SystemVolume = { level: 0.7, muted: false };
const listeners = new Set<(value: SystemVolume) => void>();
export function getSystemVolume() { return state; }
export function setSystemVolume(next: Partial<SystemVolume>) {
  const updated = { ...state, ...next, level: Math.max(0, Math.min(1, next.level ?? state.level)) };
  if (updated.level === state.level && updated.muted === state.muted) return;
  state = updated;
  listeners.forEach((listener) => listener(state));
}
export function subscribeSystemVolume(listener: (value: SystemVolume) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
