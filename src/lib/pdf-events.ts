type OpenListener = (uri: string, name?: string) => void;

const openListeners = new Set<OpenListener>();
let pendingFile: { uri: string; name?: string } | null = null;

export function requestPdfOpen(uri: string, name?: string) {
  if (openListeners.size === 0) pendingFile = { uri, name };
  else openListeners.forEach((listener) => listener(uri, name));
}

export function onPdfOpen(listener: OpenListener) {
  openListeners.add(listener);
  if (pendingFile) {
    const file = pendingFile;
    pendingFile = null;
    listener(file.uri, file.name);
  }
  return () => { openListeners.delete(listener); };
}
