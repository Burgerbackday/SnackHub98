import { SoundPressable } from './sound-pressable';
import { useMemo, useState } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AppLanguage } from '../apps/catalog';
import { insetBevel, raisedBevel, useDesktopTheme } from '../theme/desktop-theme';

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

export function VirtualFilePicker({ visible, language, title, extensions, multiple = false, onCancel, onPick, onPickMany }: {
  visible: boolean;
  language: AppLanguage;
  title?: string;
  extensions?: string[];
  multiple?: boolean;
  onCancel: () => void;
  onPick?: (file: VirtualPickedFile) => void;
  onPickMany?: (files: VirtualPickedFile[]) => void;
}) {
  const { theme } = useDesktopTheme();
  const es = language === 'es';
  const [directory, setDirectory] = useState<Directory>(() => ensureRoot());
  const [selected, setSelected] = useState<string[]>([]);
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
    const picked = { uri: file.uri, name: file.name };
    if (!multiple) { setSelected([]); onPick?.(picked); return; }
    setSelected((current) => current.includes(file.uri) ? current.filter((uri) => uri !== file.uri) : [...current, file.uri]);
  };
  const confirmMany = () => {
    const files = entries.filter((item): item is File => item instanceof File && selected.includes(item.uri)).map((item) => ({ uri: item.uri, name: item.name }));
    if (files.length) {
      setSelected([]);
      onPickMany?.(files);
    }
  };
  const closePicker = () => {
    setSelected([]);
    onCancel();
  };

  if (!visible) return null;

  // Keep this picker inside the existing React Native surface. A native Modal
  // asks UIKit to present a new full-screen controller; on landscape-only iOS
  // builds that can abort in _UIFullscreenPresentationController while it
  // negotiates mixed orientations.
  return <View style={styles.modalLayer}>
    <View style={styles.shade}><View style={[styles.dialog, raisedBevel(theme), { backgroundColor: theme.colors.surface, borderRadius: theme.metrics.windowRadius }]}>
      <View style={[styles.titleBar, { minHeight: theme.metrics.titleBarHeight, backgroundColor: theme.colors.activeTitleStart }]}><Text numberOfLines={1} style={[styles.title, { color: theme.colors.titleText }]}>{title ?? (es ? 'Abrir' : 'Open')}</Text><SoundPressable onPress={closePicker} style={[styles.close, raisedBevel(theme), { backgroundColor: theme.colors.surface, borderRadius: theme.metrics.controlRadius }]}><Text style={[styles.closeText, { color: theme.colors.text }]}>X</Text></SoundPressable></View>
      <View style={styles.location}><Text style={[styles.label, { color: theme.colors.text }]}>{es ? 'Buscar en:' : 'Look in:'}</Text><View style={[styles.pathBox, insetBevel(theme), { backgroundColor: theme.colors.field }]}><Text numberOfLines={1} style={[styles.path, { color: theme.colors.text }]}>{windowsPath(directory)}</Text></View><SoundPressable disabled={windowsPath(directory) === 'C:\\'} onPress={goUp} style={[styles.smallButton, raisedBevel(theme)]}><Text style={[styles.buttonText, { color: theme.colors.text }]}>..</Text></SoundPressable></View>
      <ScrollView style={[styles.list, insetBevel(theme), { backgroundColor: theme.colors.field }]} contentContainerStyle={styles.listContent}>
        {entries.map((item) => {
          const folder = item instanceof Directory;
          const source = folder ? folderIcon : (item as File).extension.toLowerCase() === '.pdf' ? pdfIcon : documentIcon;
          return <SoundPressable key={item.uri} onPress={() => folder ? (setSelected([]), setDirectory(item as Directory)) : chooseFile(item as File)} style={[styles.entry, selected.includes(item.uri) && { backgroundColor: theme.colors.selection }]}><Image source={source} style={styles.icon} /><Text numberOfLines={1} style={[styles.entryName, { color: theme.colors.text }, selected.includes(item.uri) && { color: theme.colors.selectionText }]}>{item.name}</Text></SoundPressable>;
        })}
        {!entries.length && <Text style={styles.empty}>{es ? 'No hay archivos compatibles en esta carpeta.' : 'No compatible files in this folder.'}</Text>}
      </ScrollView>
      <View style={styles.footer}><Text style={[styles.hint, { color: theme.colors.mutedText }]}>{multiple ? (es ? `${selected.length} archivo(s) seleccionado(s).` : `${selected.length} file(s) selected.`) : (es ? 'Selecciona un archivo del disco virtual C:.' : 'Select a file from the virtual C: drive.')}</Text>{multiple && <SoundPressable disabled={!selected.length} onPress={confirmMany} style={[styles.button, raisedBevel(theme), !selected.length && styles.disabled]}><Text style={[styles.buttonText, { color: theme.colors.text }]}>{es ? 'Abrir' : 'Open'}</Text></SoundPressable>}<SoundPressable onPress={closePicker} style={[styles.button, raisedBevel(theme)]}><Text style={[styles.buttonText, { color: theme.colors.text }]}>{es ? 'Cancelar' : 'Cancel'}</Text></SoundPressable></View>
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
  close: { ...raised, width: 27, height: 25, margin: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' },
  closeText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 11 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 5, padding: 7 },
  label: { width: 68, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  pathBox: { ...inset, flex: 1, minHeight: 27, justifyContent: 'center', paddingHorizontal: 6, backgroundColor: '#fff' },
  path: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  smallButton: { ...raised, width: 34, minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  list: { minHeight: 150, maxHeight: 360, marginHorizontal: 7, backgroundColor: '#fff', ...inset },
  listContent: { padding: 5 },
  entry: { minHeight: 35, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  entrySelected: { backgroundColor: '#000080' },
  icon: { width: 25, height: 25, resizeMode: 'contain' },
  entryName: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  entryNameSelected: { color: '#fff' },
  empty: { padding: 12, color: '#666', fontFamily: 'MSW98UI', fontSize: 9 },
  footer: { minHeight: 43, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 7 },
  hint: { flex: 1, color: '#444', fontFamily: 'MSW98UI', fontSize: 9 },
  button: { ...raised, minWidth: 80, minHeight: 29, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  disabled: { opacity: 0.45 },
});
