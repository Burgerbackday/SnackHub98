import type { ComponentType } from 'react';
import type { AppId, AppLanguage } from './catalog';
export const OcrDataWizardApp: ComponentType<{ language: AppLanguage; experimentalTextEngine: boolean; aiEngineMode: import('../lib/network-config').AiEngineMode; openApp: (id: AppId) => void }>;
