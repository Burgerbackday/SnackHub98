import { NativeModule, requireOptionalNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

export type AppleLanService = {
  id: string;
  name: string;
  type: string;
  domain: string;
  host: string;
  port: number;
  addresses: string[];
  appleDevice: boolean;
  hostCapable: boolean;
};

export type SnackHubHostRequest = {
  id: string;
  path: '/api/chat' | '/api/generate';
  method: string;
  body: string;
};

export type SnackHubHostState = {
  running: boolean;
  port?: number;
  service?: string;
  protocolVersion?: number;
  model?: string;
};

export type SnackHubHostActivity = {
  kind: 'handshake' | 'unauthorized' | 'error';
  path?: string;
  detail?: string;
};

declare class NativeAppleLanDiscovery extends NativeModule<{
  onHostRequest(event: SnackHubHostRequest): void;
  onHostState(event: SnackHubHostState): void;
  onHostActivity(event: SnackHubHostActivity): void;
}> {
  scan(serviceTypes: string[], timeoutMs: number): Promise<AppleLanService[]>;
  cancelAll(): void;
  getLocalAddresses(): string[];
  startHost(options: { name: string; model: string }): Promise<SnackHubHostState>;
  respondToHostRequest(id: string, status: number, body: string): void;
  stopHost(): void;
  getHostState(): SnackHubHostState;
}

const nativeModule = requireOptionalNativeModule<NativeAppleLanDiscovery>('AppleLanDiscovery');

export async function scanAppleLan(serviceTypes: string[], timeoutMs = 3500) {
  if (!nativeModule) return [] as AppleLanService[];
  return nativeModule.scan(serviceTypes, timeoutMs);
}

export function cancelAppleLanScans() {
  nativeModule?.cancelAll();
}

export function getAppleLanLocalAddresses() {
  return nativeModule?.getLocalAddresses() ?? [];
}

export function startSnackHubHost(options: { name: string; model: string }) {
  return nativeModule?.startHost(options) ?? Promise.resolve<SnackHubHostState>({ running: false });
}

export function respondToSnackHubHostRequest(id: string, status: number, body: string) {
  nativeModule?.respondToHostRequest(id, status, body);
}

export function stopSnackHubHost() { nativeModule?.stopHost(); }
export function getSnackHubHostState() { return nativeModule?.getHostState() ?? { running: false }; }

export function subscribeSnackHubHostRequests(listener: (event: SnackHubHostRequest) => void): EventSubscription | null {
  return nativeModule?.addListener('onHostRequest', listener) ?? null;
}

export function subscribeSnackHubHostState(listener: (event: SnackHubHostState) => void): EventSubscription | null {
  return nativeModule?.addListener('onHostState', listener) ?? null;
}

export function subscribeSnackHubHostActivity(listener: (event: SnackHubHostActivity) => void): EventSubscription | null {
  return nativeModule?.addListener('onHostActivity', listener) ?? null;
}
