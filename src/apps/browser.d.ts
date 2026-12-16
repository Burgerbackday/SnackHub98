import type { ComponentType } from 'react';
import type { AppLanguage } from './catalog';

export const BrowserApp: ComponentType<{ language: AppLanguage; openApp?: (id: import('./catalog').AppId) => void }>;
