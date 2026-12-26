import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import JSZip from 'jszip';
import { createContext, type PropsWithChildren, useContext, useEffect, useState } from 'react';
import type { ImageSourcePropType, ViewStyle } from 'react-native';

export type DesktopThemeColors = {
  desktop: string;
  surface: string;
  surfaceAlt: string;
  field: string;
  text: string;
  mutedText: string;
  disabledText: string;
  selection: string;
  selectionText: string;
  activeTitleStart: string;
  activeTitleEnd: string;
  inactiveTitleStart: string;
  inactiveTitleEnd: string;
  titleText: string;
  highlight: string;
  light: string;
  shadow: string;
  darkShadow: string;
  taskbar: string;
  menu: string;
  startRail: string;
  terminalBackground: string;
  terminalText: string;
  terminalDim: string;
  terminalAccent: string;
  terminalError: string;
  terminalCursor: string;
};

export type DesktopThemeMetrics = {
  borderWidth: number;
  titleBarHeight: number;
  windowRadius: number;
  controlRadius: number;
};

export type DesktopThemeAssetKey = 'wallpaper' | 'windowFrame' | 'titlebarActive' | 'titlebarInactive' | 'taskbar' | 'startMenu';
export type DesktopTheme = {
  formatVersion: 1;
  id: string;
  name: string;
  author?: string;
  description?: string;
  installed: boolean;
  colors: DesktopThemeColors;
  metrics: DesktopThemeMetrics;
  assets: Partial<Record<DesktopThemeAssetKey, ImageSourcePropType>>;
};
export type DesktopThemeCustomization = { colors?: Partial<DesktopThemeColors>; wallpaper?: { uri: string; name: string } | null };

type ThemeManifest = {
  formatVersion?: number;
  id?: string;
  name?: string;
  author?: string;
  description?: string;
  colors?: Partial<DesktopThemeColors>;
  metrics?: Partial<DesktopThemeMetrics>;
  assets?: Partial<Record<DesktopThemeAssetKey, string>>;
};

type DesktopThemeContextValue = {
  theme: DesktopTheme;
  installedThemes: DesktopTheme[];
  ready: boolean;
  applyTheme: (id: string) => Promise<void>;
  installTheme: (uri: string, displayName: string) => Promise<DesktopTheme>;
  saveThemeAs: (name: string, sourceId?: string) => Promise<DesktopTheme>;
  deleteTheme: (id: string) => Promise<void>;
  customizeTheme: (sourceId: string, customization: DesktopThemeCustomization) => Promise<DesktopTheme>;
  resetClassicTheme: () => Promise<void>;
};

const STORAGE_KEY = 'panes98_desktop_themes_v1';
const themeRoot = new Directory(Paths.document, 'Panes98Themes');
const colorPattern = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/i;
const allowedAssetExtensions = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const assetKeys: DesktopThemeAssetKey[] = ['wallpaper', 'windowFrame', 'titlebarActive', 'titlebarInactive', 'taskbar', 'startMenu'];

export const classicDesktopTheme: DesktopTheme = {
  formatVersion: 1,
  id: 'windows-98-classic',
  name: 'Windows 98 Classic',
  author: 'Panes98',
  description: 'The original Panes98 desktop appearance.',
  installed: false,
  colors: {
    desktop: '#008080', surface: '#c0c0c0', surfaceAlt: '#b4b4b4', field: '#ffffff', text: '#111111', mutedText: '#444444', disabledText: '#808080',
    selection: '#000080', selectionText: '#ffffff', activeTitleStart: '#000080', activeTitleEnd: '#75a0df', inactiveTitleStart: '#7f7f7f', inactiveTitleEnd: '#b5b5b5',
    titleText: '#ffffff', highlight: '#ffffff', light: '#dfdfdf', shadow: '#606060', darkShadow: '#202020', taskbar: '#c0c0c0', menu: '#c0c0c0', startRail: '#808080',
    terminalBackground: '#000000', terminalText: '#c0c0c0', terminalDim: '#808080', terminalAccent: '#59ff7a', terminalError: '#ff6868', terminalCursor: '#ffffff',
  },
  metrics: { borderWidth: 2, titleBarHeight: 28, windowRadius: 0, controlRadius: 0 },
  assets: {},
};

const DesktopThemeContext = createContext<DesktopThemeContextValue | null>(null);

function safeId(value: string) {
  const clean = value.toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
  return `${clean || 'theme'}-${Date.now()}`;
}

