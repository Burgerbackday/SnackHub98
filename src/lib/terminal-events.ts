export type TerminalEvent = { command: string; output: string; error?: boolean; cSource?: string };
const listeners = new Set<(event: TerminalEvent) => void>();
const pending: TerminalEvent[] = [];

export function publishTerminalEvent(event: TerminalEvent) {
  if (!listeners.size) pending.push(event);
  listeners.forEach((listener) => listener(event));
}

export function subscribeTerminalEvents(listener: (event: TerminalEvent) => void) {
  listeners.add(listener);
  pending.splice(0).forEach(listener);
  return () => { listeners.delete(listener); };
}
