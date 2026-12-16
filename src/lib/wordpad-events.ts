type OpenListener = (uri: string) => void;
type SavedListener = () => void;

const openListeners = new Set<OpenListener>();
const savedListeners = new Set<SavedListener>();
let pendingUri: string | null = null;

export function requestWordPadOpen(uri: string) { pendingUri = openListeners.size ? null : uri; openListeners.forEach((listener) => listener(uri)); }
export function onWordPadOpen(listener: OpenListener) { openListeners.add(listener); if (pendingUri) { const uri = pendingUri; pendingUri = null; listener(uri); } return () => { openListeners.delete(listener); }; }
export function publishWordPadSaved() { savedListeners.forEach((listener) => listener()); }
export function onWordPadSaved(listener: SavedListener) { savedListeners.add(listener); return () => { savedListeners.delete(listener); }; }
