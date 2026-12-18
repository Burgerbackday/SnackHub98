import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, ScrollView, StyleSheet, Text, useAnimatedValue, View } from 'react-native';
import { CameraView, useCameraPermissions, useMicrophonePermissions, type CameraMode, type CameraType } from 'expo-camera';
import { Directory, File, Paths } from 'expo-file-system';
import { SoundPressable } from '../components/sound-pressable';
import { requestFileManagerNavigate } from '../lib/file-manager-events';
import { isRetroCameraProcessorAvailable, processCameraPhoto, processCameraVideo, setRetroCameraFrameRate, type ProcessedCameraEffect } from 'retro-camera-processor';
import type { AppLanguage, AppId } from './catalog';

type Menu = 'file' | 'edit' | 'options' | 'capture' | 'help';
type CameraEffect = 'none' | ProcessedCameraEffect;
const photoIcon = require('../../assets/icons/win98/vidcap/photo.png');
const videoIcon = require('../../assets/icons/win98/vidcap/video.png');
const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;

function ensureCaptureFolder() {
  const root = new Directory(Paths.document, 'Win98C');
  if (!root.exists) root.create({ intermediates: true, idempotent: true });
  const docs = new Directory(root, 'My Documents');
  if (!docs.exists) docs.create({ intermediates: true, idempotent: true });
  const captures = new Directory(docs, 'VidCap');
  if (!captures.exists) captures.create({ intermediates: true, idempotent: true });
  return captures;
}

function captureName(kind: string, extension: string) {
  const stamp = new Date().toISOString().replace('T', '_').replaceAll(':', '-').replace(/\.\d{3}Z$/, '');
  return `${kind}_${stamp}.${extension}`;
}

function MenuEntry({ label, disabled, onPress }: { label: string; disabled?: boolean; onPress?: () => void }) {
  return <SoundPressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.menuEntry, pressed && !disabled && styles.menuEntryHot]}><Text style={[styles.menuEntryText, disabled && styles.disabledText]}>{label}</Text></SoundPressable>;
}

function ToolButton({ source, label, active, disabled, onPress }: { source: number; label: string; active?: boolean; disabled?: boolean; onPress: () => void }) {
  return <SoundPressable accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.toolButton, active && styles.toolActive, disabled && styles.disabled]}><Image source={source} style={styles.toolIcon} /></SoundPressable>;
}

function ZoomDial({ value, onChange, disabled }: { value: number; onChange: (next: number) => void; disabled?: boolean }) {
  const valueRef = useRef(value);
  const startRef = useRef(value);
  valueRef.current = value;
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !disabled,
    onMoveShouldSetPanResponder: (_, gesture) => !disabled && Math.abs(gesture.dx) > 2,
    onPanResponderGrant: () => { startRef.current = valueRef.current; },
    onPanResponderMove: (_, gesture) => onChange(Math.max(0, Math.min(1, startRef.current + gesture.dx / 150))),
  }), [disabled, onChange]);
  const angle = -135 + value * 270;
  return <View style={[styles.zoomPanel, disabled && styles.disabled]}>
    <SoundPressable disabled={disabled} onPress={() => onChange(Math.max(0, value - 0.08))} style={styles.zoomStep}><Text style={styles.zoomStepText}>−</Text></SoundPressable>
    <View style={styles.dialArea} {...responder.panHandlers}>
      <Text style={styles.zoomLabel}>ZOOM</Text>
      <View style={styles.dialBezel}>
        {Array.from({ length: 9 }, (_, index) => {
          const tickAngle = (-135 + index * 33.75) * Math.PI / 180;
          return <View key={index} style={[styles.dialTick, { left: 29 + Math.cos(tickAngle) * 23, top: 29 + Math.sin(tickAngle) * 23 }]} />;
        })}
        <View style={styles.dialKnob}>
          <View style={[styles.dialPointer, { transform: [{ rotate: `${angle}deg` }] }]} />
        </View>
      </View>
      <Text style={styles.zoomValue}>{Math.round(value * 100)}%</Text>
    </View>
    <SoundPressable disabled={disabled} onPress={() => onChange(Math.min(1, value + 0.08))} style={styles.zoomStep}><Text style={styles.zoomStepText}>+</Text></SoundPressable>
  </View>;
}

