import { SoundPressable } from '../components/sound-pressable';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, type ImageSourcePropType, InputAccessoryView, Keyboard, PanResponder, Platform, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Battery from 'expo-battery';
import { hubApps, type AppId, type AppLanguage, type HubApp } from '../apps/catalog';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { KeyboardProxyWindow, ProxyTextInput, setKeyboardProxyEnabled } from '../lib/keyboard-proxy';
import { ScreenSaver } from '../apps/screen-saver';
import { loadDesktopState, saveDesktopState } from '../lib/desktop-state';
import { setExperimentalTextEngineEnabled } from '../lib/local-llm';
import { setAiEngineConfig, subscribeAiEngineConfig, type AiEngineMode } from '../lib/network-config';
import { getSystemVolume, setSystemVolume, subscribeSystemVolume } from '../lib/system-volume';
import { listInstalledVbApps, requestVbAppRun, subscribeVbApps, type VbAppPackage } from '../lib/vb-apps';
import { configureSystemSounds, playSystemSound } from '../lib/system-sounds';
import { dispatchVirtualMousePress } from '../lib/virtual-mouse';
import { DateTimeProperties } from '../apps/date-time-properties';
import { activateWatchBridge, subscribeWatchActions } from 'apple-watch-bridge';
import { requestWinampRemoteAction, type WinampRemoteAction } from '../lib/winamp-remote-events';
import { activateSnackHubLLMHost } from '../lib/snackhub-lan-host';
import { DesktopThemeProvider, raisedBevel, insetBevel, useDesktopTheme, type DesktopTheme } from '../theme/desktop-theme';

type Frame = { x: number; y: number; width: number; height: number; maximized?: boolean };
type OpenWindow = { id: AppId; minimized: boolean };
type DesktopIconCell = { column: number; row: number };
type DesktopIconDrag = { id: AppId; x: number; y: number };
const TASKBAR = 34;
const MIN_WIDTH = 260;
const MIN_HEIGHT = 220;
const DESKTOP_GRID_X = 8;
const DESKTOP_GRID_Y = 9;
const DESKTOP_CELL_WIDTH = 76;
const DESKTOP_CELL_HEIGHT = 66;
function desktopGridDimensions(width: number, height: number) {
  return {
    columns: Math.max(1, Math.floor((width - DESKTOP_GRID_X) / DESKTOP_CELL_WIDTH)),
    rows: Math.max(1, Math.floor((height - TASKBAR - DESKTOP_GRID_Y) / DESKTOP_CELL_HEIGHT)),
  };
}
const startIcon = require('../../assets/icons/win98/start.png');
const helperMascot = require('../../assets/images/mascot-placeholder.jpg');
const calendarIcon = require('../../assets/icons/win98/calendar.png');
const shutdownIcon = require('../../assets/icons/win98/shutdown.png');
const volumeIcon = require('../../assets/icons/win98/volume.png');
const volumeMutedIcon = require('../../assets/icons/win98/volume-muted.png');
const batteryStatusSprite = require('../../assets/icons/win98/battery-status-sprite.png');
const programsIcon = require('../../assets/icons/win98/start-menu/programs.png');
const favoritesIcon = require('../../assets/icons/win98/start-menu/favorites.png');
const documentsIcon = require('../../assets/icons/win98/start-menu/documents.png');
const settingsStartIcon = require('../../assets/icons/win98/start-menu/settings.png');
const helpStartIcon = require('../../assets/icons/win98/start-menu/help.png');
const runStartIcon = require('../../assets/icons/win98/start-menu/run.png');
const logoffStartIcon = require('../../assets/icons/win98/start-menu/logoff.png');
const powerWarningIcon = require('../../assets/icons/win98/files/warning.png');
const mouseArrowSprite = require('../../assets/images/virtual-mouse/cursor-arrow.png');
const mouseHandSprite = require('../../assets/images/virtual-mouse/cursor-hand.png');
const mouseBusySprite = require('../../assets/images/virtual-mouse/cursor-busy.png');
const llmWindowIds = new Set<AppId>(['conference', 'files', 'files2', 'files3', 'mini-gpt', 'mini-codex', 'web-studio', 'ocr-data', 'terminal']);

const iconAssets: Record<AppId, ImageSourcePropType> = {
  conference: require('../../assets/icons/win98/conference.png'),
  'gas-wizard': require('../../assets/images/gas-wizard/icon.png'),
  files: require('../../assets/icons/win98/file-manager.png'),
  files2: require('../../assets/icons/win98/file-manager.png'),
  files3: require('../../assets/icons/win98/file-manager.png'),
  find: require('../../assets/icons/win98/find.png'),
  network: require('../../assets/icons/win98/network-neighborhood.png'),
  browser: require('../../assets/icons/win98/internet-explorer.png'),
  'mini-gpt': require('../../assets/icons/win98/mini-gpt.png'),
  'mini-codex': require('../../assets/icons/win98/mini-codex.png'),
  'web-studio': require('../../assets/icons/win98/web-studio.png'),
  'ocr-data': require('../../assets/icons/win98/classic-programs/imaging.png'),
  'visual-basic': require('../../assets/icons/win98/visual-basic.png'),
  'vb-runtime': require('../../assets/icons/win98/vb-build.png'),
  'task-manager': require('../../assets/icons/win98/task-manager.png'),
  terminal: require('../../assets/icons/win98/ms-dos.png'),
  'burning-one': require('../../assets/icons/win98/files/warning.png'),
  'awakening-boot-a': require('../../assets/icons/win98/ms-dos.png'),
  'awakening-boot-b': require('../../assets/icons/win98/ms-dos.png'),
  awakening: require('../../assets/icons/win98/ms-dos.png'),
  music: require('../../assets/icons/win98/media-player.png'),
  winamp: require('../../assets/icons/win98/winamp.png'),
  visualizers: require('../../assets/icons/win98/media-player.png'),
  'sound-recorder': require('../../assets/icons/win98/sound-recorder.png'),
  vidcap: require('../../assets/icons/win98/vidcap/photo.png'),
  'sony-handycam': require('../../assets/icons/win98/vidcap/video.png'),
  notepad: require('../../assets/icons/win98/notepad.png'),
  notes: require('../../assets/icons/win98/wordpad.png'),
  spreadsheet: require('../../assets/icons/win98/spreadsheet.png'),
  pdf: require('../../assets/icons/win98/pdf-reader.png'),
  timer: require('../../assets/icons/win98/clock.png'),
  calculator: require('../../assets/icons/win98/calculator.png'),
  counter: require('../../assets/icons/win98/calculator.png'),
  converter: require('../../assets/icons/win98/converter.png'),
  settings: require('../../assets/icons/win98/control-panel.png'),
  'system-version': require('../../assets/icons/win98/control-panel/system.png'),
  helper: require('../../assets/icons/win98/help.png'),
  paint: require('../../assets/icons/win98/classic-programs/paint.png'),
  'character-map': require('../../assets/icons/win98/classic-programs/character-map.png'),
  imaging: require('../../assets/icons/win98/classic-programs/imaging.png'),
  'address-book': require('../../assets/icons/win98/classic-programs/address-book.png'),
  'outlook-express': require('../../assets/icons/win98/classic-programs/outlook-express.png'),
  'dial-up-networking': require('../../assets/icons/win98/classic-programs/dial-up-networking.png'),
  backup: require('../../assets/icons/win98/classic-programs/backup.png'),
  scandisk: require('../../assets/icons/win98/classic-programs/scandisk.png'),
  'disk-defragmenter': require('../../assets/icons/win98/classic-programs/disk-defragmenter.png'),
  'cd-player': require('../../assets/icons/win98/classic-programs/cd-player.png'),
  solitaire: require('../../assets/icons/win98/classic-programs/solitaire.png'),
  freecell: require('../../assets/icons/win98/classic-programs/freecell.png'),
  minesweeper: require('../../assets/icons/win98/classic-programs/minesweeper.png'),
  hearts: require('../../assets/icons/win98/classic-programs/hearts.png'),
};
const desktopApps = hubApps.filter((app) => app.desktop !== false);

function PixelIcon({ id, size = 32 }: { id: AppId; size?: number }) {
  return <Image source={iconAssets[id]} resizeMode="contain" style={{ width: size, height: size }} />;
}

function BatteryTrayIcon({ power }: { power: Battery.PowerState }) {
  const unavailable = power.batteryLevel < 0;
  const percent = unavailable ? null : Math.round(power.batteryLevel * 100);
  const charging = power.batteryState === Battery.BatteryState.CHARGING || power.batteryState === Battery.BatteryState.FULL;
  const column = unavailable ? 1 : charging && percent != null && percent < 75 ? 1 : 0;
  const row = unavailable || (!charging && percent != null && percent <= 20) ? 1 : 0;
  return <View style={styles.batterySpriteViewport}><Image source={batteryStatusSprite} resizeMode="stretch" style={[styles.batterySpriteImage, { left: -22 * column, top: -22 * row }]} /></View>;
}

