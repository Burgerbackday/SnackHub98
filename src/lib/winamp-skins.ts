import AsyncStorage from '@react-native-async-storage/async-storage';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Directory, File, Paths } from 'expo-file-system';
import JSZip from 'jszip';
import type { ImageSourcePropType } from 'react-native';

export type WinampSkinKey = 'main' | 'titlebar' | 'cbuttons' | 'eqmain' | 'eqEx' | 'pledit' | 'monoster' | 'numbers' | 'posbar' | 'volume' | 'balance' | 'shufrep' | 'playpaus' | 'text' | 'gen' | 'genex' | 'eqSliderTrack' | 'eqSliderThumb';
export type WinampPlaylistStyle = { normal: string; current: string; normalbg: string; selectedbg: string; font: string };
export type WinampBitmapDimensions = { width: number; height: number };
export type WinampSkin = { id: string; name: string; assets: Partial<Record<WinampSkinKey, ImageSourcePropType>>; dimensions?: Partial<Record<WinampSkinKey, WinampBitmapDimensions>>; colors: string[]; playlistStyle: WinampPlaylistStyle; installed: boolean };

const STORAGE_KEY = 'snack_hub_winamp_skin_v1';
const root = new Directory(Paths.document, 'WinampSkins');
const baseColors = ['rgb(0,0,0)', 'rgb(24,33,41)', 'rgb(239,49,16)', 'rgb(206,41,16)', 'rgb(214,90,0)', 'rgb(214,102,0)', 'rgb(214,115,0)', 'rgb(198,123,8)', 'rgb(222,165,24)', 'rgb(214,181,33)', 'rgb(189,222,41)', 'rgb(148,222,33)', 'rgb(41,206,16)', 'rgb(50,190,16)', 'rgb(57,181,16)', 'rgb(49,156,8)', 'rgb(41,148,0)', 'rgb(24,132,8)', 'rgb(255,255,255)', 'rgb(214,214,222)', 'rgb(181,189,189)', 'rgb(160,170,175)', 'rgb(148,156,165)', 'rgb(150,150,150)'];
const basePlaylistStyle: WinampPlaylistStyle = { normal: '#00FF00', current: '#FFFFFF', normalbg: '#000000', selectedbg: '#0000C6', font: 'Arial' };
const baseSkin: WinampSkin = { id: 'base-2.91', name: 'Base 2.91', assets: {}, colors: baseColors, playlistStyle: basePlaylistStyle, installed: false };
const listeners = new Set<(skin: WinampSkin) => void>();
let activeSkin = baseSkin;
let hydrated = false;

const specs: Record<Exclude<WinampSkinKey, 'eqSliderTrack' | 'eqSliderThumb'>, { file: string; width: number; height: number | readonly number[]; required?: boolean }> = {
  main: { file: 'MAIN', width: 275, height: 116, required: true },
  titlebar: { file: 'TITLEBAR', width: 344, height: 87 },
  cbuttons: { file: 'CBUTTONS', width: 136, height: 36 },
  eqmain: { file: 'EQMAIN', width: 275, height: 315 },
  pledit: { file: 'PLEDIT', width: 280, height: 186 },
  monoster: { file: 'MONOSTER', width: 58, height: 24 },
  numbers: { file: 'NUMBERS', width: 99, height: 13 },
  posbar: { file: 'POSBAR', width: 307, height: 10 },
  volume: { file: 'VOLUME', width: 68, height: 433 },
  balance: { file: 'BALANCE', width: 68, height: 433 },
  shufrep: { file: 'SHUFREP', width: 92, height: 85 },
  playpaus: { file: 'PLAYPAUS', width: 42, height: 9 },
  // Classic skins commonly use either the original 155x18 bitmap or the
  // extended 155x74 sheet. The character renderer only addresses the first
  // three 6px rows, so both are native-compatible without resampling.
  text: { file: 'TEXT', width: 155, height: [18, 74] },
  eqEx: { file: 'EQ_EX', width: 275, height: 82 },
  gen: { file: 'GEN', width: 194, height: 109 },
  genex: { file: 'GENEX', width: 130, height: 75 },
};

function notify() { listeners.forEach(listener => listener(activeSkin)); }
function safeId(name: string) { return `${Date.now()}-${name.replace(/[^a-z0-9_-]/gi, '-').replace(/-+/g, '-').slice(0, 40) || 'skin'}`; }
function serialize(skin: WinampSkin) {
  return JSON.stringify({ id: skin.id, name: skin.name, installed: skin.installed, colors: skin.colors, playlistStyle: skin.playlistStyle, dimensions: skin.dimensions, assets: Object.fromEntries(Object.entries(skin.assets).map(([key, source]) => [key, typeof source === 'object' && source && 'uri' in source ? source.uri : null]).filter(([, uri]) => uri)) });
}
function deserialize(value: string): WinampSkin | null {
  try {
    const parsed = JSON.parse(value) as { id: string; name: string; installed: boolean; colors?: string[]; playlistStyle?: WinampPlaylistStyle; dimensions?: WinampSkin['dimensions']; assets: Record<string, string> };
    if (!parsed.id || !parsed.name || !parsed.assets?.main || !new File(parsed.assets.main).exists) return null;
    return { id: parsed.id, name: parsed.name, installed: true, dimensions: parsed.dimensions, colors: parsed.colors?.length ? parsed.colors : baseColors, playlistStyle: parsed.playlistStyle ?? basePlaylistStyle, assets: Object.fromEntries(Object.entries(parsed.assets).map(([key, uri]) => [key, { uri }])) as WinampSkin['assets'] };
  } catch { return null; }
}

async function hydrate() {
  if (hydrated) return;
  hydrated = true;
  const stored = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  const restored = stored ? deserialize(stored) : null;
  activeSkin = restored ?? baseSkin;
  if (stored && !restored) await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
  notify();
}

