import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';

export type WinampAudioState = {
  loaded: boolean;
  playing: boolean;
  ended: boolean;
  duration: number;
  currentTime: number;
  sampleRate: number;
  channels: number;
  format: string;
};

type WinampEvents = {
  onSpectrum(event: { bands: number[]; peak: number }): void;
  onPlaybackEnded(event: { ended: boolean }): void;
};

type NativeWinampAudioEngine = {
  load(uri: string): Promise<WinampAudioState>;
  play(): Promise<void>;
  pause(): Promise<void>;
  stop(): Promise<void>;
  unload(): Promise<void>;
  seek(seconds: number): Promise<void>;
  getState(): Promise<WinampAudioState>;
  setEqualizer(enabled: boolean, values: number[]): void;
  setVolume(volume: number, muted: boolean): void;
  setBalance(balance: number): void;
  addListener<K extends keyof WinampEvents>(eventName: K, listener: WinampEvents[K]): EventSubscription;
};

const nativeModule = requireOptionalNativeModule<NativeWinampAudioEngine>('WinampAudioEngine');

export const isWinampAudioEngineAvailable = () => Boolean(nativeModule);
export const loadWinampAudio = (uri: string) => nativeModule?.load(uri) ?? Promise.reject(new Error('The native Winamp audio engine is unavailable.'));
export const playWinampAudio = () => nativeModule?.play() ?? Promise.resolve();
export const pauseWinampAudio = () => nativeModule?.pause() ?? Promise.resolve();
export const stopWinampAudio = () => nativeModule?.stop() ?? Promise.resolve();
export const unloadWinampAudio = () => nativeModule?.unload() ?? Promise.resolve();
export const seekWinampAudio = (seconds: number) => nativeModule?.seek(seconds) ?? Promise.resolve();
export const getWinampAudioState = () => nativeModule?.getState() ?? Promise.resolve({ loaded: false, playing: false, ended: false, duration: 0, currentTime: 0, sampleRate: 0, channels: 0, format: '' });
export const setWinampEqualizer = (enabled: boolean, values: number[]) => nativeModule?.setEqualizer(enabled, values);
export const setWinampVolume = (volume: number, muted: boolean) => nativeModule?.setVolume(volume, muted);
export const setWinampBalance = (balance: number) => nativeModule?.setBalance(balance);
export const subscribeWinampSpectrum = (listener: WinampEvents['onSpectrum']): EventSubscription | null => nativeModule?.addListener('onSpectrum', listener) ?? null;
export const subscribeWinampPlaybackEnded = (listener: WinampEvents['onPlaybackEnded']): EventSubscription | null => nativeModule?.addListener('onPlaybackEnded', listener) ?? null;
