export type WinampRemoteAction = 'music.play' | 'music.pause' | 'music.stop' | 'music.next' | 'music.previous';
type Listener = (action: WinampRemoteAction) => void;

const listeners = new Set<Listener>();
const pending: WinampRemoteAction[] = [];

export function requestWinampRemoteAction(action: WinampRemoteAction) {
  if (!listeners.size) pending.push(action);
  else listeners.forEach((listener) => listener(action));
}

export function subscribeWinampRemoteActions(listener: Listener) {
  listeners.add(listener);
  pending.splice(0).forEach(listener);
  return () => { listeners.delete(listener); };
}
