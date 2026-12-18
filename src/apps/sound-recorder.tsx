import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { onSoundRecorderOpen } from '../lib/sound-recorder-events';
import { VirtualFilePicker } from '../components/virtual-file-picker';
import type { AppLanguage } from './catalog';

type Menu = 'file' | 'edit' | 'effects' | 'help';
const options = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true };
const format = (seconds: number) => `${Math.max(0, seconds).toFixed(2)} sec.`;

function MenuEntry({ label, shortcut, disabled, onPress }: { label: string; shortcut?: string; disabled?: boolean; onPress?: () => void }) {
  return <SoundPressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.menuEntry, pressed && !disabled && styles.menuEntryHot]}><Text style={[styles.menuEntryText, disabled && styles.disabledText]}>{label}</Text>{shortcut && <Text style={[styles.shortcut, disabled && styles.disabledText]}>{shortcut}</Text>}</SoundPressable>;
}
const Rule = () => <View style={styles.rule} />;
function TransportButton({ label, disabled, record, onPress }: { label?: string; disabled?: boolean; record?: boolean; onPress: () => void }) {
  return <SoundPressable disabled={disabled} onPress={onPress} style={[styles.transportButton, disabled && styles.disabled]}>{record ? <View style={styles.recordDot} /> : <Text style={styles.transportText}>{label}</Text>}</SoundPressable>;
}

