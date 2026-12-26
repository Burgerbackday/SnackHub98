import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, PanResponder, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioSampleListener, type AudioSample } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { onMediaOpen } from '../lib/media-events';
import { getSystemVolume, setSystemVolume, subscribeSystemVolume } from '../lib/system-volume';
import { getWinampAutoEqMode, recommendDeterministicWinampEq, subscribeWinampAutoEqMode, type WinampAutoEqMode, type WinampEqAnalysis } from '../lib/winamp-equalizer';
import { getWinampSkin, subscribeWinampSkin, useBaseWinampSkin, type WinampSkinKey } from '../lib/winamp-skins';
import { SoundPressable } from '../components/sound-pressable';
import { getWinampAudioState, isWinampAudioEngineAvailable, loadWinampAudio, pauseWinampAudio, playWinampAudio, seekWinampAudio, setWinampBalance, setWinampEqualizer, setWinampVolume, stopWinampAudio, subscribeWinampSpectrum, unloadWinampAudio, type WinampAudioState } from 'winamp-audio-engine';
import { MainWindow } from './winamp-lab/renderer/main-window';
import { EqualizerWindow } from './winamp-lab/renderer/equalizer-window';
import { PlaylistWindow } from './winamp-lab/renderer/playlist-window';
import type { NormalizedSkin, SkinBitmapKey } from './winamp-lab/types';
import type { AppId, AppLanguage } from './catalog';
import { subscribeWinampRemoteActions } from '../lib/winamp-remote-events';
import { updateWatchMusicState } from 'apple-watch-bridge';
import { VirtualFilePicker } from '../components/virtual-file-picker';

type Kind = 'audio' | 'video';
type Item = { name: string; uri: string; kind: Kind };
type Point = { x: number; y: number };
type PanelId = 'main' | 'eq' | 'playlist';
type PlaylistMenu = 'add' | 'remove' | 'select' | 'misc' | 'list' | null;
type FilePickerMode = 'replace' | 'append' | null;
const W = 275, MAIN_H = 116, EQ_H = 116, PL_H = 205, PLAYER_H = 441, BAND_COUNT = 20;
const nativeEngineAvailable = isWinampAudioEngineAvailable();
const emptyNativeState: WinampAudioState = { loaded: false, playing: false, ended: false, duration: 0, currentTime: 0, sampleRate: 0, channels: 0, format: '' };
const quietBands = () => Array.from({ length: BAND_COUNT }, () => 0.02);
const clock = (n: number) => { const v = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0; return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };
const bitmapDimensions: Record<SkinBitmapKey, { width: number; height: number }> = { MAIN: { width: 275, height: 116 }, TITLEBAR: { width: 344, height: 87 }, CBUTTONS: { width: 136, height: 36 }, VOLUME: { width: 68, height: 433 }, BALANCE: { width: 68, height: 433 }, POSBAR: { width: 307, height: 10 }, SHUFREP: { width: 92, height: 85 }, MONOSTER: { width: 58, height: 24 }, PLAYPAUS: { width: 42, height: 9 }, NUMBERS: { width: 99, height: 13 }, TEXT: { width: 155, height: 74 }, EQMAIN: { width: 275, height: 315 }, EQ_EX: { width: 275, height: 82 }, PLEDIT: { width: 280, height: 186 }, GEN: { width: 194, height: 109 }, GENEX: { width: 130, height: 75 } };

function analyze(sample: AudioSample) {
  const channels = sample.channels.filter((channel) => channel.frames.length);
  if (!channels.length) return quietBands();
  const count = Math.min(256, ...channels.map((channel) => channel.frames.length));
  const step = Math.max(1, Math.floor(count / 128));
  const signal: number[] = [];
  for (let frame = 0; frame < count; frame += step) signal.push(channels.reduce((sum, channel) => sum + (channel.frames[frame] ?? 0), 0) / channels.length);
  const raw = Array.from({ length: BAND_COUNT }, (_, band) => {
    const bin = 1 + Math.round(Math.pow(band / (BAND_COUNT - 1), 1.55) * Math.max(2, signal.length / 2 - 2));
    let real = 0, imaginary = 0;
    signal.forEach((value, i) => { const phase = 2 * Math.PI * bin * i / signal.length; real += value * Math.cos(phase); imaginary -= value * Math.sin(phase); });
    return Math.sqrt(real * real + imaginary * imaginary) / Math.max(1, signal.length);
  });
  const peak = Math.max(0.008, ...raw);
  return raw.map((value) => Math.min(1, Math.pow(value / peak, 0.62)));
}
function fallbackBands(time: number, playing: boolean) { return Array.from({ length: BAND_COUNT }, (_, i) => playing ? Math.max(.05, Math.min(.9, .38 + Math.sin(time * 7 + i * 1.31) * .23 + Math.sin(time * 3.1 - i * .71) * .14)) : .02); }

