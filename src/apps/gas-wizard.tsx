import { SoundPressable } from '../components/sound-pressable';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Alert,
  Easing,
  Image,
  Platform,
  PanResponder,
  type ImageSourcePropType,
  type PressableProps,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import TextRecognition from '@react-native-ml-kit/text-recognition';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { SafeAreaView } from 'react-native-safe-area-context';
import { setAudioModeAsync, useAudioPlayer, useAudioPlaylist, useAudioPlaylistStatus } from 'expo-audio';
import { Accelerometer, Gyroscope } from 'expo-sensors';
import * as Location from 'expo-location';
import { DriveStylePanel, EnvironmentPanel, PlatformFeaturePanel } from './gas-wizard/vehicle-features';
import { parseFuelReceipt, parseOdometer } from './gas-wizard/refuel-ocr';
import { VirtualFilePicker, type VirtualPickedFile } from '../components/virtual-file-picker';

const STORE_KEY = 'hub_vehicle_data_v1';
const FEATURE_SETTINGS_KEY = 'hub_feature_settings_v1';
const carImages = {
  Van: require('../../assets/images/cars/van.png'),
  Hatchback: require('../../assets/images/cars/hatchback.png'),
  Sedan: require('../../assets/images/cars/sedan.png'),
  Motorcycle: require('../../assets/images/cars/Bike.png'),
};
const sedanDesigns = [
  { id: 'classic', label: 'Classic Sedan', source: require('../../assets/images/cars/sedan.png') },
  { id: 'coolJetta', label: 'CoolJetta', source: require('../../assets/images/cars/CoolJetta.png') },
] as const;
type SedanDesignId = (typeof sedanDesigns)[number]['id'];
const startIcon = require('../../assets/images/gas-wizard/icon.png');
const helpMascot = require('../../assets/images/gas-wizard/mascot-placeholder.jpg');
const carTypes = ['Van', 'Hatchback', 'Sedan', 'Motorcycle'] as const;
type CarType = (typeof carTypes)[number];
type PageId = 'car' | 'fill' | 'trip' | 'nav' | 'music' | 'hist' | 'reports' | 'drive' | 'terrain' | 'environment' | 'automation' | 'shortcuts' | 'alerts' | 'helper';
const pageList = [
  { id: 'car', label: 'Car', icon: '▣', title: 'Vehicle Properties' },
  { id: 'fill', label: 'Refuel', icon: '▤', title: 'Refuel Setup Wizard' },
  { id: 'trip', label: 'Trip', icon: '⌖', title: 'Trip Calculator Assistant' },
  { id: 'nav', label: 'Nav', icon: '▧', title: 'Extended Navigator' },
  { id: 'hist', label: 'History', icon: '◷', title: 'Trip History Viewer' },
  { id: 'reports', label: 'Reports', icon: '▥', title: 'Vehicle Reports' },
  { id: 'drive', label: 'Drive', icon: '≋', title: 'Driving Style' },
  { id: 'terrain', label: 'Terrain', icon: '▥', title: 'Road & Elevation' },
  { id: 'environment', label: 'Weather', icon: '☼', title: 'Trip Environment' },
  { id: 'automation', label: 'Auto', icon: '⟳', title: 'Automation' },
] as const satisfies readonly { id: PageId; label: string; icon: string; title: string }[];
const pageIconImages: Partial<Record<PageId, ImageSourcePropType>> = {
  car: require('../../assets/icons/win98/gas-wizard/car.png'),
  fill: require('../../assets/icons/win98/gas-wizard/refuel.png'),
  trip: require('../../assets/icons/win98/gas-wizard/trip.png'),
  nav: require('../../assets/icons/win98/gas-wizard/nav.png'),
  hist: require('../../assets/icons/win98/gas-wizard/history.png'),
  reports: require('../../assets/icons/win98/gas-wizard/reports.png'),
  drive: require('../../assets/icons/win98/gas-wizard/drive.png'),
  terrain: require('../../assets/icons/win98/gas-wizard/terrain.png'),
  environment: require('../../assets/icons/win98/gas-wizard/weather.png'),
  automation: require('../../assets/icons/win98/gas-wizard/automation.png'),
};
type WindowGestureResponder = ReturnType<typeof PanResponder.create>;
type WindowFrame = { x: number; y: number; width: number; height: number; maximized?: boolean };
function initialWindowFrame(width: number, height: number): WindowFrame {
  const availableHeight = Math.max(150, height - 53);
  const frameWidth = Math.max(180, Math.min(width - 6, width * 0.84, 980));
  const frameHeight = Math.max(150, availableHeight * 0.82);
  return { x: Math.max(3, (width - frameWidth) / 2), y: Math.max(3, 3 + (availableHeight - frameHeight) / 2), width: frameWidth, height: frameHeight };
}
const appIconSprites: Record<PageId, { rows: string[]; colors: Record<string, string> }> = {
  car: { rows: ['..........','..........','...BBBB...','..BWWWWB..','.BBBBBBBB.','BRRRRRRRRB','RRRRRRRRRR','.KK....KK.','.KK....KK.'], colors: { B: '#174c9c', W: '#b9e7ff', R: '#e34c36', K: '#222222' } },
  fill: { rows: ['....WW....','...WBBBW..','...WBBBWK.','...WBBBWK.','...WBBBWK.','..WWWWWWK.','..WBBBBWK.','..WBBBBWWK','..WWWWWWK.'], colors: { W: '#f7f3dc', B: '#2465bf', K: '#292929' } },
  trip: { rows: ['..........','..GG......','.GWWG.....','..GG......','..GGG.....','...GGGOO..','.....GOO..','......GOO.','.......OO.'], colors: { G: '#228752', W: '#e8f2cf', O: '#f0a12d' } },
  nav: { rows: ['....WW....','...WBBBW..','..WBBBBBW.','.WBBBOBBBW','WBBBOOOBBW','WBBBOOOBBW','.WBBBOBBW.','..WBBBBW..','...WWWW...'], colors: { W: '#f4edcf', B: '#2768cb', O: '#f2a329' } },
  music: { rows: ['........BB','........BB','........BB','........BB','........BB','....BBBBBB','...B.....B','..B..PPP.B','.BB.P...P.'], colors: { B: '#285bc1', P: '#d8408d' } },
  hist: { rows: ['...WWWW...','..WBBBBW..','.WBBWWBBW.','WBBWWBBBW.','WBBBWWBBW.','WBBBWWBBW.','WBBBBBBBW.','.WBBBBBBW.','..WWWWWW..'], colors: { W: '#f5eed5', B: '#3464a7' } },
  reports: { rows: ['..BBBBBB..','.BWWWWWWB.','.BWWGGWWB.','.BWWGGWWB.','.BWWWWWWB.','.BWWRRWWB.','.BWWRRWWB.','.BWWWWWWB.','..BBBBBB..'], colors: { B: '#24559a', W: '#f4f0d8', G: '#38a35b', R: '#df7045' } },
  drive: { rows: ['...KKKK...','..K....K..','.K.KKKK.K.','K.K....K.K','K.K....K.K','K.KKKKKK.K','K...GG...K','.K.G..G.K.','..KK..KK..'], colors: { K: '#303030', G: '#55af5b' } },
  terrain: { rows: ['..........','.....GG...','....GWWG..','...GGWWGG.','..GWWGGWWG','.GGWWGGWWG','..BBBBBBBB','.BBBBBBBBB','.BBBBBBBBB'], colors: { G: '#328651', W: '#e9e4c9', B: '#895e37' } },
  environment: { rows: ['...YYYY...','..Y....Y..','.Y..CCC.Y.','...CCCC...','.CCCCCCCC.','CCCCCCCCCC','.CCCCCCCC.','...BBBB...','...BBBB...'], colors: { Y: '#efb63e', C: '#f4f1dc', B: '#4a9bd5' } },
  automation: { rows: ['...OO.....','..OKKO....','.OKGGKO...','OOKGGGGKOO','OKGGWWGGKO','OKGWWWWGKO','OOKGGGGKOO','.OKGGKO...','..OKKO....'], colors: { O: '#e07b24', K: '#302a29', G: '#e6a23c', W: '#fff1bb' } },
  shortcuts: { rows: ['..........','..PP..BB..','.PPPP.BBBB','PP..PP..BB','PP..PP..BB','.PPPP...BB','..PP....BB','..PP....BB','..PP....BB'], colors: { P: '#8854c7', B: '#39a4d9' } },
  alerts: { rows: ['...YYYY...','..YKKKKY..','.YKKKKKKY.','.YKKKKKKY.','.YKKKKKKY.','.YKKKKKKY.','..YKKKKY..','...YYYY...','....KK....'], colors: { Y: '#f3cf42', K: '#302b25', R: '#df4c3d' } },
  helper: { rows: ['...BBBB...','..BWWWWB..','.BWWWWWWB.','BWWGGWWGWB','BWWGGWWGWB','BWWWWRRWWB','.BWWRRRWB.','..BWWWWB..','...BBBB...'], colors: { B: '#2851ab', W: '#f2dfad', G: '#52824a', R: '#ae5642' } },
};

