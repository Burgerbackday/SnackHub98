import { File, Paths } from 'expo-file-system';

const stateFile = new File(Paths.document, 'snack-hub-desktop.json');
let lastSerializedState: string | null = null;

export async function loadDesktopState<T>() {
  if (!stateFile.exists) return null;
  try {
    const serialized = await stateFile.text();
    lastSerializedState = serialized;
    return JSON.parse(serialized) as T;
  } catch { return null; }
}

export function saveDesktopState(value: unknown) {
  try {
    const serialized = JSON.stringify(value);
    if (serialized === lastSerializedState) return;
    if (!stateFile.exists) stateFile.create();
    stateFile.write(serialized);
    lastSerializedState = serialized;
  } catch { /* A failed preference save must not stop the desktop. */ }
}