function Draggable({ id, point, height, shaded, active, taskActive, scale, onFocus, onMove, title, children }: { id: PanelId; point: Point; height: number; shaded: boolean; active: boolean; taskActive: boolean; scale: number; onFocus: () => void; onMove: (id: PanelId, point: Point) => void; title: (handlers: ReturnType<typeof PanResponder.create>['panHandlers']) => ReactNode; children: ReactNode }) {
  const start = useRef(point), currentPoint = useRef(point), move = useRef(onMove);
  useEffect(() => { currentPoint.current = point; move.current = onMove; }, [onMove, point]);
  const responder = useMemo(() => PanResponder.create({ onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 2, onPanResponderGrant: () => { start.current = currentPoint.current; }, onPanResponderMove: (_, g) => move.current(id, { x: start.current.x + g.dx / scale, y: start.current.y + g.dy / scale }) }), [id, scale]);
  const layer = (taskActive ? 100 : 5) + (active ? 2 : 1);
  return <View onTouchStart={onFocus} style={[s.panel, { left: point.x, top: point.y, width: W, height: shaded ? 14 : height, zIndex: layer, elevation: layer }]}>{title(responder.panHandlers)}{!shaded && children}</View>;
}
function PlaylistPopup({ left, right, items }: { left?: number; right?: number; items: { label: string; action: () => void }[] }) {
  return <View style={[s.playlistPopup, { left, right }]}>{items.map(item => <SoundPressable key={item.label} onPress={item.action} style={s.playlistPopupButton}><Text style={s.playlistPopupText}>{item.label}</Text></SoundPressable>)}</View>;
}

