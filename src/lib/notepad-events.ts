type OpenListener = (uri: string) => void;
type SavedListener = () => void;

const openListeners = new Set<OpenListener>();
const savedListeners = new Set<SavedListener>();
let pendingUri: string | null = null;

export function requestNotepadOpen(uri: string) {
  pendingUri = openListeners.size ? null : uri;
  openListeners.forEach((listener) => listener(uri));
}

export function onNotepadOpen(listener: OpenListener) {
  openListeners.add(listener);
  if (pendingUri) {
    const uri = pendingUri;
    pendingUri = null;
    listener(uri);
  }
  return () => { openListeners.delete(listener); };
}

export function publishNotepadSaved() {
  savedListeners.forEach((listener) => listener());
}

export function onNotepadSaved(listener: SavedListener) {
  savedListeners.add(listener);
  return () => { savedListeners.delete(listener); };
}
