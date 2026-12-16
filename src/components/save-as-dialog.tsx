import { SoundPressable } from './sound-pressable';
import { useMemo, useState } from 'react';
import { Directory, Paths } from 'expo-file-system';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import type { AppLanguage } from '../apps/catalog';

const folderIcon = require('../../assets/icons/win98/files/folder.png');
const root = new Directory(Paths.document, 'Win98C');

function ensureRoot() {
  if (!root.exists) root.create({ intermediates: true, idempotent: true });
  return root;
}

function windowsPath(directory: Directory) {
  const marker = '/Win98C/';
  const decoded = decodeURIComponent(directory.uri);
  const relative = decoded.includes(marker) ? decoded.split(marker)[1] : '';
  return relative ? `C:\\${relative.replaceAll('/', '\\').replace(/\\$/, '')}` : 'C:\\';
}

function safeName(value: string) {
  return value.trim().replace(/[\\/:*?"<>|]/g, '_');
}

export type SaveAsTarget = { directory: Directory; name: string; windowsPath: string };

export function SaveAsDialog({ visible, language, defaultName, title, onCancel, onSave }: {
  visible: boolean;
  language: AppLanguage;
  defaultName: string;
  title?: string;
  onCancel: () => void;
  onSave: (target: SaveAsTarget) => void | Promise<void>;
}) {
  const es = language === 'es';
  const [directory, setDirectory] = useState<Directory>(() => ensureRoot());
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [saving, setSaving] = useState(false);

  const folders = useMemo(() => {
    void refresh;
    try { return directory.list().filter((item): item is Directory => item instanceof Directory).sort((a, b) => a.name.localeCompare(b.name)); }
    catch { return []; }
  }, [directory, refresh]);

  const goUp = () => {
    if (windowsPath(directory) === 'C:\\') return;
    const parent = directory.parentDirectory;
    if (parent && decodeURIComponent(parent.uri).includes('/Win98C')) setDirectory(parent);
  };
  const createFolder = () => {
    const base = es ? 'Nueva carpeta' : 'New Folder';
    let candidate = base; let index = 2;
    while (new Directory(directory, candidate).exists) candidate = `${base} (${index++})`;
    new Directory(directory, candidate).create({ idempotent: true }); setRefresh((value) => value + 1);
  };
  const confirm = async () => {
    if (saving) return;
    const cleaned = safeName(name);
    if (!cleaned) { setError(es ? 'Escribe un nombre válido.' : 'Enter a valid name.'); return; }
    setError('');
    setSaving(true);
    try { await onSave({ directory, name: cleaned, windowsPath: `${windowsPath(directory)}\\${cleaned}` }); setSaving(false); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); setSaving(false); }
  };

  if (!visible) return null;

  // Keep the dialog in the existing React Native surface. Presenting a native
  // UIKit Modal from a landscape-only build can hang while iOS negotiates a
  // second full-screen controller, especially when the keyboard is involved.
  return <View style={styles.modalLayer}>
    <View style={styles.shade}><View style={styles.dialog}>
      <View style={styles.titleBar}><Text numberOfLines={1} style={styles.title}>{title ?? (es ? 'Guardar como' : 'Save As')}</Text><SoundPressable onPress={onCancel} style={styles.close}><Text style={styles.closeText}>X</Text></SoundPressable></View>
      <View style={styles.locationRow}><Text style={styles.label}>{es ? 'Guardar en:' : 'Save in:'}</Text><View style={styles.pathBox}><Text numberOfLines={1} style={styles.path}>{windowsPath(directory)}</Text></View><SoundPressable onPress={goUp} style={styles.smallButton}><Text style={styles.buttonText}>..</Text></SoundPressable></View>
      <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>{folders.map((folder) => <SoundPressable key={folder.uri} onPress={() => setDirectory(folder)} style={styles.folderRow}><Image source={folderIcon} style={styles.folderIcon} /><Text numberOfLines={1} style={styles.folderName}>{folder.name}</Text></SoundPressable>)}</ScrollView>
      <View style={styles.fieldRow}><Text style={styles.label}>{es ? 'Nombre:' : 'File name:'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={name} onChangeText={(value) => { setName(value); setError(''); }} onSubmitEditing={() => void confirm()} autoCapitalize="none" autoCorrect={false} style={styles.input} /></View>
      {!!error && <Text numberOfLines={2} style={styles.error}>{error}</Text>}
      <View style={styles.actions}><SoundPressable disabled={saving} onPress={createFolder} style={[styles.button, saving && styles.disabled]}><Text style={styles.buttonText}>{es ? 'Nueva carpeta' : 'New Folder'}</Text></SoundPressable><View style={styles.spacer} /><SoundPressable disabled={saving} onPress={() => void confirm()} style={[styles.button, saving && styles.disabled]}><Text style={styles.buttonText}>{saving ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar' : 'Save')}</Text></SoundPressable><SoundPressable disabled={saving} onPress={onCancel} style={[styles.button, saving && styles.disabled]}><Text style={styles.buttonText}>{es ? 'Cancelar' : 'Cancel'}</Text></SoundPressable></View>
    </View></View>
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({ modalLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1200, elevation: 1200 }, shade: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 10, backgroundColor: 'rgba(0,0,0,.35)' }, dialog: { width: '100%', maxWidth: 560, maxHeight: '92%', padding: 3, backgroundColor: '#c0c0c0', ...raised }, titleBar: { minHeight: 31, flexDirection: 'row', alignItems: 'center', paddingLeft: 8, backgroundColor: '#000080' }, title: { flex: 1, color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 12 }, close: { ...raised, width: 27, height: 25, margin: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, closeText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 11 }, locationRow: { flexDirection: 'row', alignItems: 'center', gap: 5, padding: 7 }, label: { width: 68, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, pathBox: { ...inset, flex: 1, minHeight: 27, justifyContent: 'center', paddingHorizontal: 6, backgroundColor: '#fff' }, path: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, smallButton: { ...raised, width: 34, minHeight: 28, alignItems: 'center', justifyContent: 'center' }, list: { minHeight: 100, maxHeight: 260, marginHorizontal: 7, backgroundColor: '#fff', ...inset }, listContent: { padding: 4 }, folderRow: { minHeight: 31, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 5 }, folderIcon: { width: 22, height: 22, resizeMode: 'contain' }, folderName: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 5, padding: 7 }, input: { ...inset, flex: 1, minHeight: 28, paddingHorizontal: 6, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 10 }, error: { marginHorizontal: 7, padding: 5, color: '#a00000', backgroundColor: '#fff0f0', fontFamily: 'MSW98UI', fontSize: 9 }, actions: { flexDirection: 'row', gap: 6, padding: 7 }, spacer: { flex: 1 }, button: { ...raised, minWidth: 78, minHeight: 29, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }, disabled: { opacity: .55 }, buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 } });
