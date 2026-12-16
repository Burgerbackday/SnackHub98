import { requireOptionalNativeModule } from 'expo-modules-core';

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

type NativeAppleLanDiscovery = {
  scan(serviceTypes: string[], timeoutMs: number): Promise<AppleLanService[]>;
  cancelAll(): void;
  getLocalAddresses(): string[];
};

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
