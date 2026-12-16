import AsyncStorage from '@react-native-async-storage/async-storage';

export type MediaVisualization = 'fractal' | 'alchemy' | 'alchemy2' | 'warlock' | 'vision' | 'none';

const STORAGE_KEY = 'snack_hub_media_player_settings_v1';
let visualization: MediaVisualization = 'alchemy';
let hydrated = false;
let hydration: Promise<void> | null = null;
const listeners = new Set<(value: MediaVisualization) => void>();

function notify() {
  listeners.forEach((listener) => listener(visualization));
}

function hydrate() {
  if (hydrated) return Promise.resolve();
  if (!hydration) {
    hydration = AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (stored === 'fractal' || stored === 'alchemy' || stored === 'alchemy2' || stored === 'warlock' || stored === 'vision' || stored === 'none') visualization = stored;
      })
      .catch(() => undefined)
      .finally(() => {
        hydrated = true;
        notify();
      });
  }
  return hydration;
}

export function getMediaVisualization() {
  void hydrate();
  return visualization;
}

export function setMediaVisualization(value: MediaVisualization) {
  visualization = value;
  notify();
  void AsyncStorage.setItem(STORAGE_KEY, value);
}

export function subscribeMediaVisualization(listener: (value: MediaVisualization) => void) {
  listeners.add(listener);
  listener(visualization);
  void hydrate();
  return () => { listeners.delete(listener); };
}
