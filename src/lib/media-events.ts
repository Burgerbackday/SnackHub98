import AsyncStorage from '@react-native-async-storage/async-storage';

export type MediaOpenItem = { uri: string; name: string };
export type MediaOpenMode = 'replace' | 'append';
type Listener = (items: MediaOpenItem[], mode: MediaOpenMode) => void;
export type MediaPlayerTarget = 'music' | 'winamp';
const listeners = new Map<MediaPlayerTarget, Set<Listener>>([['music', new Set()], ['winamp', new Set()]]);
const pending = new Map<MediaPlayerTarget, { items: MediaOpenItem[]; mode: MediaOpenMode }>();
const DEFAULT_PLAYER_KEY = 'snack_hub_default_media_player_v1';
let defaultPlayer: MediaPlayerTarget = 'winamp';
let requestedTarget: MediaPlayerTarget | null = null;
let requestedMode: MediaOpenMode = 'replace';
const defaultListeners = new Set<(target: MediaPlayerTarget) => void>();
void AsyncStorage.getItem(DEFAULT_PLAYER_KEY).then((stored) => {
  if (stored === 'music' || stored === 'winamp') {
    defaultPlayer = stored;
    defaultListeners.forEach((listener) => listener(defaultPlayer));
  }
}).catch(() => undefined);
export function setMediaOpenTarget(target: MediaPlayerTarget, mode: MediaOpenMode = 'replace') { requestedTarget = target; requestedMode = mode; }
export function getMediaOpenTarget() { return requestedTarget ?? defaultPlayer; }
export function getMediaOpenMode() { return requestedMode; }
export function getDefaultMediaPlayer() { return defaultPlayer; }
export function setDefaultMediaPlayer(target: MediaPlayerTarget) {
  defaultPlayer = target;
  defaultListeners.forEach((listener) => listener(target));
  void AsyncStorage.setItem(DEFAULT_PLAYER_KEY, target);
}
export function subscribeDefaultMediaPlayer(listener: (target: MediaPlayerTarget) => void) {
  defaultListeners.add(listener); listener(defaultPlayer);
  return () => { defaultListeners.delete(listener); };
}
export function requestMediaOpen(uri: string, name: string) { requestMediaOpenMany([{ uri, name }]); }
export function requestMediaOpenMany(items: MediaOpenItem[]) {
  const target = requestedTarget ?? defaultPlayer;
  const mode = requestedMode;
  requestedTarget = null;
  requestedMode = 'replace';
  const targetListeners = listeners.get(target)!;
  if (!targetListeners.size) pending.set(target, { items, mode });
  else targetListeners.forEach((listener) => listener(items, mode));
}
export function onMediaOpen(target: MediaPlayerTarget, listener: Listener) {
  const targetListeners = listeners.get(target)!;
  targetListeners.add(listener);
  const queued = pending.get(target);
  if (queued) { pending.delete(target); listener(queued.items, queued.mode); }
  return () => { targetListeners.delete(listener); };
}
