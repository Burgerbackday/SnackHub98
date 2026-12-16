import { SoundPressable } from '../../components/sound-pressable';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Accelerometer, Barometer } from 'expo-sensors';
import * as Location from 'expo-location';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

type FeatureSettings = {
  smoothness: boolean; efficientSpeed: boolean; stoppedTime: boolean; roadRoughness: boolean;
  altitude: boolean; weather: boolean; compass: boolean; autoTrips: boolean;
  vehicleBluetooth: boolean; fuelStopPrompt: boolean; siriShortcuts: boolean;
  reserveAlerts: boolean; lockWidgets: boolean;
};

type DriveLog = { id: number; date: string; distanceKm: number; durationSec: number; stoppedSec: number; harshEvents: number; bumps: number; score: number; extraFuelL: number; ascentM?: number; descentM?: number };
const DRIVE_LOGS_KEY = 'hub_measured_drive_logs_v1';
const ink = '#171717';
const navy = '#000080';
const paper = '#c0c0c0';

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.panel}><Text style={styles.panelTitle}>{title}</Text>{children}</View>;
}

function ActionButton({ title, active, onPress }: { title: string; active?: boolean; onPress: () => void }) {
  return <SoundPressable accessibilityRole="button" onPress={onPress} style={[styles.button, active && styles.buttonActive]}><Text style={styles.buttonText}>{title}</Text></SoundPressable>;
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes} min ${Math.floor(seconds % 60)} s`;
}

function distanceKm(a: Location.LocationObjectCoords, b: Location.LocationObjectCoords) {
  const radians = (value: number) => value * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const n = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(n), Math.sqrt(1 - n));
}

export function DriveStylePanel({ settings, efficiencyKmpl }: { settings: FeatureSettings; efficiencyKmpl: number }) {
  const [active, setActive] = useState(false);
  const [speed, setSpeed] = useState<number | null>(null);
  const [distance, setDistance] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [stopped, setStopped] = useState(0);
  const [events, setEvents] = useState(0);
  const [bumps, setBumps] = useState(0);
  const [ascentM, setAscentM] = useState(0);
  const [descentM, setDescentM] = useState(0);
  const [sensorMessage, setSensorMessage] = useState('Start a measured trip to enable foreground sensors.');
  const [logs, setLogs] = useState<DriveLog[]>([]);
  const lastLocation = useRef<Location.LocationObject | null>(null);
  const lastMotionEvent = useRef(0);
  const previousAcceleration = useRef<{ x: number; y: number } | null>(null);
  const previousRelativeAltitude = useRef<number | null>(null);
  const startedAt = useRef(0);

  useEffect(() => { AsyncStorage.getItem(DRIVE_LOGS_KEY).then((value) => { if (value) setLogs(JSON.parse(value) as DriveLog[]); }).catch(() => undefined); }, []);

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    let locationSubscription: Location.LocationSubscription | null = null;
    let accelerationSubscription: ReturnType<typeof Accelerometer.addListener> | null = null;
    let barometerSubscription: ReturnType<typeof Barometer.addListener> | null = null;
    const initialize = async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (permission.status !== 'granted') { setSensorMessage('Location permission is needed for speed and distance; motion estimates can still be recorded.'); }
        if (permission.status === 'granted') {
          locationSubscription = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 1000, distanceInterval: 3 }, (location) => {
            const previous = lastLocation.current;
            if (previous) {
              const delta = distanceKm(previous.coords, location.coords);
              if (delta > 0.002 && delta < 0.2 && (location.coords.speed ?? 0) > 0.8) setDistance((value) => value + delta);
            }
            lastLocation.current = location;
            const kmh = location.coords.speed == null || location.coords.speed < 0 ? null : location.coords.speed * 3.6;
            setSpeed(kmh);
            const sampleSeconds = previous ? Math.max(0, Math.min(5, location.timestamp - previous.timestamp) / 1000) : 0;
            setElapsed((value) => value + sampleSeconds);
            if (kmh != null && kmh < 3) setStopped((value) => value + sampleSeconds);
            setSensorMessage(kmh == null ? 'GPS is connected; waiting for a reliable speed sample.' : 'Measuring with iPhone GPS and motion sensors while HUB is open.');
          });
        }
        if (await Accelerometer.isAvailableAsync()) {
          Accelerometer.setUpdateInterval(120);
          accelerationSubscription = Accelerometer.addListener(({ x, y, z }) => {
            const dynamicMagnitude = Math.abs(Math.sqrt(x * x + y * y + z * z) - 1);
            const now = Date.now();
            const previous = previousAcceleration.current;
            if (previous && Math.max(Math.abs(x - previous.x), Math.abs(y - previous.y)) > 0.42 && now - lastMotionEvent.current > 1200) {
              lastMotionEvent.current = now;
              setEvents((value) => value + 1);
            }
            if (dynamicMagnitude > 0.32 && now - lastMotionEvent.current > 700) { lastMotionEvent.current = now; setBumps((value) => value + 1); }
            previousAcceleration.current = { x, y };
          });
        }
        if (await Barometer.isAvailableAsync()) {
          barometerSubscription = Barometer.addListener(({ relativeAltitude }) => {
            if (relativeAltitude == null) return;
            const previous = previousRelativeAltitude.current;
            previousRelativeAltitude.current = relativeAltitude;
            if (previous == null) return;
            const delta = relativeAltitude - previous;
            if (Math.abs(delta) > 1) {
              if (delta > 0) setAscentM((value) => value + delta);
              else setDescentM((value) => value - delta);
            }
          });
        }
      } catch {
        if (!cancelled) setSensorMessage('Could not start sensors. Check location permission and try again.');
      }
    };
    void initialize();
    return () => { cancelled = true; locationSubscription?.remove(); accelerationSubscription?.remove(); barometerSubscription?.remove(); };
  }, [active]);

  const start = () => {
    lastLocation.current = null;
    previousAcceleration.current = null;
    previousRelativeAltitude.current = null;
    startedAt.current = Date.now();
    lastMotionEvent.current = 0;
    setDistance(0); setElapsed(0); setStopped(0); setEvents(0); setBumps(0); setAscentM(0); setDescentM(0); setSpeed(null); setActive(true);
    setSensorMessage('Requesting access to motion and location sensors…');
  };
  const finish = () => {
    const score = Math.max(0, 100 - events * 5 - bumps * 3);
    const estimatedUse = efficiencyKmpl > 0 ? distance / efficiencyKmpl : 0;
    const log: DriveLog = { id: Date.now(), date: new Date().toLocaleString(), distanceKm: distance, durationSec: elapsed || (Date.now() - startedAt.current) / 1000, stoppedSec: stopped, harshEvents: events, bumps, score, extraFuelL: estimatedUse * (100 - score) / 500, ascentM, descentM };
    const next = [log, ...logs].slice(0, 20);
    setLogs(next); void AsyncStorage.setItem(DRIVE_LOGS_KEY, JSON.stringify(next)).catch(() => undefined);
    setActive(false); setSensorMessage('Trip summary saved on this iPhone.');
  };
  const estimatedEfficiency = speed != null && speed > 90 && efficiencyKmpl > 0 ? efficiencyKmpl / (1 + Math.min(0.45, (speed - 90) * 0.007)) : efficiencyKmpl;

  return <ScrollView contentContainerStyle={styles.content}>
    <Panel title="MEASURED TRIP">
      <Text style={styles.body}>{sensorMessage}</Text>
      <ActionButton title={active ? 'Finish trip & save summary' : 'Start measured trip'} active={active} onPress={active ? finish : start} />
      <View style={styles.metrics}>
        {settings.smoothness && <Metric label="SMOOTHNESS" value={active ? `${Math.max(0, 100 - events * 5 - bumps * 3)}/100` : '—'} />}
        {settings.efficientSpeed && <Metric label="SPEED" value={speed == null ? '— km/h' : `${Math.round(speed)} km/h`} />}
        {settings.stoppedTime && <Metric label="STOPPED" value={formatDuration(stopped)} />}
        {settings.roadRoughness && <Metric label="ROAD SHOCKS" value={String(bumps)} />}
        {settings.altitude && <Metric label="CLIMB / DROP" value={`${Math.round(ascentM)} / ${Math.round(descentM)} m`} />}
        <Metric label="DISTANCE" value={`${distance.toFixed(1)} km`} />
        <Metric label="TRIP TIME" value={formatDuration(elapsed)} />
      </View>
      {settings.efficientSpeed && speed != null && speed > 90 && efficiencyKmpl > 0 && <Text style={styles.note}>Above 90 km/h, estimated efficiency is about {estimatedEfficiency.toFixed(1)} km/L versus {efficiencyKmpl.toFixed(1)} km/L at the baseline. Model only; not read from the car computer.</Text>}
      {settings.smoothness && <Text style={styles.note}>Estimated extra fuel: {(efficiencyKmpl > 0 ? (distance / efficiencyKmpl) * (100 - Math.max(0, 100 - events * 5 - bumps * 3)) / 500 : 0).toFixed(2)} L. The score and fuel impact are approximate phone-sensor estimates.</Text>}
      <Text style={styles.note}>Keep the phone secured. Measurements run only while this screen is active; GPS and motion readings depend on phone placement and reception.</Text>
    </Panel>
    {logs.length > 0 && <Panel title="RECENT MEASURED TRIPS">{logs.slice(0, 5).map((log) => <View key={log.id} style={styles.logRow}><Text style={styles.body}>{log.date}</Text><Text style={styles.note}>{log.distanceKm.toFixed(1)} km · smoothness {log.score}/100 · stopped {formatDuration(log.stoppedSec)} · climb/drop {Math.round(log.ascentM ?? 0)}/{Math.round(log.descentM ?? 0)} m · est. extra {log.extraFuelL.toFixed(2)} L</Text></View>)}</Panel>}
  </ScrollView>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <View style={styles.metric}><Text style={styles.metricLabel}>{label}</Text><Text style={styles.metricValue}>{value}</Text></View>;
}

export function EnvironmentPanel({ settings }: { settings: FeatureSettings }) {
  const [weather, setWeather] = useState('Waiting for location…');
  const [heading, setHeading] = useState<number | null>(null);
  const [gpsAltitude, setGpsAltitude] = useState<number | null>(null);
  const [pressure, setPressure] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let cancelled = false;
    let headingSubscription: Location.LocationSubscription | null = null;
    let barometerSubscription: ReturnType<typeof Barometer.addListener> | null = null;
    const initialize = async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== 'granted') { setMessage('Allow location access to use weather and compass.'); return; }
        const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (cancelled) return;
        setGpsAltitude(location.coords.altitude);
        if (settings.weather) {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${location.coords.latitude}&longitude=${location.coords.longitude}&current=temperature_2m,precipitation,wind_speed_10m&timezone=auto`;
          const response = await fetch(url);
          if (!response.ok) throw new Error('Weather unavailable');
          const payload = await response.json() as { current?: { temperature_2m?: number; precipitation?: number; wind_speed_10m?: number } };
          if (!cancelled && payload.current) setWeather(`${payload.current.temperature_2m ?? '—'}°C · rain ${payload.current.precipitation ?? '—'} mm · wind ${payload.current.wind_speed_10m ?? '—'} km/h`);
        }
        if (settings.compass) headingSubscription = await Location.watchHeadingAsync((value) => setHeading(value.trueHeading >= 0 ? value.trueHeading : value.magHeading));
      } catch { if (!cancelled) setMessage('Could not load location-based readings. Check reception and try again.'); }
    };
    void initialize();
    if (settings.altitude) {
      void Barometer.isAvailableAsync().then((available) => {
        if (available && !cancelled) barometerSubscription = Barometer.addListener(({ pressure: value }) => setPressure(value));
      }).catch(() => undefined);
    }
    return () => { cancelled = true; headingSubscription?.remove(); barometerSubscription?.remove(); };
  }, [settings.altitude, settings.compass, settings.weather]);

  return <ScrollView contentContainerStyle={styles.content}>
    {settings.weather && <Panel title="LOCAL WEATHER"><Text style={styles.metricValue}>{weather}</Text><Text style={styles.note}>Online estimate near the current location. Weather is not measured by the car and does not yet modify the fuel estimate.</Text></Panel>}
    {settings.compass && <Panel title="TRIP HEADING"><Text style={styles.heroValue}>{heading == null ? '—' : `${Math.round(heading)}°`}</Text><Text style={styles.body}>Compass heading relative to true north when available.</Text></Panel>}
    {settings.altitude && <Panel title="ALTITUDE & ELEVATION"><Metric label="GPS ALTITUDE" value={gpsAltitude == null ? '— m' : `${Math.round(gpsAltitude)} m`} /><Metric label="AIR PRESSURE" value={pressure == null ? '— hPa' : `${pressure.toFixed(1)} hPa`} /><Text style={styles.note}>Pressure is shown as a reference; trip elevation gain needs a continuous measured trip and is not yet accumulated here.</Text></Panel>}
    {!!message && <Text style={styles.note}>{message}</Text>}
  </ScrollView>;
}

