import { useMemo, useState } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SoundPressable } from '../components/sound-pressable';
import type { AppLanguage } from './catalog';

type TestKind = 'standard' | 'thorough';
type Drive = { id: string; label: string; directory: Directory; external: boolean };
type ScanReport = { files: number; directories: number; bytes: number; errors: string[]; checked: number; limited: boolean; duration: number };

const scanDiskIcon = require('../../assets/icons/win98/classic-programs/scandisk.png');
const driveIcon = require('../../assets/icons/win98/files/drive.png');
const externalIcon = require('../../assets/icons/win98/files/removable-drive.png');
const MAX_ENTRIES = 5000;

function humanSize(size: number) {
  if (size < 1024) return `${size} bytes`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${(size / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

async function scanDirectory(root: Directory, thorough: boolean, onProgress: (count: number) => void): Promise<ScanReport> {
  const started = Date.now();
  const pending: Directory[] = [root];
  const errors: string[] = [];
  let files = 0;
  let directories = 0;
  let bytes = 0;
  let checked = 0;
  let limited = false;

  while (pending.length && checked < MAX_ENTRIES) {
    const directory = pending.shift()!;
    let entries: (Directory | File)[] = [];
    try { entries = directory.list(); }
    catch (reason) { errors.push(`${directory.name || 'Drive'}: ${reason instanceof Error ? reason.message : String(reason)}`); continue; }
    for (const entry of entries) {
      if (checked >= MAX_ENTRIES) { limited = true; break; }
      checked += 1;
      try {
        if (entry instanceof Directory) {
          directories += 1;
          pending.push(entry);
        } else {
          const info = entry.info(thorough ? { md5: true } : undefined);
          if (!info.exists) errors.push(`${entry.name}: missing during scan`);
          else { files += 1; bytes += info.size ?? 0; }
        }
      } catch (reason) { errors.push(`${entry.name}: ${reason instanceof Error ? reason.message : String(reason)}`); }
      if (checked % 40 === 0) {
        onProgress(checked);
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }
  }
  if (pending.length) limited = true;
  onProgress(checked);
  return { files, directories, bytes, errors: errors.slice(0, 50), checked, limited, duration: Date.now() - started };
}

function RetroButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <SoundPressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, pressed && styles.buttonPressed, disabled && styles.disabled]}><Text style={styles.buttonText}>{label}</Text></SoundPressable>;
}

function Radio({ checked, label, detail, onPress }: { checked: boolean; label: string; detail: string; onPress: () => void }) {
  return <SoundPressable onPress={onPress} style={styles.radioRow}><View style={styles.radio}>{checked && <View style={styles.radioDot} />}</View><View style={styles.radioCopy}><Text style={styles.label}>{label}</Text><Text style={styles.detail}>{detail}</Text></View></SoundPressable>;
}

export function ScanDiskApp({ language, onClose }: { language: AppLanguage; onClose: () => void }) {
  const es = language === 'es';
  const internal = useMemo<Drive>(() => ({ id: 'internal', label: es ? 'Unidad principal (C:)' : 'Main (C:)', directory: new Directory(Paths.document, 'Win98C'), external: false }), [es]);
  const [externalDrives, setExternalDrives] = useState<Drive[]>([]);
  const [selectedId, setSelectedId] = useState('internal');
  const [testKind, setTestKind] = useState<TestKind>('standard');
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(0);
  const [report, setReport] = useState<ScanReport | null>(null);
  const [message, setMessage] = useState('');
  const drives = [internal, ...externalDrives];
  const selected = drives.find((drive) => drive.id === selectedId) ?? internal;

  const addExternal = async () => {
    if (busy) return;
    setMessage('');
    try {
      const directory = await Directory.pickDirectoryAsync();
      const id = directory.uri;
      setExternalDrives((current) => current.some((drive) => drive.id === id) ? current : [...current, { id, label: directory.name || (es ? 'Unidad externa' : 'External drive'), directory, external: true }]);
      setSelectedId(id);
      setReport(null);
    } catch (reason) {
      const text = reason instanceof Error ? reason.message : String(reason);
      if (!/cancel/i.test(text)) setMessage(text);
    }
  };

  const start = async () => {
    if (busy) return;
    setBusy(true); setChecked(0); setReport(null); setMessage(es ? 'Comprobando archivos y carpetas…' : 'Checking files and folders...');
    try {
      if (!selected.directory.exists) throw new Error(es ? 'La ubicación seleccionada ya no está disponible.' : 'The selected location is no longer available.');
      const next = await scanDirectory(selected.directory, testKind === 'thorough', setChecked);
      setReport(next);
      setMessage(next.errors.length ? (es ? 'ScanDisk encontró elementos que no pudo leer.' : 'ScanDisk found items it could not read.') : (es ? 'ScanDisk terminó sin encontrar errores legibles.' : 'ScanDisk completed without readable errors.'));
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };

  const internalTotal = Paths.totalDiskSpace;
  const internalAvailable = Paths.availableDiskSpace;
  const usedPercent = internalTotal > 0 ? Math.max(0, Math.min(100, ((internalTotal - internalAvailable) / internalTotal) * 100)) : 0;

  return <View style={styles.root}>
    <ScrollView
      style={styles.mainScroll}
      contentContainerStyle={styles.mainContent}
      showsVerticalScrollIndicator
      persistentScrollbar
      keyboardShouldPersistTaps="handled"
    >
    <View style={styles.intro}><Image source={scanDiskIcon} style={styles.scanIcon} /><View style={styles.introCopy}><Text style={styles.prompt}>{es ? 'Selecciona la unidad que deseas comprobar:' : 'Select the drive(s) you want to check for errors:'}</Text><Text style={styles.platformNote}>{es ? 'Las unidades externas requieren autorización de iOS.' : 'External drives require explicit iOS authorization.'}</Text></View></View>
    <View style={styles.driveList}>
      <View style={styles.driveListContent}>{drives.map((drive) => <SoundPressable key={drive.id} onPress={() => { setSelectedId(drive.id); setReport(null); }} style={[styles.driveRow, selectedId === drive.id && styles.driveSelected]}><Image source={drive.external ? externalIcon : driveIcon} style={styles.driveIcon} /><Text numberOfLines={1} style={[styles.driveName, selectedId === drive.id && styles.driveNameSelected]}>{drive.label}</Text></SoundPressable>)}</View>
      <RetroButton label={es ? 'Agregar unidad externa…' : 'Add external drive...'} onPress={() => void addExternal()} disabled={busy} />
    </View>
    <View style={styles.testGroup}><Text style={styles.legend}>{es ? 'Tipo de prueba' : 'Type of test'}</Text><Radio checked={testKind === 'standard'} label={es ? 'Estándar' : 'Standard'} detail={es ? 'Comprueba archivos, carpetas y metadatos.' : 'Checks files, folders and metadata.'} onPress={() => setTestKind('standard')} /><Radio checked={testKind === 'thorough'} label={es ? 'Completa' : 'Thorough'} detail={es ? 'También calcula la firma de cada archivo legible; puede tardar más.' : 'Also hashes each readable file and can take longer.'} onPress={() => setTestKind('thorough')} /></View>
    <View style={styles.readOnlyRow}><View style={styles.disabledCheckbox} /><Text style={styles.readOnlyText}>{es ? 'Corregir errores automáticamente (no disponible: análisis de sólo lectura en iOS)' : 'Automatically fix errors (unavailable: read-only iOS scan)'}</Text></View>
    <View style={styles.infoBox}>
      <Text style={styles.infoTitle}>{selected.label}</Text>
      {!selected.external ? <><Text style={styles.infoText}>{es ? 'Capacidad del dispositivo' : 'Device capacity'}: {humanSize(internalTotal)}</Text><Text style={styles.infoText}>{es ? 'Disponible' : 'Available'}: {humanSize(internalAvailable)}</Text><View style={styles.capacityTrack}><View style={[styles.capacityFill, { width: `${usedPercent}%` }]} /></View></> : <Text style={styles.infoText}>{es ? 'iOS no expone la capacidad total de unidades externas. ScanDisk mostrará el tamaño de los archivos a los que concediste acceso.' : 'iOS does not expose total external-drive capacity. ScanDisk will report the size of accessible files.'}</Text>}
      {busy && <Text style={styles.infoText}>{es ? 'Elementos comprobados' : 'Items checked'}: {checked}</Text>}
      {report && <View style={styles.reportContent}><Text style={styles.infoText}>{es ? 'Archivos' : 'Files'}: {report.files}   {es ? 'Carpetas' : 'Folders'}: {report.directories}</Text><Text style={styles.infoText}>{es ? 'Datos accesibles' : 'Accessible data'}: {humanSize(report.bytes)}   {es ? 'Duración' : 'Duration'}: {(report.duration / 1000).toFixed(1)} s</Text>{report.limited && <Text style={styles.warning}>{es ? `La revisión se limitó a ${MAX_ENTRIES} elementos para evitar bloquear la app.` : `The scan was limited to ${MAX_ENTRIES} items to keep the app responsive.`}</Text>}{report.errors.map((error, index) => <Text key={`${index}-${error}`} style={styles.errorText}>{error}</Text>)}</View>}
      {!!message && <Text numberOfLines={2} style={styles.message}>{message}</Text>}
    </View>
    </ScrollView>
    <View style={styles.actions}><RetroButton label={busy ? (es ? 'Comprobando…' : 'Scanning...') : (es ? 'Iniciar' : 'Start')} onPress={() => void start()} disabled={busy} /><RetroButton label={es ? 'Cerrar' : 'Close'} onPress={onClose} disabled={busy} /><RetroButton label={es ? 'Avanzado…' : 'Advanced...'} onPress={() => setTestKind('thorough')} disabled={busy} /></View>
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: '#c0c0c0' }, mainScroll: { flex: 1, minHeight: 0 }, mainContent: { flexGrow: 1, gap: 8, padding: 12, paddingBottom: 18 }, intro: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }, scanIcon: { width: 42, height: 42, resizeMode: 'contain' }, introCopy: { flex: 1, gap: 3 }, prompt: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, platformNote: { color: '#444', fontFamily: 'MSW98UI', fontSize: 8 },
  driveList: { flexShrink: 0, gap: 5 }, driveListContent: { ...inset, gap: 2, padding: 3, backgroundColor: '#fff' }, driveRow: { minHeight: 27, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 5 }, driveSelected: { backgroundColor: '#000080' }, driveIcon: { width: 22, height: 22, resizeMode: 'contain' }, driveName: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, driveNameSelected: { color: '#fff' },
  testGroup: { flexShrink: 0, gap: 5, padding: 9, paddingTop: 12, borderWidth: 1, borderColor: '#808080' }, legend: { position: 'absolute', top: -7, left: 8, paddingHorizontal: 4, color: '#111', backgroundColor: '#c0c0c0', fontFamily: 'MSW98UI', fontSize: 9 }, radioRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 }, radio: { width: 15, height: 15, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', ...inset }, radioDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#000' }, radioCopy: { flex: 1, gap: 2 }, label: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, detail: { color: '#333', fontFamily: 'MSW98UI', fontSize: 8 },
  readOnlyRow: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 7 }, disabledCheckbox: { ...inset, width: 15, height: 15, backgroundColor: '#ddd' }, readOnlyText: { flex: 1, color: '#777', fontFamily: 'MSW98UI', fontSize: 8 },
  infoBox: { ...inset, minHeight: 78, gap: 3, padding: 7, backgroundColor: '#fff' }, infoTitle: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 10 }, infoText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 8, lineHeight: 11 }, capacityTrack: { height: 12, backgroundColor: '#c0c0c0', ...inset }, capacityFill: { height: '100%', backgroundColor: '#000080' }, reportContent: { gap: 2, paddingBottom: 5 }, warning: { color: '#805000', fontFamily: 'MSW98UI', fontSize: 8 }, errorText: { color: '#a00000', fontFamily: 'MSW98UI', fontSize: 8 }, message: { flexShrink: 0, color: '#006000', fontFamily: 'MSW98UIBold', fontSize: 8 },
  actions: { flexShrink: 0, minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderTopWidth: 2, borderTopColor: '#fff' }, button: { ...raised, minWidth: 94, minHeight: 30, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9, backgroundColor: '#c0c0c0' }, buttonPressed: { ...inset }, disabled: { opacity: .45 }, buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
});
