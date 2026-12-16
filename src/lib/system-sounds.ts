import { createAudioPlayer, preload, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSystemVolume } from './system-volume';

export type SystemSound = 'startup' | 'notify' | 'error' | 'tada' | 'click';
export type SystemSoundSettings = Record<SystemSound, boolean>;

const SETTINGS_KEY = 'snack-hub-system-sounds-v1';
const defaultSettings: SystemSoundSettings = { startup: true, notify: true, error: true, tada: true, click: true };
let soundSettings = { ...defaultSettings };
const settingsListeners = new Set<(settings: SystemSoundSettings) => void>();
const settingsReady = AsyncStorage.getItem(SETTINGS_KEY).then((stored) => {
  if (stored) soundSettings = { ...defaultSettings, ...(JSON.parse(stored) as Partial<SystemSoundSettings>) };
  settingsListeners.forEach((listener) => listener({ ...soundSettings }));
}).catch(() => undefined);

const sources: Record<SystemSound, number> = {
  startup: require('../../assets/audio/win98/startup.wav'),
  notify: require('../../assets/audio/win98/notify.wav'),
  error: require('../../assets/audio/win98/error.wav'),
  tada: require('../../assets/audio/win98/tada.wav'),
  click: require('../../assets/audio/hub-retro-click.wav'),
};

const players: Partial<Record<SystemSound, AudioPlayer>> = {};
let audioModeReady: Promise<void> | null = null;

// Decode the short PCM assets before the first logon or task completion. Keeping
// one player per sound also avoids replacing a source while another app is using
// the shared iOS audio session.
const preloadReady = Promise.all(Object.values(sources).map((source) => preload(source).catch(() => undefined)));

export function configureSystemSounds() {
  audioModeReady ??= setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'mixWithOthers',
  });
  return audioModeReady;
}

export function getSystemSoundSettings() {
  return { ...soundSettings };
}

export function subscribeSystemSoundSettings(listener: (settings: SystemSoundSettings) => void) {
  settingsListeners.add(listener);
  listener({ ...soundSettings });
  return () => { settingsListeners.delete(listener); };
}

export function setSystemSoundEnabled(sound: SystemSound, enabled: boolean) {
  soundSettings = { ...soundSettings, [sound]: enabled };
  settingsListeners.forEach((listener) => listener({ ...soundSettings }));
  void AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(soundSettings));
}

function playerFor(sound: SystemSound) {
  players[sound] ??= createAudioPlayer(sources[sound], {
    keepAudioSessionActive: true,
    preferredForwardBufferDuration: 8,
  });
  return players[sound];
}

export async function playSystemSound(sound: SystemSound) {
  try {
    await settingsReady;
    if (!soundSettings[sound]) return;
    await configureSystemSounds();
    await preloadReady;
    const player = playerFor(sound);
    const volume = getSystemVolume();
    player.volume = volume.level;
    player.muted = volume.muted;
    await player.seekTo(0);
    player.play();
  } catch {
    // A system cue must never make the foreground task fail.
  }
}