export function MusicApp({ language, openApp, activeTask = false, hidden, onActivate, onClose, onMinimize }: { language: AppLanguage; openApp: (id: AppId) => void; activeTask?: boolean; hidden?: boolean; onActivate?: () => void; onClose?: () => void; onMinimize?: () => void }) {
  const { width: viewportWidth, height: viewportHeight } = useWindowDimensions();
  const es = language === 'es';
  const [skin, setSkin] = useState(getWinampSkin());
  const [items, setItems] = useState<Item[]>([]), [index, setIndex] = useState(0), [bands, setBands] = useState(quietBands);
  const [volume, setVolume] = useState(getSystemVolume().level), [muted, setMuted] = useState(getSystemVolume().muted), [balance, setBalance] = useState(.5);
  const [shuffle, setShuffle] = useState(false), [repeat, setRepeat] = useState(false), [eqVisible, setEqVisible] = useState(true), [playlistVisible, setPlaylistVisible] = useState(true);
  const [shaded, setShaded] = useState<Record<PanelId, boolean>>({ main: false, eq: false, playlist: false });
  const [eqEnabled, setEqEnabled] = useState(true), [eqAuto, setEqAuto] = useState(false), [eqBands, setEqBands] = useState(Array(11).fill(.5));
  const [autoEqMode, setAutoEqMode] = useState<WinampAutoEqMode>(getWinampAutoEqMode);
  const [presetMenu, setPresetMenu] = useState(false);
  const [playlistMenu, setPlaylistMenu] = useState<PlaylistMenu>(null), [selectedUris, setSelectedUris] = useState<Set<string>>(new Set());
  const [filePickerMode, setFilePickerMode] = useState<FilePickerMode>(null);
  const [positions, setPositions] = useState<Record<PanelId, Point>>({ main: { x: 4, y: 4 }, eq: { x: 4, y: 120 }, playlist: { x: 4, y: 236 } });
  const [activePanel, setActivePanel] = useState<PanelId>('main');
  const handledEnd = useRef(false);
  const lastPlaylistTap = useRef({ uri: '', at: 0 });
  const autoRequest = useRef(0);
  const spectrumAnalysis = useRef({ sum: Array(BAND_COUNT).fill(0) as number[], count: 0, peak: 0 });
  const recordSpectrum = (next: number[], peak = Math.max(0, ...next)) => {
    if (next.length !== BAND_COUNT) return;
    const profile = spectrumAnalysis.current;
    next.forEach((value, band) => { profile.sum[band] += Math.max(0, Math.min(1, value)); });
    profile.count += 1;
    profile.peak = Math.max(profile.peak, peak);
  };
  const resetSpectrumAnalysis = () => { spectrumAnalysis.current = { sum: Array(BAND_COUNT).fill(0), count: 0, peak: 0 }; };
  const player = useAudioPlayer(null, { updateInterval: 100, keepAudioSessionActive: true });
  const expoStatus = useAudioPlayerStatus(player), [nativeStatus, setNativeStatus] = useState<WinampAudioState>(emptyNativeState), current = items[index] ?? null;
  const status = nativeEngineAvailable ? { currentTime: nativeStatus.currentTime, duration: nativeStatus.duration, playing: nativeStatus.playing, isLoaded: nativeStatus.loaded } : expoStatus;
  useEffect(() => { void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'mixWithOthers' }); }, []);
  useEffect(() => subscribeWinampSkin(setSkin), []);
  useEffect(() => subscribeSystemVolume((state) => { setVolume(state.level); setMuted(state.muted); }), []);
  useEffect(() => subscribeWinampAutoEqMode(setAutoEqMode), []);
  useEffect(() => { if (nativeEngineAvailable) setWinampVolume(volume, muted); else { player.volume = volume; player.muted = muted; } }, [muted, player, volume]);
  useEffect(() => { if (nativeEngineAvailable) setWinampBalance(balance); }, [balance]);
  useEffect(() => { if (nativeEngineAvailable) setWinampEqualizer(eqEnabled, eqBands); }, [eqBands, eqEnabled]);
  useEffect(() => {
    if (!nativeEngineAvailable) return;
    let mounted = true;
    const refresh = () => { void getWinampAudioState().then(state => { if (mounted) setNativeStatus(state); }); };
    refresh();
    const timer = setInterval(refresh, 100);
    const spectrum = subscribeWinampSpectrum(({ bands: next, peak }) => { if (mounted && next.length === BAND_COUNT) { recordSpectrum(next, peak); setBands(old => next.map((value, i) => old[i] * .38 + value * .62)); } });
    return () => { mounted = false; clearInterval(timer); spectrum?.remove(); void unloadWinampAudio(); };
  }, []);
  useAudioSampleListener(player, (sample) => { const next = analyze(sample); recordSpectrum(next); setBands((old) => next.map((value, i) => old[i] * .48 + value * .52)); });
  const replaceAndPlay = (item: Item) => { resetSpectrumAnalysis(); if (nativeEngineAvailable) void loadWinampAudio(item.uri).then(setNativeStatus).then(() => playWinampAudio()).then(() => getWinampAudioState()).then(setNativeStatus); else { player.replace({ uri: item.uri, name: item.name }); player.play(); } };
  const pauseAudio = () => { if (nativeEngineAvailable) void pauseWinampAudio().then(() => getWinampAudioState()).then(setNativeStatus); else player.pause(); };
  const playAudio = () => { if (nativeEngineAvailable) void playWinampAudio().then(() => getWinampAudioState()).then(setNativeStatus); else player.play(); };
  const seekAudio = (seconds: number) => { if (nativeEngineAvailable) void seekWinampAudio(seconds).then(() => getWinampAudioState()).then(setNativeStatus); else void player.seekTo(seconds); };
  const load = (incoming: Item[]) => { const compatible = incoming.filter(item => item.kind === 'audio'); if (!compatible.length) return; setItems(compatible); setIndex(0); setBands(quietBands()); replaceAndPlay(compatible[0]); };
  const select = (next: number) => { if (!items[next]) return; setIndex(next); setBands(quietBands()); replaceAndPlay(items[next]); };
  const previous = () => select(Math.max(0, index - 1)), next = () => shuffle && items.length > 1 ? select((index + 1 + Math.floor(Math.random() * (items.length - 1))) % items.length) : select(index >= items.length - 1 ? (repeat ? 0 : index) : index + 1);
  useEffect(() => {
    if (!nativeEngineAvailable || !nativeStatus.ended) { handledEnd.current = false; return; }
    if (handledEnd.current) return;
    handledEnd.current = true;
    if (repeat || index < items.length - 1) next();
  }, [index, items.length, nativeStatus.ended, repeat, shuffle]);
  const openFiles = (mode: 'replace' | 'append' = 'replace') => { setPlaylistMenu(null); setFilePickerMode(mode); };
  const toggle = () => { if (!current) return openFiles(); status.playing ? pauseAudio() : playAudio(); };
  const stop = () => { if (nativeEngineAvailable) void stopWinampAudio().then(() => getWinampAudioState()).then(setNativeStatus); else { player.pause(); void player.seekTo(0); } };
  useEffect(() => subscribeWinampRemoteActions((action) => {
    if (action === 'music.play') playAudio();
    else if (action === 'music.pause') pauseAudio();
    else if (action === 'music.stop') stop();
    else if (action === 'music.next') next();
    else if (action === 'music.previous') previous();
  }), [index, items, nativeStatus, player, repeat, shuffle]);
  const watchSecond = Math.floor(status.currentTime || 0);
  useEffect(() => {
    updateWatchMusicState({
      title: current?.name.replace(/\.[^.]+$/, '') || 'NO TRACK',
      artist: '',
      playing: Boolean(status.playing),
      position: watchSecond,
      duration: Math.floor(status.duration || 0),
      playlistCount: items.length,
      playlistIndex: current ? index + 1 : 0,
    });
  }, [current?.name, index, items.length, status.duration, status.playing, watchSecond]);
  const commitPlaylist = (nextItems: Item[]) => {
    const currentUri = current?.uri;
    setItems(nextItems);
    setSelectedUris(new Set());
    setPlaylistMenu(null);
    if (!nextItems.length) {
      if (nativeEngineAvailable) { void unloadWinampAudio(); setNativeStatus(emptyNativeState); } else { player.pause(); player.replace(null); }
      setIndex(0);
      return;
    }
    const retained = currentUri ? nextItems.findIndex(item => item.uri === currentUri) : -1;
    if (retained >= 0) setIndex(retained);
    else { const nextIndex = Math.min(index, nextItems.length - 1); setIndex(nextIndex); replaceAndPlay(nextItems[nextIndex]); }
  };
  const appendToPlaylist = (incoming: Item[]) => {
    const existing = new Set(items.map(item => item.uri));
    const added = incoming.filter(item => item.kind === 'audio' && !existing.has(item.uri));
    if (!added.length) return;
    const combined = [...items, ...added];
    setItems(combined);
    setSelectedUris(new Set(added.map(item => item.uri)));
    setPlaylistMenu(null);
    if (!items.length) { setIndex(0); replaceAndPlay(added[0]); }
  };
  useEffect(() => onMediaOpen('winamp', (incoming, mode) => {
    const media = incoming.map(item => ({ ...item, kind: ['mp4', 'mov', 'm4v', 'webm', 'avi'].includes(item.name.split('.').pop()?.toLowerCase() ?? '') ? 'video' as const : 'audio' as const }));
    if (mode === 'append') appendToPlaylist(media);
    else load(media);
  }), [items, player]);
  const addUrl = () => {
    setPlaylistMenu(null);
    Alert.prompt('Add URL', 'Enter a direct URL to an audio file.', async value => {
      const url = value?.trim();
      if (!url || !/^https?:\/\//i.test(url)) return;
      try {
        const cache = new Directory(Paths.cache, 'Winamp URL');
        if (!cache.exists) cache.create({ intermediates: true, idempotent: true });
        const rawName = decodeURIComponent(url.split('/').pop()?.split('?')[0] || `stream-${Date.now()}.mp3`);
        const name = rawName.replace(/[^a-z0-9._ -]/gi, '_') || `stream-${Date.now()}.mp3`;
        const target = new File(cache, `${Date.now()}-${name}`);
        const downloaded = await File.downloadFileAsync(url, target);
        appendToPlaylist([{ name, uri: downloaded.uri, kind: 'audio' }]);
      } catch (reason) { Alert.alert('Winamp', reason instanceof Error ? reason.message : String(reason)); }
    }, 'plain-text', 'https://');
  };
  const removeSelected = () => { const targets = selectedUris.size ? selectedUris : new Set(current ? [current.uri] : []); commitPlaylist(items.filter(item => !targets.has(item.uri))); };
  const cropSelected = () => { if (selectedUris.size) commitPlaylist(items.filter(item => selectedUris.has(item.uri))); };
  const removeMissing = () => commitPlaylist(items.filter(item => !item.uri.startsWith('file:') || new File(item.uri).exists));
  const reorderPlaylist = (ordered: Item[]) => { setPlaylistMenu(null); setItems(ordered); if (current) { const nextIndex = ordered.findIndex(item => item.uri === current.uri); if (nextIndex >= 0) setIndex(nextIndex); } };
  const selectPlaylistRow = (item: Item, itemIndex: number) => {
    const now = Date.now(), doubleTap = lastPlaylistTap.current.uri === item.uri && now - lastPlaylistTap.current.at < 420;
    lastPlaylistTap.current = { uri: item.uri, at: now };
    setSelectedUris(new Set([item.uri]));
    setPlaylistMenu(null);
    if (doubleTap) select(itemIndex);
  };
  const randomize = () => { setItems(currentItems => { const shuffled = [...currentItems].sort(() => Math.random() - .5); if (current) { const nextIndex = shuffled.findIndex(item => item.uri === current.uri); if (nextIndex >= 0) setIndex(nextIndex); } return shuffled; }); setSelectedUris(new Set()); setPlaylistMenu(null); setShuffle(true); };
  const chooseSkin = () => {
    setPlaylistMenu(null);
    openApp('files');
  };
  const restoreBaseSkin = () => { setPlaylistMenu(null); void useBaseWinampSkin(); };
  const applyPreset = (values: number[]) => { setEqBands(values); setPresetMenu(false); };
  useEffect(() => {
    if (!eqAuto || !current) { autoRequest.current += 1; return; }
    const request = ++autoRequest.current;
    resetSpectrumAnalysis();
    setEqBands(Array(11).fill(.5));
    const timer = setTimeout(() => {
      const run = async () => {
        const profile = spectrumAnalysis.current;
        const spectrum = profile.count ? profile.sum.map(value => value / profile.count) : bands;
        const state = nativeEngineAvailable ? await getWinampAudioState() : emptyNativeState;
        const analysis: WinampEqAnalysis = {
          trackName: current.name,
          format: state.format || current.name.split('.').pop()?.toLowerCase() || '',
          sampleRate: state.sampleRate,
          channels: state.channels,
          spectrum,
          peak: profile.peak,
        };
        const recommendation = autoEqMode === 'deterministic'
          ? recommendDeterministicWinampEq(analysis)
          : await import('../lib/local-llm').then(module => module.recommendWinampEqualizer(analysis));
        if (request !== autoRequest.current) return;
        setEqBands(recommendation.gains.map(gain => Math.max(0, Math.min(1, .5 - gain / 24))));
      };
      void run();
    }, 1800);
    return () => { clearTimeout(timer); };
  }, [autoEqMode, current?.uri, eqAuto]);
  const availableHeight = Math.max(240, viewportHeight - 44);
  const stageScale = Math.max(.62, Math.min(1, availableHeight / PLAYER_H));
  const logicalWidth = viewportWidth / stageScale, logicalHeight = availableHeight / stageScale;
  const heightFor = (id: PanelId) => id === 'playlist' ? PL_H : 116;
  const movePanel = (id: PanelId, point: Point) => {
    const snap = 10;
    const isAttachedBelow = (upper: PanelId, lower: PanelId) => Math.abs(positions[upper].x - positions[lower].x) < snap && Math.abs(positions[upper].y + (shaded[upper] ? 14 : heightFor(upper)) - positions[lower].y) < snap;
    const hasAbove = (Object.keys(positions) as PanelId[]).some(other => other !== id && isAttachedBelow(other, id));
    const group: PanelId[] = [id];
    if (!hasAbove) { let last = id; while (true) { const below = (Object.keys(positions) as PanelId[]).find(other => !group.includes(other) && isAttachedBelow(last, other)); if (!below) break; group.push(below); last = below; } }
    const groupBottom = Math.max(...group.map(member => positions[member].y + (shaded[member] ? 14 : heightFor(member))));
    const groupHeight = groupBottom - positions[id].y;
    let x = Math.max(0, Math.min(Math.max(0, logicalWidth - W), point.x));
    let y = Math.max(0, Math.min(Math.max(0, logicalHeight - groupHeight), point.y));
    (Object.entries(positions) as [PanelId, Point][]).forEach(([otherId, other]) => { if (group.includes(otherId)) return; const oh = shaded[otherId] ? 14 : heightFor(otherId), own = shaded[id] ? 14 : heightFor(id); if (Math.abs(x - other.x) < snap) x = other.x; if (Math.abs(y - other.y - oh) < snap) y = other.y + oh; if (Math.abs(y + own - other.y) < snap) y = other.y - own; if (Math.abs(x - other.x - W) < snap) x = other.x + W; if (Math.abs(x + W - other.x) < snap) x = other.x - W; });
    x = Math.max(0, Math.min(Math.max(0, logicalWidth - W), x));
    y = Math.max(0, Math.min(Math.max(0, logicalHeight - groupHeight), y));
    const dx = x - positions[id].x, dy = y - positions[id].y;
    setPositions(all => { const next = { ...all }; group.forEach(member => { next[member] = { x: all[member].x + dx, y: all[member].y + dy }; }); return next; });
  };
  const playlistMenuItems = playlistMenu === 'add' ? [
    { label: 'ADD URL', action: addUrl }, { label: 'ADD DIR', action: () => openFiles('append') }, { label: 'ADD FILE', action: () => openFiles('append') },
  ] : playlistMenu === 'remove' ? [
    { label: 'REM MISC', action: removeMissing }, { label: 'REM ALL', action: () => commitPlaylist([]) }, { label: 'CROP', action: cropSelected }, { label: 'REM SEL', action: removeSelected },
  ] : playlistMenu === 'select' ? [
    { label: 'INV SEL', action: () => { setSelectedUris(new Set(items.filter(item => !selectedUris.has(item.uri)).map(item => item.uri))); setPlaylistMenu(null); } },
    { label: 'SEL ZERO', action: () => { setSelectedUris(new Set()); setPlaylistMenu(null); } },
    { label: 'SEL ALL', action: () => { setSelectedUris(new Set(items.map(item => item.uri))); setPlaylistMenu(null); } },
  ] : playlistMenu === 'misc' ? [
    { label: 'LOAD SKIN', action: chooseSkin },
    { label: 'BASE SKIN', action: restoreBaseSkin },
    { label: 'SORT LIST', action: () => reorderPlaylist([...items].sort((a, b) => a.name.localeCompare(b.name))) },
    { label: 'FILE INF', action: () => { setPlaylistMenu(null); if (current) Alert.alert(current.name, `${current.uri}\n${clock(status.duration)}`); } },
    { label: 'MISC OPTS', action: () => { setPlaylistMenu(null); setShuffle(value => !value); } },
  ] : playlistMenu === 'list' ? [
    { label: 'NEW LIST', action: () => commitPlaylist([]) },
    { label: 'SORT LIST', action: () => reorderPlaylist([...items].sort((a, b) => a.name.localeCompare(b.name))) },
    { label: 'REVERSE', action: () => reorderPlaylist([...items].reverse()) },
    { label: 'RANDOMIZE', action: randomize },
  ] : [];
  const classicSkin = useMemo<NormalizedSkin>(() => {
    const sources: Partial<Record<SkinBitmapKey, ImageSourcePropType>> = {
      MAIN: skin.assets.main, TITLEBAR: skin.assets.titlebar, CBUTTONS: skin.assets.cbuttons, VOLUME: skin.assets.volume,
      BALANCE: skin.assets.balance, POSBAR: skin.assets.posbar, SHUFREP: skin.assets.shufrep, MONOSTER: skin.assets.monoster,
      PLAYPAUS: skin.assets.playpaus, NUMBERS: skin.assets.numbers, TEXT: skin.assets.text, EQMAIN: skin.assets.eqmain,
      EQ_EX: skin.assets.eqEx, PLEDIT: skin.assets.pledit, GEN: skin.assets.gen, GENEX: skin.assets.genex,
    };
    return {
      id: skin.id, name: skin.name, colors: skin.colors, playlistStyle: skin.playlistStyle, regions: {}, isFallback: !skin.installed, warnings: [],
      bitmaps: Object.fromEntries(Object.entries(sources).filter(([, source]) => source).map(([key, source]) => [key, { source, ...(skin.dimensions?.[key as WinampSkinKey] ?? bitmapDimensions[key as SkinBitmapKey]) }])) as NormalizedSkin['bitmaps'],
    };
  }, [skin]);
  const activeBands = nativeEngineAvailable || player.isAudioSamplingSupported ? bands : fallbackBands(status.currentTime, status.playing), title = current?.name || (es ? 'ABRE ARCHIVOS DESDE MI PC' : 'OPEN FILES FROM MY COMPUTER');
  if (hidden) return null;
  return <Fragment><View pointerEvents="box-none" style={[s.playerStage, { left: -(1 - stageScale) * logicalWidth / 2, top: -(1 - stageScale) * logicalHeight / 2, width: logicalWidth, height: logicalHeight, zIndex: activeTask ? 90 : 12, elevation: activeTask ? 90 : 12, transform: [{ scale: stageScale }] }]}>
    <Draggable id="main" point={positions.main} height={shaded.main ? 14 : MAIN_H} shaded={false} active={activePanel === 'main'} taskActive={activeTask} scale={stageScale} onFocus={() => { setActivePanel('main'); onActivate?.(); }} onMove={movePanel} title={handlers => <MainWindow skin={classicSkin} playbackState={{ status: status.playing ? 'playing' : status.isLoaded ? 'paused' : 'stopped', timeElapsed: status.currentTime, duration: status.duration, kbps: 128, khz: 44, isStereo: true, trackTitle: `${index + 1}. ${title} (${clock(status.duration)})`, volume: (muted ? 0 : volume) * 100, balance: balance * 200 - 100, shuffle, repeat, eqOpen: eqVisible, playlistOpen: playlistVisible, windowShade: shaded.main }} spectrum={activeBands} titlePanHandlers={handlers} onPlay={playAudio} onPause={pauseAudio} onStop={stop} onPrevious={previous} onNext={next} onSeek={seekAudio} onVolumeChange={value => setSystemVolume({ level: value / 100, muted: false })} onBalanceChange={value => setBalance((value + 100) / 200)} onToggleShuffle={() => setShuffle(value => !value)} onToggleRepeat={() => setRepeat(value => !value)} onToggleEq={() => setEqVisible(value => !value)} onTogglePlaylist={() => setPlaylistVisible(value => !value)} onToggleShade={() => setShaded(value => ({ ...value, main: !value.main }))} onMinimize={onMinimize} onClose={onClose} />}><View />
    </Draggable>
    {eqVisible && <Draggable id="eq" point={positions.eq} height={shaded.eq ? 14 : EQ_H} shaded={false} active={activePanel === 'eq'} taskActive={activeTask} scale={stageScale} onFocus={() => { setActivePanel('eq'); onActivate?.(); }} onMove={movePanel} title={handlers => <EqualizerWindow skin={classicSkin} enabled={eqEnabled} auto={eqAuto} values={eqBands} shaded={shaded.eq} titlePanHandlers={handlers} onToggleEnabled={() => setEqEnabled(value => !value)} onToggleAuto={() => setEqAuto(value => !value)} onToggleShade={() => setShaded(value => ({ ...value, eq: !value.eq }))} onClose={() => setEqVisible(false)} onPreset={() => setPresetMenu(value => !value)} onChange={(band, value) => setEqBands(all => all.map((item, itemIndex) => itemIndex === band ? value : item))} />}>
      {presetMenu && <View style={s.presetMenu}><SoundPressable onPress={() => applyPreset(Array(11).fill(.5))}><Text style={s.presetItem}>Flat</Text></SoundPressable><SoundPressable onPress={() => applyPreset([.45,.28,.35,.58,.67,.53,.38,.29,.31,.36,.42])}><Text style={s.presetItem}>Rock</Text></SoundPressable><SoundPressable onPress={() => applyPreset([.5,.42,.38,.48,.6,.65,.52,.4,.38,.42,.47])}><Text style={s.presetItem}>Pop</Text></SoundPressable><SoundPressable onPress={() => applyPreset([.5,.62,.58,.52,.45,.38,.34,.38,.46,.55,.62])}><Text style={s.presetItem}>Classical</Text></SoundPressable></View>}
    </Draggable>}
    {playlistVisible && <Draggable id="playlist" point={positions.playlist} height={shaded.playlist ? 14 : PL_H} shaded={false} active={activePanel === 'playlist'} taskActive={activeTask} scale={stageScale} onFocus={() => { setActivePanel('playlist'); onActivate?.(); }} onMove={movePanel} title={handlers => <PlaylistWindow skin={classicSkin} tracks={items.map((item, itemIndex) => ({ id: item.uri, title: item.name, duration: itemIndex === index ? clock(status.duration) : '--:--', selected: selectedUris.has(item.uri) }))} shaded={shaded.playlist} currentTime={`${clock(status.currentTime)}/${clock(status.duration)}`} totalTime={items.length ? clock(status.duration) : '0:00'} titlePanHandlers={handlers} onSelect={itemIndex => selectPlaylistRow(items[itemIndex], itemIndex)} onToggleShade={() => setShaded(value => ({ ...value, playlist: !value.playlist }))} onClose={() => setPlaylistVisible(false)} onAdd={() => setPlaylistMenu(value => value === 'add' ? null : 'add')} onRemove={() => setPlaylistMenu(value => value === 'remove' ? null : 'remove')} onSelectMenu={() => setPlaylistMenu(value => value === 'select' ? null : 'select')} onMisc={() => setPlaylistMenu(value => value === 'misc' ? null : 'misc')} onList={() => setPlaylistMenu(value => value === 'list' ? null : 'list')} onPrevious={previous} onPlayPause={toggle} onStop={stop} onNext={next} emptyLabel={es ? 'AGREGAR ARCHIVOS DESDE MI PC' : 'ADD FILES FROM MY COMPUTER'} menu={playlistMenu ? <PlaylistPopup left={playlistMenu === 'list' ? undefined : playlistMenu === 'add' ? 14 : playlistMenu === 'remove' ? 43 : playlistMenu === 'select' ? 72 : 101} right={playlistMenu === 'list' ? 22 : undefined} items={playlistMenuItems} /> : undefined} />}><View /></Draggable>}</View>
    <VirtualFilePicker visible={filePickerMode !== null} language={language} title={es ? 'Abrir archivo(s)' : 'Open file(s)'} extensions={['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac']} multiple onCancel={() => setFilePickerMode(null)} onPickMany={(picked) => { const mode = filePickerMode; setFilePickerMode(null); const media = picked.map((item) => ({ ...item, kind: 'audio' as const })); if (mode === 'append') appendToPlaylist(media); else load(media); }} />
  </Fragment>;
}

