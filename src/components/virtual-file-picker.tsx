import { SoundPressable } from './sound-pressable';
import { useMemo, useState } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AppLanguage } from '../apps/catalog';
import { insetBevel, raisedBevel, useDesktopTheme } from '../theme/desktop-theme';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';

const root = new Directory(Paths.document, 'Win98C');
const folderIcon = require('../../assets/icons/win98/files/folder.png');
const documentIcon = require('../../assets/icons/win98/files/document.png');
const pdfIcon = require('../../assets/icons/win98/pdf-reader.png');

function ensureRoot() {
  if (!root.exists) root.create({ intermediates: true, idempotent: true });
  return root;
}

function windowsPath(directory: Directory) {
  const relative = decodeURIComponent(directory.uri).split('/Win98C/')[1] ?? '';
  return relative ? `C:\\${relative.replaceAll('/', '\\').replace(/\\$/, '')}` : 'C:\\';
}

export type VirtualPickedFile = { uri: string; name: string };

export function VirtualFilePicker({ visible, language, title, extensions, multiple = false, mode = 'open', suggestedName = '', initialDirectoryUri, saveTypeLabel, onCancel, onPick, onPickMany, onSave }: {
  visible: boolean;
  language: AppLanguage;
  title?: string;
  extensions?: string[];
  multiple?: boolean;
  mode?: 'open' | 'save';
  suggestedName?: string;
  initialDirectoryUri?: string;
  saveTypeLabel?: string;
  onCancel: () => void;
  onPick?: (file: VirtualPickedFile) => void;
  onPickMany?: (files: VirtualPickedFile[]) => void;
  onSave?: (directoryUri: string, fileName: string) => void;
}) {
  const { theme } = useDesktopTheme();
  const es = language === 'es';
  const [directory, setDirectory] = useState<Directory>(() => initialDirectoryUri ? new Directory(initialDirectoryUri) : ensureRoot());
  const [selected, setSelected] = useState<string[]>([]);
  const [saveName, setSaveName] = useState(suggestedName);
  const allowed = useMemo(() => new Set((extensions ?? []).map((value) => value.toLowerCase().replace(/^\.?/, '.'))), [extensions]);
  const entries = useMemo(() => {
    if (!visible) return [];
    try {
      return directory.list().filter((item) => item instanceof Directory || allowed.size === 0 || allowed.has((item as File).extension.toLowerCase())).sort((a, b) => {
        if (a instanceof Directory && b instanceof File) return -1;
        if (a instanceof File && b instanceof Directory) return 1;
        return a.name.localeCompare(b.name);
      });
    } catch { return []; }
  }, [allowed, directory, visible]);
  const goUp = () => {
    if (windowsPath(directory) === 'C:\\') return;
    const parent = directory.parentDirectory;
    if (decodeURIComponent(parent.uri).includes('/Win98C')) setDirectory(parent);
  };
  const chooseFile = (file: File) => {
    if (mode === 'save') { setSelected([file.uri]); setSaveName(file.name); return; }
    if (!multiple) { setSelected([file.uri]); return; }
    setSelected((current) => current.includes(file.uri) ? current.filter((uri) => uri !== file.uri) : [...current, file.uri]);
  };
  const confirmSelection = () => {
    if (mode === 'save') {
      const name = saveName.trim();
      if (name) onSave?.(directory.uri, name);
      return;
    }
    const files = entries.filter((item): item is File => item instanceof File && selected.includes(item.uri)).map((item) => ({ uri: item.uri, name: item.name }));
    if (files.length) {
      setSelected([]);
      if (multiple) onPickMany?.(files);
      else onPick?.(files[0]);
    }
  };
  const closePicker = () => {
    setSelected([]);
    onCancel();
  };

  if (!visible) return null;

  const selectedNames = entries.filter((item) => item instanceof File && selected.includes(item.uri)).map((item) => item.name);
  const typeLabel = saveTypeLabel ?? (allowed.size
    ? `${es ? 'Archivos compatibles' : 'Supported files'} (${[...allowed].map((value) => `*${value}`).join(';')})`
    : (es ? 'Todos los archivos (*.*)' : 'All files (*.*)'));
  const canConfirm = mode === 'save' ? Boolean(saveName.trim()) : selected.length > 0;

  // Keep this picker inside the existing React Native surface. A native Modal
  // asks UIKit to present a new full-screen controller; on landscape-only iOS
  // builds that can abort in _UIFullscreenPresentationController while it
  // negotiates mixed orientations.
  return <View style={styles.modalLayer}>
    <View style={styles.shade}><View style={[styles.dialog, raisedBevel(theme), { backgroundColor: theme.colors.surface, borderRadius: theme.metrics.windowRadius }]}>
      <View style={[styles.titleBar, { minHeight: theme.metrics.titleBarHeight, backgroundColor: theme.colors.activeTitleStart }]}><Text numberOfLines={1} style={[styles.title, { color: theme.colors.titleText }]}>{title ?? (mode === 'save' ? (es ? 'Guardar como' : 'Save As') : (es ? 'Abrir archivo(s)' : 'Open file(s)'))}</Text><View style={styles.titleButtons}><View style={[styles.help, raisedBevel(theme), { backgroundColor: theme.colors.surface }]}><Text style={[styles.closeText, { color: theme.colors.text }]}>?</Text></View><SoundPressable onPress={closePicker} style={[styles.close, raisedBevel(theme), { backgroundColor: theme.colors.surface, borderRadius: theme.metrics.controlRadius }]}><Text style={[styles.closeText, { color: theme.colors.text }]}>X</Text></SoundPressable></View></View>
      <View style={styles.location}><Text style={[styles.label, { color: theme.colors.text }]}>{mode === 'save' ? (es ? 'Guardar en:' : 'Save in:') : (es ? 'Buscar en:' : 'Look in:')}</Text><View style={[styles.pathBox, insetBevel(theme), { backgroundColor: theme.colors.field }]}><Image source={folderIcon} style={styles.pathIcon} /><Text numberOfLines={1} style={[styles.path, { color: theme.colors.text }]}>{windowsPath(directory)}</Text><Text style={[styles.dropArrow, { color: theme.colors.text }]}>▼</Text></View><SoundPressable disabled={windowsPath(directory) === 'C:\\'} onPress={goUp} style={[styles.smallButton, raisedBevel(theme)]}><Text style={[styles.upText, { color: theme.colors.text }]}>↥</Text></SoundPressable><View style={[styles.smallButton, raisedBevel(theme)]}><Image source={folderIcon} style={styles.toolIcon} /></View><View style={[styles.smallButton, raisedBevel(theme)]}><Text style={[styles.viewsText, { color: theme.colors.text }]}>▦</Text></View></View>
      <ScrollView style={[styles.list, insetBevel(theme), { backgroundColor: theme.colors.field }]} contentContainerStyle={styles.listContent}>
        {entries.map((item) => {
          const folder = item instanceof Directory;
          const source = folder ? folderIcon : (item as File).extension.toLowerCase() === '.pdf' ? pdfIcon : documentIcon;
          return <SoundPressable key={item.uri} onPress={() => folder ? (setSelected([]), setDirectory(item as Directory)) : chooseFile(item as File)} style={[styles.entry, selected.includes(item.uri) && { backgroundColor: theme.colors.selection }]}><Image source={source} style={styles.icon} /><Text numberOfLines={1} style={[styles.entryName, { color: theme.colors.text }, selected.includes(item.uri) && { color: theme.colors.selectionText }]}>{item.name}</Text></SoundPressable>;
        })}
        {!entries.length && <Text style={styles.empty}>{es ? 'No hay archivos compatibles en esta carpeta.' : 'No compatible files in this folder.'}</Text>}
      </ScrollView>
      <View style={styles.footer}><View style={styles.fields}><View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: theme.colors.text }]}>{es ? 'Nombre:' : 'File name:'}</Text>{mode === 'save' ? <ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={saveName} onChangeText={setSaveName} onProxySubmitText={confirmSelection} onSubmitEditing={confirmSelection} autoCapitalize="none" autoCorrect={false} keyboardType="default" returnKeyType="done" selectTextOnFocus style={[styles.valueBox, styles.saveInput, { color: theme.colors.text, backgroundColor: theme.colors.field }]} /> : <View style={[styles.valueBox, insetBevel(theme), { backgroundColor: theme.colors.field }]}><Text numberOfLines={1} style={[styles.valueText, { color: theme.colors.text }]}>{selectedNames.join('; ')}</Text></View>}</View><View style={styles.fieldRow}><Text style={[styles.fieldLabel, { color: theme.colors.text }]}>{mode === 'save' ? (es ? 'Guardar como:' : 'Save as type:') : (es ? 'Tipo:' : 'Files of type:')}</Text><View style={[styles.valueBox, insetBevel(theme), { backgroundColor: theme.colors.field }]}><Text numberOfLines={1} style={[styles.valueText, { color: theme.colors.text }]}>{typeLabel}</Text><Text style={[styles.dropArrow, { color: theme.colors.text }]}>▼</Text></View></View></View><View style={styles.actions}><SoundPressable disabled={!canConfirm} onPress={confirmSelection} style={[styles.button, raisedBevel(theme), !canConfirm && styles.disabled]}><Text style={[styles.buttonText, { color: theme.colors.text }]}>{mode === 'save' ? (es ? 'Guardar' : 'Save') : (es ? 'Abrir' : 'Open')}</Text></SoundPressable><SoundPressable onPress={closePicker} style={[styles.button, raisedBevel(theme)]}><Text style={[styles.buttonText, { color: theme.colors.text }]}>{es ? 'Cancelar' : 'Cancel'}</Text></SoundPressable></View></View>
    </View></View>
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  modalLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1000, elevation: 1000 },
  shade: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 10, backgroundColor: 'rgba(0,0,0,.35)' },
  dialog: { width: '100%', maxWidth: 570, maxHeight: '90%', padding: 3, backgroundColor: '#c0c0c0', ...raised },
  titleBar: { minHeight: 31, flexDirection: 'row', alignItems: 'center', paddingLeft: 8, backgroundColor: '#000080' },
  title: { flex: 1, color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 12 },
  titleButtons: { flexDirection: 'row', alignItems: 'center' },
  help: { ...raised, width: 27, height: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' },
  close: { ...raised, width: 27, height: 25, margin: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' },
  closeText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 11 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 5, padding: 7 },
  label: { width: 68, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  pathBox: { ...inset, flex: 1, minHeight: 27, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5, backgroundColor: '#fff' },
  pathIcon: { width: 19, height: 19, marginRight: 5, resizeMode: 'contain' },
  path: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  dropArrow: { marginLeft: 5, color: '#111', fontFamily: 'MSW98UI', fontSize: 8 },
  smallButton: { ...raised, width: 30, minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  toolIcon: { width: 18, height: 18, resizeMode: 'contain' },
  upText: { fontFamily: 'MSW98UIBold', fontSize: 16 },
  viewsText: { fontFamily: 'MSW98UIBold', fontSize: 15 },
  list: { minHeight: 150, maxHeight: 360, marginHorizontal: 7, backgroundColor: '#fff', ...inset },
  listContent: { padding: 5 },
  entry: { minHeight: 35, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  entrySelected: { backgroundColor: '#000080' },
  icon: { width: 25, height: 25, resizeMode: 'contain' },
  entryName: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  entryNameSelected: { color: '#fff' },
  empty: { padding: 12, color: '#666', fontFamily: 'MSW98UI', fontSize: 9 },
  footer: { minHeight: 72, flexDirection: 'row', alignItems: 'stretch', gap: 9, padding: 7 },
  fields: { flex: 1, gap: 5 },
  fieldRow: { minHeight: 27, flexDirection: 'row', alignItems: 'center', gap: 6 },
  fieldLabel: { width: 68, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  valueBox: { ...inset, flex: 1, minHeight: 27, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5, backgroundColor: '#fff' },
  saveInput: { height: 27, paddingVertical: 0, fontFamily: 'MSW98UI', fontSize: 9 },
  valueText: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  actions: { width: 88, justifyContent: 'space-between' },
  button: { ...raised, minWidth: 80, minHeight: 29, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  disabled: { opacity: 0.45 },
});