function TrayClock({ onPress }: { onPress: () => void }) {
  const { theme } = useDesktopTheme();
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return <SoundPressable onPress={onPress} style={styles.clockTray}><Text style={[styles.clockText, { color: theme.colors.text }]}>{time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text></SoundPressable>;
}

function CalendarPopup({ language, onClose }: { language: AppLanguage; onClose: () => void }) {
  const { theme } = useDesktopTheme();
  return <View style={[styles.calendarPopup, raisedBevel(theme), { backgroundColor: theme.colors.surface, borderRadius: theme.metrics.windowRadius }]}><View style={[styles.calendarHeader, { minHeight: theme.metrics.titleBarHeight, backgroundColor: theme.colors.activeTitleStart }]}><Image source={calendarIcon} style={styles.calendarIcon} /><Text style={[styles.calendarTitle, { color: theme.colors.titleText }]}>{language === 'es' ? 'Propiedades de fecha y hora' : 'Date/Time Properties'}</Text><SoundPressable onPress={onClose} style={[styles.calendarClose, raisedBevel(theme), { backgroundColor: theme.colors.surface }]}><Text style={[styles.calendarCloseText, { color: theme.colors.text }]}>x</Text></SoundPressable></View><ScrollView nestedScrollEnabled showsVerticalScrollIndicator persistentScrollbar contentContainerStyle={styles.calendarScroll}><DateTimeProperties language={language} /></ScrollView></View>;
}

function WindowGlyph({ kind }: { kind: 'minimize' | 'maximize' | 'restore' | 'close' }) {
  if (kind === 'minimize') return <View style={styles.glyphMinimize} />;
  if (kind === 'close') return <View style={styles.glyphClose}><View style={[styles.glyphCloseStroke, styles.glyphCloseA]} /><View style={[styles.glyphCloseStroke, styles.glyphCloseB]} /></View>;
  if (kind === 'restore') return <View style={styles.glyphRestore}><View style={styles.glyphRestoreBack} /><View style={styles.glyphRestoreFront} /></View>;
  return <View style={styles.glyphMaximize} />;
}

function ResizeGrip() { return <View style={styles.resizeGrip}>{[0, 1, 2].map((line) => <View key={line} style={[styles.resizeGripLine, { right: 2 + line * 5, bottom: 2 }]} />)}</View>; }

function PixelCursor({ mode }: { mode: 'arrow' | 'hand' | 'busy' }) {
  const source = mode === 'hand' ? mouseHandSprite : mode === 'busy' ? mouseBusySprite : mouseArrowSprite;
  return <Image source={source} resizeMode="contain" style={[styles.cursorImage, mode === 'hand' && styles.cursorHandImage, mode === 'busy' && styles.cursorBusyImage]} />;
}

function StartRow({ icon, label, arrow, selected, onPress }: { icon: ImageSourcePropType; label: string; arrow?: boolean; selected?: boolean; onPress: () => void }) {
  const { theme } = useDesktopTheme();
  return <SoundPressable onPress={onPress} style={[styles.classicStartRow, selected && { backgroundColor: theme.colors.selection }]}><Image source={icon} resizeMode="contain" style={styles.classicStartIcon} /><Text numberOfLines={1} style={[styles.classicStartLabel, { color: selected ? theme.colors.selectionText : theme.colors.text }]}>{label}</Text>{arrow && <View style={[styles.classicStartArrow, { borderLeftColor: selected ? theme.colors.selectionText : theme.colors.text }]} />}</SoundPressable>;
}

function StartAppRow({ app, language, onPress }: { app: HubApp; language: AppLanguage; onPress: () => void }) {
  const { theme } = useDesktopTheme();
  return <SoundPressable onPress={onPress} style={({ pressed }) => [styles.startSubRow, pressed && { backgroundColor: theme.colors.selection }]}><PixelIcon id={app.id} size={22} /><Text numberOfLines={1} style={[styles.startSubLabel, { color: theme.colors.text }]}>{appCopy(app, language).shortTitle}</Text></SoundPressable>;
}

function StartVbAppRow({ app, onPress }: { app: VbAppPackage; onPress: () => void }) {
  const { theme } = useDesktopTheme();
  return <SoundPressable onPress={onPress} style={({ pressed }) => [styles.startSubRow, pressed && { backgroundColor: theme.colors.selection }]}><Image source={iconAssets['vb-runtime']} resizeMode="contain" style={{ width: 22, height: 22 }} /><Text numberOfLines={1} style={[styles.startSubLabel, { color: theme.colors.text }]}>{app.title}</Text></SoundPressable>;
}

function initialFrame(width: number, height: number, offset = 0): Frame {
  const usableHeight = Math.max(MIN_HEIGHT, height - TASKBAR - 12);
  const frameWidth = Math.max(MIN_WIDTH, Math.min(width - 18, width * 0.72, 760));
  const frameHeight = Math.max(MIN_HEIGHT, Math.min(usableHeight, usableHeight * 0.78, 580));
  return { x: Math.max(8, (width - frameWidth) / 2 + offset), y: Math.max(8, (usableHeight - frameHeight) / 2 + offset), width: frameWidth, height: frameHeight };
}

function initialAppFrame(id: AppId, width: number, height: number, offset = 0): Frame {
  if (id === 'awakening-boot-a' || id === 'awakening-boot-b') {
    const bootWidth = Math.max(MIN_WIDTH, Math.min(width - 24, 430));
    const bootHeight = Math.max(MIN_HEIGHT, Math.min(height - TASKBAR - 30, 255));
    const shifted = id === 'awakening-boot-b';
    return { x: shifted ? Math.min(58, Math.max(8, width - bootWidth - 8)) : 12, y: shifted ? 42 : 12, width: bootWidth, height: bootHeight };
  }
  if (id === 'awakening') {
    const usableHeight = Math.max(MIN_HEIGHT, height - TASKBAR - 12);
    const frameWidth = Math.max(MIN_WIDTH, Math.min(width - 18, 620));
    const frameHeight = Math.max(MIN_HEIGHT, Math.min(usableHeight, 430));
    return { x: Math.max(8, (width - frameWidth) / 2), y: Math.max(8, (usableHeight - frameHeight) / 2), width: frameWidth, height: frameHeight };
  }
  if (id === 'gas-wizard' || id === 'browser' || id === 'files' || id === 'files2' || id === 'files3' || id === 'network' || id === 'pdf' || id === 'spreadsheet' || id === 'mini-codex' || id === 'web-studio' || id === 'ocr-data' || id === 'visual-basic' || id === 'vb-runtime') {
    const usableHeight = Math.max(MIN_HEIGHT, height - TASKBAR - 12);
    const frameWidth = Math.max(MIN_WIDTH, Math.min(width - 18, 900));
    const frameHeight = Math.max(MIN_HEIGHT, Math.min(usableHeight, 680));
    return { x: Math.max(8, (width - frameWidth) / 2 + offset), y: Math.max(8, (usableHeight - frameHeight) / 2 + offset), width: frameWidth, height: frameHeight };
  }
  if (id === 'mini-gpt') {
    const usableHeight = Math.max(MIN_HEIGHT, height - TASKBAR - 12);
    const frameWidth = Math.max(MIN_WIDTH, Math.min(width - 18, 460));
    const frameHeight = Math.max(MIN_HEIGHT, Math.min(usableHeight, 590));
    return { x: Math.max(8, (width - frameWidth) / 2 + offset), y: Math.max(8, (usableHeight - frameHeight) / 2 + offset), width: frameWidth, height: frameHeight };
  }
  if (id === 'calculator') {
    const usableHeight = Math.max(MIN_HEIGHT, height - TASKBAR - 12);
    const frameWidth = Math.max(MIN_WIDTH, Math.min(width - 18, 390));
    const frameHeight = Math.max(MIN_HEIGHT, Math.min(usableHeight, 405));
    return { x: Math.max(8, (width - frameWidth) / 2 + offset), y: Math.max(8, (usableHeight - frameHeight) / 2 + offset), width: frameWidth, height: frameHeight };
  }
  if (id === 'vidcap' || id === 'sony-handycam') {
    const usableHeight = Math.max(MIN_HEIGHT, height - TASKBAR - 12);
    const frameWidth = Math.max(MIN_WIDTH, Math.min(width - 18, 680));
    const frameHeight = Math.max(MIN_HEIGHT, Math.min(usableHeight, 520));
    return { x: Math.max(8, (width - frameWidth) / 2 + offset), y: Math.max(8, (usableHeight - frameHeight) / 2 + offset), width: frameWidth, height: frameHeight };
  }
  if (id === 'sound-recorder') {
    const usableHeight = Math.max(MIN_HEIGHT, height - TASKBAR - 12);
    const frameWidth = Math.max(MIN_WIDTH, Math.min(width - 18, 650));
    const frameHeight = Math.max(MIN_HEIGHT, Math.min(usableHeight, 350));
    return { x: Math.max(8, (width - frameWidth) / 2 + offset), y: Math.max(8, (usableHeight - frameHeight) / 2 + offset), width: frameWidth, height: frameHeight };
  }
  if (id === 'minesweeper' || id === 'solitaire' || id === 'disk-defragmenter') {
    const usableHeight = Math.max(MIN_HEIGHT, height - TASKBAR - 12);
    const frameWidth = Math.max(MIN_WIDTH, Math.min(width - 18, 600));
    const frameHeight = Math.max(MIN_HEIGHT, Math.min(usableHeight, 520));
    return { x: Math.max(8, (width - frameWidth) / 2 + offset), y: Math.max(8, (usableHeight - frameHeight) / 2 + offset), width: frameWidth, height: frameHeight };
  }
  if (id !== 'music') return initialFrame(width, height, offset);
  const usableHeight = Math.max(MIN_HEIGHT, height - TASKBAR - 12);
  const frameWidth = Math.max(MIN_WIDTH, Math.min(width - 18, 510));
  const frameHeight = Math.max(MIN_HEIGHT, Math.min(usableHeight, 430));
  return { x: Math.max(8, (width - frameWidth) / 2 + offset), y: Math.max(8, (usableHeight - frameHeight) / 2 + offset), width: frameWidth, height: frameHeight };
}

const englishApps: Partial<Record<AppId, { title: string; shortTitle: string; description: string; help: string }>> = {
  'gas-wizard': { title: 'HUB Gas & Trip Wizard', shortTitle: 'Gas Wizard', description: 'Vehicles, fuel, trips and telemetry.', help: 'Manage vehicles, refuels, trips, navigation, history and reports in independent windows.' },
  files: { title: 'Exploring - C:\\', shortTitle: 'My Computer', description: 'Manage the virtual C: drive.', help: 'Browse, create, import, edit and share files stored by Panes98 Plus!.' },
  files2: { title: 'Exploring - C:\\', shortTitle: 'My Computer (2)', description: 'A second independent My Computer window.', help: 'Inspect another virtual folder at the same time.' },
  files3: { title: 'Exploring - C:\\', shortTitle: 'My Computer (3)', description: 'A third independent My Computer window.', help: 'Open a third view of the virtual C: drive.' },
  find: { title: 'Find: All Files', shortTitle: 'Find', description: 'Find files and folders on C:.', help: 'Type all or part of a name and open the result with its associated application.' },
  network: { title: 'Network Neighborhood', shortTitle: 'Network', description: 'Browse LAN computers and services.', help: 'Check the wrapper, Ollama and Metro on your Mac; open local resources or select the shared LAN endpoint.' },
  browser: { title: 'Microsoft Internet Explorer', shortTitle: 'Internet Explorer', description: 'Browse Internet pages.', help: 'Enter an address or search and use the controls to navigate.' },
  'mini-gpt': { title: 'Mini GPT', shortTitle: 'Mini GPT', description: 'A local assistant powered by Qwen Vision.', help: 'Chat with Qwen3-VL or attach an image for offline analysis.' },
  'web-studio': { title: 'Mini Web Studio', shortTitle: 'Web Studio', description: 'Create HTML, CSS and JavaScript with Qwen.', help: 'Receive visual references from Mini GPT, generate a project and run it in an isolated web preview.' },
  'visual-basic': { title: 'Microsoft Visual Basic 98', shortTitle: 'Visual Basic', description: 'Visual mini-application designer.', help: 'Place controls on a form, edit their properties and export it as HTML, CSS and JavaScript to Web Studio.' },
  'vb-runtime': { title: 'VB Applications', shortTitle: 'VB Applications', description: 'Run installed Visual Basic mini-applications.', help: 'Open and remove .vbapp packages. Every program runs in a sandbox without iOS system access.' },
  'task-manager': { title: 'Task Manager', shortTitle: 'Tasks', description: 'Control windows and the local engine.', help: 'Switch, minimize or end windows; stop generations and release Qwen from memory.' },
  'mini-codex': { title: 'Mini Codex C IDE', shortTitle: 'Mini Codex', description: 'An experimental Qwen-assisted C editor.', help: 'Request an edit, review the proposal, apply it and run the program in MS-DOS.' },
  terminal: { title: 'MS-DOS Prompt', shortTitle: 'MS-DOS', description: 'DOS console with Mini GPT.', help: 'Type HELP to list commands or CHATGPT to chat from the terminal.' },
  music: { title: 'Windows Media Player', shortTitle: 'Music', description: 'Play local audio files.', help: 'Open one or more tracks from My Computer to create a local playlist.' },
  winamp: { title: 'Winamp', shortTitle: 'Winamp', description: 'Winamp Classic 2.91 audio player.', help: 'Drag and dock the player, equalizer and playlist. Open tracks from My Computer.' },
  'sound-recorder': { title: 'Sound - Sound Recorder', shortTitle: 'Sound Recorder', description: 'Record and play microphone audio.', help: 'Press the red button to record; the waveform is preserved and animated during playback.' },
  vidcap: { title: 'VidCap', shortTitle: 'VidCap32', description: 'Capture photos and video in a classic window.', help: 'Switch between rear and front cameras. Photos and videos are stored in C:\\My Documents\\VidCap, never in the iOS Photos library.' },
  notepad: { title: 'Notepad', shortTitle: 'Notepad', description: 'A persistent plain-text editor.', help: 'Open and save real text files in C:\\My Documents, use word wrap, or export them to the system.' },
  notes: { title: 'WordPad', shortTitle: 'WordPad', description: 'A simple DOCX document editor.', help: 'Write, apply basic formatting and save real DOCX documents to C:\\My Documents.' },
  spreadsheet: { title: 'Microsoft Excel', shortTitle: 'Excel', description: 'A compact XLSX-compatible spreadsheet.', help: 'Edit an A1:J20 grid, use basic formulas, and save XLSX workbooks to the virtual drive.' },
  pdf: { title: 'PDF Reader', shortTitle: 'PDF Reader', description: 'Read PDF documents with sharp zoom.', help: 'Open a PDF and use the buttons or pinch gesture to enlarge the document.' },
  timer: { title: 'Timer', shortTitle: 'Timer', description: 'Prepare a time interval.', help: 'Adjust the interval with the buttons.' },
  calculator: { title: 'Calculator', shortTitle: 'Calculator', description: 'The standard Windows calculator.', help: 'Perform arithmetic, percentages, square roots and memory calculations.' },
  counter: { title: 'Counter', shortTitle: 'Counter', description: 'Count objects, rounds or habits.', help: 'Add, subtract or reset the counter.' },
  converter: { title: 'km to mi Converter', shortTitle: 'Converter', description: 'Convert kilometers into miles.', help: 'Enter kilometers to obtain miles.' },
  settings: { title: 'Control Panel', shortTitle: 'Control Panel', description: 'Personalize the system and its devices.', help: 'Open an applet to configure language, display, keyboard, virtual mouse, network and system properties.' },
  'system-version': { title: 'System Version', shortTitle: 'System Version', description: 'Identity, edition and LAN host status.', help: 'Shows the Panes98 Plus! edition, local environment and shared engine availability.' },
  minesweeper: { title: 'Minesweeper', shortTitle: 'Minesweeper', description: 'Classic logic game. Clear the minefield.', help: 'Tap to reveal cells. Hold to place a flag. Tap a revealed number to chord when flags match. Choose Beginner, Intermediate, Expert or Custom in the Game menu.' },
  'disk-defragmenter': { title: 'Defragmenting Drive C', shortTitle: 'Disk Defragmenter', description: 'Defragment and optimize disk clusters.', help: 'Watch clusters being reorganized into contiguous blocks. Use Pause, Stop, or Legend to inspect the cluster map.' },
};

function appCopy(app: HubApp, language: AppLanguage) { return language === 'en' ? { ...app, ...englishApps[app.id] } : app; }

function HubHelper({ app, language, onClose }: { app?: HubApp; language: AppLanguage; onClose: () => void }) {
  const copy = app ? appCopy(app, language) : undefined;
  return <View style={styles.helper}><Image source={helperMascot} resizeMode="cover" style={styles.helperFace} /><View style={styles.helperCopy}><Text style={styles.helperTitle}>HUB Helper</Text><Text style={styles.helperText}>{copy ? copy.help : language === 'es' ? 'Abre una herramienta desde el escritorio o desde Inicio. Puedes mover, cambiar de tamaño, minimizar y maximizar cada ventana.' : 'Open a tool from the desktop or Start. You can move, resize, minimize and maximize every window.'}</Text><SoundPressable onPress={onClose} style={styles.retroButton}><Text style={styles.retroButtonText}>{language === 'es' ? 'Entendido' : 'OK'}</Text></SoundPressable></View></View>;
}

export default function HomeScreen() {
  return <DesktopThemeProvider><DesktopScreen /></DesktopThemeProvider>;
}

function DesktopScreen() {
  const { theme } = useDesktopTheme();
  const themed = useMemo(() => createThemedStyles(theme), [theme]);
  const windowDimensions = useWindowDimensions();
  const powerState = Battery.usePowerState();
  const [desktopSize, setDesktopSize] = useState({ width: windowDimensions.width, height: windowDimensions.height });
  const { width, height } = desktopSize;
  const [opened, setOpened] = useState<OpenWindow[]>([]);
  const [order, setOrder] = useState<AppId[]>([]);
  const [frames, setFrames] = useState<Partial<Record<AppId, Frame>>>({});
  const [desktopIconCells, setDesktopIconCells] = useState<Partial<Record<AppId, DesktopIconCell>>>({});
  const [desktopIconDrag, setDesktopIconDrag] = useState<DesktopIconDrag | null>(null);
  const [selectedDesktopApp, setSelectedDesktopApp] = useState<AppId | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [startSection, setStartSection] = useState<'programs' | 'favorites' | 'documents' | 'settings' | 'find' | null>(null);
  const [helperOpen, setHelperOpen] = useState(true);
  const [language, setLanguage] = useState<AppLanguage>('en');
  const [virtualMouse, setVirtualMouse] = useState(false);
  const [keyboardProxy, setKeyboardProxy] = useState(false);
  const [screenSaverEnabled, setScreenSaverEnabled] = useState(false);
  const [simulatedLoginEnabled, setSimulatedLoginEnabled] = useState(true);
  const [experimentalTextEngine, setExperimentalTextEngine] = useState(false);
  const [aiEngineMode, setAiEngineMode] = useState<AiEngineMode>('local-standard');
  const [lanEndpoint, setLanEndpointState] = useState('');
  const [screenSaverActive, setScreenSaverActive] = useState(false);
  const [activityTick, setActivityTick] = useState(0);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [systemVolume, setSystemVolumeState] = useState(getSystemVolume());
  const [volumeTrackHeight, setVolumeTrackHeight] = useState(0);
  const [desktopMenu, setDesktopMenu] = useState(false);
  const [sessionDialog, setSessionDialog] = useState(false);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const [runOpen, setRunOpen] = useState(false);
  const [runCommand, setRunCommand] = useState('');
  const [runError, setRunError] = useState('');
  const [installedVbApps, setInstalledVbApps] = useState<VbAppPackage[]>(listInstalledVbApps);
  const [loggedIn, setLoggedIn] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const hydrated = useRef(false);
  const [mousePosition, setMousePosition] = useState({ x: width / 2, y: height / 2 });
  const [mouseCursorMode, setMouseCursorMode] = useState<'arrow' | 'hand' | 'busy'>('arrow');
  const framesRef = useRef(frames);
  const openedRef = useRef(opened);
  const orderRef = useRef(order);
  const mouseRef = useRef(mousePosition);
  const boundsRef = useRef({ width, height });
  const desktopIconCellsRef = useRef(desktopIconCells);
  const selectedDesktopAppRef = useRef<AppId | null>(selectedDesktopApp);
  const globalMouseTouch = useRef<{ x: number; y: number } | null>(null);
  const globalMouseTouches = useRef(0);
  const globalMouseMoved = useRef(false);
  const globalMouseTravel = useRef(0);
  const desktopRef = useRef<View>(null);
  useEffect(() => { framesRef.current = frames; openedRef.current = opened; orderRef.current = order; mouseRef.current = mousePosition; boundsRef.current = { width, height }; desktopIconCellsRef.current = desktopIconCells; selectedDesktopAppRef.current = selectedDesktopApp; }, [desktopIconCells, frames, height, mousePosition, opened, order, selectedDesktopApp, width]);
  useEffect(() => { setKeyboardProxyEnabled(keyboardProxy); }, [keyboardProxy]);
  useEffect(() => { void configureSystemSounds(); }, []);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let deactivate: (() => void) | undefined;
    let disposed = false;
    void activateSnackHubLLMHost().then((cleanup) => {
      if (disposed) cleanup(); else deactivate = cleanup;
    }).catch((error) => console.warn('Panes98 Plus! LLM host could not start.', error));
    return () => { disposed = true; deactivate?.(); };
  }, []);
  useEffect(() => subscribeSystemVolume(setSystemVolumeState), []);
  useEffect(() => subscribeVbApps(() => setInstalledVbApps(listInstalledVbApps())), []);
  useEffect(() => {
    void loadDesktopState<{ opened?: OpenWindow[]; order?: AppId[]; frames?: Partial<Record<AppId, Frame>>; desktopIconCells?: Partial<Record<AppId, DesktopIconCell>>; language?: AppLanguage; virtualMouse?: boolean; keyboardProxy?: boolean; screenSaverEnabled?: boolean; simulatedLoginEnabled?: boolean; experimentalTextEngine?: boolean; aiEngineMode?: AiEngineMode; lanEndpoint?: string }>().then((saved) => {
      if (saved) {
        if (saved.opened) setOpened(saved.opened.filter((item) => hubApps.some((app) => app.id === item.id)));
        if (saved.order) setOrder(saved.order.filter((id) => hubApps.some((app) => app.id === id)));
        if (saved.frames) setFrames(saved.frames);
        if (saved.desktopIconCells) setDesktopIconCells(saved.desktopIconCells);
        if (saved.language) setLanguage(saved.language);
        if (typeof saved.virtualMouse === 'boolean') setVirtualMouse(saved.virtualMouse);
        if (typeof saved.keyboardProxy === 'boolean') setKeyboardProxy(saved.keyboardProxy);
        if (typeof saved.screenSaverEnabled === 'boolean') setScreenSaverEnabled(saved.screenSaverEnabled);
        if (typeof saved.simulatedLoginEnabled === 'boolean') {
          setSimulatedLoginEnabled(saved.simulatedLoginEnabled);
          if (!saved.simulatedLoginEnabled) { setLoggedIn(true); void playSystemSound('startup'); }
        }
        if (typeof saved.experimentalTextEngine === 'boolean') setExperimentalTextEngine(saved.experimentalTextEngine);
        if (saved.aiEngineMode) setAiEngineMode(saved.aiEngineMode);
        if (typeof saved.lanEndpoint === 'string') setLanEndpointState(saved.lanEndpoint);
      }
      hydrated.current = true;
      setSessionReady(true);
    });
  }, []);
  useEffect(() => { setExperimentalTextEngineEnabled(experimentalTextEngine); }, [experimentalTextEngine]);
  useEffect(() => subscribeAiEngineConfig((config) => { setAiEngineMode(config.mode); setLanEndpointState(config.lanEndpoint); }), []);
  useEffect(() => { setAiEngineConfig({ mode: aiEngineMode, lanEndpoint }); }, [aiEngineMode, lanEndpoint]);
  useEffect(() => {
    if (!hydrated.current) return;
    const timer = setTimeout(() => saveDesktopState({ opened, order, frames, desktopIconCells, language, virtualMouse, keyboardProxy, screenSaverEnabled, simulatedLoginEnabled, experimentalTextEngine, aiEngineMode, lanEndpoint }), 300);
    return () => clearTimeout(timer);
  }, [aiEngineMode, desktopIconCells, experimentalTextEngine, frames, keyboardProxy, lanEndpoint, language, opened, order, screenSaverEnabled, simulatedLoginEnabled, virtualMouse]);
  useEffect(() => {
    if (!screenSaverEnabled || screenSaverActive) return;
    const timer = setTimeout(() => setScreenSaverActive(true), 60_000);
    return () => clearTimeout(timer);
  }, [activityTick, screenSaverActive, screenSaverEnabled]);
  const noteActivity = useCallback(() => {
    if (screenSaverActive) setScreenSaverActive(false);
    setActivityTick((value) => value + 1);
  }, [screenSaverActive]);

  const focus = useCallback((id: AppId) => {
    setOrder((items) => [...items.filter((item) => item !== id), id]);
    setOpened((items) => items.map((item) => item.id === id ? { ...item, minimized: false } : item));
  }, []);

  const openApp = useCallback((id: AppId) => {
    setOpened((items) => items.some((item) => item.id === id) ? items.map((item) => item.id === id ? { ...item, minimized: false } : item) : [...items, { id, minimized: false }]);
    setFrames((items) => items[id] ? items : { ...items, [id]: initialAppFrame(id, width, height, Object.keys(items).length * 14) });
    setOrder((items) => [...items.filter((item) => item !== id), id]);
    setStartOpen(false);
    setHelperOpen(false);
  }, [height, width]);

  const desktopCellFor = useCallback((id: AppId, cells: Partial<Record<AppId, DesktopIconCell>>, bounds: { width: number; height: number }) => {
    const index = Math.max(0, desktopApps.findIndex((app) => app.id === id));
    const { columns, rows } = desktopGridDimensions(bounds.width, bounds.height);
    const saved = cells[id];
    return saved
      ? { column: Math.max(0, Math.min(columns - 1, saved.column)), row: Math.max(0, Math.min(rows - 1, saved.row)) }
      : { column: Math.min(columns - 1, Math.floor(index / rows)), row: index % rows };
  }, []);

  const snapDesktopIcon = useCallback((id: AppId, x: number, y: number) => {
    const bounds = boundsRef.current;
    const { columns, rows } = desktopGridDimensions(bounds.width, bounds.height);
    const wanted = {
      column: Math.max(0, Math.min(columns - 1, Math.round((x - DESKTOP_GRID_X) / DESKTOP_CELL_WIDTH))),
      row: Math.max(0, Math.min(rows - 1, Math.round((y - DESKTOP_GRID_Y) / DESKTOP_CELL_HEIGHT))),
    };
    setDesktopIconCells((current) => {
      const occupied = new Set(desktopApps.filter((app) => app.id !== id).map((app) => {
        const cell = desktopCellFor(app.id, current, bounds);
        return `${cell.column}:${cell.row}`;
      }));
      const candidates = Array.from({ length: columns * rows }, (_, index) => ({ column: index % columns, row: Math.floor(index / columns) }))
        .sort((a, b) => (Math.abs(a.column - wanted.column) + Math.abs(a.row - wanted.row)) - (Math.abs(b.column - wanted.column) + Math.abs(b.row - wanted.row)));
      const target = candidates.find((cell) => !occupied.has(`${cell.column}:${cell.row}`)) ?? wanted;
      return { ...current, [id]: target };
    });
  }, [desktopCellFor]);

  // Gesture handlers read the latest grid refs only after a drag begins.
  /* eslint-disable react-hooks/refs */
  const desktopIconResponders = useMemo(() => Object.fromEntries(desktopApps.map((app) => {
    let start = { x: 0, y: 0 };
    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) => selectedDesktopAppRef.current === app.id && (Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4),
      onPanResponderGrant: () => {
        const cell = desktopCellFor(app.id, desktopIconCellsRef.current, boundsRef.current);
        start = { x: DESKTOP_GRID_X + cell.column * DESKTOP_CELL_WIDTH, y: DESKTOP_GRID_Y + cell.row * DESKTOP_CELL_HEIGHT };
        setDesktopIconDrag({ id: app.id, ...start });
      },
      onPanResponderMove: (_, gesture) => {
        const bounds = boundsRef.current;
        setDesktopIconDrag({ id: app.id, x: Math.max(DESKTOP_GRID_X, Math.min(bounds.width - 68, start.x + gesture.dx)), y: Math.max(DESKTOP_GRID_Y, Math.min(bounds.height - TASKBAR - 59, start.y + gesture.dy)) });
      },
      onPanResponderRelease: (_, gesture) => {
        snapDesktopIcon(app.id, start.x + gesture.dx, start.y + gesture.dy);
        setDesktopIconDrag(null);
      },
      onPanResponderTerminate: () => setDesktopIconDrag(null),
    });
    return [app.id, responder];
  })), [desktopCellFor, snapDesktopIcon]);
  /* eslint-enable react-hooks/refs */

  const activateDesktopIcon = useCallback((id: AppId) => {
    if (selectedDesktopApp === id) openApp(id);
    else setSelectedDesktopApp(id);
  }, [openApp, selectedDesktopApp]);

  const closeApp = useCallback((id: AppId) => { setOpened((items) => items.filter((item) => item.id !== id)); setOrder((items) => items.filter((item) => item !== id)); }, []);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    void activateWatchBridge();
    const subscription = subscribeWatchActions((message) => {
      if (message.action === 'task.end') {
        const processMap: Partial<Record<string, AppId>> = { 'WINAMP.EXE': 'winamp', 'CMD.EXE': 'terminal', 'NOTEPAD.EXE': 'notepad' };
        const process = processMap[message.process ?? ''];
        if (process) closeApp(process);
        openApp('task-manager');
        return;
      }
      const target: Partial<Record<string, AppId>> = {
        'files.open': 'files',
        'gpt.prompt': 'mini-gpt',
        'terminal.command': 'terminal',
        'council.start': 'conference',
        'sync.now': 'files',
        'task.refresh': 'task-manager',
        'system.memory': 'system-version',
        'system.reboot': 'task-manager',
        'music.play': 'winamp',
        'music.pause': 'winamp',
        'music.stop': 'winamp',
        'music.next': 'winamp',
        'music.previous': 'winamp',
      };
      const app = target[message.action];
      if (app) {
        openApp(app);
        if (message.action.startsWith('music.')) requestWinampRemoteAction(message.action as WinampRemoteAction);
      }
    });
    return () => subscription.remove();
  }, [closeApp, openApp]);
  const minimize = useCallback((id: AppId) => setOpened((items) => items.map((item) => item.id === id ? { ...item, minimized: true } : item)), []);
  const maximize = useCallback((id: AppId) => setFrames((items) => ({ ...items, [id]: { ...(items[id] ?? initialFrame(width, height)), maximized: !items[id]?.maximized } })), [height, width]);
  const cascadeWindows = () => {
    const visible = opened.filter((item) => !item.minimized);
    setFrames((current) => {
      const next = { ...current };
      visible.forEach((item, index) => { next[item.id] = { ...(current[item.id] ?? initialAppFrame(item.id, width, height)), x: 14 + index * 22, y: 14 + index * 22, maximized: false }; });
      return next;
    });
  };
  const tileWindows = () => {
    const visible = opened.filter((item) => !item.minimized);
    if (!visible.length) return;
    const usableHeight = height - TASKBAR - 8;
    const columns = Math.ceil(Math.sqrt(visible.length));
    const rows = Math.ceil(visible.length / columns);
    setFrames((current) => {
      const next = { ...current };
      visible.forEach((item, index) => { next[item.id] = { x: 4 + (index % columns) * ((width - 8) / columns), y: 4 + Math.floor(index / columns) * (usableHeight / rows), width: (width - 8) / columns, height: usableHeight / rows, maximized: false }; });
      return next;
    });
  };
  const executeRun = () => {
    const raw = runCommand.trim();
    const command = raw.toLowerCase().replace(/\.exe$/, '');
    const aliases: Record<string, AppId> = { command: 'terminal', cmd: 'terminal', 'ms-dos': 'terminal', explorer: 'files', 'c:\\': 'files', iexplore: 'browser', internet: 'browser', notepad: 'notepad', wordpad: 'notes', mplayer2: 'music', winamp: 'winamp', sndrec32: 'sound-recorder', recorder: 'sound-recorder', vidcap: 'vidcap', vidcap32: 'vidcap', calc: 'calculator', control: 'settings', find: 'find', taskman: 'task-manager', defrag: 'disk-defragmenter' };
    const target = aliases[command] ?? hubApps.find((app) => app.id === command || appCopy(app, language).shortTitle.toLowerCase() === command)?.id;
    if (/^https?:\/\//i.test(raw)) { openApp('browser'); setRunOpen(false); setRunCommand(''); return; }
    if (target) { openApp(target); setRunOpen(false); setRunCommand(''); setRunError(''); return; }
    setRunError(language === 'es' ? `Windows no puede encontrar '${raw}'.` : `Windows cannot find '${raw}'.`);
  };

  const moveVirtualMouse = useCallback((dx: number, dy: number) => {
    const bounds = boundsRef.current;
    setMousePosition((point) => ({ x: Math.max(0, Math.min(bounds.width - 1, point.x + dx)), y: Math.max(0, Math.min(bounds.height - 1, point.y + dy)) }));
  }, []);

  const clickVirtualMouse = useCallback(() => {
    const point = mouseRef.current;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const target = document.elementFromPoint(point.x, point.y) as HTMLElement | null;
      if (target) { target.click(); return; }
    }
    const perform = async () => {
      const origin = await new Promise<{ x: number; y: number }>((resolve) => {
        const node = desktopRef.current;
        if (!node) { resolve({ x: 0, y: 0 }); return; }
        node.measureInWindow((x, y) => resolve({ x, y }));
      });
      if (await dispatchVirtualMousePress(point.x + origin.x, point.y + origin.y)) return;
      const bounds = boundsRef.current;
      const topId = [...orderRef.current].reverse().find((id) => openedRef.current.some((item) => item.id === id && !item.minimized));
      if (topId) {
        const frame = framesRef.current[topId] ?? initialAppFrame(topId, bounds.width, bounds.height);
        const placed = frame.maximized ? { x: 4, y: 4, width: bounds.width - 8, height: bounds.height - TASKBAR - 8 } : frame;
        if (point.x >= placed.x && point.x <= placed.x + placed.width && point.y >= placed.y && point.y <= placed.y + placed.height) { focus(topId); return; }
      }
      const desktopTarget = [...desktopApps].reverse().find((app) => {
        const cell = desktopCellFor(app.id, desktopIconCellsRef.current, bounds);
        const left = DESKTOP_GRID_X + cell.column * DESKTOP_CELL_WIDTH;
        const top = DESKTOP_GRID_Y + cell.row * DESKTOP_CELL_HEIGHT;
        return point.x >= left && point.x <= left + 68 && point.y >= top && point.y <= top + 59;
      });
      if (desktopTarget) openApp(desktopTarget.id);
    };
    void perform();
  }, [desktopCellFor, focus, openApp]);

  const virtualMouseTouchStart = useCallback((event: { nativeEvent: { touches: { pageX: number; pageY: number }[] } }) => {
    noteActivity();
    if (!virtualMouse) return;
    const touches = event.nativeEvent.touches;
    globalMouseTouches.current = touches.length;
    globalMouseMoved.current = false;
    globalMouseTravel.current = 0;
    globalMouseTouch.current = touches.length === 1 ? { x: touches[0].pageX, y: touches[0].pageY } : null;
    if (touches.length === 1) setMouseCursorMode('hand');
  }, [noteActivity, virtualMouse]);

  const virtualMouseTouchMove = useCallback((event: { nativeEvent: { touches: { pageX: number; pageY: number }[] } }) => {
    if (!virtualMouse) return;
    const touches = event.nativeEvent.touches;
    globalMouseTouches.current = Math.max(globalMouseTouches.current, touches.length);
    if (touches.length !== 1 || !globalMouseTouch.current) {
      globalMouseTouch.current = null;
      setMouseCursorMode('arrow');
      return;
    }
    const next = touches[0];
    const dx = next.pageX - globalMouseTouch.current.x;
    const dy = next.pageY - globalMouseTouch.current.y;
    globalMouseTravel.current += Math.hypot(dx, dy);
    // A real finger moves a few pixels even during a tap. Only turn the
    // gesture into pointer movement after crossing a deliberate threshold.
    if (globalMouseTravel.current > 6) globalMouseMoved.current = true;
    moveVirtualMouse(dx * 1.18, dy * 1.18);
    globalMouseTouch.current = { x: next.pageX, y: next.pageY };
  }, [moveVirtualMouse, virtualMouse]);

  const virtualMouseTouchEnd = useCallback(() => {
    if (!virtualMouse) return;
    const isTap = globalMouseTouches.current === 1 && !globalMouseMoved.current;
    if (isTap) {
      setMouseCursorMode('busy');
      clickVirtualMouse();
      setTimeout(() => setMouseCursorMode('arrow'), 150);
    } else setMouseCursorMode('arrow');
    globalMouseTouch.current = null;
    globalMouseTouches.current = 0;
    globalMouseMoved.current = false;
    globalMouseTravel.current = 0;
  }, [clickVirtualMouse, virtualMouse]);

  // Responders are intentionally stable; their callbacks only read refs after a gesture starts.
  // eslint-disable-next-line react-hooks/refs
  const responders = useMemo(() => Object.fromEntries(hubApps.map((app) => {
    let dragStart: Frame | undefined;
    let resizeStart: Frame | undefined;
    let lastTitleTap = 0;
    const drag = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => { dragStart = framesRef.current[app.id]; },
      onPanResponderMove: (_, gesture) => {
        if (!dragStart || dragStart.maximized) return;
        const bounds = boundsRef.current;
        const x = Math.max(4, Math.min(bounds.width - 80, dragStart.x + gesture.dx));
        const y = Math.max(4, Math.min(bounds.height - TASKBAR - 44, dragStart.y + gesture.dy));
        setFrames((items) => ({ ...items, [app.id]: { ...dragStart!, x, y } }));
      },
      onPanResponderRelease: (_, gesture) => {
        if (Math.abs(gesture.dx) > 5 || Math.abs(gesture.dy) > 5) { lastTitleTap = 0; return; }
        const now = Date.now();
        if (now - lastTitleTap < 360) setFrames((items) => ({ ...items, [app.id]: { ...(items[app.id] ?? initialFrame(boundsRef.current.width, boundsRef.current.height)), maximized: !items[app.id]?.maximized } }));
        lastTitleTap = now;
      },
    });
    const resize = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => { resizeStart = framesRef.current[app.id]; },
      onPanResponderMove: (_, gesture) => {
        if (!resizeStart || resizeStart.maximized) return;
        const bounds = boundsRef.current;
        setFrames((items) => ({ ...items, [app.id]: { ...resizeStart!, width: Math.max(MIN_WIDTH, Math.min(bounds.width - resizeStart!.x - 4, resizeStart!.width + gesture.dx)), height: Math.max(MIN_HEIGHT, Math.min(bounds.height - TASKBAR - resizeStart!.y - 4, resizeStart!.height + gesture.dy)) } }));
      },
    });
    return [app.id, { drag, resize }];
  })), []);

  const activeId = order.at(-1);
  const activeApp = useMemo(() => hubApps.find((app) => app.id === activeId), [activeId]);
  const managedTasks = useMemo(() => opened.map((task) => {
    const app = hubApps.find((item) => item.id === task.id)!;
    return { id: task.id, title: appCopy(app, language).title, minimized: task.minimized, active: task.id === activeId && !task.minimized, maximized: Boolean(frames[task.id]?.maximized), order: order.indexOf(task.id) };
  }), [activeId, frames, language, opened, order]);
  const endAllTasks = useCallback(() => {
    setOpened((items) => items.filter((item) => item.id === 'task-manager'));
    setOrder((items) => items.filter((id) => id === 'task-manager'));
  }, []);

  const toggleCalendar = useCallback(() => {
    setCalendarOpen((value) => !value);
    setVolumeOpen(false);
  }, []);

  const logOn = () => {
    if (!userName.trim()) return;
    Keyboard.dismiss();
    setLoggedIn(true);
    setPassword('');
    void playSystemSound('startup');
  };

  if (!sessionReady) return <SafeAreaView style={[styles.loginSafe, themed.desktop]} edges={['top', 'left', 'right', 'bottom']} />;

  if (!loggedIn) return <SafeAreaView style={[styles.loginSafe, themed.desktop]} edges={['top', 'left', 'right', 'bottom']}>
    <StatusBar barStyle="light-content" />
    <View style={[styles.loginDesktop, themed.desktop]}>
      <View style={[styles.loginDialog, themed.window]}>
        <LinearGradient colors={[theme.colors.activeTitleStart, theme.colors.activeTitleEnd]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: .5 }} style={[styles.loginTitleBar, themed.titleBar]}><Text style={[styles.loginTitle, themed.titleText]}>{language === 'es' ? 'Bienvenido a Windows' : 'Welcome to Windows'}</Text><View style={styles.loginTitleButtons}><View style={[styles.loginTitleButton, themed.control]}><Text style={[styles.loginTitleButtonText, themed.text]}>?</Text></View><View style={[styles.loginTitleButton, themed.control]}><Text style={[styles.loginTitleButtonText, themed.text]}>X</Text></View></View></LinearGradient>
        <View style={styles.loginBody}>
          <Image source={logoffStartIcon} resizeMode="contain" style={styles.loginIcon} />
          <View style={styles.loginForm}>
            <Text style={styles.loginPrompt}>{language === 'es' ? 'Escribe un nombre de usuario y una contraseña para iniciar sesión en Windows.' : 'Type a user name and password to log on to Windows.'}</Text>
            <View style={styles.loginFieldRow}><Text style={styles.loginLabel}>{language === 'es' ? 'Usuario:' : 'User name:'}</Text><TextInput autoCapitalize="none" autoCorrect={false} inputAccessoryViewID={Platform.OS === 'ios' ? IOS_KEYBOARD_ACCESSORY_ID : undefined} onChangeText={setUserName} onSubmitEditing={logOn} placeholder={language === 'es' ? 'Tu nombre' : 'Your name'} placeholderTextColor="#777" returnKeyType="next" style={styles.loginInput} value={userName} /></View>
            <View style={styles.loginFieldRow}><Text style={styles.loginLabel}>{language === 'es' ? 'Contraseña:' : 'Password:'}</Text><TextInput inputAccessoryViewID={Platform.OS === 'ios' ? IOS_KEYBOARD_ACCESSORY_ID : undefined} onChangeText={setPassword} onSubmitEditing={logOn} returnKeyType="done" secureTextEntry style={styles.loginInput} value={password} /></View>
          </View>
          <View style={styles.loginButtons}><SoundPressable disabled={!userName.trim()} soundDisabled onPress={logOn} style={[styles.loginButton, themed.control, !userName.trim() && styles.loginButtonDisabled]}><Text style={[styles.loginButtonText, themed.text]}>OK</Text></SoundPressable><SoundPressable onPress={() => { setUserName(''); setPassword(''); Keyboard.dismiss(); }} style={[styles.loginButton, themed.control]}><Text style={[styles.loginButtonText, themed.text]}>{language === 'es' ? 'Cancelar' : 'Cancel'}</Text></SoundPressable></View>
        </View>
      </View>
    </View>
    {Platform.OS === 'ios' && <InputAccessoryView nativeID={IOS_KEYBOARD_ACCESSORY_ID}><View style={styles.keyboardToolbar}><Text style={styles.keyboardHint}>{language === 'es' ? 'Inicio de sesión' : 'Windows logon'}</Text><SoundPressable onPress={() => Keyboard.dismiss()} style={styles.keyboardDone}><View style={styles.keyboardDownArrow} /><Text style={styles.keyboardDoneText}>{language === 'es' ? 'Ocultar teclado' : 'Hide keyboard'}</Text></SoundPressable></View></InputAccessoryView>}
  </SafeAreaView>;

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <StatusBar barStyle="light-content" />
    <View ref={desktopRef} onLayout={({ nativeEvent }) => { const layout = nativeEvent.layout; setDesktopSize((current) => current.width === layout.width && current.height === layout.height ? current : { width: layout.width, height: layout.height }); }} style={[styles.desktop, themed.desktop]}>
      {theme.assets.wallpaper && <Image source={theme.assets.wallpaper} resizeMode="cover" style={StyleSheet.absoluteFill} />}
      <SoundPressable soundDisabled onPress={() => { setDesktopMenu(false); setSelectedDesktopApp(null); }} onLongPress={() => { setDesktopMenu(true); setSelectedDesktopApp(null); }} style={styles.desktopSurface} />
      <View style={styles.brand}><Text style={styles.brandKicker}>WELCOME TO</Text><Text style={styles.brandTitle}>PANES98 PLUS!</Text><Text style={styles.brandSubtitle}>{language === 'es' ? 'Pequeñas apps. Un solo escritorio.' : 'Small apps. One desktop.'}</Text></View>
      <View pointerEvents="box-none" style={styles.shortcuts}>{desktopApps.map((app) => {
        const copy = appCopy(app, language);
        const cell = desktopCellFor(app.id, desktopIconCells, { width, height });
        const dragging = desktopIconDrag?.id === app.id;
        const selected = selectedDesktopApp === app.id;
        const left = dragging ? desktopIconDrag.x : DESKTOP_GRID_X + cell.column * DESKTOP_CELL_WIDTH;
        const top = dragging ? desktopIconDrag.y : DESKTOP_GRID_Y + cell.row * DESKTOP_CELL_HEIGHT;
        return <SoundPressable key={app.id} {...desktopIconResponders[app.id].panHandlers} accessibilityLabel={copy.shortTitle} accessibilityState={{ selected }} onPress={() => activateDesktopIcon(app.id)} style={({ pressed }) => [styles.shortcut, { left, top }, (pressed || selected || dragging) && styles.pressed, dragging && styles.shortcutDragging]}><PixelIcon id={app.id} size={34} /><Text numberOfLines={2} style={styles.shortcutText}>{copy.shortTitle}</Text></SoundPressable>;
      })}</View>

      {/* responders intentionally contain stable gesture refs. */}
      {/* eslint-disable-next-line react-hooks/refs */}
      {opened.map(({ id, minimized }) => {
        const app = hubApps.find((item) => item.id === id)!;
        const copy = appCopy(app, language);
        const renderContext = { powerState, language, setLanguage, virtualMouse, setVirtualMouse, moveVirtualMouse, clickVirtualMouse, keyboardProxy, setKeyboardProxy, screenSaverEnabled, setScreenSaverEnabled, simulatedLoginEnabled, setSimulatedLoginEnabled, experimentalTextEngine, setExperimentalTextEngine, aiEngineMode, setAiEngineMode, lanEndpoint, setLanEndpoint: setLanEndpointState, startScreenSaver: () => setScreenSaverActive(true), openApp, tasks: managedTasks, activateTask: focus, minimizeTask: minimize, endTask: closeApp, endAllTasks };
        if (id === 'winamp') return <Fragment key={id}>{app.render(renderContext)}</Fragment>;
        const frame = frames[id] ?? initialAppFrame(id, width, height);
        const adaptedWidth = Math.max(MIN_WIDTH, Math.min(frame.width, width - 8));
        const adaptedHeight = Math.max(MIN_HEIGHT, Math.min(frame.height, height - TASKBAR - 8));
        const positioned = frame.maximized ? { left: 4, top: 4, width: width - 8, height: Math.max(MIN_HEIGHT, height - TASKBAR - 8) } : { left: Math.max(4, Math.min(width - 80, frame.x)), top: Math.max(4, Math.min(height - TASKBAR - 44, frame.y)), width: adaptedWidth, height: adaptedHeight };
        const activeWindow = activeId === id;
        const titleTexture = activeWindow ? theme.assets.titlebarActive : theme.assets.titlebarInactive;
        return <View key={id} pointerEvents={minimized ? 'none' : 'auto'} onTouchStart={() => focus(id)} style={[styles.window, themed.window, positioned, minimized && styles.windowParked, { zIndex: minimized ? -1 : 10 + order.indexOf(id), elevation: minimized ? 0 : 10 + order.indexOf(id) }]}>
          <LinearGradient {...responders[id].drag.panHandlers} colors={activeWindow ? [theme.colors.activeTitleStart, theme.colors.activeTitleEnd] : [theme.colors.inactiveTitleStart, theme.colors.inactiveTitleEnd]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.titleBar, themed.titleBar]}>{titleTexture && <Image source={titleTexture} resizeMode="stretch" style={StyleSheet.absoluteFill} />}<PixelIcon id={app.id} size={21} /><Text numberOfLines={1} style={[styles.windowTitle, themed.titleText]}>{copy.title}</Text><View style={styles.windowControls}><SoundPressable accessibilityLabel="Minimize" onPress={() => minimize(id)} style={[styles.control, themed.control]}><WindowGlyph kind="minimize" /></SoundPressable><SoundPressable accessibilityLabel={frame.maximized ? 'Restore' : 'Maximize'} onPress={() => maximize(id)} style={[styles.control, themed.control]}><WindowGlyph kind={frame.maximized ? 'restore' : 'maximize'} /></SoundPressable><SoundPressable accessibilityLabel="Close" onPress={() => closeApp(id)} style={[styles.control, themed.control]}><WindowGlyph kind="close" /></SoundPressable></View></LinearGradient>
          {!['music', 'sound-recorder', 'vidcap', 'mini-codex', 'web-studio', 'mini-gpt', 'notepad', 'wordpad', 'burning-one', 'awakening-boot-a', 'awakening-boot-b', 'awakening'].includes(id) && !id.startsWith('files') && <View style={[styles.menuBar, themed.menu]}><Text style={[styles.menuItem, themed.text]}>{language === 'es' ? 'Archivo' : 'File'}</Text><Text style={[styles.menuItem, themed.text]}>{language === 'es' ? 'Vista' : 'View'}</Text><SoundPressable onPress={() => setHelperOpen(true)}><Text style={[styles.menuItem, themed.text]}>{language === 'es' ? 'Ayuda' : 'Help'}</Text></SoundPressable></View>}
          <View style={[styles.windowBody, themed.windowBody]}>
            {llmWindowIds.has(id) && <View style={styles.powerNotice}><Image source={powerWarningIcon} style={styles.powerNoticeIcon} /><Text numberOfLines={2} style={styles.powerNoticeText}>{language === 'es' ? 'Rendimiento de IA: conecta el dispositivo a la corriente durante generaciones largas.' : 'AI performance: connect the device to power during long generations.'}</Text></View>}
            <View style={styles.windowAppContent}>{app.render(renderContext)}</View>
          </View>
          {!frame.maximized && <View {...responders[id].resize.panHandlers} style={styles.resize}><ResizeGrip /></View>}
          {theme.assets.windowFrame && <Image source={theme.assets.windowFrame} resizeMode="stretch" style={[StyleSheet.absoluteFill, { zIndex: 60 }]} />}
        </View>;
      })}

      {helperOpen && <View style={styles.helperFloat}><HubHelper app={activeApp} language={language} onClose={() => setHelperOpen(false)} /></View>}

      {virtualMouse && <><View
        accessibilityLabel={language === 'es' ? 'Superficie del ratón virtual' : 'Virtual mouse surface'}
        onTouchStart={virtualMouseTouchStart}
        onTouchMove={virtualMouseTouchMove}
        onTouchEnd={virtualMouseTouchEnd}
        onTouchCancel={virtualMouseTouchEnd}
        style={styles.virtualMouseSurface}
      /><View pointerEvents="none" style={[styles.virtualCursor, { left: Math.min(width - 1, mousePosition.x), top: Math.min(height - 1, mousePosition.y) }]}><PixelCursor mode={mouseCursorMode} /></View><SoundPressable soundDisabled accessibilityRole="button" accessibilityLabel={language === 'es' ? 'Desactivar ratón virtual' : 'Disable virtual mouse'} onPress={() => { setVirtualMouse(false); setMouseCursorMode('arrow'); }} style={styles.virtualMouseExit}><View style={styles.virtualMouseExitMark}><View style={[styles.virtualMouseExitStroke, styles.virtualMouseExitStrokeA]} /><View style={[styles.virtualMouseExitStroke, styles.virtualMouseExitStrokeB]} /></View><Text style={styles.virtualMouseExitText}>{language === 'es' ? 'Ratón' : 'Mouse'}</Text></SoundPressable></>}

      {startOpen && <><View style={[styles.startMenu, themed.startMenu]}>{theme.assets.startMenu && <Image source={theme.assets.startMenu} resizeMode="stretch" style={StyleSheet.absoluteFill} />}<View style={[styles.startRail, themed.startRail]}><Text style={styles.startRailText}>Panes98 Plus!</Text></View><View style={styles.classicStartBody}>
        <StartRow icon={programsIcon} label={language === 'es' ? 'Programas' : 'Programs'} arrow selected={startSection === 'programs'} onPress={() => setStartSection(startSection === 'programs' ? null : 'programs')} />
        <StartRow icon={favoritesIcon} label={language === 'es' ? 'Favoritos' : 'Favorites'} arrow selected={startSection === 'favorites'} onPress={() => setStartSection(startSection === 'favorites' ? null : 'favorites')} />
        <StartRow icon={documentsIcon} label={language === 'es' ? 'Documentos' : 'Documents'} arrow selected={startSection === 'documents'} onPress={() => setStartSection(startSection === 'documents' ? null : 'documents')} />
        <StartRow icon={settingsStartIcon} label={language === 'es' ? 'Configuración' : 'Settings'} arrow selected={startSection === 'settings'} onPress={() => setStartSection(startSection === 'settings' ? null : 'settings')} />
        <StartRow icon={iconAssets.find} label={language === 'es' ? 'Buscar' : 'Find'} arrow selected={startSection === 'find'} onPress={() => setStartSection(startSection === 'find' ? null : 'find')} />
        <StartRow icon={helpStartIcon} label={language === 'es' ? 'Ayuda' : 'Help'} onPress={() => { setStartOpen(false); setHelperOpen(true); }} />
        <StartRow icon={runStartIcon} label={language === 'es' ? 'Ejecutar…' : 'Run…'} onPress={() => { setStartOpen(false); setRunOpen(true); setRunError(''); }} />
        <View style={styles.classicDivider} />
        <StartRow icon={logoffStartIcon} label={language === 'es' ? `Cerrar sesión de ${userName}…` : `Log Off ${userName}…`} onPress={() => { setOpened([]); setOrder([]); setStartOpen(false); setHelperOpen(true); setLoggedIn(false); setPassword(''); }} />
        <StartRow icon={shutdownIcon} label={language === 'es' ? 'Apagar…' : 'Shut Down…'} onPress={() => { setStartOpen(false); setSessionDialog(true); }} />
      </View></View>{startSection && <View style={[styles.startSubmenu, themed.startMenu]}><ScrollView contentContainerStyle={styles.startSubContent}>
        {startSection === 'programs' && <>{hubApps.filter((app) => app.desktop !== false || app.startMenu).map((app) => <StartAppRow key={app.id} app={app} language={language} onPress={() => openApp(app.id)} />)}{installedVbApps.map((app) => <StartVbAppRow key={`vb-${app.id}`} app={app} onPress={() => { requestVbAppRun(app.id); openApp('vb-runtime'); }} />)}</>}
        {startSection === 'favorites' && (['browser', 'music', 'mini-gpt'] as AppId[]).map((id) => <StartAppRow key={id} app={hubApps.find((app) => app.id === id)!} language={language} onPress={() => openApp(id)} />)}
        {startSection === 'documents' && (['files', 'notepad', 'notes', 'pdf'] as AppId[]).map((id) => <StartAppRow key={id} app={hubApps.find((app) => app.id === id)!} language={language} onPress={() => openApp(id)} />)}
        {startSection === 'settings' && (['settings', 'system-version', 'task-manager', 'network'] as AppId[]).map((id) => <StartAppRow key={id} app={hubApps.find((app) => app.id === id)!} language={language} onPress={() => openApp(id)} />)}
        {startSection === 'find' && (['find', 'network'] as AppId[]).map((id) => <StartAppRow key={id} app={hubApps.find((app) => app.id === id)!} language={language} onPress={() => openApp(id)} />)}
      </ScrollView></View>}</>}

      {desktopMenu && <View style={[styles.desktopMenu, themed.startMenu]}><SoundPressable onPress={() => { setDesktopIconCells({}); setDesktopMenu(false); }}><Text style={[styles.desktopMenuItem, themed.text]}>{language === 'es' ? 'Organizar iconos' : 'Arrange Icons'}</Text></SoundPressable><SoundPressable onPress={() => { setDesktopMenu(false); cascadeWindows(); }}><Text style={[styles.desktopMenuItem, themed.text]}>{language === 'es' ? 'Ventanas en cascada' : 'Cascade Windows'}</Text></SoundPressable><SoundPressable onPress={() => { setDesktopMenu(false); tileWindows(); }}><Text style={[styles.desktopMenuItem, themed.text]}>{language === 'es' ? 'Ventanas en mosaico' : 'Tile Windows'}</Text></SoundPressable><SoundPressable onPress={() => { setOpened((items) => items.map((item) => ({ ...item, minimized: true }))); setDesktopMenu(false); }}><Text style={[styles.desktopMenuItem, themed.text]}>{language === 'es' ? 'Minimizar todas las ventanas' : 'Minimize All Windows'}</Text></SoundPressable><View style={styles.menuDivider} /><SoundPressable onPress={() => { setDesktopMenu(false); setActivityTick((value) => value + 1); }}><Text style={[styles.desktopMenuItem, themed.text]}>{language === 'es' ? 'Actualizar' : 'Refresh'}</Text></SoundPressable><Text style={[styles.desktopMenuItem, styles.disabledMenuItem]}>{language === 'es' ? 'Pegar' : 'Paste'}</Text><SoundPressable onPress={() => { setDesktopMenu(false); openApp('find'); }}><Text style={[styles.desktopMenuItem, themed.text]}>{language === 'es' ? 'Buscar…' : 'Find…'}</Text></SoundPressable><View style={styles.menuDivider} /><SoundPressable onPress={() => { setDesktopMenu(false); openApp('files'); }}><Text style={[styles.desktopMenuItem, themed.text]}>{language === 'es' ? 'Nuevo - Acceso directo' : 'New - Shortcut'}</Text></SoundPressable><SoundPressable onPress={() => { setDesktopMenu(false); openApp('settings'); }}><Text style={[styles.desktopMenuItem, themed.text]}>{language === 'es' ? 'Propiedades' : 'Properties'}</Text></SoundPressable></View>}

      <View style={[styles.taskbar, themed.taskbar]}>{theme.assets.taskbar && <Image source={theme.assets.taskbar} resizeMode="stretch" style={StyleSheet.absoluteFill} />}<SoundPressable onPress={() => { setStartOpen((open) => !open); setHelperOpen(false); }} onLongPress={() => setSessionDialog(true)} style={[styles.startButton, themed.control, startOpen && styles.taskActive]}><Image source={startIcon} style={styles.startMark} /><Text style={[styles.startButtonText, themed.text]}>{language === 'es' ? 'Inicio' : 'Start'}</Text></SoundPressable><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tasks}>{opened.map(({ id, minimized }) => { const app = hubApps.find((item) => item.id === id)!; const copy = appCopy(app, language); const active = activeId === id && !minimized; return <SoundPressable key={id} onPress={() => active ? minimize(id) : focus(id)} style={[styles.task, themed.control, active && styles.taskActive]}><PixelIcon id={id} size={18} /><Text numberOfLines={1} style={[styles.taskText, themed.text]}>{copy.shortTitle}</Text></SoundPressable>; })}</ScrollView><View style={[styles.trayCluster, themed.inset, themed.surface]}><SoundPressable accessibilityRole="button" accessibilityLabel={powerState.batteryLevel >= 0 ? `${language === 'es' ? 'Batería' : 'Battery'} ${Math.round(powerState.batteryLevel * 100)}%` : (language === 'es' ? 'Batería no disponible' : 'Battery unavailable')} onPress={() => openApp('task-manager')} style={styles.batteryTrayButton}><BatteryTrayIcon power={powerState} /><Text style={[styles.batteryTrayText, themed.text]}>{powerState.batteryLevel >= 0 ? `${Math.round(powerState.batteryLevel * 100)}%` : '--'}</Text></SoundPressable><SoundPressable onPress={() => { setVolumeOpen((value) => !value); setCalendarOpen(false); }} style={styles.trayIconButton}><Image source={systemVolume.muted ? volumeMutedIcon : volumeIcon} style={styles.volumeTrayIcon} /></SoundPressable><SoundPressable onPress={() => setHelperOpen((open) => !open)} style={styles.trayIconButton}><PixelIcon id="helper" size={18} /></SoundPressable><TrayClock onPress={toggleCalendar} /></View></View>
      {volumeOpen && <View style={styles.volumePopup}><Text style={styles.volumeTitleText}>{language === 'es' ? 'Volumen' : 'Volume'}</Text><SoundPressable onLayout={(event) => setVolumeTrackHeight(event.nativeEvent.layout.height)} onPress={(event) => { if (volumeTrackHeight > 0) setSystemVolume({ level: 1 - Math.max(0, Math.min(1, event.nativeEvent.locationY / volumeTrackHeight)), muted: false }); }} style={styles.volumeTrack}><View pointerEvents="none" style={styles.volumeScaleFrame}><View style={styles.volumeScale}>{Array.from({ length: 11 }, (_, index) => <View key={index} style={styles.volumeTickRow}><View style={styles.volumeTick} /><View style={styles.volumeTick} /></View>)}</View><View style={styles.volumeRail} /></View><View pointerEvents="none" style={[styles.volumeSlider, { top: Math.max(0, (1 - (systemVolume.muted ? 0 : systemVolume.level)) * Math.max(0, volumeTrackHeight - 25)) }]} /></SoundPressable><SoundPressable onPress={() => setSystemVolume({ muted: !systemVolume.muted })} style={styles.muteRow}><View style={styles.muteCheck}>{systemVolume.muted && <Text style={styles.muteCheckText}>x</Text>}</View><Text style={styles.muteLabel}>{language === 'es' ? 'Silencio' : 'Mute'}</Text></SoundPressable></View>}
      {calendarOpen && <CalendarPopup language={language} onClose={() => setCalendarOpen(false)} />}
      {runOpen && <View style={styles.runShade}><View style={styles.runDialog}>
        <LinearGradient colors={[theme.colors.activeTitleStart, theme.colors.activeTitleEnd]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.runTitleBar}><Image source={runStartIcon} style={styles.runTitleIcon} /><Text style={[styles.runTitleText, themed.titleText]}>{language === 'es' ? 'Ejecutar' : 'Run'}</Text><SoundPressable onPress={() => setRunOpen(false)} style={[styles.control, themed.control]}><WindowGlyph kind="close" /></SoundPressable></LinearGradient>
        <View style={styles.runCopyRow}><Image source={runStartIcon} style={styles.runLargeIcon} /><Text style={styles.runCopy}>{language === 'es' ? 'Escriba el nombre de un programa, carpeta, documento o recurso de Internet y Windows lo abrirá.' : 'Type the name of a program, folder, document, or Internet resource, and Windows will open it for you.'}</Text></View>
        <View style={styles.runInputRow}><Text style={styles.runLabel}>{language === 'es' ? 'Abrir:' : 'Open:'}</Text><ProxyTextInput value={runCommand} onChangeText={(value) => { setRunCommand(value); setRunError(''); }} onProxySubmitText={executeRun} onSubmitEditing={executeRun} autoCapitalize="none" autoCorrect={false} returnKeyType="go" style={styles.runInput} /></View>
        {!!runError && <Text style={styles.runError}>{runError}</Text>}
        <View style={styles.runButtons}><SoundPressable onPress={executeRun} style={styles.runButton}><Text style={styles.runButtonText}>OK</Text></SoundPressable><SoundPressable onPress={() => setRunOpen(false)} style={styles.runButton}><Text style={styles.runButtonText}>{language === 'es' ? 'Cancelar' : 'Cancel'}</Text></SoundPressable><SoundPressable onPress={() => { setRunOpen(false); openApp('files'); }} style={styles.runButton}><Text style={styles.runButtonText}>{language === 'es' ? 'Examinar…' : 'Browse…'}</Text></SoundPressable></View>
      </View></View>}
      {sessionDialog && <View style={styles.sessionShade}><View style={styles.sessionDialog}><View style={styles.sessionTitle}><Image source={shutdownIcon} style={styles.sessionIcon} /><Text style={styles.sessionTitleText}>{language === 'es' ? 'Cerrar Windows' : 'Shut Down Windows'}</Text></View><Text style={styles.sessionPrompt}>{language === 'es' ? '¿Qué deseas que haga la mini PC?' : 'What do you want the mini PC to do?'}</Text><SoundPressable onPress={() => { setSessionDialog(false); setOpened([]); setOrder([]); setHelperOpen(true); }} style={styles.sessionOption}><Text style={styles.sessionOptionText}>{language === 'es' ? 'Cerrar sesión' : 'Log off'}</Text></SoundPressable><SoundPressable onPress={() => { setSessionDialog(false); setOpened([]); setOrder([]); setFrames({}); setSessionMessage(language === 'es' ? 'Reiniciando Panes98 Plus!…' : 'Restarting Panes98 Plus!…'); setTimeout(() => setSessionMessage(null), 1600); }} style={styles.sessionOption}><Text style={styles.sessionOptionText}>{language === 'es' ? 'Reiniciar' : 'Restart'}</Text></SoundPressable><SoundPressable onPress={() => { setSessionDialog(false); setSessionMessage(language === 'es' ? 'Ahora puede cerrar Panes98 Plus! con seguridad.' : 'It is now safe to close Panes98 Plus!.'); }} style={styles.sessionOption}><Text style={styles.sessionOptionText}>{language === 'es' ? 'Apagar' : 'Shut down'}</Text></SoundPressable><SoundPressable onPress={() => setSessionDialog(false)} style={styles.sessionCancel}><Text style={styles.sessionOptionText}>{language === 'es' ? 'Cancelar' : 'Cancel'}</Text></SoundPressable></View></View>}
      {sessionMessage && <SoundPressable onPress={() => setSessionMessage(null)} style={styles.sessionMessage}><Image source={shutdownIcon} style={styles.shutdownLarge} /><Text style={styles.sessionMessageText}>{sessionMessage}</Text></SoundPressable>}
      <KeyboardProxyWindow language={language} />
      {screenSaverActive && <ScreenSaver width={width} height={height} onDismiss={noteActivity} />}
    </View>
    {Platform.OS === 'ios' && <InputAccessoryView nativeID={IOS_KEYBOARD_ACCESSORY_ID} backgroundColor="#c0c0c0"><View style={styles.keyboardToolbar}><Text style={styles.keyboardHint}>{language === 'es' ? 'TECLADO' : 'KEYBOARD'}</Text><SoundPressable accessibilityRole="button" accessibilityLabel={language === 'es' ? 'Ocultar teclado' : 'Hide keyboard'} onPress={Keyboard.dismiss} style={styles.keyboardDone}><Text style={styles.keyboardDoneText}>{language === 'es' ? 'Ocultar' : 'Hide'}</Text><View style={styles.keyboardDownArrow} /></SoundPressable></View></InputAccessoryView>}
  </SafeAreaView>;
}

