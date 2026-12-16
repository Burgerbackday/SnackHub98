import type { ComponentType } from 'react';
import type { AppLanguage } from './catalog';
export const WebStudioApp: ComponentType<{ language: AppLanguage; experimentalTextEngine: boolean; aiEngineMode: import('../lib/network-config').AiEngineMode }>;