export function SoundRecorderApp({ language }: { language: AppLanguage }) {
  const es = language === 'es';
  const [menu, setMenu] = useState<Menu | null>(null);
  const [samples, setSamples] = useState<number[]>([]);
  const [uri, setUri] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordedDuration, setRecordedDuration] = useState(0);
  const [message, setMessage] = useState(es ? 'Listo' : 'Ready');
  const [dialog, setDialog] = useState<'about' | 'properties' | null>(null);
  const [timelineWidth, setTimelineWidth] = useState(0);
  const [openPicker, setOpenPicker] = useState(false);
  const recorder = useAudioRecorder(options);
  const recorderState = useAudioRecorderState(recorder, 80);
  const player = useAudioPlayer(null, { updateInterval: 80, keepAudioSessionActive: true });
  const playerStatus = useAudioPlayerStatus(player);
  const position = playerStatus.currentTime || 0;
  const duration = playerStatus.duration || recordedDuration;
  const playbackFraction = duration > 0 ? Math.max(0, Math.min(1, position / duration)) : 0;
  const playedSamples = playerStatus.playing ? Math.floor(samples.length * playbackFraction) : samples.length;
  const normalizedSamples = useMemo(() => samples.length ? samples : Array.from({ length: 72 }, () => 0.015), [samples]);

  useEffect(() => { void setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, interruptionMode: 'mixWithOthers' }); }, []);
  useEffect(() => onSoundRecorderOpen((incomingUri, name) => {
    player.pause();
    player.replace(incomingUri);
    setUri(incomingUri);
    setSamples([]);
    setRecordedDuration(0);
    setMessage(`${es ? 'Abierto' : 'Opened'}: ${name}`);
  }), [es, player]);
  useEffect(() => {
    setRecordedDuration(recorderState.durationMillis / 1000);
    if (recorderState.isRecording && typeof recorderState.metering === 'number') {
      const amplitude = Math.max(0.015, Math.min(1, (recorderState.metering + 55) / 55));
      setSamples((current) => [...current.slice(-119), amplitude]);
    }
  }, [recorderState.durationMillis, recorderState.isRecording, recorderState.metering]);

  const startRecording = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) { setMessage(es ? 'Se necesita permiso para usar el micrófono.' : 'Microphone permission is required.'); return; }
      player.pause();
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true, interruptionMode: 'mixWithOthers' });
      await recorder.prepareToRecordAsync();
      setSamples([]); setUri(null); setRecordedDuration(0); setRecording(true); setMenu(null);
      recorder.record();
      setMessage(es ? 'Grabando…' : 'Recording…');
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  };
  const stopRecording = async () => {
    try {
      await recorder.stop();
      const result = recorder.uri;
      setRecording(false);
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, interruptionMode: 'mixWithOthers' });
      if (result) { setUri(result); player.replace(result); setMessage(es ? 'Grabación finalizada.' : 'Recording complete.'); }
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  };
  const playPause = () => {
    if (!uri) return;
    if (playerStatus.playing) player.pause();
    else { if (duration > 0 && position >= duration - 0.05) void player.seekTo(0); player.play(); }
    setMenu(null);
  };
  const rewind = () => { if (uri) void player.seekTo(0); };
  const forward = () => { if (uri) void player.seekTo(duration); };
  const newSound = () => { player.pause(); player.replace(null); setUri(null); setSamples([]); setRecordedDuration(0); setMessage(es ? 'Nuevo sonido' : 'New sound'); setMenu(null); };
  const save = async () => {
    if (!uri) return;
    try {
      const root = new Directory(Paths.document, 'Win98C'); if (!root.exists) root.create();
      const docs = new Directory(root, 'My Documents'); if (!docs.exists) docs.create();
      let name = 'Sound.m4a'; let index = 2;
      while (new File(docs, name).exists) name = `Sound ${index++}.m4a`;
      await new File(uri).copy(new File(docs, name), { overwrite: false });
      setMessage(`${es ? 'Guardado en' : 'Saved to'} C:\\My Documents\\${name}`); setMenu(null);
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  };
  const setEffect = (kind: 'louder' | 'quieter' | 'faster' | 'slower') => {
    if (kind === 'louder') player.volume = Math.min(1, player.volume + 0.25);
    if (kind === 'quieter') player.volume = Math.max(0, player.volume - 0.25);
    if (kind === 'faster') player.playbackRate = Math.min(2, player.playbackRate * 2);
    if (kind === 'slower') player.playbackRate = Math.max(0.25, player.playbackRate / 2);
    setMessage(es ? 'Efecto aplicado a la reproducción.' : 'Playback effect applied.'); setMenu(null);
  };

  const dropdown = menu && <View style={[styles.dropdown, menu === 'edit' && { left: 42 }, menu === 'effects' && { left: 83 }, menu === 'help' && { left: 139 }]}>
    {menu === 'file' && <><MenuEntry label={es ? 'Nuevo' : 'New'} onPress={newSound} /><MenuEntry label={es ? 'Abrir…' : 'Open…'} onPress={() => { setMenu(null); setOpenPicker(true); }} /><MenuEntry label={es ? 'Guardar' : 'Save'} shortcut="Ctrl+S" disabled={!uri} onPress={() => void save()} /><MenuEntry label={es ? 'Guardar como…' : 'Save As…'} disabled={!uri} onPress={() => void save()} /><MenuEntry label={es ? 'Revertir' : 'Revert'} disabled /><Rule /><MenuEntry label={es ? 'Propiedades' : 'Properties'} disabled={!uri} onPress={() => { setMenu(null); setDialog('properties'); }} /><Rule /><MenuEntry label={es ? 'Salir' : 'Exit'} onPress={() => setMenu(null)} /></>}
    {menu === 'edit' && <><MenuEntry label={es ? 'Copiar' : 'Copy'} shortcut="Ctrl+C" disabled /><MenuEntry label={es ? 'Pegar insertar' : 'Paste Insert'} shortcut="Ctrl+V" disabled /><MenuEntry label={es ? 'Pegar mezclar' : 'Paste Mix'} disabled /><Rule /><MenuEntry label={es ? 'Insertar archivo…' : 'Insert File…'} disabled /><MenuEntry label={es ? 'Mezclar con archivo…' : 'Mix with File…'} disabled /><Rule /><MenuEntry label={es ? 'Eliminar antes de la posición' : 'Delete Before Current Position'} disabled /><MenuEntry label={es ? 'Eliminar después de la posición' : 'Delete After Current Position'} disabled /><Rule /><MenuEntry label={es ? 'Propiedades de audio' : 'Audio Properties'} disabled={!uri} onPress={() => { setMenu(null); setDialog('properties'); }} /></>}
    {menu === 'effects' && <><MenuEntry label={es ? 'Subir volumen (25%)' : 'Increase Volume (by 25%)'} disabled={!uri} onPress={() => setEffect('louder')} /><MenuEntry label={es ? 'Bajar volumen' : 'Decrease Volume'} disabled={!uri} onPress={() => setEffect('quieter')} /><Rule /><MenuEntry label={es ? 'Duplicar velocidad (100%)' : 'Increase Speed (by 100%)'} disabled={!uri} onPress={() => setEffect('faster')} /><MenuEntry label={es ? 'Reducir velocidad' : 'Decrease Speed'} disabled={!uri} onPress={() => setEffect('slower')} /><Rule /><MenuEntry label={es ? 'Agregar eco' : 'Add Echo'} disabled /><MenuEntry label={es ? 'Invertir' : 'Reverse'} disabled /></>}
    {menu === 'help' && <><MenuEntry label={es ? 'Temas de ayuda' : 'Help Topics'} onPress={() => { setMenu(null); setMessage(es ? 'Pulsa el botón rojo para grabar y Detener para finalizar.' : 'Press the red button to record and Stop to finish.'); }} /><Rule /><MenuEntry label={es ? 'Acerca de Grabadora de sonidos' : 'About Sound Recorder'} onPress={() => { setMenu(null); setDialog('about'); }} /></>}
  </View>;

  return <View style={styles.app}>
    <View style={styles.menuBar}>{(['file', 'edit', 'effects', 'help'] as Menu[]).map((name) => <SoundPressable key={name} onPress={() => setMenu((value) => value === name ? null : name)} style={[styles.menuButton, menu === name && styles.menuActive]}><Text style={styles.menuText}>{({ file: es ? 'Archivo' : 'File', edit: es ? 'Edición' : 'Edit', effects: es ? 'Efectos' : 'Effects', help: es ? 'Ayuda' : 'Help' })[name]}</Text></SoundPressable>)}{dropdown}</View>
    <View style={styles.readout}><View style={styles.readoutSide}><Text style={styles.readoutLabel}>{es ? 'Posición:' : 'Position:'}</Text><Text style={styles.readoutValue}>{format(recording ? recordedDuration : position)}</Text></View><View style={styles.scope}>{normalizedSamples.map((amplitude, index) => { const center = 43; const direction = index % 4 < 2 ? -1 : 1; const y = center + direction * amplitude * 32; const previousAmplitude = normalizedSamples[Math.max(0, index - 1)]; const previousDirection = Math.max(0, index - 1) % 4 < 2 ? -1 : 1; const previousY = center + previousDirection * previousAmplitude * 32; const color = index <= playedSamples ? '#39ff14' : '#137a18'; return <View key={index} style={styles.waveColumn}><View style={[styles.waveVertical, { top: Math.min(y, previousY), height: Math.max(2, Math.abs(y - previousY)), backgroundColor: color }]} /><View style={[styles.waveHorizontal, { top: y, backgroundColor: color }]} /></View>; })}</View><View style={[styles.readoutSide, styles.readoutRight]}><Text style={styles.readoutLabel}>{es ? 'Duración:' : 'Length:'}</Text><Text style={styles.readoutValue}>{format(recordedDuration || duration)}</Text></View></View>
    <SoundPressable onLayout={(event) => setTimelineWidth(event.nativeEvent.layout.width)} onPress={(event) => { if (uri && duration > 0 && timelineWidth > 0) void player.seekTo(event.nativeEvent.locationX / timelineWidth * duration); }} style={styles.timeline}><View style={[styles.timelineThumb, { left: `${recording ? 100 : playbackFraction * 100}%` }]} /></SoundPressable>
    <View style={styles.controls}><TransportButton label="|<<" disabled={!uri || recording} onPress={rewind} /><TransportButton label=">>|" disabled={!uri || recording} onPress={forward} /><TransportButton label={playerStatus.playing ? 'II' : '>'} disabled={!uri || recording} onPress={playPause} /><TransportButton label="[]" disabled={!recording && !playerStatus.playing} onPress={() => recording ? void stopRecording() : player.pause()} /><TransportButton record disabled={recording} onPress={() => void startRecording()} /></View>
    {!!message && message !== (es ? 'Listo' : 'Ready') && <Text numberOfLines={1} style={styles.message}>{message}</Text>}
    {dialog && <View style={styles.shade}><View style={styles.dialog}><View style={styles.dialogTitle}><Text style={styles.dialogTitleText}>{dialog === 'about' ? (es ? 'Acerca de Grabadora de sonidos' : 'About Sound Recorder') : (es ? 'Propiedades de audio' : 'Audio Properties')}</Text></View><Text style={styles.dialogText}>{dialog === 'about' ? 'Microsoft Sound Recorder\nPanes98 Plus! Edition' : `MPEG-4 Audio\n${format(recordedDuration)}\n${samples.length} waveform samples`}</Text><SoundPressable onPress={() => setDialog(null)} style={styles.ok}><Text style={styles.okText}>OK</Text></SoundPressable></View></View>}
    <VirtualFilePicker visible={openPicker} language={language} title={es ? 'Abrir sonido desde C:\\' : 'Open Sound from C:\\'} extensions={['.wav', '.m4a', '.mp3', '.aac', '.caf', '.flac']} onCancel={() => setOpenPicker(false)} onPick={(picked) => { setOpenPicker(false); player.pause(); player.replace(picked.uri); setUri(picked.uri); setSamples([]); setRecordedDuration(0); setMessage(`${es ? 'Abierto' : 'Opened'}: ${picked.name}`); }} />
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#808080', borderLeftColor: '#808080', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  app: { flex: 1, minHeight: 250, paddingHorizontal: 5, paddingTop: 2, paddingBottom: 8, gap: 7, backgroundColor: '#c0c0c0' }, menuBar: { zIndex: 20, height: 28, flexDirection: 'row' }, menuButton: { justifyContent: 'center', paddingHorizontal: 9 }, menuActive: { ...inset }, menuText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 12, textDecorationLine: 'underline' }, dropdown: { ...raised, position: 'absolute', zIndex: 100, elevation: 100, left: 0, top: 27, width: 280, padding: 3, backgroundColor: '#c0c0c0' }, menuEntry: { minHeight: 27, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9 }, menuEntryHot: { backgroundColor: '#000080' }, menuEntryText: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 11 }, shortcut: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, disabledText: { color: '#808080' }, rule: { height: 2, marginVertical: 2, borderTopWidth: 1, borderTopColor: '#808080', borderBottomWidth: 1, borderBottomColor: '#fff' },
  readout: { flex: 1, minHeight: 95, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14 }, readoutSide: { width: 92 }, readoutRight: { alignItems: 'flex-end' }, readoutLabel: { color: '#111', fontFamily: 'MSW98UI', fontSize: 12 }, readoutValue: { color: '#111', fontFamily: 'MSW98UI', fontSize: 11 }, scope: { ...inset, flex: 1, minWidth: 170, height: 91, flexDirection: 'row', overflow: 'hidden', backgroundColor: '#111' }, waveColumn: { position: 'relative', flex: 1, height: 86 }, waveVertical: { position: 'absolute', left: 0, width: 2 }, waveHorizontal: { position: 'absolute', left: 0, right: 0, height: 2 },
  timeline: { height: 10, marginHorizontal: 18, justifyContent: 'center', borderTopWidth: 2, borderTopColor: '#808080', borderBottomWidth: 2, borderBottomColor: '#fff', backgroundColor: '#111' }, timelineThumb: { ...raised, position: 'absolute', width: 15, height: 30, marginLeft: -7, backgroundColor: '#c0c0c0' }, controls: { height: 55, flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingHorizontal: 15 }, transportButton: { ...raised, flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, transportText: { color: '#555', fontFamily: 'MSW98UIBold', fontSize: 12 }, recordDot: { width: 13, height: 13, borderRadius: 7, backgroundColor: '#f0182a' }, disabled: { opacity: 0.45 }, message: { height: 12, paddingHorizontal: 10, color: '#333', fontFamily: 'MSW98UI', fontSize: 8 },
  shade: { position: 'absolute', zIndex: 200, elevation: 200, top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0005' }, dialog: { ...raised, width: 285, padding: 4, alignItems: 'center', backgroundColor: '#c0c0c0' }, dialogTitle: { alignSelf: 'stretch', height: 25, justifyContent: 'center', paddingHorizontal: 6, backgroundColor: '#000080' }, dialogTitleText: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 10 }, dialogText: { padding: 18, color: '#111', fontFamily: 'MSW98UI', fontSize: 10, textAlign: 'center' }, ok: { ...raised, width: 70, alignItems: 'center', padding: 5, marginBottom: 7 }, okText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 9 },
});