function createThemedStyles(theme: DesktopTheme) {
  return StyleSheet.create({
    desktop: { backgroundColor: theme.colors.desktop },
    window: { ...raisedBevel(theme), backgroundColor: theme.colors.surface, borderRadius: theme.metrics.windowRadius },
    titleBar: { height: theme.metrics.titleBarHeight, borderTopLeftRadius: Math.max(0, theme.metrics.windowRadius - 2), borderTopRightRadius: Math.max(0, theme.metrics.windowRadius - 2) },
    titleText: { color: theme.colors.titleText },
    control: { ...raisedBevel(theme), backgroundColor: theme.colors.surface, borderRadius: theme.metrics.controlRadius },
    menu: { backgroundColor: theme.colors.menu },
    text: { color: theme.colors.text },
    windowBody: { ...insetBevel(theme), backgroundColor: theme.colors.field },
    startMenu: { ...raisedBevel(theme), backgroundColor: theme.colors.menu, borderRadius: theme.metrics.windowRadius },
    startRail: { backgroundColor: theme.colors.startRail },
    taskbar: { backgroundColor: theme.colors.taskbar, borderTopColor: theme.colors.highlight },
    inset: { ...insetBevel(theme) },
    surface: { backgroundColor: theme.colors.surface },
  });
}