function PageIcon({ id, size = 20 }: { id: PageId; size?: number }) {
  const imageSource = pageIconImages[id];
  if (imageSource) return <Image accessible={false} source={imageSource} resizeMode="contain" style={{ width: size, height: size }} />;
  const sprite = appIconSprites[id];
  const pixel = size / 16;
  const titleColors = ['#000080', '#073a9f', '#1267bb', '#338bd0', '#73b8e8'];
  const frame: React.ReactNode[] = [];
  // Recessed window face, bright top/left bevel, and the classic blue title strip.
  for (let x = 0; x < 16; x++) {
    frame.push(<View key={`top-${x}`} style={{ position: 'absolute', left: x * pixel, top: 0, width: pixel + 0.15, height: pixel + 0.15, backgroundColor: x < 2 ? '#ffffff' : '#a6a6a6' }} />);
    frame.push(<View key={`bottom-${x}`} style={{ position: 'absolute', left: x * pixel, top: 15 * pixel, width: pixel + 0.15, height: pixel + 0.15, backgroundColor: x < 2 ? '#8b8b8b' : '#4a4a4a' }} />);
  }
  for (let y = 1; y < 15; y++) {
    frame.push(<View key={`left-${y}`} style={{ position: 'absolute', left: 0, top: y * pixel, width: pixel + 0.15, height: pixel + 0.15, backgroundColor: '#ffffff' }} />);
    frame.push(<View key={`right-${y}`} style={{ position: 'absolute', left: 15 * pixel, top: y * pixel, width: pixel + 0.15, height: pixel + 0.15, backgroundColor: '#4a4a4a' }} />);
  }
  for (let x = 1; x < 15; x++) {
    frame.push(<View key={`bar-${x}`} style={{ position: 'absolute', left: x * pixel, top: pixel, width: pixel + 0.15, height: pixel + 0.15, backgroundColor: titleColors[Math.min(4, Math.floor((x - 1) / 3))] }} />);
    frame.push(<View key={`body-${x}`} style={{ position: 'absolute', left: x * pixel, top: 2 * pixel, width: pixel + 0.15, height: 13 * pixel, backgroundColor: '#c0c0c0' }} />);
  }
  // Tiny window controls make each glyph read as a desktop program shortcut.
  frame.push(<View key="minimize" style={{ position: 'absolute', left: 11 * pixel, top: 1.15 * pixel, width: 2 * pixel, height: 1.4 * pixel, backgroundColor: '#d0d0d0', borderColor: '#ffffff', borderWidth: 0.5 }} />);
  frame.push(<View key="close" style={{ position: 'absolute', left: 13.25 * pixel, top: 1.15 * pixel, width: 1.35 * pixel, height: 1.4 * pixel, backgroundColor: '#d0d0d0', borderColor: '#ffffff', borderWidth: 0.5 }} />);
  const art: React.ReactNode[] = sprite.rows.flatMap((row, y) => [...row].map((cell, x) => cell === '.' ? null : <View key={`art-${x}-${y}`} style={{ position: 'absolute', left: (x + 3) * pixel, top: (y + 4) * pixel, width: pixel + 0.15, height: pixel + 0.15, backgroundColor: sprite.colors[cell] }} />));
  return <View accessible={false} style={{ width: size, height: size, overflow: 'hidden' }}>{frame}{art}</View>;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = (value: number) => value * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
type FeatureKey = 'smoothness' | 'efficientSpeed' | 'stoppedTime' | 'roadRoughness' | 'altitude' | 'weather' | 'compass' | 'autoTrips' | 'vehicleBluetooth' | 'fuelStopPrompt' | 'siriShortcuts' | 'reserveAlerts' | 'lockWidgets' | 'helperEnabled';
type FeatureSettings = Record<FeatureKey, boolean>;
const defaultFeatureSettings: FeatureSettings = {
  smoothness: false, efficientSpeed: false, stoppedTime: false, roadRoughness: false,
  altitude: false, weather: false, compass: false, autoTrips: false,
  vehicleBluetooth: false, fuelStopPrompt: false, siriShortcuts: false,
  reserveAlerts: false, lockWidgets: false, helperEnabled: false,
};
const featureOptions: { key: FeatureKey; label: string; page: PageId }[] = [
  { key: 'smoothness', label: 'Smooth driving score', page: 'drive' },
  { key: 'efficientSpeed', label: 'Efficient speed', page: 'drive' },
  { key: 'stoppedTime', label: 'Stopped time', page: 'drive' },
  { key: 'roadRoughness', label: 'Road roughness', page: 'terrain' },
  { key: 'altitude', label: 'Altitude & elevation', page: 'terrain' },
  { key: 'weather', label: 'Weather estimate', page: 'environment' },
  { key: 'compass', label: 'Heading & compass', page: 'environment' },
  { key: 'autoTrips', label: 'Auto-detect trips', page: 'automation' },
  { key: 'vehicleBluetooth', label: 'Identify car by Bluetooth', page: 'automation' },
  { key: 'fuelStopPrompt', label: 'Fuel station prompt', page: 'automation' },
  { key: 'siriShortcuts', label: 'Siri Shortcuts', page: 'shortcuts' },
  { key: 'reserveAlerts', label: 'Reserve alerts', page: 'alerts' },
  { key: 'lockWidgets', label: 'Lock-screen widgets', page: 'alerts' },
];
const helpTips: Record<PageId, string> = {
  car: 'Set up your vehicle here and check its fuel level, estimated range and condition.',
  fill: 'Add fuel by the liters purchased or adjust the level to account for trips you did not record.',
  trip: 'Estimate fuel and trip cost from a distance, then compare driving with bus fares.',
  nav: 'Add route stops and driving conditions to estimate fuel use along the way.',
  music: 'Select several audio files to make a playlist, then manage playback, seeking and volume here.',
  hist: 'Review the trips and refuels you have saved in HUB.',
  reports: 'Compare fuel and maintenance spending, trip distance, cost per kilometer and budgets across your vehicles.',
  drive: 'Review driving smoothness, speed efficiency and time stopped while a measured trip is running.',
  terrain: 'Review road vibration and elevation changes measured by this phone during a trip.',
  environment: 'Check the current weather and heading near your location.',
  automation: 'Choose which trip and refuel actions HUB may suggest automatically.',
  shortcuts: 'Configure Siri actions for common HUB tasks.',
  alerts: 'Choose fuel reserve reminders and glanceable fuel information.',
  helper: 'HUB Helper gives context-sensitive advice for the app you last used.',
};
const helpQuestions: Record<PageId, { question: string; answer: string }[]> = {
  helper: [{ question: 'How does HUB Helper work?', answer: 'Advice follows the app you last used. Choose a tip for guidance, or close HUB Helper when you are done.' }],
  car: [
    { question: 'How do I add or switch cars?', answer: 'Use the Garage at the top of Car. Tap + Add vehicle to create one, or Activate beside a saved vehicle to switch to it.' },
    { question: 'Does each car keep its own fuel?', answer: 'Yes. Fuel, refuel entries, trip history and vehicle details are saved separately for each car.' },
    { question: 'How do I remove a saved car?', answer: 'In the Garage, tap Remove beside that vehicle and confirm. Its details, fuel balance and history are deleted from this device.' },
    { question: 'Where do I edit fuel efficiency?', answer: 'Open Car and edit the Fuel efficiency field in your vehicle properties.' },
    { question: 'Where do I set tank capacity?', answer: 'Open Car and enter the tank size in liters. HUB uses it to estimate fuel and range.' },
  ],
  fill: [
    { question: 'How do I save a refuel?', answer: 'Enter the date, liters purchased and price per liter, then tap Save refuel. HUB adds those liters to the selected car’s current fuel, up to tank capacity.' },
    { question: 'Where do I enter mileage?', answer: 'Use the optional odometer field before saving the refuel.' },
    { question: 'How do I account for a missed trip?', answer: 'Use Remove fuel to subtract the estimated liters you used. You can stop at the 10% reserve, or mark the tank empty if the car is out of fuel.' },
  ],
  trip: [
    { question: 'How do I estimate a trip?', answer: 'Enter the distance and choose City, Mixed or Highway. HUB estimates fuel and cost from your car details.' },
    { question: 'Where do I compare bus fares?', answer: 'Add a fare in the Bus fares panel on the right side of Trip.' },
    { question: 'How do I use live telemetry?', answer: 'In Car Telemetry, open Debug data and tap Use live sensors. Speed and position depend on the iPhone GPS, so readings can be approximate or temporarily unavailable. Calibrate the phone while parked on level ground; its motion sensors estimate incline and bumps.' },
  ],
  nav: [
    { question: 'How do I add a stop?', answer: 'Scroll to Steps and tap Add stop. The stop will appear on the route overview.' },
    { question: 'Where do I change road conditions?', answer: 'Use the Conditions section to set terrain, load, speed and air conditioning.' },
  ],
  music: [
    { question: 'How do I make a playlist?', answer: 'Tap Open… and select several audio files at once. Use Add… to add more tracks to the current queue.' },
    { question: 'Can I skip tracks?', answer: 'Use the previous and next controls, or tap a track in the playlist to play it.' },
  ],
  hist: [
    { question: 'Where do saved trips appear?', answer: 'Trips appear here after you start one from the Trip screen.' },
    { question: 'Where can I find refuels?', answer: 'Saved refuel entries appear in the Refuels section on this screen.' },
  ],
  reports: [
    { question: 'What does monthly spending include?', answer: 'It adds recorded fuel purchases and maintenance entries for the current month. Trip cost is an estimated fuel-use figure and is shown separately to avoid double-counting.' },
    { question: 'How is cost per kilometer calculated?', answer: 'HUB divides estimated fuel used on saved trips plus recorded maintenance costs by the distance of those trips. It is an estimate and improves as you log more trips and service.' },
  ],
  drive: [{ question: 'Are driving-style readings exact?', answer: 'No. GPS and phone motion sensors are estimates affected by phone placement, reception and road conditions. Mount the phone securely and keep using the car dashboard as the reference.' }],
  terrain: [{ question: 'How are bumps and elevation measured?', answer: 'HUB estimates vibration from the phone accelerometer and elevation from device pressure or GPS. Results vary by phone, case, mount and weather.' }],
  environment: [{ question: 'Where does weather come from?', answer: 'Weather uses your approximate location and an online weather provider. It is contextual guidance, not a vehicle sensor.' }],
  automation: [{ question: 'Does automatic trip detection work in the background?', answer: 'Background motion and Bluetooth detection need platform-specific permissions and native integrations. The current screen will show whether each option is available on this build.' }],
  shortcuts: [{ question: 'Can Siri add a refuel?', answer: 'Siri integrations require native iOS App Intents and a new iOS build. Android does not support Siri Shortcuts.' }],
  alerts: [{ question: 'Do lock-screen widgets update fuel?', answer: 'Reserve reminders can be shown inside HUB. Lock-screen widgets require an iOS/Android widget extension and may update on a system-controlled schedule.' }],
};
const pageSuggestions: Record<PageId, string> = {
  car: 'Tip: Add fuel efficiency and tank size to unlock range estimates.',
  fill: 'Tip: Add only the liters purchased; HUB updates the level from your current balance.',
  trip: 'Tip: Live telemetry relies on the iPhone GPS and motion sensors; readings are approximate and may drop out.',
  nav: 'Tip: Add a stop to see it plotted on the route overview.',
  music: 'Tip: Select several tracks from Files to build a playlist, then use Add… to grow it.',
  hist: 'Tip: Finish a trip from Trip to start building your history.',
  reports: 'Tip: Log refuels, trips and maintenance consistently for a more useful cost comparison.',
  drive: 'Tip: Secure the iPhone in a fixed mount before measuring motion.',
  terrain: 'Tip: Keep the phone mounted consistently for comparable road readings.',
  environment: 'Tip: Weather and compass need location access and may be unavailable offline.',
  automation: 'Tip: Enable only the automations you want HUB to suggest.',
  shortcuts: 'Tip: Siri Shortcuts require an iOS native build.',
  alerts: 'Tip: Fuel reserve alerts use the saved fuel estimate, not a live tank sensor.',
  helper: 'Tip: Choose a question to get advice about the app you last used.',
};
const driveModes = [
  { id: 'city', label: 'City', factor: 0.85 },
  { id: 'mixed', label: 'Mixed', factor: 1 },
  { id: 'highway', label: 'Highway', factor: 1.05 },
] as const;
const terrainOptions = [
  { id: 'highway', label: 'Highway (flat)', factor: 1 },
  { id: 'city', label: 'City / traffic', factor: 1.15 },
  { id: 'hills', label: 'Rolling hills', factor: 1.1 },
  { id: 'mountain', label: 'Mountain', factor: 1.25 },
  { id: 'dirt', label: 'Dirt / gravel', factor: 1.2 },
  { id: 'off', label: 'Off-road', factor: 1.4 },
] as const;
const loadOptions = [
  { id: '1', label: 'Light', factor: 1 },
  { id: '1.04', label: 'Normal', factor: 1.04 },
  { id: '1.1', label: 'Heavy', factor: 1.1 },
  { id: '1.18', label: 'Max load', factor: 1.18 },
] as const;
const speedOptions = [
  { id: '0.95', label: '≤80 km/h', factor: 0.95 },
  { id: '1', label: '80–100', factor: 1 },
  { id: '1.15', label: '100–120', factor: 1.15 },
  { id: '1.35', label: '>120 km/h', factor: 1.35 },
] as const;
const conditionOptions = ['Not set', 'Excellent', 'Good', 'Fair', 'Needs service'];
const vehicleCalloutPoints: Record<CarType, { efficiency: [number, number]; odometer: [number, number]; tires: [number, number]; tank: [number, number] }> = {
  Sedan: { efficiency: [0.25, 0.59], odometer: [0.50, 0.36], tires: [0.40, 0.80], tank: [0.82, 0.66] },
  Hatchback: { efficiency: [0.24, 0.59], odometer: [0.49, 0.36], tires: [0.41, 0.79], tank: [0.83, 0.64] },
  Van: { efficiency: [0.22, 0.59], odometer: [0.51, 0.37], tires: [0.33, 0.80], tank: [0.80, 0.65] },
  Motorcycle: { efficiency: [0.54, 0.61], odometer: [0.65, 0.40], tires: [0.67, 0.78], tank: [0.50, 0.46] },
};

type Car = {
  name: string;
  type: CarType;
  sedanDesign: SedanDesignId;
  state: string;
  kmpl: number;
  tank: number;
  odo: number;
  psi: number;
  psiDate: string;
  monthlyBudget: number;
  tirePressureChecked: boolean;
  oilLevel: 'unchecked' | 'ok' | 'low';
  coolantLevel: 'unchecked' | 'ok' | 'low';
  checklistDate: string;
  icon?: string;
};
type Fill = { id: number; date: string; liters: number; price: number; odo: number; lvl: number };
type MaintenanceEntry = { id: number; date: string; description: string; cost: number; odo: number };
type FuelAdjustment = { id: number; date: string; removed: number; remaining: number };
type Trip = {
  id: number; ts: string; dist: number; mode: string; before: number; after: number;
  used: number; cost: number; price: number; tank: number; durationSec?: number; source?: 'telemetry';
};
type VehicleProfile = { id: string; car: Car; fuel: number | null; fills: Fill[]; trips: Trip[]; adjustments: FuelAdjustment[]; maintenance: MaintenanceEntry[] };
type Bus = { id: number; name: string; fare: number; km: number };
type Stop = { id: number; name: string; km: number; terrain: string };
type AppData = {
  car: Car; fuel: number | null; fills: Fill[]; trips: Trip[]; adjustments: FuelAdjustment[]; maintenance: MaintenanceEntry[]; buses: Bus[]; pax: number;
  vehicles: VehicleProfile[]; activeVehicleId: string;
  mode: string; nav: { stops: Stop[]; load: string; speed: string; ac: boolean; usePrev: boolean; price: number };
};

const blankCar = (): Car => ({ name: '', type: 'Sedan', sedanDesign: 'classic', state: '', kmpl: 0, tank: 0, odo: 0, psi: 0, psiDate: '', monthlyBudget: 0, tirePressureChecked: false, oilLevel: 'unchecked', coolantLevel: 'unchecked', checklistDate: '' });
const firstVehicle: VehicleProfile = { id: 'vehicle-1', car: blankCar(), fuel: null, fills: [], trips: [], adjustments: [], maintenance: [] };
const initialData: AppData = {
  car: firstVehicle.car,
  fuel: null,
  fills: [],
  trips: [],
  adjustments: [],
  maintenance: [],
  vehicles: [firstVehicle],
  activeVehicleId: firstVehicle.id,
  buses: [],
  pax: 1,
  mode: 'mixed',
  nav: { stops: [], load: '1', speed: '1', ac: false, usePrev: true, price: 0 },
};

function hydrateAppData(saved: Partial<AppData>): AppData {
  const legacyCar = { ...blankCar(), ...saved.car };
  const storedVehicles = Array.isArray(saved.vehicles) && saved.vehicles.length > 0
    ? saved.vehicles.map((vehicle, index) => ({
      id: vehicle.id || `vehicle-${index + 1}`,
      car: { ...blankCar(), ...vehicle.car },
      fuel: vehicle.fuel ?? null,
      fills: Array.isArray(vehicle.fills) ? vehicle.fills : [],
      trips: Array.isArray(vehicle.trips) ? vehicle.trips : [],
      adjustments: Array.isArray(vehicle.adjustments) ? vehicle.adjustments : [],
      maintenance: Array.isArray(vehicle.maintenance) ? vehicle.maintenance : [],
    }))
    : [{
      id: 'vehicle-1',
      car: legacyCar,
      fuel: saved.fuel ?? null,
      fills: Array.isArray(saved.fills) ? saved.fills : [],
      trips: Array.isArray(saved.trips) ? saved.trips : [],
      adjustments: [],
      maintenance: [],
    }];
  const activeVehicle = storedVehicles.find((vehicle) => vehicle.id === saved.activeVehicleId) ?? storedVehicles[0];
  return {
    ...initialData,
    ...saved,
    vehicles: storedVehicles,
    activeVehicleId: activeVehicle.id,
    car: activeVehicle.car,
    fuel: activeVehicle.fuel,
    fills: activeVehicle.fills,
    trips: activeVehicle.trips,
    adjustments: activeVehicle.adjustments,
    maintenance: activeVehicle.maintenance,
    nav: { ...initialData.nav, ...saved.nav },
  };
}

function updateActiveVehicleData(previous: AppData, changes: Partial<Omit<VehicleProfile, 'id'>>): AppData {
  const active = previous.vehicles.find((vehicle) => vehicle.id === previous.activeVehicleId) ?? {
    id: previous.activeVehicleId || 'vehicle-1',
    car: previous.car,
    fuel: previous.fuel,
    fills: previous.fills,
    trips: previous.trips,
    adjustments: previous.adjustments ?? [],
    maintenance: previous.maintenance ?? [],
  };
  const updated = { ...active, ...changes };
  const vehicles = previous.vehicles.some((vehicle) => vehicle.id === updated.id)
    ? previous.vehicles.map((vehicle) => vehicle.id === updated.id ? updated : vehicle)
    : [...previous.vehicles, updated];
  return { ...previous, ...changes, vehicles, activeVehicleId: updated.id };
}

function vehicleCostSummary(vehicle: VehicleProfile, monthKey: string) {
  const monthlyFuelSpend = vehicle.fills
    .filter((fill) => fill.date.startsWith(monthKey))
    .reduce((total, fill) => total + fill.liters * fill.price, 0);
  const monthlyMaintenanceSpend = (vehicle.maintenance ?? [])
    .filter((entry) => entry.date.startsWith(monthKey))
    .reduce((total, entry) => total + entry.cost, 0);
  const monthTrips = vehicle.trips.filter((trip) => trip.ts.startsWith(monthKey));
  const monthlyDistance = monthTrips.reduce((total, trip) => total + trip.dist, 0);
  const monthlyUsageCost = monthTrips.reduce((total, trip) => total + trip.cost, 0);
  const allTimeDistance = vehicle.trips.reduce((total, trip) => total + trip.dist, 0);
  const allTimeUsageCost = vehicle.trips.reduce((total, trip) => total + trip.cost, 0);
  const allTimeMaintenanceCost = (vehicle.maintenance ?? []).reduce((total, entry) => total + entry.cost, 0);
  return {
    monthlyFuelSpend,
    monthlyMaintenanceSpend,
    monthlyCashSpend: monthlyFuelSpend + monthlyMaintenanceSpend,
    monthlyDistance,
    monthlyUsageCost,
    costPerKm: allTimeDistance > 0 ? (allTimeUsageCost + allTimeMaintenanceCost) / allTimeDistance : null,
  };
}

const palette = {
  teal: '#008080', silver: '#c0c0c0', black: '#111111', white: '#ffffff', navy: '#000080',
  title: '#000080', darkGray: '#686868', green: '#008000', yellow: '#ffff00', red: '#800000',
  line: '#808080', muted: '#404040',
};
const ClickSoundContext = createContext<(() => void) | null>(null);

function ClickPressable({ onPress, disabled, ...props }: PressableProps) {
  const playClick = useContext(ClickSoundContext);
  return (
    <SoundPressable
      {...props}
      disabled={disabled}
      onPress={(event) => {
        if (!disabled) playClick?.();
        onPress?.(event);
      }}
    />
  );
}

function VehicleDiagram({ image, type, efficiency, odometer, tires, tank }: {
  image: ImageSourcePropType;
  type: CarType;
  efficiency: string;
  odometer: string;
  tires: string;
  tank: string;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const points = vehicleCalloutPoints[type];
  const isMotorcycle = type === 'Motorcycle';
  const callouts = [
    { id: 'efficiency', label: `Eff · ${efficiency}`, point: points.efficiency, left: 0.01, width: 0.43, edge: 'top' as const },
    { id: 'odometer', label: `Odo · ${odometer}`, point: points.odometer, left: 0.56, width: 0.43, edge: 'top' as const },
    { id: 'tires', label: `Tires · ${tires}`, point: points.tires, left: isMotorcycle ? 0.56 : 0.01, width: 0.43, edge: 'bottom' as const },
    { id: 'tank', label: `Tank · ${tank}`, point: points.tank, left: isMotorcycle ? 0.01 : 0.56, width: 0.43, edge: 'bottom' as const },
  ];
  return (
    <View style={styles.vehicleStage}>
      <View style={styles.vehicleDiagram} onLayout={(event) => setSize(event.nativeEvent.layout)}>
        <Image source={image} resizeMode="contain" style={styles.vehicleDiagramImage} />
        {size.width > 0 && callouts.map((callout) => {
          const labelCenterX = (callout.left + callout.width / 2) * size.width;
          const labelCenterY = callout.edge === 'top' ? 12 : size.height - 12;
          const pointX = callout.point[0] * size.width;
          const pointY = callout.point[1] * size.height;
          const dx = pointX - labelCenterX;
          const dy = pointY - labelCenterY;
          const length = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);
          const midX = (pointX + labelCenterX) / 2;
          const midY = (pointY + labelCenterY) / 2;
          return (
            <View key={callout.id} pointerEvents="none" style={StyleSheet.absoluteFill}>
              <View style={[styles.vehicleCalloutLineOuter, { left: midX - length / 2, top: midY - 2, width: length, transform: [{ rotate: `${angle}rad` }] }]} />
              <View style={[styles.vehicleCalloutLine, { left: midX - length / 2, top: midY - 1, width: length, transform: [{ rotate: `${angle}rad` }] }]} />
              <View style={[styles.vehicleCalloutPoint, { left: pointX - 7, top: pointY - 7 }]} />
              <View style={[styles.vehicleCalloutLabel, { left: `${callout.left * 100}%`, width: `${callout.width * 100}%`, top: callout.edge === 'top' ? 2 : undefined, bottom: callout.edge === 'bottom' ? 2 : undefined }]}>
                <Text numberOfLines={1} style={styles.vehicleCalloutText}>{callout.label}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const fmtMoney = (value: number) => `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatTime = (value: number) => {
  const seconds = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
const formatLocalDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const dateFromLocalString = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day, 12) : new Date();
};
const today = () => formatLocalDate(new Date());
const numberValue = (value: string) => Number.parseFloat(value) || 0;

function TextLabel({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[styles.label, style]}>{children}</Text>;
}

function WindowCard({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

function Section({ title, children, style }: { title: string; children: ReactNode; style?: object }) {
  return (
    <View style={[styles.section, style]}>
      <View style={styles.sectionHeading}><Text style={styles.sectionHeadingText}>{title}</Text></View>
      {children}
    </View>
  );
}

function Field({
  label, value, onChange, keyboardType = 'default', placeholder, style, maxLength,
}: {
  label: string; value: string; onChange: (value: string) => void;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad'; placeholder?: string; style?: object; maxLength?: number;
}) {
  return (
    <View style={[styles.field, style]}>
      <TextLabel>{label}</TextLabel>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#777"
        keyboardType={keyboardType}
        maxLength={maxLength}
        style={styles.input}
      />
    </View>
  );
}

function SmallButton({ label, onPress, active = false, danger = false, disabled = false, icon }: { label: string; onPress: () => void; active?: boolean; danger?: boolean; disabled?: boolean; icon?: ImageSourcePropType }) {
  return (
    <ClickPressable disabled={disabled} onPress={onPress} style={[styles.smallButton, active && styles.smallButtonActive, danger && styles.dangerButton, disabled && styles.disabledButton]}>
      {icon && <Image source={icon} resizeMode="contain" style={styles.smallButtonIcon} />}
      <Text style={[styles.buttonText, active && styles.buttonTextActive, danger && styles.dangerText]}>{label}</Text>
    </ClickPressable>
  );
}

type TransportIcon = 'play' | 'pause' | 'stop' | 'previous' | 'rewind' | 'forward' | 'next' | 'open';

function TransportButton({ icon, accessibilityLabel, onPress, disabled = false }: { icon: TransportIcon; accessibilityLabel: string; onPress: () => void; disabled?: boolean }) {
  const triangle = (direction: 'left' | 'right') => <View style={direction === 'left' ? styles.transportTriangleLeft : styles.transportTriangleRight} />;
  let graphic: ReactNode;
  if (icon === 'play') graphic = triangle('right');
  else if (icon === 'pause') graphic = <View style={styles.transportBars}><View style={styles.transportBar} /><View style={styles.transportBar} /></View>;
  else if (icon === 'stop') graphic = <View style={styles.transportStop} />;
  else if (icon === 'previous') graphic = <View style={styles.transportParts}><View style={styles.transportEdge} />{triangle('left')}</View>;
  else if (icon === 'rewind') graphic = <View style={styles.transportParts}>{triangle('left')}{triangle('left')}</View>;
  else if (icon === 'forward') graphic = <View style={styles.transportParts}>{triangle('right')}{triangle('right')}</View>;
  else if (icon === 'next') graphic = <View style={styles.transportParts}>{triangle('right')}<View style={styles.transportEdge} /></View>;
  else graphic = <View style={styles.transportFolder}><View style={styles.transportFolderTab} /><View style={styles.transportFolderBody} /></View>;

  return (
    <ClickPressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} disabled={disabled} onPress={onPress} style={[styles.transportButton, disabled && styles.disabledButton]}>
      {graphic}
    </ClickPressable>
  );
}

function VolumeGlyph({ muted }: { muted: boolean }) {
  return (
    <View style={styles.volumeGlyph}>
      <View style={styles.volumeSpeaker} />
      <View style={styles.volumeCone} />
      {!muted && <><View style={styles.volumeWaveSmall} /><View style={styles.volumeWaveLarge} /></>}
    </View>
  );
}

function OptionRow<T extends string>({
  value, options, onChange,
}: { value: T; options: readonly { id: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <View style={styles.optionRow}>
      {options.map((option) => (
        <SmallButton key={option.id} label={option.label} active={value === option.id} onPress={() => onChange(option.id)} />
      ))}
    </View>
  );
}

const roadConditions = [
  { id: 'smooth', label: 'Smooth', bump: 2 },
  { id: 'mixed', label: 'Mixed', bump: 7 },
  { id: 'rough', label: 'Rough', bump: 14 },
] as const;
type RoadCondition = (typeof roadConditions)[number]['id'];

function TelemetryGauge({
  label, value, unit, angle, compact,
}: { label: string; value: string; unit: string; angle: number; compact: boolean }) {
  const size = compact ? 76 : 108;
  const center = size / 2;
  const radius = size * 0.39;

  return (
    <View style={[styles.debugGaugeColumn, { width: compact ? 76 : 108 }]}>
      <Text style={[styles.debugGaugeLabel, compact && styles.debugGaugeLabelCompact]}>{label}</Text>
      <View style={[styles.debugGaugeFace, { width: size, height: size, borderRadius: center }]}>
        {Array.from({ length: 9 }, (_, index) => {
          const tickAngle = -135 + index * 33.75;
          const radians = tickAngle * Math.PI / 180;
          const x = center + Math.sin(radians) * radius;
          const y = center - Math.cos(radians) * radius;
          return <View key={index} style={[styles.debugGaugeTick, { left: x - 1, top: y - 4, transform: [{ rotate: `${tickAngle}deg` }] }]} />;
        })}
        <View style={[styles.debugNeedlePivot, { left: center, top: center, transform: [{ rotate: `${angle}deg` }] }]}>
          <View style={[styles.debugNeedle, { height: size * 0.29 }]} />
        </View>
        <View style={[styles.debugNeedleCap, { left: center - 5, top: center - 5 }]} />
      </View>
      <Text style={[styles.debugGaugeValue, compact && styles.debugGaugeValueCompact]}>{value} {unit}</Text>
    </View>
  );
}

type MeasuredTripSummary = { distanceKm: number; fuelUsedLiters: number; durationSec: number };


function TripDrivingDebug({ carImage, fuel, capacity, efficiency, tripUse, onGoRefuel, measuredTripActive, measuredDistance, measuredFuel, onStartMeasuredTrip, onFinishMeasuredTrip, layoutWidth }: { carImage: ImageSourcePropType; fuel: number | null; capacity: number; efficiency: number; tripUse: number; onGoRefuel: () => void; measuredTripActive: boolean; measuredDistance: number; measuredFuel: number; onStartMeasuredTrip: () => void; onFinishMeasuredTrip: () => void; layoutWidth: number }) {
  const compact = layoutWidth < 620;
  const narrow = layoutWidth < 430;
  const [speed, setSpeed] = useState('48');
  const [slope, setSlope] = useState('0');
  const [roadCondition, setRoadCondition] = useState<RoadCondition>('mixed');
  const [liveSensors, setLiveSensors] = useState(false);
  const [sensorStatus, setSensorStatus] = useState('Manual debug values');
  const [gpsSpeed, setGpsSpeed] = useState<number | null>(null);
  const [sensorSlope, setSensorSlope] = useState(0);
  const [gyroRate, setGyroRate] = useState(0);
  const [gyroTilt, setGyroTilt] = useState(0);
  const [bumpPulse, setBumpPulse] = useState(0);
  const [pitchBaseline, setPitchBaseline] = useState<number | null>(null);
  const currentPitch = useRef(0);
  const lastBumpAt = useRef(0);
  const [roadMotion] = useState(() => new Animated.Value(0));
  const [bounce] = useState(() => new Animated.Value(0));
  const speedKmh = Math.min(240, Math.max(0, liveSensors ? (gpsSpeed ?? 0) : numberValue(speed)));
  const speedIsAvailable = !liveSensors || gpsSpeed != null;
  const slopePercent = Math.max(-15, Math.min(15, liveSensors ? sensorSlope : numberValue(slope)));
  const condition = roadConditions.find((item) => item.id === roadCondition) ?? roadConditions[1];
  const speedAngle = -135 + Math.min(speedKmh, 200) / 200 * 270;
  const slopeAngle = slopePercent / 15 * 135;
  const speedConsumptionFactor = speedKmh <= 0 ? 1 : speedKmh < 30 ? 1.18 : speedKmh < 60 ? 1.08 : speedKmh <= 90 ? 1 : speedKmh <= 110 ? 1.05 : speedKmh <= 130 ? 1.15 : 1.35;
  const uphillFactor = 1 + Math.max(0, Math.min(slopePercent, 15)) * 0.02;
  const estimatedEfficiency = efficiency > 0 ? efficiency / (speedConsumptionFactor * uphillFactor) : null;
  const estimatedConsumption = estimatedEfficiency != null && speedKmh > 0 && speedIsAvailable ? 100 / estimatedEfficiency : null;
  const estimatedRange = fuel != null && estimatedEfficiency != null ? Math.max(0, fuel) * estimatedEfficiency : null;

  useEffect(() => {
    if (!measuredTripActive || liveSensors) return undefined;
    const timer = setTimeout(() => setLiveSensors(true), 0);
    return () => clearTimeout(timer);
  }, [measuredTripActive, liveSensors]);

  useEffect(() => {
    if (!liveSensors) return undefined;
    let cancelled = false;
    let locationSubscription: Location.LocationSubscription | null = null;
    let accelerometerSubscription: ReturnType<typeof Accelerometer.addListener> | null = null;
    let gyroscopeSubscription: ReturnType<typeof Gyroscope.addListener> | null = null;

    const startSensors = async () => {
      try {
        const [accelerometerAvailable, gyroscopeAvailable] = await Promise.all([
          Accelerometer.isAvailableAsync(),
          Gyroscope.isAvailableAsync(),
        ]);
        if (cancelled) return;
        if (accelerometerAvailable) {
          Accelerometer.setUpdateInterval(120);
          accelerometerSubscription = Accelerometer.addListener(({ x, y, z }) => {
            const pitch = Math.atan2(y, Math.sqrt(x * x + z * z)) * 180 / Math.PI;
            currentPitch.current = pitch;
            const baseline = pitchBaseline ?? 0;
            const grade = Math.tan((pitch - baseline) * Math.PI / 180) * 100;
            setSensorSlope((previous) => previous * 0.82 + Math.max(-15, Math.min(15, grade)) * 0.18);
            const deviation = Math.abs(Math.sqrt(x * x + y * y + z * z) - 1);
            const now = Date.now();
            if (deviation > 0.32 && now - lastBumpAt.current > 500) {
              lastBumpAt.current = now;
              setBumpPulse((previous) => previous + 1);
            }
          });
        }
        if (gyroscopeAvailable) {
          Gyroscope.setUpdateInterval(120);
          gyroscopeSubscription = Gyroscope.addListener(({ x, y, z }) => {
            setGyroRate(Math.sqrt(x * x + y * y + z * z) * 180 / Math.PI);
            const pitchMotion = Math.max(-6, Math.min(6, x * 180 / Math.PI * 0.14));
            setGyroTilt((previous) => previous * 0.72 + pitchMotion * 0.28);
          });
        }
        setSensorStatus(accelerometerAvailable || gyroscopeAvailable ? 'Motion sensors active · requesting GPS…' : 'Motion sensors unavailable');

        const permission = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (permission.status !== 'granted') {
          setSensorStatus('Motion sensors active · location permission denied');
          return;
        }
        locationSubscription = await Location.watchPositionAsync({
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 1000,
          distanceInterval: 2,
        }, (location) => {
          const metersPerSecond = location.coords.speed;
          const measuredSpeed = metersPerSecond != null && metersPerSecond >= 0 ? metersPerSecond * 3.6 : null;
          setGpsSpeed(measuredSpeed);
          setSensorStatus(measuredSpeed == null ? 'Waiting for a valid iPhone GPS speed reading' : 'Live · iPhone GPS speed and motion sensors');
        }, () => setSensorStatus('GPS unavailable · showing motion sensors only'));
        if (cancelled) locationSubscription.remove();
      } catch {
        if (!cancelled) setSensorStatus('Could not start sensors. Use debug values or check permissions.');
      }
    };

    void startSensors();
    return () => {
      cancelled = true;
      locationSubscription?.remove();
      accelerometerSubscription?.remove();
      gyroscopeSubscription?.remove();
    };
  }, [liveSensors, pitchBaseline]);

  useEffect(() => {
    roadMotion.setValue(0);
    if (speedKmh === 0) return undefined;
    const animation = Animated.loop(Animated.timing(roadMotion, {
      toValue: 1,
      duration: Math.max(350, 2800 - speedKmh * 10),
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    }));
    animation.start();
    return () => animation.stop();
  }, [roadMotion, speedKmh]);

  useEffect(() => {
    bounce.setValue(0);
    if (liveSensors) {
      if (bumpPulse === 0) return undefined;
      const animation = Animated.sequence([
        Animated.timing(bounce, { toValue: 1, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false }),
        Animated.spring(bounce, { toValue: 0, speed: 16, bounciness: 12, useNativeDriver: true, isInteraction: false }),
      ]);
      animation.start();
      return () => animation.stop();
    }
    if (speedKmh === 0 || roadCondition === 'smooth') return undefined;
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(bounce, {
        toValue: 1,
        duration: roadCondition === 'rough' ? 180 : 260,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
        isInteraction: false,
      }),
      Animated.timing(bounce, {
        toValue: 0,
        duration: roadCondition === 'rough' ? 300 : 520,
        easing: Easing.bounce,
        useNativeDriver: true,
        isInteraction: false,
      }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [bounce, bumpPulse, liveSensors, roadCondition, speedKmh]);

  const carLift = bounce.interpolate({ inputRange: [0, 1], outputRange: [0, -condition.bump] });
  const carTilt = bounce.interpolate({
    inputRange: [0, 1],
    outputRange: [`${slopePercent * 0.35 + (liveSensors ? gyroTilt : 0)}deg`, `${slopePercent * 0.35 + (liveSensors ? gyroTilt : 0) + 3}deg`],
  });
  const roadShift = roadMotion.interpolate({ inputRange: [0, 1], outputRange: [0, -56] });

  return (
    <>
    <Section title="Car Telemetry">
      <View style={[styles.telemetryCluster, narrow && styles.telemetryClusterNarrow]}>
        {narrow ? <View style={styles.debugGaugeRow}>
          <TelemetryGauge label="SPEED" value={speedIsAvailable ? String(Math.round(speedKmh)) : '—'} unit="km/h" angle={speedAngle} compact />
          <TelemetryGauge label="SLOPE" value={`${slopePercent > 0 ? '+' : ''}${slopePercent.toFixed(1)}`} unit="%" angle={slopeAngle} compact />
        </View> : <TelemetryGauge label="SPEED" value={speedIsAvailable ? String(Math.round(speedKmh)) : '—'} unit="km/h" angle={speedAngle} compact={compact} />}
        <View style={[styles.debugScene, styles.debugSceneInCluster, narrow && styles.debugSceneNarrow]}>
          <View style={styles.debugSkyline} />
          <Animated.View style={[styles.debugRoad, { transform: [{ rotate: `${slopePercent * 0.25}deg` }] }]}>
            <Animated.View style={[styles.debugRoadMarks, { transform: [{ translateX: roadShift }] }]}>
              {Array.from({ length: 14 }, (_, index) => <View key={index} style={styles.debugRoadDash} />)}
            </Animated.View>
          </Animated.View>
          <View style={styles.debugCarShadow} />
          <Animated.View style={[styles.debugCar, { transform: [{ translateY: carLift }, { rotate: carTilt }] }]}>
            <Image source={carImage} resizeMode="contain" style={styles.debugCarImage} />
          </Animated.View>
          <Text style={styles.mfdCenterCaption}>{!speedIsAvailable ? 'WAITING FOR GPS' : speedKmh > 0 ? 'DRIVING' : 'STATIONARY'}</Text>
        </View>
        {!narrow && <TelemetryGauge label="SLOPE" value={`${slopePercent > 0 ? '+' : ''}${slopePercent.toFixed(1)}`} unit="%" angle={slopeAngle} compact={compact} />}
      </View>
      <View style={styles.telemetryMetricsRow}>
        <Metric label="EST. CONSUMPTION" value={estimatedConsumption == null ? '— L/100 km' : `${estimatedConsumption.toFixed(1)} L/100 km`} />
        <Metric label="RANGE AT THIS PACE" value={estimatedRange == null ? '— km' : `${Math.round(estimatedRange)} km`} />
      </View>
      <Text style={styles.detail}>Consumption is modeled from saved km/L, iPhone speed and estimated incline; it is not read from the car’s computer.</Text>
      <Text style={styles.detail}>{liveSensors ? `${sensorStatus} · ${gyroRate.toFixed(0)}°/s phone rotation` : 'Simulation readings · use Debug data for live iPhone sensors.'}</Text>
      <View style={styles.optionRow}>
        <SmallButton icon={pageIconImages.trip} label={measuredTripActive ? 'Finish measured trip' : 'Start measured trip'} active={measuredTripActive} disabled={!measuredTripActive && (fuel == null || efficiency <= 0)} onPress={measuredTripActive ? onFinishMeasuredTrip : () => { setLiveSensors(true); onStartMeasuredTrip(); }} />
        {!measuredTripActive && (fuel == null || efficiency <= 0) && <Text style={styles.detail}>Save a fuel level and car efficiency before starting a measured trip.</Text>}
        {measuredTripActive && <Text style={styles.detail}>{measuredDistance.toFixed(1)} km · about {measuredFuel.toFixed(2)} L used</Text>}
      </View>
      <Text style={styles.detail}>Measured trips use foreground GPS distance, speed and estimated incline. Keep HUB open during the drive; the fuel result is an estimate, not an onboard fuel reading.</Text>
      <FuelBattery fuel={fuel ?? 0} capacity={capacity} tripUse={tripUse} noRefuel={fuel == null} onGoRefuel={onGoRefuel} />
    </Section>
    <Section title="Debug data">
      <View style={styles.optionRow}>
        <SmallButton label={measuredTripActive ? '✓ Sensors locked during trip' : liveSensors ? '✓ Live sensors' : 'Use live sensors'} active={liveSensors} disabled={measuredTripActive} onPress={() => {
          if (liveSensors) {
            setLiveSensors(false);
            setGpsSpeed(null);
            setSensorSlope(0);
            setGyroRate(0);
            setGyroTilt(0);
            setSensorStatus('Manual debug values');
          } else {
            setSensorStatus('Starting sensors…');
            setLiveSensors(true);
          }
        }} />
        {liveSensors && <SmallButton label="Calibrate flat" onPress={() => {
          setPitchBaseline(currentPitch.current);
          setSensorSlope(0);
          setSensorStatus('Level calibrated · drive straight to read slope');
        }} />}
      </View>
      {liveSensors ? (
        <Text style={styles.detail}>Speed comes from foreground GPS. Incline and bumps are estimated from the phone IMU; calibrate while parked on level ground.</Text>
      ) : (
        <>
      <TextLabel>Manual sensor inputs</TextLabel>
      <View style={styles.splitRow}>
        <Field style={styles.halfField} label="Speed (km/h)" value={speed} onChange={setSpeed} keyboardType="decimal-pad" placeholder="0" />
        <Field style={styles.halfField} label="Slope (%)" value={slope} onChange={setSlope} keyboardType="decimal-pad" placeholder="0" />
      </View>
      <TextLabel>Road quality</TextLabel>
      <OptionRow value={roadCondition} options={roadConditions.map(({ id, label }) => ({ id, label }))} onChange={setRoadCondition} />
      <Text style={styles.detail}>Demo values only · sensor readings can replace these later.</Text>
        </>
      )}
    </Section>
    </>
  );
}

export default function HomeScreen() {
  const { width: windowWidth } = useWindowDimensions();
  const [sheetWidth, setSheetWidth] = useState(windowWidth);
  // The desktop host already applies device safe areas around this app window.
  const insets = { top: 0, bottom: 0, left: 0, right: 0 };
  const compactTaskbar = windowWidth < 560;
  const [data, setData] = useState<AppData>(initialData);
  const [featureSettings, setFeatureSettings] = useState<FeatureSettings>(defaultFeatureSettings);
  const [featureSettingsReady, setFeatureSettingsReady] = useState(false);
  const [page, setPage] = useState<PageId>('car');
  const [openedPages, setOpenedPages] = useState<PageId[]>(['car']);
  const [windowOrder, setWindowOrder] = useState<PageId[]>(['car']);
  const [minimizedPages, setMinimizedPages] = useState<PageId[]>([]);
  const [lastAppPage, setLastAppPage] = useState<PageId>('car');
  const [windowFrames, setWindowFrames] = useState<Partial<Record<PageId, WindowFrame>>>({});
  const [desktopBounds, setDesktopBounds] = useState({ width: 0, height: 0 });
  const windowFramesRef = useRef(windowFrames);
  const desktopBoundsRef = useRef(desktopBounds);
  const dragOrigins = useRef<Partial<Record<PageId, WindowFrame>>>({});
  const resizeOrigins = useRef<Partial<Record<PageId, WindowFrame>>>({});
  const windowOpen = openedPages.some((id) => !minimizedPages.includes(id));
  const windowMinimized = minimizedPages.includes(page);
  useEffect(() => {
    windowFramesRef.current = windowFrames;
    desktopBoundsRef.current = desktopBounds;
  }, [windowFrames, desktopBounds]);
  // Each desktop window owns a stable responder, so overlapping windows cannot
  // redirect a resize gesture to whichever page most recently received a touch.
  // eslint-disable-next-line react-hooks/refs
  const windowGestureResponders = useMemo(() => Object.fromEntries(pageList.map(({ id }) => {
    const dragResponder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        const frame = windowFramesRef.current[id];
        if (frame) dragOrigins.current[id] = { ...frame };
      },
      onPanResponderMove: (_, gesture) => {
        const origin = dragOrigins.current[id];
        const bounds = desktopBoundsRef.current;
        if (!origin || origin.maximized) return;
        const maxX = Math.max(3, bounds.width - origin.width - 3);
        const maxY = Math.max(3, bounds.height - origin.height - 47);
        const next = { ...origin, x: Math.max(3, Math.min(maxX, origin.x + gesture.dx)), y: Math.max(3, Math.min(maxY, origin.y + gesture.dy)) };
        setWindowFrames((frames) => ({ ...frames, [id]: next }));
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, gesture) => {
        const origin = dragOrigins.current[id];
        const bounds = desktopBoundsRef.current;
        if (origin && !origin.maximized) {
          const maxX = Math.max(3, bounds.width - origin.width - 3);
          const maxY = Math.max(3, bounds.height - origin.height - 47);
          const finalFrame = { ...origin, x: Math.max(3, Math.min(maxX, origin.x + gesture.dx)), y: Math.max(3, Math.min(maxY, origin.y + gesture.dy)) };
          setWindowFrames((frames) => ({ ...frames, [id]: finalFrame }));
        }
        delete dragOrigins.current[id];
      },
      onPanResponderTerminate: () => { delete dragOrigins.current[id]; },
    });
    const resizeResponder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        let frame = windowFramesRef.current[id];
        if (!frame) return;
        if (frame.maximized) {
          frame = initialWindowFrame(desktopBoundsRef.current.width, desktopBoundsRef.current.height);
          windowFramesRef.current = { ...windowFramesRef.current, [id]: frame };
          setWindowFrames((frames) => ({ ...frames, [id]: frame }));
        }
        resizeOrigins.current[id] = { ...frame };
      },
      onPanResponderMove: (_, gesture) => {
        const origin = resizeOrigins.current[id];
        const bounds = desktopBoundsRef.current;
        if (!origin) return;
        const maxWidth = Math.max(180, bounds.width - origin.x - 3);
        const maxHeight = Math.max(150, bounds.height - origin.y - 47);
        const minWidth = Math.min(180, maxWidth);
        const minHeight = Math.min(150, maxHeight);
        const next = { ...origin, width: Math.max(minWidth, Math.min(maxWidth, origin.width + gesture.dx)), height: Math.max(minHeight, Math.min(maxHeight, origin.height + gesture.dy)) };
        setWindowFrames((frames) => ({ ...frames, [id]: next }));
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, gesture) => {
        const origin = resizeOrigins.current[id];
        const bounds = desktopBoundsRef.current;
        if (origin) {
          const maxWidth = Math.max(180, bounds.width - origin.x - 3);
          const maxHeight = Math.max(150, bounds.height - origin.y - 47);
          const minWidth = Math.min(180, maxWidth);
          const minHeight = Math.min(150, maxHeight);
          const finalFrame = { ...origin, width: Math.max(minWidth, Math.min(maxWidth, origin.width + gesture.dx)), height: Math.max(minHeight, Math.min(maxHeight, origin.height + gesture.dy)) };
          setWindowFrames((frames) => ({ ...frames, [id]: finalFrame }));
        }
        delete resizeOrigins.current[id];
      },
      onPanResponderTerminate: () => { delete resizeOrigins.current[id]; },
    });
    return [id, { drag: dragResponder, resize: resizeResponder }];
  })) as Record<PageId, { drag: WindowGestureResponder; resize: WindowGestureResponder }>, []);
  const [windowMenu, setWindowMenu] = useState<'file' | null>(null);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const [measuredTripActive, setMeasuredTripActive] = useState(false);
  const [measuredDistance, setMeasuredDistance] = useState(0);
  const [measuredFuel, setMeasuredFuel] = useState(0);
  const measuredTripSession = useRef({ startedAt: 0, distanceKm: 0, fuelUsedLiters: 0, lastLocation: null as Location.LocationObject | null });
  const measuredSlope = useRef(0);
  const measuredPitchBaseline = useRef<number | null>(null);
  const [refuelForm, setRefuelForm] = useState({ date: today(), liters: '', price: '', odo: '' });
  const [showRefuelDatePicker, setShowRefuelDatePicker] = useState(false);
  const [receiptPhoto, setReceiptPhoto] = useState<string | null>(null);
  const [receiptOcrText, setReceiptOcrText] = useState('');
  const [receiptScanMessage, setReceiptScanMessage] = useState('');
  const [odometerPhoto, setOdometerPhoto] = useState<string | null>(null);
  const [odometerOcrText, setOdometerOcrText] = useState('');
  const [odometerScanMessage, setOdometerScanMessage] = useState('');
  const [maintenanceDraft, setMaintenanceDraft] = useState({ description: '', cost: '', odo: '' });
  const [removeFuelLiters, setRemoveFuelLiters] = useState('');
  const [vehicleToDelete, setVehicleToDelete] = useState<VehicleProfile | null>(null);
  const [distance, setDistance] = useState('');
  const [busDraft, setBusDraft] = useState({ name: '', fare: '', km: '' });
  const [navPrice, setNavPrice] = useState('');
  const [audioTracks, setAudioTracks] = useState<{ name: string; uri: string }[]>([]);
  const [virtualPickerMode, setVirtualPickerMode] = useState<'car' | 'receipt' | 'odometer' | 'audio' | 'audio-append' | null>(null);
  const [audioMessage, setAudioMessage] = useState('');
  const [audioVolume, setAudioVolume] = useState(0.7);
  const [isMuted, setIsMuted] = useState(false);
  const [clickSoundEnabled, setClickSoundEnabled] = useState(true);
  const [progressWidth, setProgressWidth] = useState(0);
  const [volumeWidth, setVolumeWidth] = useState(0);
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [selectedHelpQuestion, setSelectedHelpQuestion] = useState<number | null>(null);
  const [suggestionOpen, setSuggestionOpen] = useState(false);
  const audioPlaylist = useAudioPlaylist({ updateInterval: 500, loop: 'none' });
  const clickPlayer = useAudioPlayer(require('../../assets/audio/hub-retro-click.wav'));
  const audioStatus = useAudioPlaylistStatus(audioPlaylist);

  useEffect(() => {
    if (!featureSettings.helperEnabled || helpOpen || !windowOpen || windowMinimized || page === 'helper') return undefined;
    let suggestionTimer: ReturnType<typeof setTimeout>;
    let dismissTimer: ReturnType<typeof setTimeout>;
    const showSuggestion = () => {
      setSuggestionOpen(true);
      dismissTimer = setTimeout(() => setSuggestionOpen(false), 6500);
      suggestionTimer = setTimeout(showSuggestion, 45000);
    };
    suggestionTimer = setTimeout(showSuggestion, 22000);
    return () => {
      clearTimeout(suggestionTimer);
      clearTimeout(dismissTimer);
    };
  }, [featureSettings.helperEnabled, helpOpen, page, windowOpen, windowMinimized]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORE_KEY).then((stored) => {
      if (!active) return;
      if (stored) {
        try {
          const saved = JSON.parse(stored) as Partial<AppData>;
          setData(hydrateAppData(saved));
        } catch {
          setMessage('Saved data could not be read. A fresh profile is ready.');
        }
      }
      setReady(true);
    }).catch(() => {
      if (active) { setMessage('Local storage is unavailable.'); setReady(true); }
    });
    return () => { active = false; };
  }, []);

  const ensureWindowFrame = useCallback((targetPage: PageId, width = desktopBoundsRef.current.width, height = desktopBoundsRef.current.height) => {
    if (windowFramesRef.current[targetPage] || width <= 0 || height <= 0) return;
    const frame = initialWindowFrame(width, height);
    const offset = openedPages.length % 5 * 18;
    frame.x = Math.min(Math.max(3, width - frame.width - 3), frame.x + offset);
    frame.y = Math.min(Math.max(3, height - frame.height - 47), frame.y + offset);
    windowFramesRef.current = { ...windowFramesRef.current, [targetPage]: frame };
    setWindowFrames((frames) => frames[targetPage] ? frames : { ...frames, [targetPage]: frame });
  }, [openedPages]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(FEATURE_SETTINGS_KEY).then((stored) => {
      if (!active) return;
      if (stored) {
        try { setFeatureSettings({ ...defaultFeatureSettings, ...(JSON.parse(stored) as Partial<FeatureSettings>) }); }
        catch { setMessage('Feature preferences could not be read. Defaults are ready.'); }
      }
      setFeatureSettingsReady(true);
    }).catch(() => { if (active) setFeatureSettingsReady(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (featureSettingsReady) AsyncStorage.setItem(FEATURE_SETTINGS_KEY, JSON.stringify(featureSettings)).catch(() => setMessage('Feature preferences could not be saved.'));
  }, [featureSettings, featureSettingsReady]);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(STORE_KEY, JSON.stringify(data)).catch(() => setMessage('Could not save data on this device.'));
  }, [data, ready]);

  useEffect(() => {
    if (!measuredTripActive) return undefined;
    let cancelled = false;
    let locationSubscription: Location.LocationSubscription | null = null;
    let accelerationSubscription: ReturnType<typeof Accelerometer.addListener> | null = null;
    const startTripSensors = async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (permission.status !== 'granted') {
          setMessage('Location access is required. Allow it in HUB settings and restart this trip.');
          setMeasuredTripActive(false);
          return;
        }
        if (await Accelerometer.isAvailableAsync()) {
          Accelerometer.setUpdateInterval(120);
          accelerationSubscription = Accelerometer.addListener(({ x, y, z }) => {
            const pitch = Math.atan2(y, Math.sqrt(x * x + z * z)) * 180 / Math.PI;
            measuredPitchBaseline.current ??= pitch;
            const grade = Math.tan((pitch - measuredPitchBaseline.current) * Math.PI / 180) * 100;
            measuredSlope.current = measuredSlope.current * 0.82 + Math.max(-15, Math.min(15, grade)) * 0.18;
          });
        }
        locationSubscription = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 1000, distanceInterval: 2 }, (location) => {
          const session = measuredTripSession.current;
          const previous = session.lastLocation;
          session.lastLocation = location;
          if (!previous) return;
          const deltaKm = haversineKm(previous.coords.latitude, previous.coords.longitude, location.coords.latitude, location.coords.longitude);
          const elapsedSec = Math.max(0, Math.min(5, (location.timestamp - previous.timestamp) / 1000));
          if (deltaKm < 0.0015 || deltaKm > 0.5 || elapsedSec <= 0 || (location.coords.accuracy != null && location.coords.accuracy > 25)) return;
          const speed = location.coords.speed != null && location.coords.speed >= 0 ? location.coords.speed * 3.6 : deltaKm * 3600 / elapsedSec;
          const speedFactor = speed < 30 ? 1.18 : speed < 60 ? 1.08 : speed <= 90 ? 1 : speed <= 110 ? 1.05 : speed <= 130 ? 1.15 : 1.35;
          const inclineFactor = 1 + Math.max(0, Math.min(measuredSlope.current, 15)) * 0.02;
          const fuelDelta = data.car.kmpl > 0 ? deltaKm * speedFactor * inclineFactor / data.car.kmpl : 0;
          session.distanceKm += deltaKm;
          session.fuelUsedLiters += fuelDelta;
          setMeasuredDistance(session.distanceKm);
          setMeasuredFuel(session.fuelUsedLiters);
        });
        if (cancelled) locationSubscription.remove();
      } catch {
        if (!cancelled) {
          setMessage('Could not start GPS/motion sensors. Check HUB permissions and try again.');
          setMeasuredTripActive(false);
        }
      }
    };
    void startTripSensors();
    return () => {
      cancelled = true;
      locationSubscription?.remove();
      accelerationSubscription?.remove();
    };
  }, [measuredTripActive, data.car.kmpl]);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'mixWithOthers' })
      .catch(() => setAudioMessage('Audio playback settings could not be enabled.'));
  }, []);

  useEffect(() => {
    // Keep the UI click subtle and separate from the music volume control.
    // eslint-disable-next-line react-hooks/immutability
    clickPlayer.volume = 0.28;
  }, [clickPlayer]);

  const playClick = () => {
    if (!clickSoundEnabled) return;
    void clickPlayer.seekTo(0);
    clickPlayer.play();
  };

  useEffect(() => {
    // expo-audio exposes volume as an imperative player property.
    // eslint-disable-next-line react-hooks/immutability
    audioPlaylist.volume = audioVolume;
    audioPlaylist.muted = isMuted;
  }, [audioPlaylist, audioVolume, isMuted]);

  const focusWindow = (targetPage: PageId) => {
    if (targetPage !== page) {
      setPage(targetPage);
      setWindowMenu(null);
      setHelpOpen(false);
      setSuggestionOpen(false);
    }
    setWindowOrder((order) => order[order.length - 1] === targetPage ? order : [...order.filter((id) => id !== targetPage), targetPage]);
  };
  const minimizeWindow = (targetPage: PageId) => {
    setMinimizedPages((minimized) => minimized.includes(targetPage) ? minimized : [...minimized, targetPage]);
    if (targetPage === page) {
      const next = [...windowOrder].reverse().find((id) => id !== targetPage && !minimizedPages.includes(id));
      if (next) focusWindow(next);
    }
    setWindowMenu(null);
    setHelpOpen(false);
    setSuggestionOpen(false);
  };
  const toggleMaximizeWindow = (targetPage: PageId) => {
    setWindowFrames((frames) => {
      const current = frames[targetPage] ?? initialWindowFrame(desktopBounds.width, desktopBounds.height);
      const next = current.maximized ? { ...current, maximized: false } : { ...current, maximized: true };
      return { ...frames, [targetPage]: next };
    });
  };
  const cycleWindowSize = (targetPage: PageId) => {
    setWindowFrames((frames) => {
      const current = frames[targetPage] ?? initialWindowFrame(desktopBounds.width, desktopBounds.height);
      if (current.maximized) return { ...frames, [targetPage]: initialWindowFrame(desktopBounds.width, desktopBounds.height) };
      const availableHeight = Math.max(150, desktopBounds.height - 53);
      const presets = [0.46, 0.62, 0.78];
      const ratio = current.width / Math.max(1, desktopBounds.width);
      const closest = presets.reduce((best, value, index) => Math.abs(value - ratio) < Math.abs(presets[best] - ratio) ? index : best, 0);
      const nextRatio = presets[(closest + 1) % presets.length];
      const width = Math.min(desktopBounds.width - 6, desktopBounds.width * nextRatio, 1100);
      const height = Math.min(availableHeight - 6, Math.max(150, availableHeight * nextRatio));
      const x = Math.min(current.x, Math.max(3, desktopBounds.width - width - 3));
      const y = Math.min(current.y, Math.max(3, availableHeight - height + 3));
      return { ...frames, [targetPage]: { ...current, x, y, width, height } };
    });
  };
  // Start launches apps; feature switches live in each app's File menu.
  const visiblePageList = pageList;
  const openPage = (nextPage: PageId) => {
    if (nextPage === 'helper') {
      setLastAppPage(page === 'helper' ? lastAppPage : page);
      setHelpOpen(true);
      setSelectedHelpQuestion(null);
      setStartMenuOpen(false);
      setWindowMenu(null);
      setSuggestionOpen(false);
      return;
    }
    ensureWindowFrame(nextPage);
    setPage(nextPage);
    setLastAppPage(nextPage);
    setOpenedPages((opened) => opened.includes(nextPage) ? opened : [...opened, nextPage]);
    setWindowOrder((order) => [...order.filter((id) => id !== nextPage), nextPage]);
    setMinimizedPages((minimized) => minimized.filter((id) => id !== nextPage));
    setWindowMenu(null);
    setStartMenuOpen(false);
    setSelectedHelpQuestion(null);
    setHelpOpen(false);
    setSuggestionOpen(false);
    setMessage('');
  };
  const closeWindow = (targetPage: PageId = page) => {
    if (targetPage === 'helper') { setHelpOpen(false); return; }
    const remaining = openedPages.filter((opened) => opened !== targetPage);
    setOpenedPages(remaining);
    setWindowOrder((order) => order.filter((id) => id !== targetPage));
    setMinimizedPages((minimized) => minimized.filter((id) => id !== targetPage));
    if (targetPage === page) {
      const nextPage = [...windowOrder].reverse().find((id) => id !== targetPage && !minimizedPages.includes(id)) ?? remaining[remaining.length - 1];
      if (nextPage) {
        setPage(nextPage);
        setLastAppPage(nextPage);
      }
    }
    setWindowMenu(null);
    setHelpOpen(false);
    setSuggestionOpen(false);
  };
  const toggleHelper = () => {
    const enabled = !featureSettings.helperEnabled;
    setFeatureSettings((previous) => ({ ...previous, helperEnabled: !previous.helperEnabled }));
    if (!enabled) { setHelpOpen(false); setSuggestionOpen(false); }
  };
  const toggleFeature = (key: FeatureKey) => {
    setFeatureSettings((previous) => ({ ...previous, [key]: !previous[key] }));
  };
  const fuelLiters = data.fuel == null ? null : Math.max(0, data.car.tank > 0 ? Math.min(data.fuel, data.car.tank) : data.fuel);
  const fuelPercent = fuelLiters != null && data.car.tank > 0 ? Math.round((fuelLiters / data.car.tank) * 100) : null;
  const needsRefuel = fuelLiters == null || fuelLiters <= 0;
  const isInReserve = fuelLiters != null && data.car.tank > 0 && fuelLiters <= data.car.tank * 0.1;
  const activeVehicleName = data.car.name.trim() || 'this vehicle';


  const advicePage: PageId = page === 'helper' ? lastAppPage : page;
  const advicePageInfo = pageList.find((item) => item.id === advicePage) ?? pageList[0];
  const helperAdvice = advicePage === 'trip'
    ? needsRefuel
      ? `Hey! ${activeVehicleName} has no fuel level saved. Open Refuel and record a fill-up before planning a trip.`
      : isInReserve
        ? `Hey! ${activeVehicleName} is at or below the 10% reserve. Refuel before driving and use Remove fuel if you need to account for missed trips.`
      : data.car.kmpl <= 0 || data.car.tank <= 0
        ? `Add ${activeVehicleName}'s fuel efficiency and tank capacity in Car to get trip estimates.`
        : `Trip estimates use ${activeVehicleName}'s efficiency, tank size and current fuel.`
    : advicePage === 'car'
      ? !data.car.name || data.car.kmpl <= 0 || data.car.tank <= 0
        ? `Add a name, fuel efficiency and tank capacity for ${activeVehicleName}. These details belong to the selected vehicle.`
        : isInReserve
          ? `Hey! ${activeVehicleName} is at or below reserve. Refuel soon; fuel levels update from the liters you add.`
        : `${activeVehicleName} is active. Its fuel, refuels and trip history are saved separately from your other vehicles.`
      : advicePage === 'fill' && data.car.tank <= 0
        ? `Set ${activeVehicleName}'s tank capacity in Car before recording a refuel.`
        : advicePage === 'fill' && needsRefuel
          ? `Record the liters you add to ${activeVehicleName}. HUB will calculate the new level; if trips were missed, use Remove fuel or mark the tank empty.`
          : advicePage === 'fill' && isInReserve
            ? `Hey! ${activeVehicleName} is in reserve. Add fuel soon, or subtract any unrecorded trip use here to keep the estimate honest.`
            : advicePage === 'fill'
              ? `Add the liters purchased and HUB adds them to ${activeVehicleName}'s current level. Use Remove fuel to account for missed trips.`
        : helpTips[advicePage];
  const helperAdviceForPage = advicePage === 'trip'
    ? `${helperAdvice} Live telemetry uses the iPhone GPS and motion sensors, so readings are approximate and can temporarily be unavailable.`
    : helperAdvice;
  const suggestionAdvice = advicePage === 'trip' && needsRefuel
    ? `Tip: Record a refuel for ${activeVehicleName} before starting a trip.`
    : advicePage === 'car' && (!data.car.name || data.car.kmpl <= 0 || data.car.tank <= 0)
      ? `Tip: Finish ${activeVehicleName}'s details, then add another vehicle from the Garage.`
      : advicePage === 'car' && isInReserve
        ? `Tip: ${activeVehicleName} is at reserve. Open Refuel and add fuel before driving.`
      : advicePage === 'fill' && needsRefuel
        ? `Tip: Enter liters purchased; HUB calculates the level. Use Remove fuel if you forgot to log a trip.`
        : advicePage === 'fill' && isInReserve
          ? `Tip: ${activeVehicleName} is at reserve. Refuel soon, or record missed fuel use below.`
        : pageSuggestions[advicePage];
  const renderHelperApp = () => (
    <View style={styles.helperAppContent}>
      <WindowCard style={styles.helperAppCard}>
        <View style={styles.helpBubbleHeader}>
          <Image source={helpMascot} resizeMode="cover" style={styles.helperAppMascot} />
          <View style={styles.helpBubbleHeading}>
            <Text style={styles.itemTitle}>HUB Helper</Text>
            <Text style={styles.helpBubblePage}>Advice for {advicePageInfo.label}</Text>
          </View>
        </View>
        {featureSettings.helperEnabled ? <>
          <Text style={styles.helpBubbleText}>{selectedHelpQuestion == null ? helperAdviceForPage : helpQuestions[advicePage][selectedHelpQuestion]?.answer ?? helperAdviceForPage}</Text>
          <Text style={styles.helpQuestionHeading}>Advice for {advicePageInfo.label}</Text>
          <View style={styles.helpQuestionList}>
            {helpQuestions[advicePage].map((item, index) => <ClickPressable key={item.question} onPress={() => setSelectedHelpQuestion(index)} style={[styles.helpQuestionButton, selectedHelpQuestion === index && styles.helpQuestionButtonActive]}>
              <Text style={styles.helpQuestionText}>{item.question}</Text>
            </ClickPressable>)}
          </View>
        </> : <Text style={styles.helpBubbleText}>HUB Helper is turned off. Enable it to receive advice for the app you are using.</Text>}
        <View style={styles.optionRow}>
          <SmallButton label={featureSettings.helperEnabled ? 'Disable HUB Helper' : 'Enable HUB Helper'} active={!featureSettings.helperEnabled} onPress={toggleHelper} />
          <SmallButton label="Close HUB Helper" onPress={closeWindow} />
        </View>
      </WindowCard>
    </View>
  );
  const lastPrice = data.fills[0]?.price ?? 0;
  const selectedMode = driveModes.find((item) => item.id === data.mode) ?? driveModes[1];
  const distanceKm = numberValue(distance);
  const effectiveEfficiency = data.car.kmpl * selectedMode.factor;
  const tripFuelNeeded = effectiveEfficiency > 0 ? distanceKm / effectiveEfficiency : 0;
  const tripCost = tripFuelNeeded * lastPrice;
  const tripCanStart = distanceKm > 0 && fuelLiters != null && tripFuelNeeded <= fuelLiters && effectiveEfficiency > 0;
  const busResults = useMemo(() => data.buses.map((bus) => {
    const tickets = bus.km > 0 && distanceKm > 0 ? Math.ceil(distanceKm / bus.km) : 0;
    return { bus, tickets, total: tickets * bus.fare * Math.max(1, data.pax) };
  }), [data.buses, data.pax, distanceKm]);

  const updateCar = <K extends keyof Car>(field: K, value: Car[K]) => {
    setData((previous) => updateActiveVehicleData(previous, { car: { ...previous.car, [field]: value } }));
    setMessage('');
  };
  const saveMaintenance = () => {
    const cost = numberValue(maintenanceDraft.cost);
    if (!maintenanceDraft.description.trim()) return setMessage('Enter what was serviced or replaced.');
    if (!(cost > 0)) return setMessage('Enter the maintenance cost.');
    const entry: MaintenanceEntry = {
      id: Date.now(), date: today(), description: maintenanceDraft.description.trim(), cost,
      odo: numberValue(maintenanceDraft.odo),
    };
    setData((previous) => updateActiveVehicleData(previous, { maintenance: [entry, ...(previous.maintenance ?? [])] }));
    setMaintenanceDraft({ description: '', cost: '', odo: '' });
    setMessage('Maintenance entry saved for this car.');
  };
  const updateChecklist = (changes: Partial<Pick<Car, 'tirePressureChecked' | 'oilLevel' | 'coolantLevel'>>) => {
    setData((previous) => updateActiveVehicleData(previous, {
      car: { ...previous.car, ...changes, checklistDate: today() },
    }));
  };
  const activateVehicle = (vehicleId: string) => {
    if (measuredTripActive) {
      setMessage('Finish the measured trip before switching cars.');
      return;
    }
    setRefuelForm({ date: today(), liters: '', price: '', odo: '' });
    setRemoveFuelLiters('');
    setDistance('');
    setMaintenanceDraft({ description: '', cost: '', odo: '' });
    setData((previous) => {
      const vehicle = previous.vehicles.find((item) => item.id === vehicleId);
      if (!vehicle) return previous;
      return { ...previous, activeVehicleId: vehicle.id, car: vehicle.car, fuel: vehicle.fuel, fills: vehicle.fills, trips: vehicle.trips, maintenance: vehicle.maintenance ?? [] };
    });
    setMessage('');
  };
  const addVehicle = () => {
    if (measuredTripActive) {
      setMessage('Finish the measured trip before changing the active car.');
      return;
    }
    setData((previous) => {
      const id = `vehicle-${Date.now()}`;
      const vehicle: VehicleProfile = {
        id,
        car: { ...blankCar(), name: `Car ${previous.vehicles.length + 1}` },
        fuel: null,
        fills: [],
        trips: [],
        adjustments: [],
        maintenance: [],
      };
      return {
        ...previous,
        vehicles: [...previous.vehicles, vehicle],
        activeVehicleId: id,
        car: vehicle.car,
        fuel: vehicle.fuel,
        fills: vehicle.fills,
        trips: vehicle.trips,
        maintenance: vehicle.maintenance,
      };
    });
    setRefuelForm({ date: today(), liters: '', price: '', odo: '' });
    setRemoveFuelLiters('');
    setDistance('');
    setMaintenanceDraft({ description: '', cost: '', odo: '' });
    setMessage('New vehicle added. Enter its details and save a refuel to set its fuel level.');
  };
  const deleteVehicle = () => {
    if (measuredTripActive) {
      setMessage('Finish the measured trip before removing a car.');
      return;
    }
    if (!vehicleToDelete) return;
    setData((previous) => {
      const remaining = previous.vehicles.filter((vehicle) => vehicle.id !== vehicleToDelete.id);
      const nextVehicles: VehicleProfile[] = remaining.length > 0 ? remaining : [{
        id: `vehicle-${Date.now()}`,
        car: blankCar(),
        fuel: null,
        fills: [],
        trips: [],
        adjustments: [],
        maintenance: [],
      }];
      const nextActive = vehicleToDelete.id === previous.activeVehicleId
        ? nextVehicles[0]
        : nextVehicles.find((vehicle) => vehicle.id === previous.activeVehicleId) ?? nextVehicles[0];
      return {
        ...previous,
        vehicles: nextVehicles,
        activeVehicleId: nextActive.id,
        car: nextActive.car,
        fuel: nextActive.fuel,
        fills: nextActive.fills,
        trips: nextActive.trips,
        adjustments: nextActive.adjustments ?? [],
        maintenance: nextActive.maintenance ?? [],
      };
    });
    setVehicleToDelete(null);
    setRefuelForm({ date: today(), liters: '', price: '', odo: '' });
    setRemoveFuelLiters('');
    setDistance('');
    setMaintenanceDraft({ description: '', cost: '', odo: '' });
    setMessage(`Removed ${vehicleToDelete.car.name.trim() || vehicleToDelete.car.type}.`);
  };
  const selectedSedanDesign = sedanDesigns.find((design) => design.id === data.car.sedanDesign) ?? sedanDesigns[0];
  const currentCarImage = data.car.icon
    ? { uri: data.car.icon }
    : data.car.type === 'Sedan'
      ? selectedSedanDesign.source
      : carImages[data.car.type];
  const cycleSedanDesign = () => {
    const currentIndex = sedanDesigns.findIndex((design) => design.id === data.car.sedanDesign);
    const nextDesign = sedanDesigns[(currentIndex + 1 + sedanDesigns.length) % sedanDesigns.length];
    updateCar('sedanDesign', nextDesign.id);
  };
  const updateNav = <K extends keyof AppData['nav']>(field: K, value: AppData['nav'][K]) => {
    setData((previous) => ({ ...previous, nav: { ...previous.nav, [field]: value } }));
  };

  const applyCarIcon = async (uri: string) => {
    try {
      const resized = await ImageManipulator.manipulate(uri).resize({ width: 256 }).renderAsync();
      const compact = await resized.saveAsync({ format: SaveFormat.JPEG, compress: 0.72, base64: true });
      if (compact.base64) {
        updateCar('icon', `data:image/jpeg;base64,${compact.base64}`);
        setMessage('Car icon saved.');
      }
    } catch {
      setMessage('Could not load that image.');
    }
  };
  const chooseCarIcon = () => setVirtualPickerMode('car');

  const scanImage = async (source: 'camera' | 'library') => {
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setMessage('Allow camera access in Settings to take a photo.');
        return null;
      }
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
      return result.canceled ? null : result.assets[0]?.uri ?? null;
    }
    return null;
  };

  const chooseScanSource = (title: string, scan: (source: 'camera' | 'library') => Promise<void>) => {
    Alert.alert(title, 'Take a new photo or choose one from your library.', [
      { text: 'Take photo', onPress: () => { void scan('camera'); } },
      { text: 'Choose photo', onPress: () => { void scan('library'); } },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const scanFuelReceipt = async (source: 'camera' | 'library') => {
    if (source === 'library') { setVirtualPickerMode('receipt'); return; }
    try {
      const uri = await scanImage(source);
      if (!uri) return;
      setReceiptPhoto(uri);
      setReceiptOcrText('');
      setReceiptScanMessage('Reading receipt…');
      const result = await TextRecognition.recognize(uri);
      setReceiptOcrText(result.text);
      const values = parseFuelReceipt(result.text);
      const suggestedPrice = values.unitPrice ?? (values.total != null && values.liters ? values.total / values.liters : undefined);
      setRefuelForm((form) => ({
        ...form,
        ...(values.liters != null ? { liters: String(values.liters) } : {}),
        ...(suggestedPrice != null ? { price: suggestedPrice.toFixed(2) } : {}),
      }));
      const detected = [
        values.liters != null ? `${values.liters} L` : null,
        suggestedPrice != null ? `${fmtMoney(suggestedPrice)}/L` : null,
        values.total != null ? `total ${fmtMoney(values.total)}` : null,
      ].filter(Boolean).join(' · ');
      setReceiptScanMessage(detected
        ? `Review and correct the fields before saving${detected ? ` · Detected: ${detected}` : ''}.`
        : 'No fuel amounts were recognized. Keep the photo and enter the values manually.');
    } catch {
      setReceiptScanMessage('Could not read that receipt. Check the photo and enter the values manually.');
    }
  };

  const scanOdometerPhoto = async (source: 'camera' | 'library') => {
    if (source === 'library') { setVirtualPickerMode('odometer'); return; }
    try {
      const uri = await scanImage(source);
      if (!uri) return;
      setOdometerPhoto(uri);
      setOdometerOcrText('');
      setOdometerScanMessage('Reading odometer…');
      const result = await TextRecognition.recognize(uri);
      setOdometerOcrText(result.text);
      const reading = parseOdometer(result.text);
      if (reading != null) {
        setRefuelForm((form) => ({ ...form, odo: String(reading) }));
        setOdometerScanMessage(`Detected ${reading.toLocaleString()} km. Review the odometer field before saving.`);
      } else {
        setOdometerScanMessage('No odometer reading was recognized. Keep the photo and enter it manually.');
      }
    } catch {
      setOdometerScanMessage('Could not read that odometer. Check the photo and enter the reading manually.');
    }
  };

  const loadAudioTracks = (picked: VirtualPickedFile[], append = false) => {
    try {
      if (!picked.length) return;
      const selected = picked.map((asset) => ({ name: asset.name, uri: asset.uri }));
      const shouldAppend = append && audioTracks.length > 0;
      if (!shouldAppend) {
        audioPlaylist.pause();
        audioPlaylist.clear();
      }
      selected.forEach((track) => audioPlaylist.add({ uri: track.uri, name: track.name }));
      const nextTracks = shouldAppend ? [...audioTracks, ...selected] : selected;
      setAudioTracks(nextTracks);
      setAudioMessage('');
      if (!shouldAppend || audioTracks.length === 0) {
        audioPlaylist.skipTo(0);
        audioPlaylist.play();
      }
    } catch {
      setAudioMessage('Could not add those audio files. Try MP3, M4A, AAC or WAV tracks.');
    }
  };
  const chooseAudioTracks = (append = false) => setVirtualPickerMode(append ? 'audio-append' : 'audio');

  const acceptVirtualFiles = async (picked: VirtualPickedFile[]) => {
    const mode = virtualPickerMode;
    setVirtualPickerMode(null);
    if (!mode || !picked.length) return;
    if (mode === 'car') { await applyCarIcon(picked[0].uri); return; }
    if (mode === 'audio' || mode === 'audio-append') { loadAudioTracks(picked, mode === 'audio-append'); return; }
    if (mode === 'receipt') {
      setReceiptPhoto(picked[0].uri); setReceiptOcrText(''); setReceiptScanMessage('Reading receipt…');
      try {
        const result = await TextRecognition.recognize(picked[0].uri); setReceiptOcrText(result.text);
        const values = parseFuelReceipt(result.text); const suggestedPrice = values.unitPrice ?? (values.total != null && values.liters ? values.total / values.liters : undefined);
        setRefuelForm((form) => ({ ...form, ...(values.liters != null ? { liters: String(values.liters) } : {}), ...(suggestedPrice != null ? { price: suggestedPrice.toFixed(2) } : {}) }));
        setReceiptScanMessage(values.liters != null || suggestedPrice != null || values.total != null ? 'Review and correct the detected fields before saving.' : 'No fuel amounts were recognized. Keep the photo and enter the values manually.');
      } catch { setReceiptScanMessage('Could not read that receipt. Check the image and enter the values manually.'); }
      return;
    }
    setOdometerPhoto(picked[0].uri); setOdometerOcrText(''); setOdometerScanMessage('Reading odometer…');
    try {
      const result = await TextRecognition.recognize(picked[0].uri); setOdometerOcrText(result.text); const reading = parseOdometer(result.text);
      if (reading != null) { setRefuelForm((form) => ({ ...form, odo: String(reading) })); setOdometerScanMessage(`Detected ${reading.toLocaleString()} km. Review the odometer field before saving.`); }
      else setOdometerScanMessage('No odometer reading was recognized. Keep the photo and enter it manually.');
    } catch { setOdometerScanMessage('Could not read that odometer. Check the image and enter the reading manually.'); }
  };

  const toggleAudioPlayback = () => {
    if (audioTracks.length === 0) { void chooseAudioTracks(); return; }
    if (audioStatus.playing) audioPlaylist.pause();
    else audioPlaylist.play();
  };

  const stopAudio = () => {
    audioPlaylist.pause();
    void audioPlaylist.seekTo(0);
  };

  const skipAudio = (seconds: number) => {
    const nextTime = Math.max(0, audioStatus.currentTime + seconds);
    void audioPlaylist.seekTo(audioStatus.duration > 0 ? Math.min(nextTime, audioStatus.duration) : nextTime);
  };

  const previousAudioTrack = () => {
    if (audioStatus.currentTime > 3) void audioPlaylist.seekTo(0);
    else audioPlaylist.previous();
  };

  const saveRefuel = () => {
    const liters = numberValue(refuelForm.liters);
    const price = numberValue(refuelForm.price);
    const odo = numberValue(refuelForm.odo);
    if (!(data.car.tank > 0)) return setMessage('Enter tank capacity in Car first.');
    if (!(liters > 0)) return setMessage('Enter liters added.');
    if (!(price > 0)) return setMessage('Enter price per liter.');
    const currentFuel = fuelLiters ?? 0;
    const nextFuel = Math.min(data.car.tank, currentFuel + liters);
    const fill: Fill = { id: Date.now(), date: refuelForm.date || today(), liters, price, odo, lvl: Math.round(nextFuel / data.car.tank * 100) };
    setData((previous) => updateActiveVehicleData(previous, {
      fills: [fill, ...previous.fills],
      fuel: Math.min(previous.car.tank, (previous.fuel ?? 0) + liters),
      car: { ...previous.car, odo: odo > previous.car.odo ? odo : previous.car.odo },
    }));
    setRefuelForm({ date: today(), liters: '', price: '', odo: '' });
    setReceiptPhoto(null);
    setReceiptOcrText('');
    setReceiptScanMessage('');
    setOdometerPhoto(null);
    setOdometerOcrText('');
    setOdometerScanMessage('');
    const applied = Math.max(0, nextFuel - currentFuel);
    setMessage(applied < liters
      ? `Refuel saved. Tank capacity reached; ${applied.toFixed(1)} L counted. Estimated level: ${nextFuel.toFixed(1)} L.`
      : `Refuel saved. Estimated level: ${nextFuel.toFixed(1)} L.`);
  };

  const saveFuelRemoval = () => {
    const requested = numberValue(removeFuelLiters);
    if (!(requested > 0)) return setMessage('Enter the estimated liters used.');
    if (fuelLiters == null) return setMessage('No fuel level is saved yet. Use Mark tank empty, or record a refuel first.');
    const removed = Math.min(requested, fuelLiters);
    const remaining = Math.max(0, fuelLiters - removed);
    const adjustment: FuelAdjustment = { id: Date.now(), date: today(), removed, remaining };
    setData((previous) => updateActiveVehicleData(previous, {
      fuel: remaining,
      adjustments: [adjustment, ...(previous.adjustments ?? [])],
    }));
    setRemoveFuelLiters('');
    setMessage(remaining <= data.car.tank * 0.1
      ? `Fuel adjusted. ${remaining.toFixed(1)} L remain; ${activeVehicleName} is at reserve. Refuel soon.`
      : `Fuel adjusted. ${remaining.toFixed(1)} L remain.`);
  };

  const markTankEmpty = () => {
    const previousFuel = fuelLiters ?? 0;
    const adjustment: FuelAdjustment = { id: Date.now(), date: today(), removed: previousFuel, remaining: 0 };
    setData((previous) => updateActiveVehicleData(previous, {
      fuel: 0,
      adjustments: [adjustment, ...(previous.adjustments ?? [])],
    }));
    setRemoveFuelLiters('');
    setMessage(`${activeVehicleName} marked empty. Refuel before driving.`);
  };

  const setFuelToReserve = () => {
    if (fuelLiters == null || !(data.car.tank > 0)) return setMessage('Record a fuel level and set tank capacity before adjusting to reserve.');
    const reserve = data.car.tank * 0.1;
    if (fuelLiters <= reserve) return setMessage(`${activeVehicleName} is already at or below the 10% reserve.`);
    const removed = fuelLiters - reserve;
    const adjustment: FuelAdjustment = { id: Date.now(), date: today(), removed, remaining: reserve };
    setData((previous) => updateActiveVehicleData(previous, {
      fuel: reserve,
      adjustments: [adjustment, ...(previous.adjustments ?? [])],
    }));
    setRemoveFuelLiters('');
    setMessage(`Adjusted to reserve: ${reserve.toFixed(1)} L remain. Refuel soon.`);
  };

  const startTrip = () => {
    if (!tripCanStart || fuelLiters == null) return;
    const after = Math.max(0, fuelLiters - tripFuelNeeded);
    const trip: Trip = {
      id: Date.now(), ts: new Date().toISOString(), dist: distanceKm, mode: selectedMode.label,
      before: fuelLiters, after, used: tripFuelNeeded, cost: tripCost, price: lastPrice, tank: data.car.tank,
    };
    setData((previous) => updateActiveVehicleData(previous, {
      trips: [trip, ...previous.trips],
      fuel: after,
      car: { ...previous.car, odo: previous.car.odo > 0 ? previous.car.odo + distanceKm : previous.car.odo },
    }));
    setDistance('');
    setMessage(`Trip started · ${tripFuelNeeded.toFixed(1)} L estimated.`);
  };

  const saveMeasuredTrip = (summary: MeasuredTripSummary) => {
    const price = lastPrice;
    setData((previous) => updateActiveVehicleData(previous, {
      trips: [{
        id: Date.now(), ts: new Date().toISOString(), dist: Number(summary.distanceKm.toFixed(2)), mode: 'Live telemetry',
        before: previous.fuel ?? 0, after: Math.max(0, (previous.fuel ?? 0) - summary.fuelUsedLiters),
        used: summary.fuelUsedLiters, cost: summary.fuelUsedLiters * price, price, tank: previous.car.tank,
        durationSec: summary.durationSec, source: 'telemetry',
      }, ...previous.trips],
      fuel: previous.fuel == null ? null : Math.max(0, previous.fuel - summary.fuelUsedLiters),
      car: { ...previous.car, odo: previous.car.odo > 0 ? previous.car.odo + summary.distanceKm : previous.car.odo },
    }));
    setMessage(`Measured trip saved · ${summary.distanceKm.toFixed(1)} km · about ${summary.fuelUsedLiters.toFixed(2)} L used${price > 0 ? ` · ${fmtMoney(summary.fuelUsedLiters * price)}` : ''}.`);
    setMessage(`Trip saved · ${summary.distanceKm.toFixed(1)} km · about ${summary.fuelUsedLiters.toFixed(2)} L.`);
    setMeasuredTripActive(false);
  };

  const startMeasuredTrip = () => {
    if (measuredTripActive) return setMessage('A measured trip is already running.');
    if (fuelLiters == null || !(data.car.kmpl > 0)) {
      setMessage('Save a fuel level and car efficiency before starting a measured trip.');
      return;
    }
    measuredTripSession.current = { startedAt: Date.now(), distanceKm: 0, fuelUsedLiters: 0, lastLocation: null };
    measuredSlope.current = 0;
    measuredPitchBaseline.current = null;
    setMeasuredDistance(0);
    setMeasuredFuel(0);
    setMeasuredTripActive(true);
    setMessage('Measured trip running · keep HUB open on the phone’s dashboard.');
  };

  const finishMeasuredTrip = () => {
    const session = measuredTripSession.current;
    const summary = {
      distanceKm: session.distanceKm,
      fuelUsedLiters: session.fuelUsedLiters,
      durationSec: Math.max(0, (Date.now() - session.startedAt) / 1000),
    };
    if (summary.distanceKm < 0.05) {
      Alert.alert('Trip too short to estimate', 'Keep HUB open with location access during the drive, then finish after at least 50 m of reliable GPS distance.');
      setMessage('Trip not saved · waiting for more reliable GPS distance.');
      return;
    }
    saveMeasuredTrip(summary);
    measuredTripSession.current = { startedAt: 0, distanceKm: 0, fuelUsedLiters: 0, lastLocation: null };
    setMeasuredDistance(0);
    setMeasuredFuel(0);
  };

  const addBus = () => {
    const fare = numberValue(busDraft.fare);
    const km = numberValue(busDraft.km);
    if (!busDraft.name.trim() || !(fare > 0) || !(km > 0)) return setMessage('Enter bus name, fare price and km per fare.');
    setData((previous) => ({ ...previous, buses: [...previous.buses, { id: Date.now(), name: busDraft.name.trim(), fare, km }] }));
    setBusDraft({ name: '', fare: '', km: '' });
    setMessage('Bus fare added.');
  };

  const addStop = () => {
    const next: Stop = { id: Date.now(), name: `Stop ${data.nav.stops.length + 1}`, km: 0, terrain: 'highway' };
    updateNav('stops', [...data.nav.stops, next]);
  };

  const navPriceValue = data.nav.usePrev && lastPrice > 0 ? lastPrice : numberValue(navPrice || String(data.nav.price || 0));
  const navCalc = useMemo(() => {
    const loadFactor = loadOptions.find((item) => item.id === data.nav.load)?.factor ?? 1;
    const speedFactor = speedOptions.find((item) => item.id === data.nav.speed)?.factor ?? 1;
    const acFactor = data.nav.ac ? 1.08 : 1;
    const summary = data.nav.stops.reduce<{
      fuel: number;
      total: number;
      refuels: number;
      legs: (Stop & { terrainLabel: string; need: number; cost: number; refuel: boolean; tooLong: boolean })[];
    }>((accumulator, stop) => {
      const terrain = terrainOptions.find((item) => item.id === stop.terrain) ?? terrainOptions[0];
      const trafficSpeed = stop.terrain === 'city' ? 1 : speedFactor;
      const need = data.car.kmpl > 0 ? (stop.km / data.car.kmpl) * terrain.factor * loadFactor * acFactor * trafficSpeed : 0;
      const refuel = need > 0 && accumulator.fuel - need < data.car.tank * 0.1;
      const startingFuel = refuel ? data.car.tank : accumulator.fuel;
      const leg = { ...stop, terrainLabel: terrain.label, need, cost: need * navPriceValue, refuel, tooLong: need > data.car.tank * 0.9 };
      return {
        fuel: startingFuel - need,
        total: accumulator.total + need,
        refuels: accumulator.refuels + (refuel ? 1 : 0),
        legs: [...accumulator.legs, leg],
      };
    }, { fuel: fuelLiters ?? data.car.tank, total: 0, refuels: 0, legs: [] });
    return { legs: summary.legs, total: summary.total, refuels: summary.refuels, finish: summary.fuel };
  }, [data.nav, data.car.kmpl, data.car.tank, fuelLiters, navPriceValue]);

  const renderCar = (isCompact: boolean) => (
    <View style={styles.column}>
      <Section title={`Garage · ${data.vehicles.length} vehicle${data.vehicles.length === 1 ? '' : 's'}`}>
        <View style={styles.garageList}>
          {data.vehicles.map((vehicle, index) => {
            const isActive = vehicle.id === data.activeVehicleId;
            const amount = vehicle.fuel == null ? null : Math.max(0, vehicle.car.tank > 0 ? Math.min(vehicle.fuel, vehicle.car.tank) : vehicle.fuel);
            const percent = amount != null && vehicle.car.tank > 0 ? Math.round(amount / vehicle.car.tank * 100) : null;
            return (
              <WindowCard key={vehicle.id} style={[styles.garageVehicle, isActive && styles.garageVehicleActive]}>
                <View style={styles.garageVehicleInfo}>
                  <Text style={styles.itemTitle}>{vehicle.car.name.trim() || `Vehicle ${index + 1}`} · {vehicle.car.type}{isActive ? ' · ACTIVE' : ''}</Text>
                  <Text style={styles.detail}>{amount == null ? 'Fuel not set · add a refuel' : `${amount.toFixed(1)} L${percent == null ? '' : ` · ${percent}%`}`} · {vehicle.car.kmpl > 0 ? `${vehicle.car.kmpl} km/L` : 'efficiency not set'}</Text>
                </View>
                {!isActive && <SmallButton label="Activate" active onPress={() => activateVehicle(vehicle.id)} />}
                <SmallButton label="Remove" danger onPress={() => setVehicleToDelete(vehicle)} />
              </WindowCard>
            );
          })}
        </View>
        <SmallButton label="+ Add vehicle" active onPress={addVehicle} />
      </Section>
      <View style={[styles.twoColumns, isCompact && styles.twoColumnsStacked]}>
      <View style={styles.column}>
        <Section title={`${data.car.name.trim() || 'My car'} · vehicle details`}>
          <Field label="Name" value={data.car.name} onChange={(value) => updateCar('name', value)} placeholder="e.g. Jetta" maxLength={40} />
          <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
            <View style={styles.halfField}>
              <TextLabel>Type</TextLabel>
              <View style={styles.typeSelector}>
                <SmallButton label="‹" onPress={() => updateCar('type', carTypes[(carTypes.indexOf(data.car.type) + carTypes.length - 1) % carTypes.length])} />
                <Text style={[styles.typeValue, data.car.type === 'Motorcycle' && styles.typeValueLong]}>{data.car.type}</Text>
                <SmallButton label="›" onPress={() => updateCar('type', carTypes[(carTypes.indexOf(data.car.type) + 1) % carTypes.length])} />
              </View>
            </View>
            <View style={styles.halfField}>
              <TextLabel>Condition</TextLabel>
              <View style={styles.typeSelector}>
                <SmallButton label="‹" onPress={() => {
                  const index = conditionOptions.indexOf(data.car.state || 'Not set');
                  const next = conditionOptions[(index + conditionOptions.length - 1) % conditionOptions.length];
                  updateCar('state', next === 'Not set' ? '' : next);
                }} />
                <Text style={styles.typeValue}>{data.car.state || 'Not set'}</Text>
                <SmallButton label="›" onPress={() => {
                  const index = conditionOptions.indexOf(data.car.state || 'Not set');
                  const next = conditionOptions[(index + 1) % conditionOptions.length];
                  updateCar('state', next === 'Not set' ? '' : next);
                }} />
              </View>
            </View>
          </View>
          <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
            <Field style={styles.halfField} label="Fuel efficiency (km/L)" value={data.car.kmpl ? String(data.car.kmpl) : ''} onChange={(value) => updateCar('kmpl', numberValue(value))} keyboardType="decimal-pad" placeholder="12" />
            <Field style={styles.halfField} label="Odometer (km)" value={data.car.odo ? String(data.car.odo) : ''} onChange={(value) => updateCar('odo', numberValue(value))} keyboardType="numeric" placeholder="0" />
          </View>
          <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
            <Field style={styles.halfField} label="Tire pressure (psi)" value={data.car.psi ? String(data.car.psi) : ''} onChange={(value) => updateCar('psi', numberValue(value))} keyboardType="decimal-pad" placeholder="36" />
            <Field style={styles.halfField} label="Tank capacity (L)" value={data.car.tank ? String(data.car.tank) : ''} onChange={(value) => updateCar('tank', numberValue(value))} keyboardType="decimal-pad" placeholder="50" />
          </View>
          <Field label="Monthly budget ($)" value={data.car.monthlyBudget ? String(data.car.monthlyBudget) : ''} onChange={(value) => updateCar('monthlyBudget', numberValue(value))} keyboardType="decimal-pad" placeholder="Optional" />
          <Field label="Pressure checked on (YYYY-MM-DD)" value={data.car.psiDate} onChange={(value) => updateCar('psiDate', value)} placeholder={today()} />
        </Section>
        <Section title="Maintenance log">
          <Text style={styles.detail}>Record service, parts and repairs. These expenses are included in the monthly report and cost per kilometer.</Text>
          <Field label="Service or repair" value={maintenanceDraft.description} onChange={(value) => setMaintenanceDraft((draft) => ({ ...draft, description: value }))} placeholder="Oil change, tires…" maxLength={60} />
          <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
            <Field style={styles.halfField} label="Cost ($)" value={maintenanceDraft.cost} onChange={(value) => setMaintenanceDraft((draft) => ({ ...draft, cost: value }))} keyboardType="decimal-pad" placeholder="0.00" />
            <Field style={styles.halfField} label="Odometer (km) · optional" value={maintenanceDraft.odo} onChange={(value) => setMaintenanceDraft((draft) => ({ ...draft, odo: value }))} keyboardType="numeric" placeholder="Optional" />
          </View>
          <SmallButton label="Save maintenance" active onPress={saveMaintenance} />
          {(data.maintenance ?? []).slice(0, 4).map((entry) => <WindowCard key={entry.id} style={styles.listCard}>
            <Text style={styles.itemTitle}>{entry.description} · {fmtMoney(entry.cost)}</Text>
            <Text style={styles.detail}>{entry.date}{entry.odo ? ` · ${entry.odo.toLocaleString()} km` : ''}</Text>
          </WindowCard>)}
          {(data.maintenance ?? []).length === 0 && <Text style={styles.detail}>No maintenance recorded for this car yet.</Text>}
        </Section>
      </View>
      <View style={styles.column}>
        <Section title={`${data.car.name || 'Vehicle'} · ${data.car.type}`}>
          <VehicleDiagram
            image={currentCarImage}
            type={data.car.type}
            efficiency={data.car.kmpl > 0 ? `${data.car.kmpl} km/L` : '—'}
            odometer={data.car.odo > 0 ? `${data.car.odo.toLocaleString()} km` : '—'}
            tires={data.car.psi > 0 ? `${data.car.psi} psi` : '—'}
            tank={data.car.tank > 0 ? `${data.car.tank} L` : '—'}
          />
          <Text style={styles.stageText}>{fuelLiters == null ? 'No refuel saved yet' : `${fuelLiters.toFixed(1)} L · ${fuelPercent ?? 0}% estimated fuel`}</Text>
          {data.car.type === 'Sedan' && !data.car.icon && (
            <View style={styles.inlineBetween}>
              <TextLabel style={styles.sedanDesignLabel}>Preset · {selectedSedanDesign.label}</TextLabel>
              <SmallButton label="Next design ›" onPress={cycleSedanDesign} />
            </View>
          )}
          {data.car.type === 'Sedan' && !!data.car.icon && <Text style={styles.detail}>Use type icon to browse the saved Sedan designs.</Text>}
          <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
            <Metric label="RANGE" value={data.car.kmpl > 0 && fuelLiters != null ? `${Math.round(fuelLiters * data.car.kmpl)} km` : '—'} />
            <Metric label="ODOMETER" value={data.car.odo > 0 ? `${data.car.odo.toLocaleString()} km` : '—'} />
          </View>
          <View style={styles.optionRow}>
            <SmallButton label="Upload icon" onPress={chooseCarIcon} />
            {data.car.icon && <SmallButton label="Use type icon" onPress={() => updateCar('icon', undefined)} />}
          </View>
          <Text style={styles.detail}>Fuel level is an estimate based on the last refuel entry.</Text>
        </Section>
        <Section title="Long-trip checklist">
          <Text style={styles.detail}>Check these manually before a long drive. HUB does not read oil or coolant sensors.</Text>
          <WindowCard style={styles.listCard}>
            <View style={styles.inlineBetween}>
              <View style={styles.checklistInfo}>
                <Text style={styles.itemTitle}>Tire pressure</Text>
                <Text style={styles.detail}>{data.car.psi > 0 ? `${data.car.psi} psi` : 'Enter pressure in vehicle details'}{data.car.psiDate ? ` · last noted ${data.car.psiDate}` : ''}</Text>
              </View>
              <SmallButton label={data.car.tirePressureChecked ? '✓ Checked' : 'Mark checked'} active={data.car.tirePressureChecked} onPress={() => updateChecklist({ tirePressureChecked: !data.car.tirePressureChecked })} />
            </View>
          </WindowCard>
          {([
            { key: 'oilLevel', label: 'Engine oil' },
            { key: 'coolantLevel', label: 'Coolant' },
          ] as const).map(({ key, label }) => (
            <WindowCard key={key} style={styles.listCard}>
              <View style={styles.inlineBetween}>
                <View style={styles.checklistInfo}>
                  <Text style={styles.itemTitle}>{label} · {data.car[key] === 'unchecked' ? 'not checked' : data.car[key].toUpperCase()}</Text>
                  <Text style={styles.detail}>Check the reservoir level while parked and the engine is cool.</Text>
                </View>
                <View style={styles.optionRow}>
                  <SmallButton label="OK" active={data.car[key] === 'ok'} onPress={() => updateChecklist({ [key]: data.car[key] === 'ok' ? 'unchecked' : 'ok' })} />
                  <SmallButton label="Low" danger={data.car[key] === 'low'} active={data.car[key] === 'low'} onPress={() => updateChecklist({ [key]: data.car[key] === 'low' ? 'unchecked' : 'low' })} />
                </View>
              </View>
            </WindowCard>
          ))}
          {!!data.car.checklistDate && <Text style={styles.detail}>Checklist updated {data.car.checklistDate}.</Text>}
        </Section>
      </View>
      </View>
    </View>
  );

  const renderRefuel = (isCompact: boolean) => (
    <View style={[styles.refuelLayout, styles.twoColumns, isCompact && styles.twoColumnsStacked]}>
      <View style={[styles.column, !isCompact && styles.primaryColumn]}>
      <Section title="New refuel">
          <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
            <View style={[styles.field, styles.halfField]}>
              <TextLabel>Date</TextLabel>
              <ClickPressable accessibilityRole="button" accessibilityLabel="Choose refuel date" onPress={() => setShowRefuelDatePicker(true)} style={[styles.input, styles.dateInputButton]}>
                <Text style={styles.valueText}>{dateFromLocalString(refuelForm.date).toLocaleDateString()}</Text>
                <Text style={styles.dateGlyph}>▦</Text>
              </ClickPressable>
              {showRefuelDatePicker && <DateTimePicker
                value={dateFromLocalString(refuelForm.date)}
                mode="date"
                display={Platform.OS === 'ios' ? 'compact' : 'default'}
                onChange={(event: DateTimePickerEvent, selectedDate?: Date) => {
                  setShowRefuelDatePicker(false);
                  if (event.type === 'set' && selectedDate) setRefuelForm((form) => ({ ...form, date: formatLocalDate(selectedDate) }));
                }}
              />}
            </View>
            <Field style={styles.halfField} label="Liters added" value={refuelForm.liters} onChange={(value) => setRefuelForm((form) => ({ ...form, liters: value }))} keyboardType="decimal-pad" placeholder="35" />
          </View>
          <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
            <Field style={styles.halfField} label="Price per liter ($)" value={refuelForm.price} onChange={(value) => setRefuelForm((form) => ({ ...form, price: value }))} keyboardType="decimal-pad" placeholder="24.50" />
            <View style={styles.halfField}><TextLabel>Total paid</TextLabel><View style={styles.readOnly}><Text style={styles.valueText}>{refuelForm.liters && refuelForm.price ? fmtMoney(numberValue(refuelForm.liters) * numberValue(refuelForm.price)) : '—'}</Text></View></View>
          </View>
          <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
            <Field style={styles.halfField} label="Odometer at refuel (km)" value={refuelForm.odo} onChange={(value) => setRefuelForm((form) => ({ ...form, odo: value }))} keyboardType="numeric" placeholder="Optional" />
            <View style={styles.halfField}><TextLabel>Fuel after refuel</TextLabel><View style={styles.readOnly}><Text style={styles.valueText}>{data.car.tank > 0 ? `${Math.min(data.car.tank, (fuelLiters ?? 0) + numberValue(refuelForm.liters)).toFixed(1)} L · ${Math.round(Math.min(data.car.tank, (fuelLiters ?? 0) + numberValue(refuelForm.liters)) / data.car.tank * 100)}%` : 'Set tank capacity in Car'}</Text></View></View>
          </View>
          <View style={styles.scanCard}>
            <View style={styles.scanDescription}>
              <Text style={styles.itemTitle}>Fuel receipt photo</Text>
              <Text style={styles.detail}>Read liters, price per liter and total. Check every suggestion before saving.</Text>
            </View>
            <SmallButton label="Scan receipt" onPress={() => chooseScanSource('Fuel receipt', scanFuelReceipt)} />
            {receiptPhoto && <View style={styles.scanReview}>
              <Image source={{ uri: receiptPhoto }} resizeMode="cover" style={styles.scanThumbnail} />
              <View style={styles.scanReviewText}>
                <Text style={styles.detail}>{receiptScanMessage}</Text>
                {!!receiptOcrText && <Text numberOfLines={3} style={styles.ocrText}>Read text: {receiptOcrText}</Text>}
              </View>
            </View>}
          </View>
          <View style={styles.scanCard}>
            <View style={styles.scanDescription}>
              <Text style={styles.itemTitle}>Odometer photo</Text>
              <Text style={styles.detail}>Read the dashboard and place the suggested km in the odometer field above for you to verify.</Text>
            </View>
            <SmallButton label="Scan odometer" onPress={() => chooseScanSource('Odometer photo', scanOdometerPhoto)} />
            {odometerPhoto && <View style={styles.scanReview}>
              <Image source={{ uri: odometerPhoto }} resizeMode="cover" style={styles.scanThumbnail} />
              <View style={styles.scanReviewText}>
                <Text style={styles.detail}>{odometerScanMessage}</Text>
                {!!odometerOcrText && <Text numberOfLines={3} style={styles.ocrText}>Read text: {odometerOcrText}</Text>}
              </View>
            </View>}
          </View>
          <SmallButton label="Save refuel" active onPress={saveRefuel} />
          <Text style={styles.detail}>Current fuel: {fuelLiters == null ? 'not set' : `${fuelLiters.toFixed(1)} L`}</Text>
          {!!message && <Text style={styles.message}>{message}</Text>}
        </Section>
      </View>
      <View style={[styles.column, !isCompact && styles.secondaryColumn]}>
        <Section title="Adjust fuel · missed trips">
          <Text style={styles.detail}>Subtract estimated fuel used on trips you forgot to log. The level cannot go below zero.</Text>
          <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
            <Field style={styles.halfField} label="Liters used" value={removeFuelLiters} onChange={setRemoveFuelLiters} keyboardType="decimal-pad" placeholder="e.g. 8" />
            <View style={styles.halfField}><TextLabel>Estimated fuel left</TextLabel><View style={styles.readOnly}><Text style={styles.valueText}>{fuelLiters == null ? 'Not set' : `${Math.max(0, fuelLiters - numberValue(removeFuelLiters)).toFixed(1)} L${data.car.tank > 0 && Math.max(0, fuelLiters - numberValue(removeFuelLiters)) <= data.car.tank * 0.1 ? ' · RESERVE' : ''}`}</Text></View></View>
          </View>
          <View style={styles.optionRow}>
            <SmallButton label="Remove fuel" danger onPress={saveFuelRemoval} />
            <SmallButton label="Set to reserve (10%)" active onPress={setFuelToReserve} />
            <SmallButton label="Mark tank empty" danger onPress={markTankEmpty} />
          </View>
          {!!message && <Text style={styles.message}>{message}</Text>}
          {(data.adjustments ?? []).slice(0, 4).map((adjustment) => (
            <WindowCard key={adjustment.id} style={styles.listCard}>
              <Text style={styles.itemTitle}>Fuel adjustment · {adjustment.date}</Text>
              <Text style={styles.detail}>−{adjustment.removed.toFixed(1)} L · {adjustment.remaining.toFixed(1)} L remaining</Text>
            </WindowCard>
          ))}
        </Section>
        <Section title="Recent refuels">
          {data.fills.length === 0 ? <Text style={styles.detail}>No refuels saved yet.</Text> : data.fills.slice(0, 8).map((fill) => (
            <WindowCard key={fill.id} style={styles.listCard}>
              <Text style={styles.itemTitle}>{fill.date}</Text>
              <Text style={styles.detail}>{fill.liters} L · {fmtMoney(fill.price)}/L · total {fmtMoney(fill.liters * fill.price)}{fill.odo ? ` · ${fill.odo} km` : ''} · level {fill.lvl}%</Text>
            </WindowCard>
          ))}
        </Section>
      </View>
    </View>
  );

  const renderTrip = (isCompact: boolean, windowWidth: number) => (
    <View style={styles.tripLayout}>
      <TripDrivingDebug carImage={currentCarImage} fuel={fuelLiters} capacity={data.car.tank} efficiency={effectiveEfficiency} tripUse={Math.min(tripFuelNeeded, fuelLiters ?? 0)} onGoRefuel={() => openPage('fill')} measuredTripActive={measuredTripActive} measuredDistance={measuredDistance} measuredFuel={measuredFuel} onStartMeasuredTrip={startMeasuredTrip} onFinishMeasuredTrip={finishMeasuredTrip} layoutWidth={windowWidth} />
      <View style={[styles.twoColumns, isCompact && styles.twoColumnsStacked]}>
      <View style={styles.column}>
        <Section title="Route">
          <Field label="Distance (km)" value={distance} onChange={setDistance} keyboardType="decimal-pad" placeholder="e.g. 120" />
          <TextLabel>Driving type</TextLabel>
          <OptionRow value={data.mode} options={driveModes.map((item) => ({ id: item.id, label: item.label }))} onChange={(mode) => setData((previous) => ({ ...previous, mode }))} />
          <Text style={styles.detail}>City: −15% efficiency · Highway: +5% efficiency.</Text>
        </Section>
        <Section title="Fuel estimate">
          {fuelLiters == null || fuelLiters <= 0 ? (
            <Text style={styles.detail}>No fuel level is available yet. Refuel the car to set its fuel level before calculating a trip.</Text>
          ) : data.car.kmpl <= 0 || data.car.tank <= 0 ? (
            <Text style={styles.detail}>Add fuel efficiency, tank capacity and a refuel entry to calculate this trip.</Text>
          ) : (
            <>
              <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
                <Metric label="NEEDED" value={`${tripFuelNeeded.toFixed(1)} L`} />
                <Metric label="EST. COST" value={fmtMoney(tripCost)} />
                <Metric label="RANGE NOW" value={`${Math.round(fuelLiters * effectiveEfficiency)} km`} />
              </View>
              <View style={[styles.resultBox, tripFuelNeeded <= Math.max(0, fuelLiters - data.car.tank * 0.1) ? styles.resultGood : styles.resultWarn]}>
                <Text style={styles.resultText}>
                  {distanceKm <= 0 ? 'Enter a distance to calculate.' : tripFuelNeeded <= Math.max(0, fuelLiters - data.car.tank * 0.1) ? `Arrival estimate: ${(fuelLiters - tripFuelNeeded).toFixed(1)} L left` : tripFuelNeeded <= fuelLiters ? 'You can make it, but you will use the 10% reserve.' : `Refuel first · about ${Math.max(0, distanceKm - fuelLiters * effectiveEfficiency).toFixed(0)} km short.`}
                </Text>
              </View>
              <SmallButton label="Start trip and update fuel" active onPress={startTrip} />
            </>
          )}
          {!!message && <Text style={styles.message}>{message}</Text>}
        </Section>
      </View>
      <View style={styles.column}>
        <Section title="Bus fares (separate)">
          <Field label="Passengers" value={String(data.pax)} onChange={(value) => setData((previous) => ({ ...previous, pax: Math.max(1, Math.floor(numberValue(value) || 1)) }))} keyboardType="numeric" />
          {busResults.map(({ bus, tickets, total }) => (
            <WindowCard key={bus.id} style={styles.listCard}>
              <View style={styles.inlineBetween}><Text style={styles.itemTitle}>{bus.name}</Text><SmallButton label="Delete" danger onPress={() => setData((previous) => ({ ...previous, buses: previous.buses.filter((item) => item.id !== bus.id) }))} /></View>
              <Text style={styles.detail}>{tickets ? `${tickets} fares × ${fmtMoney(bus.fare)} × ${data.pax} · ${fmtMoney(total)} total` : 'Enter a route distance to compare.'}</Text>
              {tickets > 0 && tripCost > 0 && <Text style={styles.detail}>{total < tripCost ? `${fmtMoney(tripCost - total)} less than driving` : `${fmtMoney(total - tripCost)} more than driving`}</Text>}
            </WindowCard>
          ))}
          <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
            <Field style={styles.thirdField} label="Bus name" value={busDraft.name} onChange={(value) => setBusDraft((draft) => ({ ...draft, name: value }))} placeholder="Bus" />
            <Field style={styles.thirdField} label="Fare ($)" value={busDraft.fare} onChange={(value) => setBusDraft((draft) => ({ ...draft, fare: value }))} keyboardType="decimal-pad" />
            <Field style={styles.thirdField} label="Km per fare" value={busDraft.km} onChange={(value) => setBusDraft((draft) => ({ ...draft, km: value }))} keyboardType="decimal-pad" />
          </View>
          <SmallButton label="Add bus fare" onPress={addBus} />
        </Section>
      </View>
      </View>
    </View>
  );

  const renderNav = (isCompact: boolean) => (
    <View style={[styles.twoColumns, isCompact && styles.twoColumnsStacked]}>
      <View style={[styles.column, !isCompact && styles.primaryColumn]}>
        <Section title="Route overview">
          <RouteScene stops={data.nav.stops} carImage={currentCarImage} />
          <Text style={styles.detail}>{data.nav.stops.length === 0 ? 'Add stops below to place them along the route.' : `${data.nav.stops.length} ${data.nav.stops.length === 1 ? 'stop' : 'stops'} plotted · ${data.nav.stops.reduce((sum, stop) => sum + stop.km, 0).toFixed(1)} km total`}</Text>
          <Text style={styles.detail}>Estimated fuel: {navCalc.total.toFixed(1)} L · possible full-tank stops: {navCalc.refuels} · fuel cost: {fmtMoney(navCalc.total * navPriceValue)}</Text>
        </Section>
        <Section title="Conditions">
          <TextLabel>Cargo load</TextLabel>
          <OptionRow value={data.nav.load} options={loadOptions.map(({ id, label }) => ({ id, label }))} onChange={(load) => updateNav('load', load)} />
          <TextLabel>Cruising speed</TextLabel>
          <OptionRow value={data.nav.speed} options={speedOptions.map(({ id, label }) => ({ id, label }))} onChange={(speed) => updateNav('speed', speed)} />
          <SmallButton label={data.nav.ac ? '✓ Air conditioning on' : '□ Air conditioning off'} active={data.nav.ac} onPress={() => updateNav('ac', !data.nav.ac)} />
          <Text style={styles.detail}>Consumption is estimated from terrain, load, speed and A/C.</Text>
        </Section>
      </View>
      <View style={[styles.column, !isCompact && styles.secondaryColumn]}>
        <Section title="Stops">
          {data.nav.stops.map((stop, index) => {
            const leg = navCalc.legs[index];
            return (
              <WindowCard key={stop.id} style={styles.listCard}>
                <View style={styles.inlineBetween}><Text style={styles.itemTitle}>{stop.name}</Text><SmallButton label="Delete" danger onPress={() => updateNav('stops', data.nav.stops.filter((item) => item.id !== stop.id))} /></View>
                <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
                  <Field style={styles.halfField} label="Name" value={stop.name} onChange={(name) => updateNav('stops', data.nav.stops.map((item) => item.id === stop.id ? { ...item, name } : item))} />
                  <Field style={styles.halfField} label="Km from previous" value={stop.km ? String(stop.km) : ''} onChange={(value) => updateNav('stops', data.nav.stops.map((item) => item.id === stop.id ? { ...item, km: numberValue(value) } : item))} keyboardType="decimal-pad" placeholder="0" />
                </View>
                <TextLabel>Terrain</TextLabel>
                <OptionRow value={stop.terrain} options={terrainOptions.map(({ id, label }) => ({ id, label }))} onChange={(terrain) => updateNav('stops', data.nav.stops.map((item) => item.id === stop.id ? { ...item, terrain } : item))} />
                <Text style={styles.detail}>{leg?.terrainLabel} · {leg?.need.toFixed(1)} L · {leg?.refuel ? 'estimated refuel before this stop' : 'no refuel estimated'}{leg?.tooLong ? ' · longer than range between refuels' : ''}</Text>
              </WindowCard>
            );
          })}
          <SmallButton label="＋ Add stop" active onPress={addStop} />
        </Section>
        <Section title="Fuel price">
          <SmallButton label={data.nav.usePrev ? `✓ Use last refuel price (${lastPrice ? fmtMoney(lastPrice) : 'not set'})` : '□ Use last refuel price'} active={data.nav.usePrev} onPress={() => updateNav('usePrev', !data.nav.usePrev)} />
          {!data.nav.usePrev && <Field label="Price per liter ($)" value={navPrice || (data.nav.price ? String(data.nav.price) : '')} onChange={(value) => { setNavPrice(value); updateNav('price', numberValue(value)); }} keyboardType="decimal-pad" placeholder="24.50" />}
        </Section>
      </View>
    </View>
  );

  const renderHistory = (isCompact: boolean) => {
    const tripCount = data.trips.length;
    const totalDistance = data.trips.reduce((total, trip) => total + trip.dist, 0);
    const totalFuelUsed = data.trips.reduce((total, trip) => total + trip.used, 0);
    const totalEstimatedCost = data.trips.reduce((total, trip) => total + trip.cost, 0);
    const measuredTrips = data.trips.filter((trip) => trip.source === 'telemetry');
    return (
    <View style={[styles.twoColumns, isCompact && styles.twoColumnsStacked]}>
      <View style={[styles.column, !isCompact && styles.primaryColumn]}>
        <Section title="Trip summary">
          <Text style={styles.detail}>{data.car.name.trim() || 'Selected vehicle'} · all saved trips</Text>
          <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
            <Metric label="TRIPS" value={String(tripCount)} />
            <Metric label="DISTANCE" value={`${totalDistance.toFixed(1)} km`} />
            <Metric label="FUEL USED" value={`${totalFuelUsed.toFixed(1)} L`} />
          </View>
          <View style={[styles.splitRow, isCompact && styles.splitRowStacked]}>
            <Metric label="EST. FUEL COST" value={fmtMoney(totalEstimatedCost)} />
            <Metric label="AVG. TRIP" value={tripCount ? `${(totalDistance / tripCount).toFixed(1)} km` : '—'} />
            <Metric label="MEASURED" value={String(measuredTrips.length)} />
          </View>
          <Text style={styles.detail}>Fuel use and cost are estimates based on logged trip data. Refuel purchases are listed separately.</Text>
        </Section>
        <Section title="Trips">
          {data.trips.length === 0 ? <Text style={styles.detail}>No trips yet. Enter a route in Trip and start one to save it here.</Text> : data.trips.map((trip) => (
            <WindowCard key={trip.id} style={styles.listCard}>
              <Text style={styles.itemTitle}>{new Date(trip.ts).toLocaleString()} · {trip.dist} km{trip.source === 'telemetry' ? ' · measured' : ''}</Text>
              <Text style={styles.detail}>Level before: {trip.before.toFixed(1)} L ({trip.tank > 0 ? Math.round(trip.before / trip.tank * 100) : 0}%) → after: {trip.after.toFixed(1)} L ({trip.tank > 0 ? Math.round(trip.after / trip.tank * 100) : 0}%)</Text>
              <Text style={styles.detail}>Used {trip.used.toFixed(1)} L · {fmtMoney(trip.cost)} ({fmtMoney(trip.price)}/L) · {trip.mode} driving{trip.durationSec ? ` · ${Math.round(trip.durationSec / 60)} min` : ''}{trip.source === 'telemetry' && trip.dist > 0 ? ` · ${(trip.used / trip.dist * 100).toFixed(1)} L/100 km` : ''}</Text>
            </WindowCard>
          ))}
        </Section>
      </View>
      <View style={[styles.column, !isCompact && styles.secondaryColumn]}>
        <Section title="Refuels">
          {data.fills.length === 0 ? <Text style={styles.detail}>No refuels saved yet.</Text> : data.fills.map((fill) => (
            <WindowCard key={fill.id} style={styles.listCard}>
              <Text style={styles.itemTitle}>{fill.date} · {fill.liters} L</Text>
              <Text style={styles.detail}>{fmtMoney(fill.price)}/L · {fmtMoney(fill.price * fill.liters)} total · level {fill.lvl}%</Text>
            </WindowCard>
          ))}
        </Section>
      </View>
    </View>
    );
  };

  const renderReports = (isCompact: boolean) => (
    <View style={[styles.twoColumns, isCompact && styles.twoColumnsStacked]}>
      <View style={styles.column}>
        <Section title={`Monthly vehicle costs · ${new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`}>
          <Text style={styles.detail}>Cash spending adds recorded refuel purchases and maintenance. Estimated trip fuel use is shown separately to avoid counting fuel twice.</Text>
          {data.vehicles.map((vehicle) => {
            const costs = vehicleCostSummary(vehicle, today().slice(0, 7));
            const budget = vehicle.car.monthlyBudget;
            const budgetDelta = budget > 0 ? budget - costs.monthlyCashSpend : null;
            return <WindowCard key={vehicle.id} style={[styles.costVehicle, vehicle.id === data.activeVehicleId && styles.garageVehicleActive]}>
              <Text style={styles.itemTitle}>{vehicle.car.name.trim() || vehicle.car.type}{vehicle.id === data.activeVehicleId ? ' · ACTIVE' : ''}</Text>
              <Text style={styles.detail}>Fuel {fmtMoney(costs.monthlyFuelSpend)} + maintenance {fmtMoney(costs.monthlyMaintenanceSpend)} = {fmtMoney(costs.monthlyCashSpend)}</Text>
              <Text style={styles.detail}>Budget {budget > 0 ? `${fmtMoney(budget)} · ${budgetDelta! >= 0 ? `${fmtMoney(budgetDelta!)} left` : `${fmtMoney(Math.abs(budgetDelta!))} over`}` : 'not set'}</Text>
            </WindowCard>;
          })}
        </Section>
      </View>
      <View style={styles.column}>
        <Section title="Usage & cost comparison">
          {data.vehicles.map((vehicle) => {
            const costs = vehicleCostSummary(vehicle, today().slice(0, 7));
            return <WindowCard key={vehicle.id} style={[styles.costVehicle, vehicle.id === data.activeVehicleId && styles.garageVehicleActive]}>
              <Text style={styles.itemTitle}>{vehicle.car.name.trim() || vehicle.car.type}</Text>
              <Text style={styles.detail}>This month · {costs.monthlyDistance.toFixed(1)} km · trip fuel estimate {fmtMoney(costs.monthlyUsageCost)}</Text>
              <Text style={styles.detail}>Lifetime · {vehicle.trips.length} trips · {vehicle.trips.reduce((sum, trip) => sum + trip.dist, 0).toFixed(1)} km · {costs.costPerKm == null ? 'log trips to calculate cost/km' : `${fmtMoney(costs.costPerKm)} per km incl. maintenance`}</Text>
              <Text style={styles.detail}>Maintenance records · {(vehicle.maintenance ?? []).length}</Text>
            </WindowCard>;
          })}
          <Text style={styles.detail}>Reports are calculated from records saved on this device. More complete logs make comparisons more useful.</Text>
        </Section>
      </View>
    </View>
  );

  const renderMusic = () => {
    const progress = audioStatus.duration > 0 ? Math.max(0, Math.min(100, audioStatus.currentTime / audioStatus.duration * 100)) : 0;
    const currentTrack = audioTracks[audioStatus.currentIndex] ?? null;
    return (
      <View style={styles.musicContent}>
        <View style={styles.musicDisplay}>
          {currentTrack ? (
            <>
              <Text style={styles.musicNowPlaying}>{audioStatus.isBuffering ? 'LOADING…' : audioStatus.playing ? 'NOW PLAYING' : 'READY'}</Text>
              <Text numberOfLines={2} style={styles.musicTrackName}>{currentTrack.name}</Text>
              <Text style={styles.musicFileHint}>Local playlist · Track {audioStatus.currentIndex + 1} of {audioTracks.length}</Text>
            </>
          ) : (
            <>
              <Text style={styles.musicEmptyTitle}>Windows Media Player</Text>
              <Text style={styles.musicEmptyHint}>Choose Open playlist… and select one or more audio files.</Text>
            </>
          )}
        </View>
        <ScrollView style={styles.musicQueue} contentContainerStyle={styles.musicQueueContent}>
          {audioTracks.map((track, index) => (
            <ClickPressable key={`${track.uri}-${index}`} onPress={() => { audioPlaylist.skipTo(index); audioPlaylist.play(); }} style={[styles.musicQueueItem, index === audioStatus.currentIndex && styles.musicQueueItemActive]}>
              <Text style={styles.musicQueueIndex}>{index === audioStatus.currentIndex && audioStatus.playing ? '>' : String(index + 1).padStart(2, '0')}</Text>
              <Text numberOfLines={1} style={styles.musicQueueTitle}>{track.name}</Text>
            </ClickPressable>
          ))}
          {audioTracks.length === 0 && <Text style={styles.musicQueueEmpty}>Your selected tracks will appear here.</Text>}
        </ScrollView>
        <View style={styles.musicSeekRow}>
          <ClickPressable
            onLayout={(event) => setProgressWidth(event.nativeEvent.layout.width)}
            onPress={(event) => {
              if (audioStatus.duration > 0 && progressWidth > 0) {
                const ratio = Math.max(0, Math.min(1, event.nativeEvent.locationX / progressWidth));
                void audioPlaylist.seekTo(ratio * audioStatus.duration);
              }
            }}
            style={styles.musicProgressTrack}
          ><View style={[styles.musicProgressFill, { width: `${progress}%` }]} /></ClickPressable>
        </View>
        <View style={styles.musicControlStrip}>
          <View style={styles.musicControls}>
            <TransportButton icon={audioStatus.playing ? 'pause' : 'play'} accessibilityLabel={audioStatus.playing ? 'Pause' : 'Play'} onPress={toggleAudioPlayback} />
            <TransportButton icon="stop" accessibilityLabel="Stop" onPress={stopAudio} />
            <TransportButton icon="previous" accessibilityLabel="Previous track" onPress={previousAudioTrack} disabled={audioTracks.length < 2} />
            <TransportButton icon="rewind" accessibilityLabel="Back 15 seconds" onPress={() => skipAudio(-15)} disabled={!currentTrack} />
            <TransportButton icon="forward" accessibilityLabel="Forward 15 seconds" onPress={() => skipAudio(15)} disabled={!currentTrack} />
            <TransportButton icon="next" accessibilityLabel="Next track" onPress={() => audioPlaylist.next()} disabled={audioTracks.length < 2} />
            <TransportButton icon="open" accessibilityLabel="Open playlist" onPress={() => { void chooseAudioTracks(); }} />
          </View>
          <Text style={styles.musicTime}>{formatTime(audioStatus.currentTime)} / {formatTime(audioStatus.duration)}</Text>
        </View>
        <View style={styles.musicVolumeRow}>
          <ClickPressable accessibilityLabel={isMuted ? 'Unmute' : 'Mute'} onPress={() => setIsMuted((muted) => !muted)} style={styles.volumeIconButton}>
            <VolumeGlyph muted={isMuted || audioVolume === 0} />
          </ClickPressable>
          <ClickPressable
            onLayout={(event) => setVolumeWidth(event.nativeEvent.layout.width)}
            onPress={(event) => {
              if (volumeWidth > 0) {
                const nextVolume = Math.max(0, Math.min(1, event.nativeEvent.locationX / volumeWidth));
                setAudioVolume(nextVolume);
                setIsMuted(false);
              }
            }}
            style={styles.volumeTrack}
          >
            <View style={[styles.volumeFill, { width: `${isMuted ? 0 : audioVolume * 100}%` }]} />
            <View style={[styles.volumeThumb, { left: `${isMuted ? 0 : audioVolume * 100}%` }]} />
          </ClickPressable>
          <Text style={styles.volumePercent}>{isMuted ? 0 : Math.round(audioVolume * 100)}%</Text>
          <SmallButton label="Add…" active onPress={() => { void chooseAudioTracks(true); }} />
        </View>
        <View style={styles.musicStatusDisplay}>
          <Text numberOfLines={1} style={styles.musicStatusText}>{currentTrack ? `${audioTracks.length} tracks · ${currentTrack.name}` : 'No audio tracks loaded'}</Text>
        </View>
        {!!audioMessage && <Text style={styles.message}>{audioMessage}</Text>}
      </View>
    );
  };

  const renderPageView = (targetPage: PageId, isCompact: boolean, windowWidth: number) => targetPage === 'car' ? renderCar(isCompact)
    : targetPage === 'fill' ? renderRefuel(isCompact)
      : targetPage === 'trip' ? renderTrip(isCompact, windowWidth)
        : targetPage === 'nav' ? renderNav(isCompact)
          : targetPage === 'music' ? renderMusic()
            : targetPage === 'hist' ? renderHistory(isCompact)
              : targetPage === 'reports' ? renderReports(isCompact)
              : targetPage === 'drive' ? <DriveStylePanel settings={featureSettings} efficiencyKmpl={data.car.kmpl} />
                : targetPage === 'terrain' ? <>{(featureSettings.smoothness || featureSettings.efficientSpeed || featureSettings.stoppedTime || featureSettings.roadRoughness || featureSettings.altitude) && <DriveStylePanel settings={featureSettings} efficiencyKmpl={data.car.kmpl} />}<EnvironmentPanel settings={featureSettings} /></>
                  : targetPage === 'environment' ? <EnvironmentPanel settings={featureSettings} />
                    : targetPage === 'helper' ? renderHelperApp()
                      : <PlatformFeaturePanel page={targetPage as 'automation' | 'shortcuts' | 'alerts'} settings={featureSettings} fuelPercent={fuelPercent} inReserve={isInReserve} />;

  if (!ready || !featureSettingsReady) return <SafeAreaView edges={[]} style={styles.loading}><Text style={styles.detail}>Starting HUB…</Text></SafeAreaView>;

  const tabContentWidth = Math.max(280, sheetWidth - 20);
  // iOS reports logical points rather than screenshot pixels. Keep the
  // two-column property-sheet layout until the app window is genuinely narrow.
  const tabIsCompact = tabContentWidth < 500;

  return (
    <ClickSoundContext.Provider value={playClick}>
      <SafeAreaView edges={[]} style={styles.safe}>
        <View onLayout={(event) => setSheetWidth(event.nativeEvent.layout.width)} style={styles.propertySheetShell}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.propertyTabScroller}
            contentContainerStyle={styles.propertyTabRow}>
            {pageList.map((item) => {
              const selected = item.id === page;
              return (
                <ClickPressable
                  key={item.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => { setPage(item.id); setMessage(''); }}
                  style={[styles.propertyTab, selected && styles.propertyTabSelected]}>
                  <PageIcon id={item.id} size={18} />
                  <Text style={[styles.propertyTabLabel, selected && styles.propertyTabLabelSelected]}>{item.label}</Text>
                </ClickPressable>
              );
            })}
          </ScrollView>

          <View style={styles.propertyTabPanel}>
            <ScrollView style={styles.mainScroll} contentContainerStyle={styles.mainContent} keyboardShouldPersistTaps="handled">
              {renderPageView(page, tabIsCompact, tabContentWidth)}
              {!!message && page !== 'trip' && page !== 'fill' && <Text style={styles.message}>{message}</Text>}
            </ScrollView>
          </View>

          <View style={[styles.statusBar, tabIsCompact && styles.statusBarCompact]}>
            <Text style={[styles.statusText, tabIsCompact && styles.statusTextCompact]}>Fuel: {fuelLiters == null ? '--' : `${fuelLiters.toFixed(1)} L${fuelPercent == null ? '' : ` · ${fuelPercent}% left`}`}</Text>
            <Text style={[styles.statusText, tabIsCompact && styles.statusTextCompact]}>{tabIsCompact ? 'Odo:' : 'Odometer:'} {data.car.odo > 0 ? `${data.car.odo.toLocaleString()} km` : '--'}</Text>
          </View>

          {vehicleToDelete && (
            <View style={styles.confirmOverlay}>
              <View accessibilityRole="alert" style={styles.confirmWindow}>
                <View style={styles.confirmTitleBar}><Text style={styles.confirmTitle}>Remove vehicle</Text></View>
                <Text style={styles.confirmText}>
                  Delete {vehicleToDelete.car.name.trim() || vehicleToDelete.car.type}, including its fuel balance, refuels and trip history?
                  {data.vehicles.length === 1 ? ' A blank vehicle profile will remain so you can add another car.' : ''}
                </Text>
                <View style={styles.optionRow}>
                  <SmallButton label="Cancel" onPress={() => setVehicleToDelete(null)} />
                  <SmallButton label="Remove vehicle" danger active onPress={deleteVehicle} />
                </View>
              </View>
            </View>
          )}
        </View>
        <VirtualFilePicker
          visible={virtualPickerMode !== null}
          language="en"
          title={virtualPickerMode === 'audio' || virtualPickerMode === 'audio-append' ? 'Open Audio from C:\\' : 'Open Image from C:\\'}
          extensions={virtualPickerMode === 'audio' || virtualPickerMode === 'audio-append' ? ['.mp3', '.m4a', '.aac', '.wav', '.caf', '.flac'] : ['.png', '.jpg', '.jpeg', '.webp', '.heic']}
          multiple={virtualPickerMode === 'audio' || virtualPickerMode === 'audio-append'}
          onCancel={() => setVirtualPickerMode(null)}
          onPick={(picked) => void acceptVirtualFiles([picked])}
          onPickMany={(picked) => void acceptVirtualFiles(picked)}
        />
      </SafeAreaView>
    </ClickSoundContext.Provider>
  );

  /* Legacy nested-desktop renderer retained temporarily below for migration safety.
     It is unreachable and will be removed after the tabbed layout has been verified. */
  // eslint-disable-next-line no-unreachable
  return (
    <ClickSoundContext.Provider value={playClick}>
    <SafeAreaView edges={[]} style={styles.safe}>
      <StatusBar hidden />
      <View style={styles.outer}>
        <View onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          // The left inset is covered by the black notch strip; keep the right
          // safe-area width available to desktop windows so they can reach the edge.
          const usableWidth = Math.max(180, width - insets.left - 6);
          setDesktopBounds({ width: usableWidth, height });
          desktopBoundsRef.current = { width: usableWidth, height };
          setWindowFrames((frames) => Object.fromEntries(Object.entries(frames).map(([id, frame]) => {
            if (!frame || frame.maximized) return [id, frame];
            const frameWidth = Math.min(frame.width, usableWidth - 6);
            const frameHeight = Math.min(frame.height, Math.max(150, height - 53));
            return [id, { ...frame, x: Math.max(3, Math.min(frame.x, usableWidth - frameWidth - 3)), y: Math.max(3, Math.min(frame.y, height - frameHeight - 47)), width: frameWidth, height: frameHeight }];
          })) as Partial<Record<PageId, WindowFrame>>);
          ensureWindowFrame(page, usableWidth, height);
        }} style={[styles.desktopArea, { paddingLeft: insets.left + 3, paddingRight: 3 }]}>
          {openedPages.filter((id) => !minimizedPages.includes(id)).map((windowPage) => {
            const windowInfo = pageList.find((item) => item.id === windowPage)!;
            const windowFrame = windowFrames[windowPage] ?? initialWindowFrame(desktopBounds.width, desktopBounds.height);
            const windowLayer = windowOrder.indexOf(windowPage) + 1;
            const isCompact = windowFrame.width < 560;
            const contentWidth = windowFrame.maximized ? Math.max(180, desktopBounds.width - 6) : windowFrame.width;
            const windowView = renderPageView(windowPage, isCompact, contentWidth);
            const windowFeatureOptions = featureOptions.filter((option) => option.page === windowPage);
            return <View key={windowPage} onTouchStart={() => focusWindow(windowPage)} style={[styles.window, { zIndex: windowLayer, elevation: windowLayer }, (() => {
            const frame = windowFrame ?? initialWindowFrame(desktopBounds.width, desktopBounds.height);
            return frame.maximized ? { left: 3, top: 3, width: Math.max(180, desktopBounds.width - 6), height: Math.max(150, desktopBounds.height - 53) } : { left: frame.x, top: frame.y, width: frame.width, height: frame.height };
          })()] }>
            <View style={styles.titleBar}>
              <View pointerEvents="none" style={styles.titleGradient}>
                {['#000080', '#001b91', '#0039a6', '#0759b5', '#1674c4', '#318bd0', '#5aa5dc'].map((color) => (
                  <View key={color} style={[styles.titleGradientBand, { backgroundColor: color }]} />
                ))}
              </View>
              <View style={styles.titleBarContent}>
                <View onTouchStart={() => focusWindow(windowPage)} {...windowGestureResponders[windowPage].drag.panHandlers} style={styles.windowDragHandle}>
                  {windowPage === 'car' ? <Image source={currentCarImage} resizeMode="contain" style={styles.titleCar} /> : <PageIcon id={windowPage} size={26} />}
                  <Text numberOfLines={1} style={styles.titleText}>{windowInfo.title}</Text>
                </View>
                {!isCompact && <Text style={styles.fuelPercent}>{fuelPercent == null ? '--' : `${fuelPercent}%`} LEFT</Text>}
                <ClickPressable accessibilityRole="button" accessibilityLabel="Minimize window" onPress={() => minimizeWindow(windowPage)} style={styles.captionButton}><Text style={styles.captionText}>_</Text></ClickPressable>
                <ClickPressable accessibilityRole="button" accessibilityLabel={windowFrame?.maximized ? 'Restore window' : 'Maximize window'} onPress={() => toggleMaximizeWindow(windowPage)} style={styles.captionButton}><Text style={styles.captionText}>{windowFrame?.maximized ? '❐' : '□'}</Text></ClickPressable>
                <ClickPressable accessibilityRole="button" accessibilityLabel="Change window size" onPress={() => cycleWindowSize(windowPage)} style={styles.captionButton}><View style={styles.sizeCycleIcon}><View style={styles.sizeCycleStrokeOne} /><View style={styles.sizeCycleStrokeTwo} /><View style={styles.sizeCycleStrokeThree} /></View></ClickPressable>
                <ClickPressable accessibilityRole="button" accessibilityLabel="Close window" onPress={() => closeWindow(windowPage)} style={styles.captionButton}><Text style={styles.captionText}>×</Text></ClickPressable>
              </View>
            </View>
            <View style={styles.appMenuBar}>
              {(['file'] as const).map((menu) => (
                <ClickPressable key={menu} accessibilityRole="button" accessibilityState={{ expanded: windowMenu === menu && page === windowPage }} onPress={() => { setStartMenuOpen(false); setWindowMenu((open) => open === menu && page === windowPage ? null : menu); }} style={[styles.appMenuButton, windowMenu === menu && page === windowPage && styles.appMenuButtonActive]}>
                  <Text style={styles.appMenuText}>File</Text>
                </ClickPressable>
              ))}
            </View>
            {windowMenu && page === windowPage && <View style={styles.windowMenuDropdown}>
              {windowMenu === 'file' && <>
                {windowPage === 'helper' ? <>
                  <Text style={styles.dropdownGroupTitle}>HUB HELPER</Text>
                  <ClickPressable onPress={toggleHelper} style={styles.featureMenuRow}><Text style={styles.featureToggleBox}>{featureSettings.helperEnabled ? '✓' : '□'}</Text><Text style={styles.featureToggleLabel}>{featureSettings.helperEnabled ? 'Disable advice' : 'Enable advice'}</Text></ClickPressable>
                  <ClickPressable onPress={() => closeWindow(windowPage)} style={styles.dropdownItem}><Text style={styles.dropdownIcon}>×</Text><Text style={styles.dropdownLabel}>Close HUB Helper</Text></ClickPressable>
                </> : windowFeatureOptions.length > 0 ? <>
                  <Text style={styles.dropdownGroupTitle}>{windowInfo.title.toUpperCase()} · OPTIONS</Text>
                  {windowFeatureOptions.map((option) => <ClickPressable key={option.key} accessibilityRole="button" accessibilityLabel={`${option.label}, ${featureSettings[option.key] ? 'enabled' : 'disabled'}`} onPress={() => toggleFeature(option.key)} style={styles.featureMenuRow}>
                    <Text style={styles.featureToggleBox}>{featureSettings[option.key] ? '✓' : '□'}</Text>
                    <Text style={styles.featureToggleLabel}>{option.label}</Text>
                  </ClickPressable>)}
                </> : <>
                  <Text style={styles.dropdownGroupTitle}>{windowInfo.title.toUpperCase()}</Text>
                  {windowPage === 'car' && <>
                    <ClickPressable onPress={() => openPage('fill')} style={styles.dropdownItem}><Text style={styles.dropdownIcon}>▤</Text><Text style={styles.dropdownLabel}>Open Refuel</Text></ClickPressable>
                    <ClickPressable onPress={() => openPage('alerts')} style={styles.dropdownItem}><Text style={styles.dropdownIcon}>♢</Text><Text style={styles.dropdownLabel}>Fuel alerts & widgets</Text></ClickPressable>
                  </>}
                  {windowPage === 'fill' && <ClickPressable onPress={() => openPage('car')} style={styles.dropdownItem}><Text style={styles.dropdownIcon}>▣</Text><Text style={styles.dropdownLabel}>Vehicle properties</Text></ClickPressable>}
                  {windowPage === 'trip' && <>
                    <ClickPressable onPress={() => openPage('drive')} style={styles.dropdownItem}><Text style={styles.dropdownIcon}>↗</Text><Text style={styles.dropdownLabel}>Driving style options</Text></ClickPressable>
                    <ClickPressable onPress={() => openPage('hist')} style={styles.dropdownItem}><Text style={styles.dropdownIcon}>◷</Text><Text style={styles.dropdownLabel}>Trip history</Text></ClickPressable>
                  </>}
                  {windowPage === 'nav' && <ClickPressable onPress={() => openPage('terrain')} style={styles.dropdownItem}><Text style={styles.dropdownIcon}>▥</Text><Text style={styles.dropdownLabel}>Road & elevation options</Text></ClickPressable>}
                  {windowPage === 'music' && <>
                    <ClickPressable onPress={() => { void chooseAudioTracks(); setWindowMenu(null); }} style={styles.dropdownItem}><Text style={styles.dropdownIcon}>♫</Text><Text style={styles.dropdownLabel}>Open playlist…</Text></ClickPressable>
                    <ClickPressable onPress={() => { void chooseAudioTracks(true); setWindowMenu(null); }} style={styles.dropdownItem}><Text style={styles.dropdownIcon}>＋</Text><Text style={styles.dropdownLabel}>Add tracks…</Text></ClickPressable>
                    <ClickPressable onPress={() => { audioPlaylist.clear(); setAudioTracks([]); setWindowMenu(null); }} style={styles.dropdownItem}><Text style={styles.dropdownIcon}>×</Text><Text style={styles.dropdownLabel}>Clear playlist</Text></ClickPressable>
                    <ClickPressable onPress={() => setClickSoundEnabled((enabled) => !enabled)} style={styles.dropdownItem}><Text style={styles.dropdownIcon}>{clickSoundEnabled ? '✓' : '□'}</Text><Text style={styles.dropdownLabel}>Click sounds: {clickSoundEnabled ? 'On' : 'Off'}</Text></ClickPressable>
                  </>}
                  {windowPage === 'hist' && <ClickPressable onPress={() => openPage('trip')} style={styles.dropdownItem}><Text style={styles.dropdownIcon}>⌖</Text><Text style={styles.dropdownLabel}>Plan a trip</Text></ClickPressable>}
                </>}
              </>}
            </View>}
            <ScrollView style={styles.mainScroll} contentContainerStyle={styles.mainContent} keyboardShouldPersistTaps="handled">
              {windowView}
              {!!message && page === windowPage && windowPage !== 'trip' && windowPage !== 'fill' && <Text style={styles.message}>{message}</Text>}
            </ScrollView>
            <View style={[styles.statusBar, isCompact && styles.statusBarCompact]}>
              <Text style={[styles.statusText, isCompact && styles.statusTextCompact]}>Fuel: {fuelLiters == null ? '--' : `${fuelLiters.toFixed(1)} L`}</Text>
              <Text style={[styles.statusText, isCompact && styles.statusTextCompact]}>{isCompact ? 'Odo:' : 'Odometer:'} {data.car.odo > 0 ? `${data.car.odo.toLocaleString()} km` : '--'}</Text>
            </View>
            <View onTouchStart={() => focusWindow(windowPage)} {...windowGestureResponders[windowPage].resize.panHandlers} accessibilityRole="adjustable" accessibilityLabel="Resize window" style={styles.windowResizeHandle}><Text style={styles.resizeGrip}>◢</Text></View>
                      </View>;
          })}
          {featureSettings.helperEnabled && <ClickPressable accessibilityRole="button" accessibilityLabel="Open HUB Helper advice" onPress={() => { setHelpOpen((open) => !open); setSuggestionOpen(false); setSelectedHelpQuestion(null); }} style={[styles.helperLauncher, { right: insets.right + 10, bottom: 54 }]}>
            <Image source={helpMascot} resizeMode="cover" style={styles.helperLauncherIcon} />
          </ClickPressable>}
          {helpOpen && <View accessibilityLiveRegion="polite" style={[styles.helpBubble, { right: insets.right + 10, bottom: 105, width: Math.min(380, Math.max(240, windowWidth - insets.left - 28)) }]}>
            <View style={styles.helpBubbleHeader}>
              <Image source={helpMascot} resizeMode="cover" style={styles.helpMascot} />
              <View style={styles.helpBubbleHeading}>
                <Text style={styles.helpBubbleTitle}>HUB Helper</Text>
                <Text style={styles.helpBubblePage}>Advice for {advicePageInfo.label}</Text>
              </View>
              <ClickPressable accessibilityRole="button" accessibilityLabel="Close HUB Helper advice" onPress={() => setHelpOpen(false)} style={styles.helpClose}>
                <Text style={styles.helpCloseText}>×</Text>
              </ClickPressable>
            </View>
            {featureSettings.helperEnabled ? <ScrollView style={styles.helpBubbleScroll} contentContainerStyle={styles.helpBubbleScrollContent} showsVerticalScrollIndicator keyboardShouldPersistTaps="handled">
              <Text style={styles.helpBubbleText}>{selectedHelpQuestion == null ? helperAdviceForPage : helpQuestions[advicePage][selectedHelpQuestion!]?.answer ?? helperAdviceForPage}</Text>
              <Text style={styles.helpQuestionHeading}>Ask about {advicePageInfo.label}</Text>
              <View style={styles.helpQuestionList}>{helpQuestions[advicePage].map((item, index) => <ClickPressable key={item.question} accessibilityRole="button" onPress={() => setSelectedHelpQuestion(index)} style={[styles.helpQuestionButton, selectedHelpQuestion === index && styles.helpQuestionButtonActive]}><Text style={styles.helpQuestionText}>{item.question}</Text></ClickPressable>)}</View>
            </ScrollView> : <Text style={styles.helpBubbleText}>HUB Helper is turned off. Turn it on to receive advice for the app you are using.</Text>}
            <View style={styles.helpBubbleActions}>
              <SmallButton label={featureSettings.helperEnabled ? 'Disable advice' : 'Enable advice'} active={!featureSettings.helperEnabled} onPress={toggleHelper} />
              <SmallButton label="Close" onPress={() => setHelpOpen(false)} />
            </View>
          </View>}
          {suggestionOpen && !helpOpen && featureSettings.helperEnabled && <View pointerEvents="none" style={[styles.helpSuggestion, { right: insets.right + 10, bottom: 105 }]}>
            <Image source={helpMascot} resizeMode="cover" style={styles.suggestionMascot} />
            <View style={styles.suggestionBody}><Text style={styles.helpSuggestionTitle}>Hey!</Text><Text style={styles.helpSuggestionText}>{suggestionAdvice}</Text></View>
          </View>}
        </View>
        {insets.left > 0 && <View pointerEvents="none" style={[styles.notchBlackBand, { width: insets.left }]} />}
        <View style={[styles.taskbar, { paddingLeft: insets.left + 4 }]}>
          {insets.left > 0 && <View pointerEvents="none" style={[styles.taskbarNotchMask, { width: insets.left }]} />}
          <ClickPressable onPress={() => { setWindowMenu(null); setHelpOpen(false); setStartMenuOpen((open) => !open); }} style={[styles.tab, styles.startButton, compactTaskbar && styles.startButtonCompact, startMenuOpen && styles.activeTab, styles.taskbarForeground]}>
            <Image source={startIcon} resizeMode="contain" style={styles.startIcon} />
            <Text style={styles.startLabel}>Start</Text>
          </ClickPressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.taskbarTabs, styles.taskbarForeground]} contentContainerStyle={styles.taskbarTabList}>
            {openedPages.map((id) => {
              const item = pageList.find((entry) => entry.id === id)!;
              const active = id === page && !minimizedPages.includes(id);
              return <ClickPressable key={id} accessibilityRole="button" accessibilityLabel={`${active ? 'Minimize' : 'Open'} ${item.label}`} onPress={() => {
                if (active) minimizeWindow(id);
                else {
                  setMinimizedPages((minimized) => minimized.filter((minimizedId) => minimizedId !== id));
                  focusWindow(id);
                  setLastAppPage(id);
                }
                setStartMenuOpen(false); setWindowMenu(null); setHelpOpen(false); setSuggestionOpen(false); setSelectedHelpQuestion(null);
              }} style={[styles.tab, styles.appTaskbarTab, compactTaskbar && styles.compactTab, active && styles.activeTab]}>
                <PageIcon id={id} size={21} />
                {!compactTaskbar && <Text numberOfLines={1} style={styles.tabText}>{item.label}</Text>}
              </ClickPressable>;
            })}
          </ScrollView>
          {!compactTaskbar && <View style={[styles.clock, styles.taskbarForeground, { marginRight: Math.max(12, insets.right + 18) }]}><Text style={styles.clockText}>{new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text></View>}
        </View>
        {startMenuOpen && (
          <View style={[styles.startMenu, { left: insets.left + 3 }]}>
            <View style={styles.startMenuBrand}><Text style={styles.startMenuBrandText}>HUB 98</Text></View>
            <ScrollView style={styles.startMenuItems} contentContainerStyle={styles.startMenuItemsContent}>
              {visiblePageList.map((item) => (
                <ClickPressable key={item.id} onPress={() => openPage(item.id)} style={[styles.startMenuItem, page === item.id && styles.startMenuItemActive]}>
                  <PageIcon id={item.id} size={22} />
                  <Text style={[styles.startMenuLabel, page === item.id && styles.startMenuLabelActive]}>{item.label}</Text>
                </ClickPressable>
              ))}
            </ScrollView>
          </View>
        )}
        {vehicleToDelete && (
          <View style={styles.confirmOverlay}>
            <View accessibilityRole="alert" style={styles.confirmWindow}>
              <View style={styles.confirmTitleBar}><Text style={styles.confirmTitle}>Remove vehicle</Text></View>
              <Text style={styles.confirmText}>
                Delete {vehicleToDelete!.car.name.trim() || vehicleToDelete!.car.type}, including its fuel balance, refuels and trip history?
                {data.vehicles.length === 1 ? ' A blank vehicle profile will remain so you can add another car.' : ''}
              </Text>
              <View style={styles.optionRow}>
                <SmallButton label="Cancel" onPress={() => setVehicleToDelete(null)} />
                <SmallButton label="Remove vehicle" danger active onPress={deleteVehicle} />
              </View>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
    </ClickSoundContext.Provider>
  );
}

function PropertyKey({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.propertyKey}>
      <View style={[styles.propertyDot, { backgroundColor: color }]} />
      <Text style={styles.propertyKeyText}>{label}</Text>
    </View>
  );
}

function FuelBattery({ fuel, capacity, tripUse, noRefuel = false, onGoRefuel }: { fuel: number; capacity: number; tripUse: number; noRefuel?: boolean; onGoRefuel?: () => void }) {
  const cells = 20;
  const safeCapacity = capacity > 0 ? capacity : 1;
  const currentCells = fuel > 0 ? Math.max(1, Math.min(cells, Math.round(fuel / safeCapacity * cells))) : 0;
  const remainingCells = Math.min(currentCells, Math.round(Math.max(0, fuel - tripUse) / safeCapacity * cells));
  const percent = capacity > 0 ? Math.round(fuel / capacity * 100) : 0;
  return (
    <View style={styles.batteryPanel}>
      <View style={styles.batteryRow}>
        <View style={styles.batteryShell}>
          <View style={styles.batteryInner}>
            {Array.from({ length: cells }, (_, index) => (
              <View key={index} style={[styles.batteryCell, index < remainingCells ? styles.batteryCellGreen : index < currentCells ? styles.batteryCellOrange : styles.batteryCellEmpty]} />
            ))}
            <View style={styles.batteryReserve} />
          </View>
        </View>
        <View style={styles.batteryTerminal} />
      </View>
      <Text style={styles.batteryPercent}>{percent}% left</Text>
      <Text style={styles.batteryCaption}>{noRefuel ? 'No refuel recorded · refuel to set fuel level' : `Now ${fuel.toFixed(1)} L (${percent}%)`}</Text>
      {noRefuel && onGoRefuel && <SmallButton label="Open Refuel" active onPress={onGoRefuel} />}
      <View style={styles.batteryLegend}>
        <PropertyKey color="#22b14c" label="Fuel left" />
        <PropertyKey color="#ff8c1a" label="Trip use" />
        <View style={styles.propertyKey}><View style={styles.reserveLegendMark} /><Text style={styles.propertyKeyText}>10% reserve</Text></View>
      </View>
    </View>
  );
}

function RouteScene({ stops, carImage }: { stops: Stop[]; carImage: number | { uri: string } }) {
  return (
    <View style={styles.routeScene}>
      <View style={styles.routeSkyBand} />
      <View style={styles.routeCloudOne} />
      <View style={styles.routeCloudTwo} />
      <View style={styles.routeSun} />
      <View style={[styles.routeMountain, styles.routeMountainFarLeft]} />
      <View style={[styles.routeMountain, styles.routeMountainFarRight]} />
      <View style={[styles.routeMountain, styles.routeMountainSnow]} />
      <View style={[styles.routeHill, styles.routeHillLeft]} />
      <View style={[styles.routeHill, styles.routeHillRight]} />
      <View style={styles.routeGrass} />
      <View style={styles.routeRoad}>
        <View style={styles.routeLane} />
      </View>
      <Image source={carImage} resizeMode="contain" style={styles.routeCar} />
      <View style={styles.routeStartPole}><View style={styles.routeStartFlag} /><Text style={styles.routeMarkerCaption}>START</Text></View>
      {stops.map((stop, index) => {
        const left = `${Math.min(88, 17 + ((index + 1) / (stops.length + 1)) * 70)}%` as const;
        return (
          <View key={stop.id} style={[styles.routeStopMarker, { left }]}>
            <View style={[styles.routeStopFlag, index === stops.length - 1 && styles.routeDestinationFlag]} />
            <View style={styles.routeStopPole} />
            <Text numberOfLines={1} style={styles.routeMarkerCaption}>{stop.name || `Stop ${index + 1}`}</Text>
          </View>
        );
      })}
      <View style={styles.routeBorder} />
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <WindowCard style={styles.metric}><Text style={styles.metricLabel}>{label}</Text><Text numberOfLines={1} style={styles.metricValue}>{value}</Text></WindowCard>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.teal },
  loading: { flex: 1, backgroundColor: palette.teal, alignItems: 'center', justifyContent: 'center' },
  propertySheetShell: { flex: 1, padding: 8, backgroundColor: palette.silver },
  propertyTabScroller: { flexGrow: 0, marginBottom: -2, zIndex: 2 },
  propertyTabRow: { alignItems: 'flex-end', paddingHorizontal: 3, paddingTop: 2 },
  propertyTab: { minHeight: 31, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, marginRight: 2, backgroundColor: palette.silver, borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: '#555555', borderBottomColor: '#555555' },
  propertyTabSelected: { minHeight: 35, paddingTop: 6, paddingBottom: 8, marginBottom: -2, borderBottomColor: palette.silver, zIndex: 4 },
  propertyTabLabel: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 12 },
  propertyTabLabelSelected: { fontFamily: 'MSW98UIBold' },
  propertyTabPanel: { flex: 1, minHeight: 0, backgroundColor: palette.silver, borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: '#555555', borderBottomColor: '#555555', zIndex: 1 },
  outer: { flex: 1, backgroundColor: palette.teal, position: 'relative' },
  desktopArea: { flex: 1, minHeight: 0, position: 'relative', paddingHorizontal: 3, paddingTop: 3, paddingBottom: 44 },
  window: { minWidth: 0, minHeight: 0, maxWidth: 1400, padding: 3, backgroundColor: palette.silver, borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black, position: 'absolute' },
  titleBar: { minHeight: 37, backgroundColor: '#000080', position: 'relative', overflow: 'hidden' },
  titleGradient: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  titleGradientBand: { flex: 1 },
  titleBarContent: { flex: 1, minHeight: 37, paddingHorizontal: 7, flexDirection: 'row', alignItems: 'center', gap: 5 },
  windowDragHandle: { flex: 1, minWidth: 0, height: 37, flexDirection: 'row', alignItems: 'center', gap: 6 },
  titleCar: { width: 29, height: 27 },
  currentPageIcon: { width: 29, color: palette.white, textAlign: 'center', fontFamily: 'MSW98UIBold', fontSize: 22 },
  titleText: { flex: 1, color: palette.white, fontFamily: 'MSW98UIBold', fontSize: 19 },
  fuelPercent: { color: palette.white, fontFamily: 'MSW98UIBold', fontSize: 15 },
  captionButton: { width: 30, height: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.silver, borderTopWidth: 2, borderLeftWidth: 2, borderRightWidth: 2, borderBottomWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black },
  captionText: { color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 18, lineHeight: 21 },
  sizeCycleIcon: { width: 14, height: 14, position: 'relative', borderRightWidth: 2, borderBottomWidth: 2, borderColor: palette.black },
  sizeCycleStrokeOne: { position: 'absolute', right: 1, bottom: 3, width: 8, height: 2, backgroundColor: palette.black, transform: [{ rotate: '-45deg' }] },
  sizeCycleStrokeTwo: { position: 'absolute', right: 1, bottom: 6, width: 5, height: 2, backgroundColor: palette.black, transform: [{ rotate: '-45deg' }] },
  sizeCycleStrokeThree: { position: 'absolute', right: 1, bottom: 9, width: 2, height: 2, backgroundColor: palette.black },
  windowResizeHandle: { position: 'absolute', right: -1, bottom: -1, width: 34, height: 34, alignItems: 'flex-end', justifyContent: 'flex-end', zIndex: 20 },
  resizeGrip: { color: '#555', fontFamily: 'MSW98UIBold', fontSize: 15, lineHeight: 18 },
  appMenuBar: { height: 27, flexDirection: 'row', alignItems: 'stretch', backgroundColor: palette.silver, borderBottomWidth: 1, borderBottomColor: '#777' },
  appMenuButton: { minWidth: 48, paddingHorizontal: 9, justifyContent: 'center' },
  appMenuButtonActive: { backgroundColor: '#d4d4d4', borderWidth: 1, borderTopColor: '#777', borderLeftColor: '#777', borderRightColor: palette.white, borderBottomColor: palette.white },
  appMenuText: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 13 },
  windowMenuDropdown: { position: 'absolute', top: 67, left: 4, width: 190, maxHeight: '75%', padding: 4, backgroundColor: palette.silver, borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black, zIndex: 25, elevation: 12 },
  dropdownGroupTitle: { paddingHorizontal: 6, paddingTop: 5, paddingBottom: 2, color: palette.navy, fontFamily: 'MSW98UIBold', fontSize: 10 },
  dropdownItem: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 6 },
  dropdownItemActive: { backgroundColor: '#d9e6f5' },
  dropdownIcon: { width: 19, color: palette.navy, textAlign: 'center', fontFamily: 'MSW98UIBold', fontSize: 15 },
  dropdownMascot: { width: 22, height: 22, borderWidth: 1, borderColor: palette.black },
  dropdownItemDisabled: { opacity: 0.5 },
  dropdownLabel: { flex: 1, color: palette.black, fontFamily: 'MSW98UI', fontSize: 13 },
  dropdownHint: { paddingHorizontal: 6, paddingVertical: 5, color: '#444', fontFamily: 'MSW98UI', fontSize: 11 },
  dropdownDivider: { height: 1, marginVertical: 3, backgroundColor: '#888' },
  featureMenuRow: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 6, paddingVertical: 3 },
  mainScroll: { flex: 1, minHeight: 0 },
  mainContent: { flexGrow: 1, paddingHorizontal: 9, paddingTop: 18, paddingBottom: 9, gap: 18 },
  tripLayout: { gap: 18 },
  twoColumns: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  twoColumnsStacked: { flexDirection: 'column', width: '100%', alignItems: 'stretch' },
  refuelLayout: { width: '100%' },
  column: { flex: 1, minWidth: 0, gap: 18 },
  primaryColumn: { flex: 1.18 },
  secondaryColumn: { flex: 0.82 },
  garageList: { gap: 5 },
  garageVehicle: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 5 },
  garageVehicleActive: { backgroundColor: '#d9e6f5', borderColor: palette.navy },
  garageVehicleInfo: { flex: 1, minWidth: 0, gap: 2 },
  costVehicle: { gap: 3, padding: 6 },
  checklistInfo: { flex: 1, minWidth: 0, gap: 2 },
  section: { position: 'relative', marginTop: 8, paddingHorizontal: 8, paddingTop: 14, paddingBottom: 8, borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: '#6c6c6c', borderBottomColor: '#6c6c6c', gap: 7 },
  sectionHeading: { position: 'absolute', left: 8, top: -12, maxWidth: '92%', paddingHorizontal: 5, backgroundColor: palette.silver, zIndex: 2 },
  sectionHeadingText: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 16 },
  card: { padding: 8, backgroundColor: palette.silver, borderWidth: 2, borderTopColor: '#777777', borderLeftColor: '#777777', borderRightColor: palette.white, borderBottomColor: palette.white },
  label: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 14 },
  field: { minWidth: 0, gap: 3, marginBottom: 3 },
  input: { minHeight: 39, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: palette.white, color: palette.black, fontFamily: 'MSW98UI', fontSize: 17, borderWidth: 2, borderTopColor: '#777777', borderLeftColor: '#777777', borderRightColor: palette.white, borderBottomColor: palette.white },
  dateInputButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateGlyph: { color: palette.navy, fontFamily: 'MSW98UIBold', fontSize: 17 },
  splitRow: { flexDirection: 'row', gap: 7, alignItems: 'flex-start' },
  splitRowStacked: { flexDirection: 'column', width: '100%', alignItems: 'stretch' },
  halfField: { flex: 1, minWidth: 0 },
  thirdField: { flex: 1, minWidth: 0 },
  typeSelector: { minHeight: 39, flexDirection: 'row', alignItems: 'center', gap: 5 },
  typeValue: { flex: 1, color: palette.black, textAlign: 'center', fontFamily: 'MSW98UIBold', fontSize: 17 },
  typeValueLong: { fontSize: 12 },
  sedanDesignLabel: { flexShrink: 1, fontSize: 12 },
  smallButton: { minHeight: 38, paddingHorizontal: 10, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.silver, borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black },
  smallButtonIcon: { width: 20, height: 20 },
  smallButtonActive: { borderTopColor: palette.black, borderLeftColor: palette.black, borderRightColor: palette.white, borderBottomColor: palette.white, backgroundColor: '#d4d4d4' },
  disabledButton: { opacity: 0.55 },
  dangerButton: { minHeight: 30, paddingHorizontal: 7, borderTopColor: '#ffaaaa', borderLeftColor: '#ffaaaa', borderRightColor: palette.red, borderBottomColor: palette.red },
  confirmOverlay: { ...StyleSheet.absoluteFill, zIndex: 20, alignItems: 'center', justifyContent: 'center', padding: 18, backgroundColor: 'rgba(0,0,0,0.58)' },
  confirmWindow: { width: '100%', maxWidth: 430, padding: 3, gap: 12, backgroundColor: palette.silver, borderWidth: 3, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black },
  confirmTitleBar: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 8, backgroundColor: palette.title },
  confirmTitle: { color: palette.white, fontFamily: 'MSW98UIBold', fontSize: 16 },
  confirmText: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 15, lineHeight: 21, paddingHorizontal: 8 },
  buttonText: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 14 },
  buttonTextActive: { fontFamily: 'MSW98UIBold' },
  dangerText: { color: '#8b0000' },
  optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  scanCard: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, padding: 7, backgroundColor: '#d6d6d6', borderWidth: 2, borderTopColor: '#777777', borderLeftColor: '#777777', borderRightColor: palette.white, borderBottomColor: palette.white },
  scanDescription: { flex: 1, minWidth: 150, gap: 2 },
  scanReview: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 7 },
  scanThumbnail: { width: 74, height: 54, backgroundColor: palette.silver, borderWidth: 1, borderColor: palette.black },
  scanReviewText: { flex: 1, minWidth: 0, gap: 2 },
  ocrText: { color: palette.muted, fontFamily: 'MSW98UI', fontSize: 11 },
  vehicleStage: { minHeight: 150, alignItems: 'center', justifyContent: 'center', padding: 7, backgroundColor: palette.teal, borderWidth: 2, borderTopColor: '#666666', borderLeftColor: '#666666', borderRightColor: palette.white, borderBottomColor: palette.white },
  vehicleDiagram: { width: '100%', maxWidth: 470, aspectRatio: 2.1, alignSelf: 'center', position: 'relative', overflow: 'visible' },
  vehicleDiagramImage: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  vehicleCalloutLineOuter: { position: 'absolute', height: 5, backgroundColor: palette.black, zIndex: 1 },
  vehicleCalloutLine: { position: 'absolute', height: 2, backgroundColor: '#ffe600', zIndex: 2 },
  vehicleCalloutPoint: { position: 'absolute', width: 14, height: 14, backgroundColor: '#ffe600', borderWidth: 2, borderColor: palette.black, zIndex: 4 },
  vehicleCalloutLabel: { position: 'absolute', height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, backgroundColor: '#ffe600', borderWidth: 2, borderColor: palette.black, zIndex: 3 },
  vehicleCalloutText: { color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 10, textAlign: 'center' },
  stageText: { marginTop: 3, color: palette.white, fontFamily: 'MSW98UI', fontSize: 13 },
  propertyKey: { minWidth: '45%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  propertyDot: { width: 11, height: 11, borderRadius: 6, borderWidth: 1, borderColor: palette.black },
  propertyKeyText: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 12, flexShrink: 1 },
  batteryPanel: { gap: 5, padding: 7, borderWidth: 2, borderTopColor: '#777777', borderLeftColor: '#777777', borderRightColor: palette.white, borderBottomColor: palette.white },
  batteryRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 3 },
  batteryShell: { flex: 1, height: 50, padding: 5, backgroundColor: palette.black, borderWidth: 3, borderTopColor: '#555555', borderLeftColor: '#555555', borderRightColor: palette.white, borderBottomColor: palette.white },
  batteryInner: { flex: 1, position: 'relative', flexDirection: 'row', gap: 3, padding: 3, backgroundColor: palette.black, borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: '#777777', borderBottomColor: '#777777' },
  batteryCell: { flex: 1, minWidth: 2 },
  batteryCellGreen: { backgroundColor: '#22b14c' },
  batteryCellOrange: { backgroundColor: '#ff8c1a' },
  batteryCellEmpty: { backgroundColor: palette.black },
  batteryReserve: { position: 'absolute', left: '10%', top: 0, bottom: 0, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: palette.white, zIndex: 2 },
  batteryTerminal: { width: 10, height: 24, marginLeft: -1, backgroundColor: palette.silver, borderWidth: 2, borderLeftWidth: 0, borderColor: palette.black },
  batteryPercent: { color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 28 },
  batteryCaption: { color: palette.muted, fontFamily: 'MSW98UI', fontSize: 14 },
  batteryLegend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 3 },
  reserveLegendMark: { width: 3, height: 12, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: palette.black },
  metric: { flex: 1, minWidth: 78, minHeight: 57, padding: 6, justifyContent: 'space-between' },
  metricLabel: { color: palette.muted, fontFamily: 'MSW98UI', fontSize: 11 },
  metricValue: { color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 16, marginTop: 3 },
  detail: { color: palette.muted, fontFamily: 'MSW98UI', fontSize: 13 },
  valueText: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 16 },
  readOnly: { minHeight: 39, justifyContent: 'center', paddingHorizontal: 8, backgroundColor: '#e1e1e1', borderWidth: 2, borderTopColor: '#777777', borderLeftColor: '#777777', borderRightColor: palette.white, borderBottomColor: palette.white },
  resultBox: { padding: 8, borderWidth: 2, borderColor: palette.black },
  resultGood: { backgroundColor: '#b7e9bd' },
  resultWarn: { backgroundColor: '#fff1a8' },
  resultText: { color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 15 },
  debugGaugeRow: { flexDirection: 'row', justifyContent: 'space-evenly', gap: 8, paddingVertical: 3 },
  telemetryCluster: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5, padding: 6, backgroundColor: '#101820', borderWidth: 3, borderTopColor: '#555555', borderLeftColor: '#555555', borderRightColor: palette.white, borderBottomColor: palette.white },
  telemetryClusterNarrow: { flexDirection: 'column', alignItems: 'stretch' },
  telemetryMetricsRow: { flexDirection: 'row', gap: 6, marginTop: 6 },
  debugGaugeColumn: { flexGrow: 0, flexShrink: 0, alignItems: 'center', gap: 3 },
  debugGaugeLabel: { color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 12, letterSpacing: 1 },
  debugGaugeLabelCompact: { fontSize: 10 },
  debugGaugeFace: { position: 'relative', alignItems: 'center', justifyContent: 'center', backgroundColor: '#202020', borderWidth: 3, borderTopColor: '#555555', borderLeftColor: '#555555', borderRightColor: palette.white, borderBottomColor: palette.white },
  debugGaugeTick: { position: 'absolute', width: 2, height: 8, backgroundColor: '#ffe03b' },
  debugNeedlePivot: { position: 'absolute', width: 0, height: 0, zIndex: 2 },
  debugNeedle: { position: 'absolute', left: -1, bottom: 0, width: 2, backgroundColor: '#ff4b38' },
  debugNeedleCap: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: palette.white, borderWidth: 2, borderColor: palette.black, zIndex: 3 },
  debugGaugeValue: { color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 13 },
  debugGaugeValueCompact: { fontSize: 11 },
  debugScene: { height: 154, overflow: 'hidden', position: 'relative', backgroundColor: '#168b88', borderWidth: 2, borderTopColor: '#666666', borderLeftColor: '#666666', borderRightColor: palette.white, borderBottomColor: palette.white },
  debugSceneInCluster: { flex: 1, minWidth: 95, height: 152, borderWidth: 1 },
  debugSceneNarrow: { flex: 0, width: '100%', minWidth: 0 },
  debugSkyline: { position: 'absolute', left: 0, right: 0, top: 0, height: '58%', backgroundColor: '#30a9a1' },
  debugRoad: { position: 'absolute', left: -12, right: -12, bottom: 15, height: 43, justifyContent: 'center', overflow: 'hidden', backgroundColor: '#484848', borderTopWidth: 2, borderBottomWidth: 2, borderColor: '#2a2a2a' },
  debugRoadMarks: { flexDirection: 'row', alignItems: 'center', gap: 22, width: 500 },
  debugRoadDash: { width: 28, height: 4, backgroundColor: '#ffe03b' },
  debugCarShadow: { position: 'absolute', left: '15%', right: '15%', bottom: 52, height: 10, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.35)' },
  debugCar: { position: 'absolute', left: 0, right: 0, bottom: 47, height: 68, alignItems: 'center', justifyContent: 'center' },
  debugCarImage: { width: 112, height: 68 },
  mfdCenterCaption: { position: 'absolute', left: 0, right: 0, bottom: 3, color: palette.white, textAlign: 'center', fontFamily: 'MSW98UIBold', fontSize: 8, letterSpacing: 1 },
  musicContent: { flex: 1, gap: 4 },
  musicMenu: { minHeight: 25, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', backgroundColor: palette.silver, borderBottomWidth: 1, borderBottomColor: '#777777' },
  musicMenuItem: { minHeight: 24, justifyContent: 'center', paddingHorizontal: 7 },
  musicMenuText: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 13 },
  musicDisplay: { flex: 1, minHeight: 110, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 9, backgroundColor: '#050505', borderWidth: 2, borderTopColor: '#666666', borderLeftColor: '#666666', borderRightColor: palette.white, borderBottomColor: palette.white },
  musicNowPlaying: { color: '#31d7ff', fontFamily: 'MSW98UIBold', fontSize: 13, letterSpacing: 1 },
  musicTrackName: { maxWidth: '95%', color: palette.white, textAlign: 'center', fontFamily: 'MSW98UIBold', fontSize: 20 },
  musicFileHint: { color: '#aaaaaa', textAlign: 'center', fontFamily: 'MSW98UI', fontSize: 12 },
  musicEmptyTitle: { color: palette.white, fontFamily: 'MSW98UIBold', fontSize: 18 },
  musicEmptyHint: { color: '#aaaaaa', textAlign: 'center', fontFamily: 'MSW98UI', fontSize: 13 },
  musicQueue: { height: 88, flexGrow: 0, backgroundColor: '#111111', borderWidth: 2, borderTopColor: '#666666', borderLeftColor: '#666666', borderRightColor: palette.white, borderBottomColor: palette.white },
  musicQueueContent: { padding: 3, gap: 2 },
  musicQueueItem: { minHeight: 25, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 5, backgroundColor: '#d0d0d0' },
  musicQueueItemActive: { backgroundColor: '#a8c6ec' },
  musicQueueIndex: { width: 25, color: palette.navy, fontFamily: 'MSW98UIBold', fontSize: 11 },
  musicQueueTitle: { flex: 1, color: palette.black, fontFamily: 'MSW98UI', fontSize: 12 },
  musicQueueEmpty: { padding: 10, color: '#aaaaaa', fontFamily: 'MSW98UI', fontSize: 12 },
  musicSeekRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  musicProgressTrack: { flex: 1, height: 12, padding: 2, backgroundColor: '#101010', borderWidth: 2, borderTopColor: '#777777', borderLeftColor: '#777777', borderRightColor: palette.white, borderBottomColor: palette.white },
  musicProgressFill: { height: '100%', backgroundColor: '#1a9fff' },
  musicSeekKnob: { width: 22, color: palette.black, textAlign: 'center', fontFamily: 'MSW98UIBold', fontSize: 18 },
  musicControlStrip: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  musicControls: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  transportButton: { width: 36, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.silver, borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black },
  transportParts: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 0 },
  transportBars: { flexDirection: 'row', gap: 4 },
  transportBar: { width: 4, height: 15, backgroundColor: palette.black },
  transportEdge: { width: 2, height: 15, marginHorizontal: 1, backgroundColor: palette.black },
  transportStop: { width: 11, height: 11, backgroundColor: palette.black },
  transportTriangleRight: { width: 0, height: 0, borderTopWidth: 8, borderBottomWidth: 8, borderLeftWidth: 11, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: palette.black },
  transportTriangleLeft: { width: 0, height: 0, borderTopWidth: 8, borderBottomWidth: 8, borderRightWidth: 11, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderRightColor: palette.black },
  transportFolder: { width: 18, height: 14, justifyContent: 'flex-end' },
  transportFolderTab: { position: 'absolute', left: 1, top: 0, width: 8, height: 4, backgroundColor: palette.black },
  transportFolderBody: { width: 18, height: 11, backgroundColor: palette.black, borderTopWidth: 2, borderTopColor: '#333333' },
  musicTime: { minWidth: 90, color: palette.black, textAlign: 'right', fontFamily: 'MSW98UI', fontSize: 12 },
  musicVolumeRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 3 },
  volumeIconButton: { width: 30, height: 28, alignItems: 'center', justifyContent: 'center' },
  volumeGlyph: { width: 26, height: 22, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  volumeSpeaker: { width: 5, height: 8, marginLeft: 2, backgroundColor: palette.black },
  volumeCone: { width: 0, height: 0, borderTopWidth: 7, borderBottomWidth: 7, borderRightWidth: 9, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderRightColor: palette.black },
  volumeWaveSmall: { width: 7, height: 12, marginLeft: 2, borderRightWidth: 2, borderRightColor: palette.black, borderTopRightRadius: 8, borderBottomRightRadius: 8 },
  volumeWaveLarge: { width: 8, height: 18, marginLeft: 0, borderRightWidth: 2, borderRightColor: palette.black, borderTopRightRadius: 10, borderBottomRightRadius: 10 },
  volumeTrack: { flex: 1, height: 20, justifyContent: 'center', paddingHorizontal: 2, backgroundColor: '#d4d4d4', borderWidth: 2, borderTopColor: '#777777', borderLeftColor: '#777777', borderRightColor: palette.white, borderBottomColor: palette.white },
  volumeFill: { height: 5, backgroundColor: palette.navy },
  volumeThumb: { position: 'absolute', top: 1, width: 12, height: 17, marginLeft: -6, backgroundColor: palette.silver, borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black },
  volumePercent: { width: 36, color: palette.black, textAlign: 'right', fontFamily: 'MSW98UI', fontSize: 11 },
  musicStatusDisplay: { minHeight: 21, justifyContent: 'center', paddingHorizontal: 7, backgroundColor: '#050505', borderWidth: 2, borderTopColor: '#777777', borderLeftColor: '#777777', borderRightColor: palette.white, borderBottomColor: palette.white },
  musicStatusText: { color: palette.white, fontFamily: 'MSW98UI', fontSize: 12 },
  listCard: { gap: 3 },
  itemTitle: { color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 16 },
  inlineBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  message: { color: palette.navy, fontFamily: 'MSW98UIBold', fontSize: 14, paddingHorizontal: 3 },
  routeScene: { height: 205, overflow: 'hidden', position: 'relative', backgroundColor: '#6da9df', borderWidth: 1, borderColor: '#555555' },
  routeSkyBand: { position: 'absolute', left: 0, right: 0, top: '45%', height: '22%', backgroundColor: '#8bbce4' },
  routeSun: { position: 'absolute', width: 48, height: 48, right: '10%', top: 15, borderRadius: 24, backgroundColor: '#ffe24b' },
  routeCloudOne: { position: 'absolute', left: '12%', top: 34, width: 64, height: 19, backgroundColor: palette.white },
  routeCloudTwo: { position: 'absolute', left: '49%', top: 55, width: 72, height: 19, backgroundColor: palette.white },
  routeMountain: { position: 'absolute', bottom: 70, width: 0, height: 0, borderLeftWidth: 70, borderRightWidth: 70, borderBottomWidth: 83, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#8da4c2' },
  routeMountainFarLeft: { left: '3%', transform: [{ scale: 0.83 }] },
  routeMountainFarRight: { right: '3%', transform: [{ scale: 0.8 }] },
  routeMountainSnow: { left: '34%', borderLeftWidth: 83, borderRightWidth: 83, borderBottomWidth: 111, borderBottomColor: '#7d6e5b' },
  routeHill: { position: 'absolute', bottom: 70, width: 0, height: 0, borderLeftWidth: 67, borderRightWidth: 67, borderBottomWidth: 65, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#318f39' },
  routeHillLeft: { left: '8%' },
  routeHillRight: { right: '8%', borderBottomColor: '#3c9844' },
  routeGrass: { position: 'absolute', left: 0, right: 0, bottom: 60, height: 27, backgroundColor: '#318f39' },
  routeRoad: { position: 'absolute', left: 0, right: 0, bottom: 23, height: 38, backgroundColor: '#4b4b4b', justifyContent: 'center' },
  routeLane: { height: 3, width: '100%', borderTopWidth: 3, borderColor: '#ffdf38', borderStyle: 'dashed' },
  routeCar: { position: 'absolute', width: 62, height: 40, left: '7%', bottom: 22, zIndex: 3 },
  routeStartPole: { position: 'absolute', left: '2%', bottom: 56, height: 48, width: 38, alignItems: 'flex-start', zIndex: 4 },
  routeStartFlag: { width: 23, height: 14, backgroundColor: '#15b945', borderWidth: 2, borderColor: palette.black },
  routeStopMarker: { position: 'absolute', bottom: 56, height: 52, width: 78, alignItems: 'center', zIndex: 4, marginLeft: -9 },
  routeStopFlag: { width: 26, height: 15, backgroundColor: '#ffe600', borderWidth: 2, borderColor: palette.black },
  routeDestinationFlag: { backgroundColor: '#ef4444' },
  routeStopPole: { width: 3, height: 22, backgroundColor: palette.black },
  routeMarkerCaption: { maxWidth: 76, paddingHorizontal: 2, backgroundColor: palette.silver, color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 9, borderWidth: 1, borderColor: palette.black },
  routeBorder: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)' },
  statusBar: { minHeight: 22, flexDirection: 'row', alignItems: 'center', gap: 20, paddingHorizontal: 7, borderTopWidth: 1, borderTopColor: palette.white },
  statusBarCompact: { gap: 8, paddingHorizontal: 4 },
  statusText: { flex: 1, color: palette.black, fontFamily: 'MSW98UI', fontSize: 12 },
  statusTextCompact: { fontSize: 10 },
  taskbar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 46, flexDirection: 'row', alignItems: 'stretch', gap: 4, padding: 4, backgroundColor: palette.silver, borderTopWidth: 2, borderTopColor: palette.white, borderBottomWidth: 2, borderBottomColor: '#686868', zIndex: 15, elevation: 8 },
  notchBlackBand: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#000000', zIndex: 1 },
  taskbarNotchMask: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#000000', zIndex: 1 },
  taskbarForeground: { position: 'relative', zIndex: 2 },
  taskbarTabs: { flex: 1, minWidth: 0, marginHorizontal: 2 },
  taskbarTabList: { flexDirection: 'row', alignItems: 'stretch', gap: 4 },
  appTaskbarTab: { minWidth: 82, maxWidth: 145, flex: 0, flexDirection: 'row', justifyContent: 'center', gap: 5, paddingHorizontal: 7 },
  startButton: { flex: 0, width: 82, flexDirection: 'row', gap: 5, justifyContent: 'center' },
  startButtonCompact: { width: 76, gap: 4 },
  startIcon: { width: 24, height: 24 },
  startLabel: { color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 15 },
  startMenu: { position: 'absolute', bottom: 46, left: 3, width: 260, maxHeight: '82%', flexDirection: 'row', backgroundColor: palette.silver, borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black, zIndex: 20, elevation: 8 },
  startMenuBrand: { width: 34, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 9, backgroundColor: palette.navy },
  startMenuBrandText: { color: palette.white, fontFamily: 'MSW98UIBold', fontSize: 14, transform: [{ rotate: '-90deg' }] },
  startMenuItems: { flex: 1, minHeight: 0, padding: 4 },
  startMenuItemsContent: { gap: 2, paddingBottom: 4 },
  startMenuSectionTitle: { marginTop: 7, marginBottom: 2, paddingHorizontal: 6, color: palette.navy, fontFamily: 'MSW98UIBold', fontSize: 11 },
  featureToggleRow: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 7, backgroundColor: '#d7d7d7', borderWidth: 1, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: '#777', borderBottomColor: '#777' },
  featureToggleBox: { width: 18, color: palette.navy, textAlign: 'center', fontFamily: 'MSW98UIBold', fontSize: 15 },
  featureToggleLabel: { flex: 1, color: palette.black, fontFamily: 'MSW98UI', fontSize: 12 },
  startMenuItem: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 7 },
  startMenuItemActive: { backgroundColor: '#000080' },
  startMenuIcon: { width: 22, color: palette.black, textAlign: 'center', fontFamily: 'MSW98UIBold', fontSize: 17 },
  startMenuLabel: { flex: 1, color: palette.black, fontFamily: 'MSW98UI', fontSize: 14 },
  startMenuLabelActive: { color: palette.white },
  helpBubble: { position: 'absolute', right: 7, bottom: 30, width: '90%', maxWidth: 380, maxHeight: '72%', padding: 8, gap: 6, backgroundColor: '#fff3a6', borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black, zIndex: 34, elevation: 12 },
  helpBubbleHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  helpBubbleScroll: { flexShrink: 1, minHeight: 0 },
  helpBubbleScrollContent: { gap: 7, paddingBottom: 3 },
  helpMascot: { width: 58, height: 56, borderWidth: 1, borderColor: palette.black },
  helpBubbleHeading: { flex: 1, gap: 2 },
  helpBubbleTitle: { color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 16 },
  helpBubblePage: { color: palette.navy, fontFamily: 'MSW98UIBold', fontSize: 13 },
  helpClose: { width: 27, height: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.silver, borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black },
  helpCloseText: { color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 21, lineHeight: 23 },
  helpBubbleText: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 14, lineHeight: 20 },
  helpQuestionHeading: { marginTop: 1, color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 13 },
  helpQuestionList: { gap: 4 },
  helpQuestionButton: { minHeight: 30, justifyContent: 'center', paddingHorizontal: 7, paddingVertical: 4, backgroundColor: '#fff9ce', borderWidth: 1, borderTopColor: '#c6b84e', borderLeftColor: '#c6b84e', borderRightColor: palette.white, borderBottomColor: palette.white },
  helpQuestionButtonActive: { backgroundColor: '#ffec75', borderTopColor: palette.black, borderLeftColor: palette.black, borderRightColor: '#fff7c0', borderBottomColor: '#fff7c0' },
  helpQuestionText: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 13 },
  helpBubbleTail: { position: 'absolute', right: 12, bottom: -8, width: 14, height: 14, backgroundColor: '#fff3a6', borderRightWidth: 2, borderBottomWidth: 2, borderColor: palette.black, transform: [{ rotate: '45deg' }] },
  helpSuggestion: { position: 'absolute', right: 12, bottom: 30, width: '78%', maxWidth: 300, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, gap: 7, backgroundColor: '#fff3a6', borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black, zIndex: 30, elevation: 10 },
  suggestionMascot: { width: 31, height: 31, borderWidth: 1, borderColor: palette.black },
  suggestionBody: { flex: 1, gap: 2 },
  helpSuggestionTitle: { color: palette.navy, fontFamily: 'MSW98UIBold', fontSize: 14 },
  helpSuggestionText: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 12, lineHeight: 16 },
  helperAppContent: { flex: 1, minHeight: 0, justifyContent: 'flex-start', padding: 4 },
  helperAppCard: { gap: 9, padding: 12, backgroundColor: '#fff3a6' },
  helperAppMascot: { width: 52, height: 52, borderWidth: 2, borderColor: palette.black },
  helperLauncher: { position: 'absolute', right: 8, bottom: 28, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffe84a', borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black, zIndex: 35, elevation: 12 },
  helperLauncherIcon: { width: 32, height: 32, borderWidth: 1, borderColor: palette.black },
  helpBubbleActions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 6 },
  tab: { flex: 1, minWidth: 0, paddingHorizontal: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: palette.silver, borderWidth: 2, borderTopColor: palette.white, borderLeftColor: palette.white, borderRightColor: palette.black, borderBottomColor: palette.black },
  compactTab: { flex: 0, width: 39, paddingHorizontal: 2 },
  activeTab: { borderTopColor: palette.black, borderLeftColor: palette.black, borderRightColor: palette.white, borderBottomColor: palette.white, backgroundColor: '#d0d0d0' },
  tabIcon: { color: palette.black, fontFamily: 'MSW98UIBold', fontSize: 17 },
  tabText: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 13 },
  clock: { minWidth: 53, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: palette.silver, borderWidth: 2, borderTopColor: '#777777', borderLeftColor: '#777777', borderRightColor: palette.white, borderBottomColor: palette.white },
  clockText: { color: palette.black, fontFamily: 'MSW98UI', fontSize: 12 },
});