function VHSPreviewOverlay() {
  const tracking = useAnimatedValue(0);
  const head = useAnimatedValue(0);
  useEffect(() => {
    const trackingLoop = Animated.loop(Animated.timing(tracking, { toValue: 1, duration: 5800, easing: Easing.linear, useNativeDriver: true }));
    const headLoop = Animated.loop(Animated.timing(head, { toValue: 1, duration: 2650, easing: Easing.linear, useNativeDriver: true }));
    trackingLoop.start(); headLoop.start();
    return () => { trackingLoop.stop(); headLoop.stop(); };
  }, [head, tracking]);
  return <View pointerEvents="none" style={styles.retroOverlay}>
    <View style={styles.vhsTint} />
    {Array.from({ length: 40 }, (_, index) => <View key={index} style={[styles.vhsScanline, { top: `${index * 2.5}%` }]} />)}
    <Animated.View style={[styles.vhsTrackingBand, { transform: [{ translateY: tracking.interpolate({ inputRange: [0, 1], outputRange: [-70, 520] }) }] }]} />
    <Animated.View style={[styles.vhsHeadLine, { transform: [{ translateY: head.interpolate({ inputRange: [0, 1], outputRange: [-10, 520] }) }] }]} />
    <View style={styles.vignetteTop} /><View style={styles.vignetteBottom} />
  </View>;
}

