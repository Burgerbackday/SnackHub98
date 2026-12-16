import { requireOptionalNativeModule } from 'expo-modules-core';

export type ProcessedCameraEffect = 'vintage' | 'vhs';

type NativeRetroCameraProcessor = {
  processPhoto(inputUri: string, outputUri: string, effect: ProcessedCameraEffect): Promise<string>;
  processVideo(inputUri: string, outputUri: string, effect: ProcessedCameraEffect): Promise<string>;
  setFrameRate(facing: 'front' | 'back', fps: number): Promise<boolean>;
};

const nativeModule = requireOptionalNativeModule<NativeRetroCameraProcessor>('RetroCameraProcessor');

export const isRetroCameraProcessorAvailable = () => Boolean(nativeModule);

export function processRetroPhoto(inputUri: string, outputUri: string) {
  if (!nativeModule) return Promise.reject(new Error('Vintage camera processor is unavailable in this build.'));
  return nativeModule.processPhoto(inputUri, outputUri, 'vintage');
}

export function processRetroVideo(inputUri: string, outputUri: string) {
  if (!nativeModule) return Promise.reject(new Error('Vintage camera processor is unavailable in this build.'));
  return nativeModule.processVideo(inputUri, outputUri, 'vintage');
}

export function processCameraPhoto(inputUri: string, outputUri: string, effect: ProcessedCameraEffect) {
  if (!nativeModule) return Promise.reject(new Error('Camera effect processor is unavailable in this build.'));
  return nativeModule.processPhoto(inputUri, outputUri, effect);
}

export function processCameraVideo(inputUri: string, outputUri: string, effect: ProcessedCameraEffect) {
  if (!nativeModule) return Promise.reject(new Error('Camera effect processor is unavailable in this build.'));
  return nativeModule.processVideo(inputUri, outputUri, effect);
}

export function setRetroCameraFrameRate(facing: 'front' | 'back', fps: number) {
  return nativeModule?.setFrameRate(facing, fps) ?? Promise.resolve(false);
}
