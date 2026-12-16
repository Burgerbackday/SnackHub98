import { requireOptionalNativeModule } from 'expo-modules-core';

export type DeviceSystemSnapshot = {
  thermalState: 'nominal' | 'fair' | 'serious' | 'critical' | 'unknown';
  processorCount: number;
  activeProcessorCount: number;
  physicalMemory: number;
  systemUptime: number;
  lowPowerMode: boolean;
};

type NativeDeviceTelemetry = { getSystemSnapshot(): DeviceSystemSnapshot };
const nativeModule = requireOptionalNativeModule<NativeDeviceTelemetry>('DeviceTelemetry');

export function getNativeSystemSnapshot(): DeviceSystemSnapshot | null {
  return nativeModule?.getSystemSnapshot() ?? null;
}