export function PlatformFeaturePanel({ page, settings, fuelPercent, inReserve }: { page: 'automation' | 'shortcuts' | 'alerts'; settings: FeatureSettings; fuelPercent: number | null; inReserve: boolean }) {
  const rows = page === 'automation' ? [
    ['Auto-detect trips', settings.autoTrips, 'Requires background motion permission and a native background task; this build does not start trips in the background.'],
    ['Identify car by Bluetooth', settings.vehicleBluetooth, 'Requires a native Bluetooth integration and pairing permission.'],
    ['Fuel station prompt', settings.fuelStopPrompt, 'Requires background location plus a fuel-station place search; no refuel is saved automatically.'],
  ] as const : page === 'shortcuts' ? [
    ['Siri Shortcuts', settings.siriShortcuts, 'Requires native iOS App Intents. The setting is remembered, but Siri actions are not registered by this build.'],
  ] as const : [
    ['Reserve alerts', settings.reserveAlerts, 'HUB can show an in-app reserve reminder from the saved estimate. It is not a live tank sensor.'],
    ['Lock-screen widgets', settings.lockWidgets, 'Requires a native widget extension. Widgets are not bundled in this build.'],
  ] as const;
  return <ScrollView contentContainerStyle={styles.content}>
    {page === 'alerts' && settings.reserveAlerts && <Panel title="CURRENT FUEL STATUS"><Text style={styles.body}>{fuelPercent == null ? 'No fuel estimate saved yet.' : inReserve ? `⚠ RESERVE · ${fuelPercent}% estimated fuel remaining. Refuel before a long drive.` : `${fuelPercent}% estimated fuel remaining · above the 10% reserve threshold.`}</Text><Text style={styles.note}>This reminder uses the saved estimate; it is not a live tank sensor or a system notification.</Text></Panel>}
    <Panel title={page === 'automation' ? 'AUTOMATION SETUP' : page === 'shortcuts' ? 'SIRI & SHORTCUTS' : 'ALERTS & WIDGETS'}>
      {rows.map(([label, enabled, detail]) => <View key={label} style={styles.logRow}><Text style={styles.featureTitle}>{enabled ? '✓ ' : '○ '}{label}</Text><Text style={styles.note}>{enabled ? 'Enabled in HUB preferences. ' : 'Disabled. '}{detail}</Text></View>)}
    </Panel>
  </ScrollView>;
}

