import { requireOptionalNativeModule } from 'expo-modules-core';

export type AppleMusicRemoteState = {
  available: boolean;
  authorization: 'notDetermined' | 'denied' | 'restricted' | 'authorized' | 'unknown';
  playing: boolean;
  title: string;
  artist: string;
  album: string;
  duration: number;
  position: number;
  artworkDataUrl?: string;
};

type NativeAppleMusicRemote = {
  requestAuthorization(): Promise<AppleMusicRemoteState['authorization']>;
  getState(): Promise<AppleMusicRemoteState>;
  play(): Promise<void>;
  pause(): Promise<void>;
  skipToNext(): Promise<void>;
  skipToPrevious(): Promise<void>;
  seek(position: number): Promise<void>;
};

const nativeModule = requireOptionalNativeModule<NativeAppleMusicRemote>('AppleMusicRemote');

const unavailable: AppleMusicRemoteState = {
  available: false,
  authorization: 'unknown',
  playing: false,
  title: '',
  artist: '',
  album: '',
  duration: 0,
  position: 0,
};

export const isAppleMusicRemoteAvailable = () => Boolean(nativeModule);
export const requestAppleMusicAuthorization = () => nativeModule?.requestAuthorization() ?? Promise.resolve('unknown' as const);
export const getAppleMusicRemoteState = () => nativeModule?.getState() ?? Promise.resolve(unavailable);
export const playAppleMusic = () => nativeModule?.play() ?? Promise.resolve();
export const pauseAppleMusic = () => nativeModule?.pause() ?? Promise.resolve();
export const nextAppleMusicTrack = () => nativeModule?.skipToNext() ?? Promise.resolve();
export const previousAppleMusicTrack = () => nativeModule?.skipToPrevious() ?? Promise.resolve();
export const seekAppleMusic = (position: number) => nativeModule?.seek(position) ?? Promise.resolve();
