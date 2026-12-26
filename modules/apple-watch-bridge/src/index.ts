import { NativeModule, requireNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

export type WatchAction = {
  action: string;
  queued?: boolean;
  path?: string;
  prompt?: string;
  command?: string;
  process?: string;
};

type WatchStatus = {
  supported: boolean;
  state?: string;
  reachable?: boolean;
  paired?: boolean;
  watchAppInstalled?: boolean;
};

export type WatchMusicState = {
  title: string;
  artist?: string;
  playing: boolean;
  position?: number;
  duration?: number;
  playlistCount?: number;
  playlistIndex?: number;
};

declare class AppleWatchBridgeNative extends NativeModule<{
  onWatchAction(event: WatchAction): void;
  onWatchStatus(event: WatchStatus): void;
}> {
  activate(): Promise<WatchStatus>;
  getStatus(): WatchStatus;
  updateMusicState(state: WatchMusicState): void;
}

const nativeModule = requireNativeModule<AppleWatchBridgeNative>('AppleWatchBridge');

export function activateWatchBridge() { return nativeModule.activate(); }
export function getWatchBridgeStatus() { return nativeModule.getStatus(); }
export function updateWatchMusicState(state: WatchMusicState) { nativeModule.updateMusicState(state); }
export function subscribeWatchActions(listener: (event: WatchAction) => void): EventSubscription {
  return nativeModule.addListener('onWatchAction', listener);
}