function safeArchivePath(value: string) {
  const normalized = value.replaceAll('\\', '/').replace(/^\.\//, '');
  if (!normalized || normalized.startsWith('/') || normalized.includes('../') || /^[a-z]+:/i.test(normalized)) throw new Error('The theme contains an unsafe asset path.');
  return normalized;
}

function validateManifest(value: unknown): ThemeManifest {
  if (!value || typeof value !== 'object') throw new Error('theme.json is not a valid object.');
  const manifest = value as ThemeManifest;
  if (manifest.formatVersion !== 1) throw new Error('This theme format is not supported.');
  if (!manifest.name?.trim()) throw new Error('The theme does not have a name.');
  for (const color of Object.values(manifest.colors ?? {})) if (typeof color !== 'string' || !colorPattern.test(color)) throw new Error(`Invalid theme color: ${String(color)}`);
  const metrics = manifest.metrics ?? {};
  for (const [key, metric] of Object.entries(metrics)) {
    if (typeof metric !== 'number' || !Number.isFinite(metric)) throw new Error(`Invalid theme metric: ${key}`);
  }
  return manifest;
}

function buildTheme(manifest: ThemeManifest, id: string, assets: DesktopTheme['assets']): DesktopTheme {
  const rawMetrics = { ...classicDesktopTheme.metrics, ...manifest.metrics };
  return {
    formatVersion: 1,
    id,
    name: manifest.name!.trim().slice(0, 80),
    author: manifest.author?.trim().slice(0, 80),
    description: manifest.description?.trim().slice(0, 240),
    installed: true,
    colors: { ...classicDesktopTheme.colors, ...manifest.colors },
    metrics: {
      borderWidth: Math.max(1, Math.min(5, rawMetrics.borderWidth)),
      titleBarHeight: Math.max(24, Math.min(44, rawMetrics.titleBarHeight)),
      windowRadius: Math.max(0, Math.min(18, rawMetrics.windowRadius)),
      controlRadius: Math.max(0, Math.min(12, rawMetrics.controlRadius)),
    },
    assets,
  };
}

function serializeTheme(theme: DesktopTheme) {
  return { ...theme, assets: Object.fromEntries(Object.entries(theme.assets).map(([key, source]) => [key, typeof source === 'object' && source && 'uri' in source ? source.uri : null]).filter((entry) => entry[1])) };
}

function restoreTheme(value: ReturnType<typeof serializeTheme>): DesktopTheme | null {
  const assets = Object.fromEntries(Object.entries(value.assets ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && new File(entry[1]).exists).map(([key, uri]) => [key, { uri }])) as DesktopTheme['assets'];
  try { return buildTheme(validateManifest(value), value.id, assets); } catch { return null; }
}

async function readThemePackage(uri: string, displayName: string) {
  const source = new File(uri);
  const bytes = await source.bytes();
  if (bytes.byteLength > 12_000_000) throw new Error('The theme package is larger than 12 MB.');
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isZip) return { manifest: validateManifest(JSON.parse(await source.text())), archive: null as JSZip | null };
  const archive = await JSZip.loadAsync(bytes);
  const files = Object.values(archive.files).filter((entry) => !entry.dir);
  if (files.length > 80) throw new Error('The theme package contains too many files.');
  const manifestEntry = files.find((entry) => entry.name.toLowerCase().split('/').pop() === 'theme.json');
  if (!manifestEntry) throw new Error(`${displayName} does not contain theme.json.`);
  return { manifest: validateManifest(JSON.parse(await manifestEntry.async('text'))), archive };
}

async function installThemePackage(uri: string, displayName: string) {
  const { manifest, archive } = await readThemePackage(uri, displayName);
  const id = safeId(manifest.id || displayName.replace(/\.(p98theme|zip|json)$/i, ''));
  const destination = new Directory(themeRoot, id);
  if (!themeRoot.exists) themeRoot.create({ intermediates: true, idempotent: true });
  destination.create({ intermediates: true, idempotent: true });
  try {
    const assets: DesktopTheme['assets'] = {};
    for (const key of assetKeys) {
      const declared = manifest.assets?.[key];
      if (!declared) continue;
      if (!archive) throw new Error('Image assets require a packaged .p98theme file.');
      const path = safeArchivePath(declared);
      const extension = `.${path.split('.').pop()?.toLowerCase() ?? ''}`;
      if (!allowedAssetExtensions.has(extension)) throw new Error(`${declared} is not a supported theme image.`);
      const entry = archive.file(path) ?? Object.values(archive.files).find((item) => item.name.toLowerCase() === path.toLowerCase());
      if (!entry || entry.dir) throw new Error(`Missing theme asset: ${declared}`);
      const data = await entry.async('uint8array');
      if (data.byteLength > 4_000_000) throw new Error(`${declared} is larger than 4 MB.`);
      const output = new File(destination, `${key}${extension}`);
      output.write(data);
      assets[key] = { uri: output.uri };
    }
    return buildTheme(manifest, id, assets);
  } catch (error) {
    if (destination.exists) destination.delete();
    throw error;
  }
}