export function getWinampSkin() { void hydrate(); return activeSkin; }
export function subscribeWinampSkin(listener: (skin: WinampSkin) => void) { listeners.add(listener); listener(activeSkin); void hydrate(); return () => { listeners.delete(listener); }; }

export async function useBaseWinampSkin() {
  activeSkin = baseSkin;
  await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
  notify();
  return baseSkin;
}

async function convertImage(bytes: Uint8Array, extension: string, destination: Directory, key: string, width: number, height: number | readonly number[]) {
  const raw = new File(destination, `${key}.${extension.toLowerCase()}`);
  raw.write(bytes);
  const result = await manipulateAsync(raw.uri, [], { format: SaveFormat.PNG, compress: 1 });
  const acceptedHeights = Array.isArray(height) ? height : [height];
  if (result.width !== width || !acceptedHeights.includes(result.height)) throw new Error(`${key} has invalid dimensions (${result.width}x${result.height}; expected ${width}x${acceptedHeights.join(' or ')}).`);
  const output = new File(destination, `${key}.png`);
  await new File(result.uri).copy(output, { overwrite: true });
  return { uri: output.uri, width: result.width, height: result.height };
}

function parseViscolors(text: string) {
  const colors = text.split(/\r?\n/).map(line => line.match(/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/)).filter((match): match is RegExpMatchArray => Boolean(match)).map(match => `rgb(${match[1]},${match[2]},${match[3]})`);
  return colors.length >= 24 ? colors.slice(0, 24) : baseColors;
}

function parsePlaylistStyle(text: string): WinampPlaylistStyle {
  const read = (key: string, fallback: string) => text.match(new RegExp(`^\\s*${key}\\s*=\\s*(.+?)\\s*$`, 'im'))?.[1] ?? fallback;
  return { normal: read('Normal', basePlaylistStyle.normal), current: read('Current', basePlaylistStyle.current), normalbg: read('NormalBG', basePlaylistStyle.normalbg), selectedbg: read('SelectedBG', basePlaylistStyle.selectedbg), font: read('Font', basePlaylistStyle.font) };
}

export async function installWinampSkin(uri: string, displayName: string) {
  const id = safeId(displayName.replace(/\.wsz$/i, ''));
  const destination = new Directory(root, id);
  try {
    if (!root.exists) root.create({ intermediates: true, idempotent: true });
    destination.create({ idempotent: true });
    const archiveBytes = await new File(uri).bytes();
    if (archiveBytes.byteLength > 15_000_000) throw new Error('The WSZ archive is too large.');
    const archive = await JSZip.loadAsync(archiveBytes);
    const entries = Object.values(archive.files).filter(entry => !entry.dir);
    if (entries.length > 160) throw new Error('The WSZ contains too many files.');
    const lookup = new Map(entries.map(entry => [entry.name.split('/').pop()?.toUpperCase() ?? '', entry]));
    const assets: WinampSkin['assets'] = {};
    const dimensions: NonNullable<WinampSkin['dimensions']> = {};
    for (const [key, spec] of Object.entries(specs) as [Exclude<WinampSkinKey, 'eqSliderTrack' | 'eqSliderThumb'>, typeof specs.main][]) {
      const entry = lookup.get(`${spec.file}.BMP`) ?? lookup.get(`${spec.file}.PNG`);
      if (!entry) { if (spec.required) throw new Error(`${spec.file}.BMP is missing.`); continue; }
      const bytes = await entry.async('uint8array');
      if (bytes.byteLength > 4_000_000) throw new Error(`${spec.file} is too large.`);
      const extension = entry.name.toLowerCase().endsWith('.png') ? 'png' : 'bmp';
      const converted = await convertImage(bytes, extension, destination, key, spec.width, spec.height);
      assets[key] = { uri: converted.uri };
      dimensions[key] = { width: converted.width, height: converted.height };
    }
    if (assets.eqmain && typeof assets.eqmain === 'object' && 'uri' in assets.eqmain) {
      const eqMainUri = assets.eqmain.uri;
      if (typeof eqMainUri !== 'string') throw new Error('EQMAIN could not be decoded.');
      const track = await manipulateAsync(eqMainUri, [{ crop: { originX: 13, originY: 229, width: 14, height: 63 } }], { format: SaveFormat.PNG, compress: 1 });
      const thumb = await manipulateAsync(eqMainUri, [{ crop: { originX: 0, originY: 164, width: 11, height: 11 } }], { format: SaveFormat.PNG, compress: 1 });
      const trackFile = new File(destination, 'eq-slider-track.png'), thumbFile = new File(destination, 'eq-slider-thumb.png');
      await new File(track.uri).copy(trackFile, { overwrite: true });
      await new File(thumb.uri).copy(thumbFile, { overwrite: true });
      assets.eqSliderTrack = { uri: trackFile.uri };
      assets.eqSliderThumb = { uri: thumbFile.uri };
    }
    const viscolors = lookup.get('VISCOLOR.TXT');
    const pledit = lookup.get('PLEDIT.TXT');
    const colors = viscolors ? parseViscolors(await viscolors.async('text')) : baseColors;
    const playlistStyle = pledit ? parsePlaylistStyle(await pledit.async('text')) : basePlaylistStyle;
    const skin: WinampSkin = { id, name: displayName.replace(/\.wsz$/i, ''), assets, dimensions, colors, playlistStyle, installed: true };
    activeSkin = skin;
    await AsyncStorage.setItem(STORAGE_KEY, serialize(skin));
    notify();
    return skin;
  } catch (error) {
    if (destination.exists) destination.delete();
    await useBaseWinampSkin();
    throw error;
  }
}
