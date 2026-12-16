import type { ComponentType } from 'react';
import type { AppId, AppLanguage } from './catalog';

export const MiniCodexApp: ComponentType<{ language: AppLanguage; openApp: (id: AppId) => void; experimentalTextEngine: boolean; aiEngineMode: import('../lib/network-config').AiEngineMode }>;