const styles = StyleSheet.create({
  loginSafe: { flex: 1, backgroundColor: '#008080' },
  loginDesktop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 12, backgroundColor: '#008080' },
  loginDialog: { width: 720, maxWidth: '96%', maxHeight: '94%', padding: 3, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', shadowColor: '#000', shadowOpacity: 0.45, shadowOffset: { width: 4, height: 4 }, shadowRadius: 0 },
  loginTitleBar: { height: 31, flexDirection: 'row', alignItems: 'center', paddingLeft: 7, backgroundColor: '#000080' },
  loginTitle: { flex: 1, color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 13 },
  loginTitleButtons: { flexDirection: 'row', gap: 3, paddingRight: 3 },
  loginTitleButton: { width: 25, height: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' },
  loginTitleButtonText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 11 },
  loginBody: { minHeight: 190, flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18 },
  loginIcon: { width: 72, height: 72 },
  loginForm: { flex: 1, minWidth: 250, gap: 12 },
  loginPrompt: { color: '#111', fontFamily: 'MSW98UI', fontSize: 12, lineHeight: 16, marginBottom: 3 },
  loginFieldRow: { minHeight: 31, flexDirection: 'row', alignItems: 'center', gap: 9 },
  loginLabel: { width: 86, color: '#111', fontFamily: 'MSW98UI', fontSize: 11, textDecorationLine: 'underline' },
  loginInput: { flex: 1, height: 31, paddingHorizontal: 6, paddingVertical: 2, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 11, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' },
  loginButtons: { alignSelf: 'stretch', justifyContent: 'center', gap: 12 },
  loginButton: { width: 100, minHeight: 37, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' },
  loginButtonDisabled: { opacity: 0.48 },
  loginButtonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 11 },
  safe: { flex: 1, backgroundColor: '#000' },
  desktop: { flex: 1, overflow: 'hidden', backgroundColor: '#008080' },
  desktopSurface: { position: 'absolute', top: 0, right: 0, bottom: TASKBAR, left: 0 },
  brand: { position: 'absolute', right: 18, top: 18, alignItems: 'flex-end', opacity: 0.68 },
  brandKicker: { color: '#d9ffff', fontFamily: 'MSW98UIBold', fontSize: 11, letterSpacing: 3 },
  brandTitle: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 27, textShadowColor: '#004848', textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 0 },
  brandSubtitle: { color: '#d9ffff', fontFamily: 'MSW98UI', fontSize: 12 },
  shortcuts: { ...StyleSheet.absoluteFill, bottom: TASKBAR, zIndex: 2 },
  shortcut: { position: 'absolute', width: 68, height: 59, alignItems: 'center', gap: 2, padding: 2 },
  shortcutDragging: { zIndex: 3, elevation: 3 },
  pressed: { backgroundColor: '#00008088' },
  shortcutText: { color: '#fff', fontFamily: 'MSW98UI', fontSize: 12, lineHeight: 13, textAlign: 'center', textShadowColor: '#000', textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 0 },
  window: { position: 'absolute', minWidth: MIN_WIDTH, minHeight: MIN_HEIGHT, padding: 3, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', backgroundColor: '#c0c0c0', overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.36, shadowRadius: 0, shadowOffset: { width: 4, height: 4 } },
  winampWindow: { position: 'absolute', padding: 0, borderWidth: 0, borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0, borderBottomWidth: 0, backgroundColor: 'transparent', shadowOpacity: 0, shadowRadius: 0, elevation: 0, overflow: 'visible' },
  windowParked: { left: -10000, opacity: 0 },
  titleBar: { height: 28, paddingHorizontal: 3, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#000080' },
  windowTitle: { flex: 1, color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 13 },
  windowControls: { height: '100%', flexDirection: 'row', alignItems: 'center', gap: 3 },
  control: { width: 22, height: 20, alignItems: 'center', justifyContent: 'center', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', backgroundColor: '#c0c0c0' },
  glyphMinimize: { position: 'absolute', left: 4, bottom: 4, width: 8, height: 3, backgroundColor: '#111' },
  glyphMaximize: { width: 12, height: 11, borderWidth: 2, borderTopWidth: 3, borderColor: '#111' },
  glyphRestore: { width: 14, height: 13 }, glyphRestoreBack: { position: 'absolute', right: 0, top: 0, width: 10, height: 9, borderWidth: 2, borderTopWidth: 3, borderColor: '#111' }, glyphRestoreFront: { position: 'absolute', left: 0, bottom: 0, width: 10, height: 9, borderWidth: 2, borderTopWidth: 3, borderColor: '#111', backgroundColor: '#c0c0c0' },
  glyphClose: { width: 14, height: 14 }, glyphCloseStroke: { position: 'absolute', left: 6, top: 0, width: 3, height: 15, backgroundColor: '#111' }, glyphCloseA: { transform: [{ rotate: '45deg' }] }, glyphCloseB: { transform: [{ rotate: '-45deg' }] },
  menuBar: { height: 26, flexDirection: 'row', alignItems: 'center', gap: 17, paddingHorizontal: 8, backgroundColor: '#c0c0c0' },
  menuItem: { color: '#111', fontFamily: 'MSW98UI', fontSize: 12, textDecorationLine: 'underline' },
  windowBody: { flex: 1, margin: 2, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#555', borderLeftColor: '#555', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#fff' }, windowAppContent: { flex: 1, minHeight: 0 }, powerNotice: { minHeight: 25, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 5, paddingVertical: 2, backgroundColor: '#ffffe1', borderBottomWidth: 1, borderBottomColor: '#808080' }, powerNoticeIcon: { width: 18, height: 18, resizeMode: 'contain' }, powerNoticeText: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 8, lineHeight: 10 },
  winampBody: { flex: 1, minHeight: 0, margin: 0, padding: 0, borderWidth: 0, borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0, borderBottomWidth: 0, backgroundColor: 'transparent', overflow: 'visible' },
  resize: { position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, alignItems: 'flex-end', justifyContent: 'flex-end', padding: 2 },
  resizeGrip: { width: 28, height: 28 }, resizeGripLine: { position: 'absolute', width: 2, height: 20, backgroundColor: '#505050', transform: [{ rotate: '45deg' }] },
  helperFloat: { position: 'absolute', zIndex: 100, elevation: 100, right: 10, bottom: TASKBAR + 9, width: 365, maxWidth: '90%', padding: 3, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', backgroundColor: '#c0c0c0' },
  helper: { flexDirection: 'row', gap: 10, padding: 11, backgroundColor: '#fff3a6', borderWidth: 1, borderColor: '#806f21' },
  helperFace: { width: 62, height: 62, borderWidth: 2, borderTopColor: '#555', borderLeftColor: '#555', borderRightColor: '#fff', borderBottomColor: '#fff' },
  helperCopy: { flex: 1, gap: 6 },
  helperTitle: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 17 },
  helperText: { color: '#222', fontFamily: 'MSW98UI', fontSize: 14, lineHeight: 17 },
  retroButton: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 5, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#222', borderBottomColor: '#222', backgroundColor: '#c0c0c0' },
  retroButtonText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 13 },
  startMenu: { position: 'absolute', zIndex: 90, elevation: 90, left: 2, bottom: TASKBAR - 2, width: 286, maxWidth: '74%', flexDirection: 'row', padding: 3, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', backgroundColor: '#c0c0c0' },
  startRail: { width: 35, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 8, backgroundColor: '#808080' },
  startRailText: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 14, letterSpacing: 1, transform: [{ rotate: '-90deg' }], width: 118 },
  classicStartBody: { flex: 1, paddingVertical: 2 },
  classicStartRow: { minHeight: 37, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  classicStartSelected: { backgroundColor: '#000080' },
  classicStartSelectedText: { color: '#fff' },
  classicStartIcon: { width: 27, height: 27 },
  classicStartLabel: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 12 },
  classicStartArrow: { width: 0, height: 0, borderTopWidth: 5, borderBottomWidth: 5, borderLeftWidth: 7, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: '#111' },
  classicStartArrowSelected: { borderLeftColor: '#fff' },
  classicDivider: { height: 2, marginVertical: 3, borderTopWidth: 1, borderTopColor: '#808080', borderBottomWidth: 1, borderBottomColor: '#fff' },
  startSubmenu: { position: 'absolute', zIndex: 91, elevation: 91, left: 284, bottom: TASKBAR - 2, width: 235, maxWidth: '58%', maxHeight: '72%', padding: 3, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', backgroundColor: '#c0c0c0' },
  startSubContent: { paddingVertical: 2 },
  startSubRow: { minHeight: 31, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 5 },
  startSubLabel: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  startApps: { padding: 4, flexGrow: 1 },
  startRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 6 },
  startCopy: { flex: 1 },
  startTitle: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 15 },
  startDescription: { color: '#444', fontFamily: 'MSW98UI', fontSize: 12, marginTop: 1 },
  divider: { height: 2, borderTopWidth: 1, borderTopColor: '#777', borderBottomWidth: 1, borderBottomColor: '#fff', marginVertical: 3 },
  taskbar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: TASKBAR, flexDirection: 'row', alignItems: 'center', gap: 2, padding: 2, borderTopWidth: 2, borderTopColor: '#fff', backgroundColor: '#c0c0c0' },
  startButton: { height: 28, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 4, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', backgroundColor: '#c0c0c0' },
  startMark: { width: 19, height: 19 },
  startButtonText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 11 },
  tasks: { flexGrow: 1, gap: 3 },
  task: { height: 28, minWidth: 76, maxWidth: 135, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 3, paddingHorizontal: 4, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#333', borderBottomColor: '#333', backgroundColor: '#c0c0c0' },
  taskActive: { borderTopColor: '#444', borderLeftColor: '#444', borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#b4b4b4' },
  taskText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 10 },
  tray: { width: 42, height: 36, alignItems: 'center', justifyContent: 'center', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#777', borderLeftColor: '#777', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#c0c0c0' },
  trayCluster: { height: 28, minWidth: 160, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 3, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#808080', borderLeftColor: '#808080', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#c0c0c0' },
  batteryTrayButton: { height: 24, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 2 },
  batterySpriteViewport: { width: 22, height: 22, overflow: 'hidden' },
  batterySpriteImage: { position: 'absolute', width: 44, height: 44 },
  batteryTrayText: { minWidth: 25, color: '#111', fontFamily: 'MSW98UI', fontSize: 8 },
  trayIconButton: { width: 25, height: 24, alignItems: 'center', justifyContent: 'center' }, volumeTrayIcon: { width: 19, height: 19, resizeMode: 'contain' },
  clockTray: { minWidth: 59, height: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }, clockText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  volumePopup: { position: 'absolute', right: 51, bottom: TASKBAR + 3, zIndex: 151, elevation: 151, width: 98, height: 207, alignItems: 'center', paddingHorizontal: 8, paddingTop: 8, paddingBottom: 7, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' },
  volumeTitleText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10, textDecorationLine: 'underline', marginBottom: 4 },
  volumeTrack: { width: 65, flex: 1, alignItems: 'center', justifyContent: 'center' },
  volumeScaleFrame: { position: 'absolute', top: 3, bottom: 3, left: 7, right: 7, borderWidth: 1, borderStyle: 'dotted', borderColor: '#111' },
  volumeScale: { position: 'absolute', top: 6, bottom: 6, left: 5, right: 5, justifyContent: 'space-between' },
  volumeTickRow: { flexDirection: 'row', justifyContent: 'space-between' },
  volumeTick: { width: 6, height: 1, backgroundColor: '#222' },
  volumeRail: { position: 'absolute', top: 2, bottom: 2, left: 24, width: 5, borderLeftWidth: 2, borderLeftColor: '#808080', borderRightWidth: 2, borderRightColor: '#fff', backgroundColor: '#111' },
  volumeSlider: { position: 'absolute', left: 6, width: 53, height: 23, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', backgroundColor: '#c0c0c0' },
  muteRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 6 }, muteCheck: { width: 15, height: 15, alignItems: 'center', justifyContent: 'center', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#808080', borderLeftColor: '#808080', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#fff' }, muteCheckText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 9 }, muteLabel: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9, textDecorationLine: 'underline' },
  calendarPopup: { position: 'absolute', right: 4, top: 4, bottom: TASKBAR + 4, zIndex: 150, elevation: 150, width: '88%', maxWidth: 760, padding: 3, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' }, calendarHeader: { height: 29, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 5, backgroundColor: '#000080' }, calendarIcon: { width: 22, height: 22 }, calendarTitle: { flex: 1, color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 11 }, calendarClose: { width: 23, height: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' }, calendarCloseText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 11 }, calendarScroll: { padding: 9, paddingBottom: 18 },
  desktopMenu: { position: 'absolute', left: 88, top: 70, zIndex: 120, elevation: 120, width: 180, padding: 3, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' }, desktopMenuItem: { minHeight: 25, paddingHorizontal: 8, paddingVertical: 6, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, disabledMenuItem: { color: '#808080', textShadowColor: '#fff', textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 0 }, menuDivider: { height: 2, marginVertical: 2, borderTopWidth: 1, borderTopColor: '#808080', borderBottomWidth: 1, borderBottomColor: '#fff' },
  runShade: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 580, elevation: 580, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,.18)' }, runDialog: { width: 430, maxWidth: '92%', padding: 3, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', shadowColor: '#000', shadowOpacity: .45, shadowOffset: { width: 4, height: 4 }, shadowRadius: 0 }, runTitleBar: { height: 27, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 3 }, runTitleIcon: { width: 20, height: 20, resizeMode: 'contain' }, runTitleText: { flex: 1, color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 12 }, runCopyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, paddingBottom: 8 }, runLargeIcon: { width: 36, height: 36, resizeMode: 'contain' }, runCopy: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 10, lineHeight: 14 }, runInputRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 13 }, runLabel: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, runInput: { flex: 1, height: 29, paddingHorizontal: 6, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 11, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' }, runError: { marginHorizontal: 13, marginTop: 5, color: '#a00000', fontFamily: 'MSW98UI', fontSize: 9 }, runButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 6, padding: 12 }, runButton: { minWidth: 82, minHeight: 29, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' }, runButtonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  sessionShade: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 600, elevation: 600, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,.42)' }, sessionDialog: { width: 330, maxWidth: '88%', padding: 4, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' }, sessionTitle: { height: 38, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 7, backgroundColor: '#000080' }, sessionIcon: { width: 28, height: 28 }, sessionTitleText: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 12 }, sessionPrompt: { padding: 12, color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, sessionOption: { minHeight: 31, justifyContent: 'center', marginHorizontal: 12, marginBottom: 5, paddingHorizontal: 9, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#333', borderBottomColor: '#333' }, sessionCancel: { alignSelf: 'flex-end', minWidth: 80, minHeight: 29, alignItems: 'center', justifyContent: 'center', margin: 9, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#333', borderBottomColor: '#333' }, sessionOptionText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, sessionMessage: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 700, elevation: 700, alignItems: 'center', justifyContent: 'center', gap: 18, backgroundColor: '#000' }, shutdownLarge: { width: 64, height: 64 }, sessionMessageText: { color: '#ff9', fontFamily: 'MSW98UI', fontSize: 15, textAlign: 'center' },
  virtualMouseSurface: { position: 'absolute', zIndex: 999, elevation: 999, top: 0, right: 0, bottom: 0, left: 0 },
  virtualCursor: { position: 'absolute', zIndex: 1000, elevation: 1000, width: 24, height: 30, marginLeft: -1, marginTop: -1 }, cursorImage: { width: 17, height: 29 }, cursorHandImage: { width: 22, height: 29 }, cursorBusyImage: { width: 17, height: 29 },
  virtualMouseExit: { position: 'absolute', zIndex: 1001, elevation: 1001, top: 5, right: 5, minWidth: 58, height: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 5, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' }, virtualMouseExitMark: { width: 12, height: 12 }, virtualMouseExitStroke: { position: 'absolute', left: 5, top: 0, width: 2, height: 12, backgroundColor: '#111' }, virtualMouseExitStrokeA: { transform: [{ rotate: '45deg' }] }, virtualMouseExitStrokeB: { transform: [{ rotate: '-45deg' }] }, virtualMouseExitText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 8 },
  keyboardToolbar: { minHeight: 42, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 4, borderTopWidth: 2, borderTopColor: '#fff', backgroundColor: '#c0c0c0' },
  keyboardHint: { flex: 1, color: '#555', fontFamily: 'MSW98UIBold', fontSize: 10 },
  keyboardDone: { minWidth: 94, minHeight: 31, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', backgroundColor: '#c0c0c0' }, keyboardDownArrow: { width: 0, height: 0, borderLeftWidth: 4, borderRightWidth: 4, borderTopWidth: 7, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#111' },
  keyboardDoneText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 12 },
});
