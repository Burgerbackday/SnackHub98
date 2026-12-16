type NavigateListener = (uri: string) => void;
const listeners = new Set<NavigateListener>();
let pendingUri: string | null = null;

export function requestFileManagerNavigate(uri: string) {
  pendingUri = listeners.size ? null : uri;
  listeners.values().next().value?.(uri);
}
export function onFileManagerNavigate(listener: NavigateListener) {
  listeners.add(listener);
  if (pendingUri) { const uri = pendingUri; pendingUri = null; listener(uri); }
  return () => { listeners.delete(listener); };
}