const bevel = { borderWidth: 1, borderTopColor: '#c4c8cf', borderLeftColor: '#c4c8cf', borderRightColor: '#282a34', borderBottomColor: '#282a34', backgroundColor: '#717784' } as const;
const s = StyleSheet.create({
  playerStage: { position: 'absolute', overflow: 'visible' },
  panel: { position: 'absolute', overflow: 'hidden', shadowColor: '#000', shadowOpacity: .65, shadowRadius: 2, shadowOffset: { width: 2, height: 2 } },
  mainTitle: { position: 'absolute', zIndex: 20, left: 0, right: 0, top: 0, height: 14 }, mainShadeHit: { position: 'absolute', right: 11, top: 2, width: 9, height: 9 }, mainCloseHit: { position: 'absolute', right: 2, top: 2, width: 9, height: 9 }, subTitle: { zIndex: 20, height: 14, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, backgroundColor: '#292a3b', borderTopWidth: 1, borderTopColor: '#777889' }, titleLines: { flex: 1, gap: 1 }, titleLine: { height: 1, backgroundColor: '#a89d61' }, subTitleText: { color: '#d9d9df', fontFamily: 'MSW98UIBold', fontSize: 8, letterSpacing: 1 }, subButton: { width: 10, height: 10, alignItems: 'center', justifyContent: 'center', ...bevel }, subButtonText: { color: '#d7d7dc', fontSize: 7 },
  mainBg: { position: 'absolute', width: 275, height: 116 }, timeDisplay: { position: 'absolute', left: 28, top: 26, width: 70, height: 15, flexDirection: 'row', alignItems: 'center' }, playGlyph: { width: 13, color: '#22f63a', fontFamily: 'MSW98UIBold', fontSize: 13 }, bitmapNumber: { height: 13, flexDirection: 'row' }, visualizer: { position: 'absolute', left: 24, top: 45, width: 76, height: 16, flexDirection: 'row', alignItems: 'flex-end', gap: 1 }, visualColumn: { flex: 1, height: '100%', justifyContent: 'flex-end' }, visualBar: { width: '100%' }, visualPeak: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#c9d61d' }, ticker: { position: 'absolute', left: 111, top: 27, width: 151, height: 11, justifyContent: 'center', overflow: 'hidden' }, tickerText: { color: '#20f235', fontFamily: 'Pixelify', fontSize: 8, lineHeight: 9, letterSpacing: .2 }, meta: { position: 'absolute', top: 43, color: '#d5d5da', fontFamily: 'MSW98UIBold', fontSize: 8 }, metaLabel: { position: 'absolute', top: 44, color: '#a9a9b3', fontFamily: 'MSW98UI', fontSize: 6 }, stereo: { position: 'absolute', right: 15, top: 41, width: 29, height: 12 },
  positionBar: { position: 'absolute', left: 16, top: 72, width: 248, height: 10 }, positionThumb: { position: 'absolute', top: 0, width: 29, height: 10, marginLeft: -14, overflow: 'hidden' }, volumeBar: { position: 'absolute', left: 107, top: 57, width: 68, height: 13 }, balanceBar: { position: 'absolute', left: 177, top: 57, width: 38, height: 13, overflow: 'hidden' }, smallThumb: { position: 'absolute', top: 1, width: 14, height: 11, marginLeft: -7, overflow: 'hidden' }, transportRow: { position: 'absolute', left: 16, top: 88, flexDirection: 'row' }, transportButton: { width: 23, height: 18, overflow: 'hidden' }, disabled: { opacity: .4 },
  toggleButton: { position: 'absolute', top: 58, height: 12, alignItems: 'center', justifyContent: 'center', ...bevel }, eqToggle: { left: 219, width: 22 }, plToggle: { left: 242, width: 22 }, active: { backgroundColor: '#515862', borderTopColor: '#20222b', borderLeftColor: '#20222b', borderRightColor: '#abb0b9', borderBottomColor: '#abb0b9' }, toggleText: { color: '#16202a', fontFamily: 'MSW98UIBold', fontSize: 6 }, shuffle: { position: 'absolute', left: 164, top: 90, width: 46, height: 13, alignItems: 'center', justifyContent: 'center', ...bevel }, repeat: { position: 'absolute', left: 211, top: 90, width: 23, height: 13, alignItems: 'center', justifyContent: 'center', ...bevel },
  eqCrop: { position: 'absolute', top: 14, width: 275, height: 102, overflow: 'hidden' }, eqBg: { position: 'absolute', width: 275, height: 315 }, eqSmall: { position: 'absolute', top: 20, width: 25, height: 10, alignItems: 'center', justifyContent: 'center', ...bevel }, eqActive: { backgroundColor: '#d7e3dc' }, eqSmallText: { color: '#25333a', fontFamily: 'MSW98UIBold', fontSize: 6 }, preset: { position: 'absolute', right: 12, top: 20, width: 43, height: 10, alignItems: 'center', justifyContent: 'center', ...bevel }, eqCurve: { position: 'absolute', left: 87, top: 18, width: 112, height: 23, overflow: 'hidden' }, eqCurveOff: { opacity: .25 }, eqCurveDot: { position: 'absolute', width: 3, height: 3, marginLeft: -1, marginTop: -1, borderRadius: 2 }, eqSliders: { position: 'absolute', left: 13, top: 42, width: 245, height: 64, flexDirection: 'row', justifyContent: 'space-between' }, eqSlidersOff: { opacity: .35 }, eqSlider: { width: 14, height: 64, alignItems: 'center' }, eqTrackImage: { position: 'absolute', top: 0, width: 14, height: 63 }, eqThumbImage: { position: 'absolute', left: 1, width: 11, height: 11 }, presetMenu: { position: 'absolute', zIndex: 80, elevation: 80, right: 10, top: 31, width: 70, padding: 2, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' }, presetItem: { minHeight: 18, paddingHorizontal: 5, paddingTop: 4, color: '#111', fontFamily: 'MSW98UI', fontSize: 8 },
  playlistFrame: { position: 'absolute', left: 7, right: 7, top: 14, bottom: 38, padding: 5, paddingRight: 14, backgroundColor: '#242638', borderLeftWidth: 3, borderLeftColor: '#11121c', borderRightWidth: 3, borderRightColor: '#55566b', borderBottomWidth: 2, borderBottomColor: '#66677a' }, playlistList: { flex: 1, backgroundColor: '#000' }, playlistContent: { minHeight: 110, padding: 3 }, playlistRow: { height: 17, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 2 }, rowActive: { backgroundColor: '#0000c6' }, playlistText: { flex: 1, color: '#00ff00', fontFamily: 'MSW98UIBold', fontSize: 9 }, textActive: { color: '#fff' }, playlistTime: { color: '#00ff00', fontFamily: 'MSW98UIBold', fontSize: 9 }, empty: { flex: 1, minHeight: 104, alignItems: 'center', justifyContent: 'center' }, emptyText: { color: '#00ff00', fontFamily: 'MSW98UIBold', fontSize: 8 }, playlistScroll: { position: 'absolute', top: 5, right: 1, bottom: 5, width: 10, backgroundColor: '#292a3a' }, scrollArrowUp: { width: 0, height: 0, marginLeft: 2, marginTop: 2, borderLeftWidth: 3, borderRightWidth: 3, borderBottomWidth: 4, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#8d8e9b' }, scrollThumb: { flex: 1, minHeight: 12, marginHorizontal: 2, marginVertical: 3, borderWidth: 1, borderTopColor: '#d5c15d', borderLeftColor: '#d5c15d', borderRightColor: '#5e5422', borderBottomColor: '#5e5422', backgroundColor: '#8d813c' }, scrollArrowDown: { width: 0, height: 0, marginLeft: 2, marginBottom: 2, borderLeftWidth: 3, borderRightWidth: 3, borderTopWidth: 4, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#8d8e9b' }, playlistBottom: { position: 'absolute', left: 0, bottom: 0, width: 275, height: 38, overflow: 'hidden' }, playlistHit: { position: 'absolute', bottom: 3, height: 20 }, playlistTransportHit: { position: 'absolute', bottom: 3, width: 12, height: 12 }, playlistPopup: { position: 'absolute', zIndex: 100, elevation: 100, bottom: 37, width: 45, padding: 1, backgroundColor: '#27283b', borderWidth: 1, borderTopColor: '#77788c', borderLeftColor: '#77788c', borderRightColor: '#10111b', borderBottomColor: '#10111b' }, playlistPopupButton: { height: 17, alignItems: 'center', justifyContent: 'center', ...bevel }, playlistPopupText: { color: '#17222c', fontFamily: 'Pixelify', fontSize: 6, lineHeight: 7, textAlign: 'center' }, playlistCounter: { position: 'absolute', right: 52, bottom: 21, color: '#00ff00', fontFamily: 'MSW98UIBold', fontSize: 8 }, playlistTotal: { position: 'absolute', right: 54, bottom: 3, color: '#00ff00', fontFamily: 'MSW98UIBold', fontSize: 8 },
});