export function VidCapApp({ language, openApp }: { language: AppLanguage; openApp: (id: AppId) => void }) {
  const es = language === 'es';
  const camera = useRef<CameraView>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [microphonePermission, requestMicrophonePermission] = useMicrophonePermissions();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [facing, setFacing] = useState<CameraType>('back');
  const [mode, setMode] = useState<CameraMode>('picture');
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingCapture, setPendingCapture] = useState<'photo' | 'video' | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [message, setMessage] = useState(es ? 'Listo' : 'Ready');
  const [lastSaved, setLastSaved] = useState('');
  const [cameraEffect, setCameraEffect] = useState<CameraEffect>('vintage');
  const [zoom, setZoom] = useState(0);

  useEffect(() => {
    // `CameraView.isAvailableAsync()` is a web-only capability in Expo Camera.
    // Calling it on iOS throws an UnavailabilityError even on physical devices,
    // which previously made VidCap report that the phone had no camera.
    if (Platform.OS !== 'web') {
      setAvailable(true);
      return;
    }
    void CameraView.isAvailableAsync().then(setAvailable).catch(() => setAvailable(false));
  }, []);
  useEffect(() => () => camera.current?.stopRecording(), []);
  useEffect(() => {
    if (!ready || Platform.OS !== 'ios') return;
    const requestedFps = cameraEffect === 'vintage' ? 15 : 30;
    void setRetroCameraFrameRate(facing, requestedFps).then((applied) => {
      if (!applied && cameraEffect !== 'none') setMessage(es ? 'El formato actual no permite los FPS solicitados; el efecto se aplicará al archivo final.' : 'The current format cannot use the requested FPS; the effect will be applied to the final file.');
    }).catch((error) => setMessage(error instanceof Error ? error.message : String(error)));
  }, [cameraEffect, es, facing, ready]);

  const saveTemporaryFile = async (uri: string, kind: 'Photo' | 'Video') => {
    const folder = ensureCaptureFolder();
    const extension = kind === 'Photo' ? 'jpg' : 'mov';
    let name = captureName(kind, extension);
    let suffix = 2;
    while (new File(folder, name).exists) name = captureName(`${kind}_${suffix++}`, extension);
    const destination = new File(folder, name);
    if (cameraEffect !== 'none') {
      if (!isRetroCameraProcessorAvailable()) throw new Error(es ? 'Esta build no incluye el procesador de cámara antigua.' : 'This build does not include the vintage camera processor.');
      const vhs = cameraEffect === 'vhs';
      setMessage(kind === 'Video' ? (vhs ? (es ? 'Procesando video VHS dinámico...' : 'Processing dynamic VHS video...') : (es ? 'Procesando video antiguo a 15 FPS...' : 'Processing vintage video at 15 FPS...')) : (vhs ? (es ? 'Procesando fotografía VHS...' : 'Processing VHS photograph...') : (es ? 'Procesando fotografía antigua...' : 'Processing vintage photograph...')));
      if (kind === 'Photo') await processCameraPhoto(uri, destination.uri, cameraEffect);
      else await processCameraVideo(uri, destination.uri, cameraEffect);
    } else {
      await new File(uri).copy(destination, { overwrite: false });
    }
    setLastSaved(name);
    setMessage(`${es ? 'Guardado en' : 'Saved to'} C:\\My Documents\\VidCap\\${name}`);
  };

  const capturePhotoNow = async () => {
    if (!ready || recording || !camera.current) return;
    setBusy(true); setMenu(null);
    try {
      const result = await camera.current.takePictureAsync({ quality: 0.9, exif: false });
      if (result?.uri) await saveTemporaryFile(result.uri, 'Photo');
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };

  const startVideoNow = async () => {
    if (!ready || !camera.current) return;
    setRecording(true); setBusy(true); setMessage(es ? 'Grabando video...' : 'Recording video...');
    try {
      // A bounded recording avoids an accidentally unbounded file inside the app sandbox.
      const result = await camera.current.recordAsync({ maxDuration: 300, codec: 'avc1' });
      if (result?.uri) await saveTemporaryFile(result.uri, 'Video');
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setRecording(false); setBusy(false); }
  };

  const takePhoto = () => {
    if (busy || recording) return;
    if (mode !== 'picture') { setBusy(true); setPendingCapture('photo'); setReady(false); setMode('picture'); return; }
    void capturePhotoNow();
  };

  const recordVideo = async () => {
    setMenu(null);
    if (recording) { camera.current?.stopRecording(); return; }
    if (busy) return;
    const mic = microphonePermission?.granted ? microphonePermission : await requestMicrophonePermission();
    if (!mic.granted) { setMessage(es ? 'Se necesita permiso de micrófono para grabar video.' : 'Microphone permission is required to record video.'); return; }
    if (mode !== 'video') { setBusy(true); setPendingCapture('video'); setReady(false); setMode('video'); return; }
    await startVideoNow();
  };

  useEffect(() => {
    if (!ready || !pendingCapture) return;
    const next = pendingCapture;
    setPendingCapture(null);
    // CameraView is keyed by mode, so this runs only after the new native
    // capture session has mounted and reported that it is ready.
    if (next === 'photo') void capturePhotoNow();
    else void startVideoNow();
  // The capture functions intentionally use the state from the ready render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pendingCapture]);

  const changeFacing = (next: CameraType) => {
    if (recording) return;
    setReady(false); setFacing(next); setMenu(null);
    setMessage(next === 'front' ? (es ? 'Cámara frontal' : 'Front camera') : (es ? 'Cámara posterior' : 'Rear camera'));
  };

  const openCaptureFolder = () => {
    const folder = ensureCaptureFolder();
    requestFileManagerNavigate(folder.uri); openApp('files'); setMenu(null);
  };

  const dropdown = menu && <View style={[styles.dropdown, menu === 'edit' && { left: 39 }, menu === 'options' && { left: 78 }, menu === 'capture' && { left: 139 }, menu === 'help' && { left: 203 }]}> 
    {menu === 'file' && <><MenuEntry label={es ? 'Abrir carpeta de capturas...' : 'Open Capture Folder...'} onPress={openCaptureFolder} /><View style={styles.rule} /><MenuEntry label={es ? 'Salir' : 'Exit'} onPress={() => setMenu(null)} /></>}
    {menu === 'edit' && <><MenuEntry label={es ? 'Copiar' : 'Copy'} disabled /><MenuEntry label={es ? 'Preferencias...' : 'Preferences...'} disabled /></>}
    {menu === 'options' && <><MenuEntry label={`${cameraEffect === 'vintage' ? '✓ ' : ''}${es ? 'Cámara antigua (15 FPS)' : 'Vintage Camera (15 FPS)'}`} disabled={busy} onPress={() => { setCameraEffect('vintage'); setMenu(null); setMessage(es ? 'Filtro de cámara antigua activado.' : 'Vintage camera filter enabled.'); }} /><MenuEntry label={`${cameraEffect === 'vhs' ? '✓ ' : ''}${es ? 'VHS dinámico' : 'Dynamic VHS'}`} disabled={busy} onPress={() => { setCameraEffect('vhs'); setMenu(null); setMessage(es ? 'Efecto VHS dinámico activado.' : 'Dynamic VHS effect enabled.'); }} /><MenuEntry label={`${cameraEffect === 'none' ? '✓ ' : ''}${es ? 'Cámara real sin filtro' : 'Real Camera (No Filter)'}`} disabled={busy} onPress={() => { setCameraEffect('none'); setMenu(null); setMessage(es ? 'Cámara real sin filtro activada.' : 'Unfiltered camera enabled.'); }} /><View style={styles.rule} /><MenuEntry label={es ? 'Cámara posterior' : 'Rear Camera'} disabled={recording || facing === 'back'} onPress={() => changeFacing('back')} /><MenuEntry label={es ? 'Cámara frontal' : 'Front Camera'} disabled={recording || facing === 'front'} onPress={() => changeFacing('front')} /></>}
    {menu === 'capture' && <><MenuEntry label={es ? 'Capturar imagen' : 'Capture Single Frame'} disabled={!ready || busy} onPress={() => void takePhoto()} /><MenuEntry label={recording ? (es ? 'Detener captura de video' : 'Stop Video Capture') : (es ? 'Iniciar captura de video' : 'Start Video Capture')} disabled={!ready || (busy && !recording)} onPress={() => void recordVideo()} /></>}
    {menu === 'help' && <><MenuEntry label={es ? 'Temas de ayuda' : 'Help Topics'} onPress={() => { setMenu(null); setMessage(es ? 'Usa Capture para tomar fotos o videos. Todo se guarda dentro del disco C: virtual.' : 'Use Capture to take photos or videos. Everything is saved inside the virtual C: drive.'); }} /><View style={styles.rule} /><MenuEntry label={es ? 'Acerca de VidCap' : 'About VidCap'} onPress={() => { setMenu(null); setMessage('VidCap32 - Panes98 Plus! Edition'); }} /></>}
  </View>;

  const labels: Record<Menu, string> = { file: es ? 'Archivo' : 'File', edit: es ? 'Edición' : 'Edit', options: es ? 'Opciones' : 'Options', capture: es ? 'Captura' : 'Capture', help: es ? 'Ayuda' : 'Help' };
  return <View style={styles.app}>
    <View style={styles.menuBar}>{(['file', 'edit', 'options', 'capture', 'help'] as Menu[]).map((item) => <SoundPressable key={item} onPress={() => setMenu((current) => current === item ? null : item)} style={[styles.menuButton, menu === item && styles.toolActive]}><Text style={styles.menuText}>{labels[item]}</Text></SoundPressable>)}{dropdown}</View>
    <View style={styles.toolbar}>
      <ToolButton source={photoIcon} label={es ? 'Tomar foto' : 'Take photo'} disabled={!ready || busy} onPress={takePhoto} />
      <ToolButton source={videoIcon} label={recording ? (es ? 'Detener video' : 'Stop video') : (es ? 'Grabar video' : 'Record video')} active={recording} disabled={!ready || (busy && !recording)} onPress={() => void recordVideo()} />
      <View style={styles.toolRule} />
      <SoundPressable disabled={recording} onPress={() => changeFacing('back')} style={[styles.cameraTab, facing === 'back' && styles.cameraTabActive]}><Text style={styles.cameraTabText}>{es ? 'Posterior' : 'Rear'}</Text></SoundPressable>
      <SoundPressable disabled={recording} onPress={() => changeFacing('front')} style={[styles.cameraTab, facing === 'front' && styles.cameraTabActive]}><Text style={styles.cameraTabText}>{es ? 'Frontal' : 'Front'}</Text></SoundPressable>
    </View>
    <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer} nestedScrollEnabled>
      <View style={styles.previewFrame}>
        {cameraPermission?.granted && available !== false ? <CameraView key={`${facing}-${mode}`} ref={camera} style={styles.camera} facing={facing} mode={mode} zoom={zoom} mirror={facing === 'front'} videoQuality={cameraEffect === 'none' ? '1080p' : '4:3'} videoBitrate={cameraEffect === 'vintage' ? 750_000 : cameraEffect === 'vhs' ? 1_500_000 : undefined} onCameraReady={() => setReady(true)} onMountError={({ message: reason }) => { setBusy(false); setPendingCapture(null); setMessage(reason); }} /> : <View style={styles.permissionPanel}><Image source={photoIcon} style={styles.permissionIcon} /><Text style={styles.permissionText}>{available === false ? (es ? 'No se encontró una cámara en este dispositivo.' : 'No camera was found on this device.') : (es ? 'VidCap necesita permiso para mostrar la cámara dentro de esta ventana.' : 'VidCap needs permission to show the camera inside this window.')}</Text>{available !== false && <SoundPressable onPress={() => void requestCameraPermission()} style={styles.button}><Text style={styles.buttonText}>{es ? 'Permitir cámara' : 'Allow Camera'}</Text></SoundPressable>}</View>}
        {cameraEffect === 'vintage' && cameraPermission?.granted && <View pointerEvents="none" style={styles.retroOverlay}><View style={styles.retroTint} />{Array.from({ length: 28 }, (_, index) => <View key={index} style={[styles.scanline, { top: `${index * 3.7}%` }]} />)}<View style={styles.vignetteTop} /><View style={styles.vignetteBottom} /></View>}
        {cameraEffect === 'vhs' && cameraPermission?.granted && <VHSPreviewOverlay />}
        {recording && <View pointerEvents="none" style={styles.recordingBadge}><View style={styles.recordingDot} /><Text style={styles.recordingText}>REC</Text></View>}
      </View>
      <ZoomDial value={zoom} onChange={setZoom} disabled={!ready || recording} />
    </ScrollView>
    <View style={styles.status}><Text numberOfLines={1} style={styles.statusText}>{busy && !recording ? (es ? 'Procesando captura...' : 'Processing capture...') : message}</Text>{!!lastSaved && <Text numberOfLines={1} style={styles.lastFile}>{lastSaved}</Text>}</View>
  </View>;
}

const styles = StyleSheet.create({
  app: { flex: 1, minHeight: 250, backgroundColor: '#c0c0c0' },
  menuBar: { zIndex: 30, minHeight: 25, flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: 3 },
  menuButton: { justifyContent: 'center', paddingHorizontal: 8 }, menuText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10, textDecorationLine: 'underline' },
  dropdown: { ...raised, position: 'absolute', zIndex: 100, elevation: 100, top: 24, left: 2, width: 220, padding: 3, backgroundColor: '#c0c0c0' },
  menuEntry: { minHeight: 25, justifyContent: 'center', paddingHorizontal: 8 }, menuEntryHot: { backgroundColor: '#000080' }, menuEntryText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, disabledText: { color: '#808080' }, rule: { height: 2, marginVertical: 3, borderTopWidth: 1, borderTopColor: '#808080', borderBottomWidth: 1, borderBottomColor: '#fff' },
  toolbar: { zIndex: 20, minHeight: 47, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 5, paddingVertical: 3, borderTopWidth: 1, borderTopColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#808080' },
  toolButton: { ...raised, width: 41, height: 38, alignItems: 'center', justifyContent: 'center' }, toolActive: { ...inset }, toolIcon: { width: 30, height: 30, resizeMode: 'contain' }, toolRule: { width: 2, height: 36, marginHorizontal: 3, borderLeftWidth: 1, borderLeftColor: '#808080', borderRightWidth: 1, borderRightColor: '#fff' }, disabled: { opacity: 0.45 },
  cameraTab: { ...raised, minWidth: 72, height: 31, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }, cameraTabActive: { ...inset, backgroundColor: '#d4d0c8' }, cameraTabText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  content: { flex: 1, minHeight: 120 }, contentContainer: { flexGrow: 1, minHeight: 230, padding: 5 }, previewFrame: { ...inset, flex: 1, minHeight: 220, overflow: 'hidden', backgroundColor: '#000' }, camera: { flex: 1, minHeight: 220 },
  retroOverlay: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  retroTint: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(126, 88, 39, 0.13)' },
  scanline: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(12, 8, 2, 0.16)' },
  vhsTint: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(20, 76, 67, 0.12)' },
  vhsScanline: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(0, 0, 0, 0.22)' },
  vhsTrackingBand: { position: 'absolute', top: 0, left: -8, right: -8, height: 38, backgroundColor: 'rgba(210, 238, 225, 0.12)', borderTopWidth: 2, borderBottomWidth: 4, borderColor: 'rgba(255, 255, 255, 0.18)' },
  vhsHeadLine: { position: 'absolute', top: 0, left: 0, right: 0, height: 2, backgroundColor: 'rgba(235, 255, 245, 0.55)' },
  vignetteTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 28, backgroundColor: 'rgba(0, 0, 0, 0.18)' },
  vignetteBottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 34, backgroundColor: 'rgba(0, 0, 0, 0.24)' },
  zoomPanel: { ...raised, minHeight: 84, marginTop: 5, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' },
  zoomStep: { ...raised, width: 35, height: 35, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' },
  zoomStepText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 18 },
  dialArea: { width: 116, height: 78, alignItems: 'center', justifyContent: 'center' },
  zoomLabel: { position: 'absolute', left: 3, top: 7, color: '#111', fontFamily: 'MSW98UIBold', fontSize: 8 },
  zoomValue: { position: 'absolute', right: 1, bottom: 7, width: 32, color: '#111', fontFamily: 'MSW98UI', fontSize: 7, textAlign: 'right' },
  dialBezel: { ...inset, width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center', backgroundColor: '#a0a0a0' },
  dialKnob: { ...raised, width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' },
  dialPointer: { position: 'absolute', width: 4, height: 18, top: 3, backgroundColor: '#000080', transformOrigin: '50% 100%' },
  dialTick: { position: 'absolute', width: 3, height: 3, backgroundColor: '#202020' },
  permissionPanel: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 18, backgroundColor: '#202020' }, permissionIcon: { width: 48, height: 48, resizeMode: 'contain' }, permissionText: { maxWidth: 360, color: '#fff', fontFamily: 'MSW98UI', fontSize: 10, lineHeight: 14, textAlign: 'center' }, button: { ...raised, minHeight: 31, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: '#c0c0c0' }, buttonText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 9 },
  recordingBadge: { position: 'absolute', top: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 7, paddingVertical: 4, backgroundColor: '#000b' }, recordingDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#ff1010' }, recordingText: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 9 },
  status: { ...inset, minHeight: 25, flexDirection: 'row', alignItems: 'center', gap: 8, margin: 4, paddingHorizontal: 6, backgroundColor: '#c0c0c0' }, statusText: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 8 }, lastFile: { maxWidth: '42%', color: '#000080', fontFamily: 'MSW98UI', fontSize: 8 },
});