export function DesktopThemeProvider({ children }: PropsWithChildren) {
  const [installedThemes, setInstalledThemes] = useState<DesktopTheme[]>([]);
  const [theme, setTheme] = useState(classicDesktopTheme);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (!active || !stored) return;
      try {
        const value = JSON.parse(stored) as { activeId?: string; themes?: ReturnType<typeof serializeTheme>[] };
        const restored = (value.themes ?? []).map(restoreTheme).filter((item): item is DesktopTheme => Boolean(item));
        setInstalledThemes(restored);
        setTheme(restored.find((item) => item.id === value.activeId) ?? classicDesktopTheme);
      } catch { /* Keep the classic fallback. */ }
    }).finally(() => active && setReady(true));
    return () => { active = false; };
  }, []);

  const persist = async (nextThemes: DesktopTheme[], activeId: string) => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ activeId, themes: nextThemes.map(serializeTheme) }));
  const applyTheme = async (id: string) => {
    const selected = id === classicDesktopTheme.id ? classicDesktopTheme : installedThemes.find((item) => item.id === id);
    if (!selected) throw new Error('The selected theme is no longer installed.');
    setTheme(selected);
    await persist(installedThemes, selected.id);
  };
  const installTheme = async (uri: string, displayName: string) => {
    const installed = await installThemePackage(uri, displayName);
    const next = [...installedThemes.filter((item) => item.name.toLowerCase() !== installed.name.toLowerCase()), installed];
    setInstalledThemes(next);
    setTheme(installed);
    await persist(next, installed.id);
    return installed;
  };
  const saveThemeAs = async (name: string, sourceId = theme.id) => {
    const cleanName = name.trim().slice(0, 80);
    if (!cleanName) throw new Error('Enter a name for the theme.');
    const source = sourceId === classicDesktopTheme.id ? classicDesktopTheme : installedThemes.find((item) => item.id === sourceId);
    if (!source) throw new Error('The selected theme is no longer installed.');
    const saved: DesktopTheme = { ...source, id: safeId(cleanName), name: cleanName, author: source.author || 'Panes98 User', installed: true, assets: { ...source.assets } };
    const next = [...installedThemes, saved];
    setInstalledThemes(next); setTheme(saved);
    await persist(next, saved.id);
    return saved;
  };
  const deleteTheme = async (id: string) => {
    if (id === classicDesktopTheme.id) throw new Error('Windows 98 Classic cannot be deleted.');
    const next = installedThemes.filter((item) => item.id !== id);
    if (next.length === installedThemes.length) return;
    const nextTheme = theme.id === id ? classicDesktopTheme : theme;
    setInstalledThemes(next); setTheme(nextTheme);
    await persist(next, nextTheme.id);
  };
  const customizeTheme = async (sourceId: string, customization: DesktopThemeCustomization) => {
    const source = sourceId === classicDesktopTheme.id ? classicDesktopTheme : installedThemes.find((item) => item.id === sourceId);
    if (!source) throw new Error('The selected theme is no longer installed.');
    const assets = { ...source.assets };
    if (customization.wallpaper === null) delete assets.wallpaper;
    else if (customization.wallpaper) {
      const input = new File(customization.wallpaper.uri);
      const decoded = decodeURIComponent(input.uri);
      if (!decoded.includes('/Win98C/')) throw new Error('Choose the wallpaper from the virtual C: drive.');
      const extension = input.extension.toLowerCase();
      if (!allowedAssetExtensions.has(extension)) throw new Error('The selected wallpaper format is not supported.');
      const destination = new Directory(themeRoot, 'current-windows-settings');
      if (!themeRoot.exists) themeRoot.create({ intermediates: true, idempotent: true });
      destination.create({ intermediates: true, idempotent: true });
      const output = new File(destination, `wallpaper${extension}`);
      await input.copy(output, { overwrite: true });
      assets.wallpaper = { uri: output.uri };
    }
    const customized: DesktopTheme = { ...source, id: 'current-windows-settings', name: 'Current Windows settings', author: 'Panes98 User', description: 'Custom colors and desktop wallpaper.', installed: true, colors: { ...source.colors, ...customization.colors }, assets };
    const next = [...installedThemes.filter((item) => item.id !== customized.id), customized];
    setInstalledThemes(next); setTheme(customized);
    await persist(next, customized.id);
    return customized;
  };
  const resetClassicTheme = async () => {
    setTheme(classicDesktopTheme);
    await persist(installedThemes, classicDesktopTheme.id);
  };
  const value = { theme, installedThemes, ready, applyTheme, installTheme, saveThemeAs, deleteTheme, customizeTheme, resetClassicTheme };
  return <DesktopThemeContext.Provider value={value}>{children}</DesktopThemeContext.Provider>;
}

export function useDesktopTheme() {
  const value = useContext(DesktopThemeContext);
  if (!value) throw new Error('useDesktopTheme must be used inside DesktopThemeProvider.');
  return value;
}

export function raisedBevel(theme: DesktopTheme): ViewStyle {
  return { borderTopWidth: theme.metrics.borderWidth, borderLeftWidth: theme.metrics.borderWidth, borderTopColor: theme.colors.highlight, borderLeftColor: theme.colors.highlight, borderRightWidth: theme.metrics.borderWidth, borderBottomWidth: theme.metrics.borderWidth, borderRightColor: theme.colors.darkShadow, borderBottomColor: theme.colors.darkShadow };
}

export function insetBevel(theme: DesktopTheme): ViewStyle {
  return { borderTopWidth: theme.metrics.borderWidth, borderLeftWidth: theme.metrics.borderWidth, borderTopColor: theme.colors.shadow, borderLeftColor: theme.colors.shadow, borderRightWidth: theme.metrics.borderWidth, borderBottomWidth: theme.metrics.borderWidth, borderRightColor: theme.colors.highlight, borderBottomColor: theme.colors.highlight };
}
