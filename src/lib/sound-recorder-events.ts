type SoundRecorderListener = (uri: string, name: string) => void;

const listeners = new Set<SoundRecorderListener>();
let pending: { uri: string; name: string } | null = null;

export function requestSoundRecorderOpen(uri: string, name: string) {
  pending = listeners.size ? null : { uri, name };
  listeners.forEach((listener) => listener(uri, name));
}

export function onSoundRecorderOpen(listener: SoundRecorderListener) {
  listeners.add(listener);
  if (pending) {
    const item = pending;
    pending = null;
    listener(item.uri, item.name);
  }
  return () => { listeners.delete(listener); };
}