const styles = StyleSheet.create({
  content: { gap: 8, padding: 5, paddingBottom: 10 },
  panel: { gap: 6, padding: 8, backgroundColor: paper, borderWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightColor: '#555', borderBottomColor: '#555' },
  panelTitle: { color: navy, fontFamily: 'MSW98UIBold', fontSize: 15 },
  body: { color: ink, fontFamily: 'MSW98UI', fontSize: 13, lineHeight: 18 },
  note: { color: '#343434', fontFamily: 'MSW98UI', fontSize: 11, lineHeight: 15 },
  button: { minHeight: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: '#c7c7c7', borderWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightColor: '#111', borderBottomColor: '#111' },
  buttonActive: { backgroundColor: '#b8d8b8' },
  buttonText: { color: ink, fontFamily: 'MSW98UIBold', fontSize: 13, textAlign: 'center' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  metric: { minWidth: '46%', flexGrow: 1, padding: 5, backgroundColor: '#eee', borderWidth: 1, borderColor: '#777' },
  metricLabel: { color: navy, fontFamily: 'MSW98UIBold', fontSize: 9 },
  metricValue: { color: ink, fontFamily: 'MSW98UIBold', fontSize: 16 },
  heroValue: { color: ink, fontFamily: 'MSW98UIBold', fontSize: 30 },
  logRow: { gap: 2, paddingVertical: 4, borderTopWidth: 1, borderTopColor: '#888' },
  featureTitle: { color: ink, fontFamily: 'MSW98UIBold', fontSize: 14 },
});
