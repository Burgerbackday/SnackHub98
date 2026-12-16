import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useState } from 'react';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { SaveAsDialog, type SaveAsTarget } from '../components/save-as-dialog';
import { ClassicMenuBar } from '../components/classic-menu-bar';
import { VirtualFilePicker } from '../components/virtual-file-picker';
import { onNotepadOpen, publishNotepadSaved } from '../lib/notepad-events';
import type { AppLanguage } from './catalog';

function Button({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return <SoundPressable onPress={onPress} style={[styles.button, active && styles.buttonPressed]}><Text style={styles.buttonText}>{label}</Text></SoundPressable>;
}

export function NotepadApp({ language }: { language: AppLanguage }) {
  const es = language === 'es';
  const [text, setText] = useState('');
  const [name, setName] = useState('Untitled.txt');
  const [uri, setUri] = useState<string | null>(null);
  const [wordWrap, setWordWrap] = useState(true);
  const [status, setStatus] = useState(es ? 'Sin título' : 'Untitled');
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [openPicker, setOpenPicker] = useState(false);

  const load = async (nextUri: string) => {
    try {
      const file = new File(nextUri);
      setText(await file.text());
      setName(file.name);
      setUri(file.uri);
      setStatus(es ? `Abierto: ${file.name}` : `Opened: ${file.name}`);
    } catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
  };

  useEffect(() => onNotepadOpen((nextUri) => { void load(nextUri); }), [es]);

  const save = async (saveAs = false) => {
    if (saveAs || !uri) { setSaveAsOpen(true); return null; }
    try {
      const target = new File(uri);
      if (!target.exists) target.create();
      target.write(text);
      setName(target.name);
      setUri(target.uri);
      setStatus(es ? `Guardado en C:\\My Documents\\${target.name}` : `Saved to C:\\My Documents\\${target.name}`);
      publishNotepadSaved();
      return target.uri;
    } catch (error) { setStatus(error instanceof Error ? error.message : String(error)); return null; }
  };
  const saveTo = async (choice: SaveAsTarget) => {
    const finalName = choice.name.toLowerCase().endsWith('.txt') ? choice.name : `${choice.name}.txt`;
    const target = new File(choice.directory, finalName);
    if (!target.exists) target.create(); target.write(text);
    setName(target.name); setUri(target.uri); setSaveAsOpen(false);
    setStatus(`${es ? 'Guardado en' : 'Saved to'} ${choice.windowsPath.toLowerCase().endsWith('.txt') ? choice.windowsPath : `${choice.windowsPath}.txt`}`);
    publishNotepadSaved();
  };

  const open = () => setOpenPicker(true);

  const exportFile = async () => {
    const target = uri ?? await save();
    if (target && await Sharing.isAvailableAsync()) await Sharing.shareAsync(target, { dialogTitle: es ? 'Exportar documento' : 'Export document' });
  };

  const newFile = () => { setText(''); setName('Untitled.txt'); setUri(null); setStatus(es ? 'Sin título' : 'Untitled'); };

  return <View style={styles.root}>
    <ClassicMenuBar menus={[
      { id: 'file', label: es ? 'Archivo' : 'File', items: [
        { label: es ? 'Nuevo' : 'New', shortcut: 'Ctrl+N', onPress: newFile }, { label: es ? 'Abrir…' : 'Open…', shortcut: 'Ctrl+O', onPress: open }, { separator: true, label: '' },
        { label: es ? 'Guardar' : 'Save', shortcut: 'Ctrl+S', onPress: () => void save() }, { label: es ? 'Guardar como…' : 'Save As…', onPress: () => void save(true) }, { label: es ? 'Exportar…' : 'Export…', onPress: () => void exportFile() },
      ] },
      { id: 'edit', label: es ? 'Edición' : 'Edit' },
      { id: 'format', label: es ? 'Formato' : 'Format', items: [{ label: es ? 'Ajuste de línea' : 'Word Wrap', onPress: () => setWordWrap((value) => !value) }] },
      { id: 'help', label: es ? 'Ayuda' : 'Help' },
    ]} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.toolbarScroll} contentContainerStyle={styles.toolbar}>
      <Button label={es ? 'Ajuste de línea' : 'Word Wrap'} active={wordWrap} onPress={() => setWordWrap((value) => !value)} />
    </ScrollView>
    <View style={styles.nameRow}><Text style={styles.label}>{es ? 'Archivo:' : 'File:'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={name} onChangeText={setName} autoCapitalize="none" style={styles.nameInput} /></View>
    <ScrollView horizontal={!wordWrap} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" style={styles.editorFrame} contentContainerStyle={!wordWrap ? styles.noWrapContent : undefined}>
      <ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} multiline value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} textAlignVertical="top" style={[styles.editor, !wordWrap && styles.editorNoWrap]} />
    </ScrollView>
    <View style={styles.status}><Text numberOfLines={1} style={styles.statusText}>{status}</Text><Text style={styles.statusText}>{text.length} {es ? 'caracteres' : 'characters'}</Text></View>
    <SaveAsDialog key={`${saveAsOpen}-${name}`} visible={saveAsOpen} language={language} defaultName={name} onCancel={() => setSaveAsOpen(false)} onSave={saveTo} />
    <VirtualFilePicker visible={openPicker} language={language} title={es ? 'Abrir archivo de texto' : 'Open Text File'} extensions={['.txt', '.json', '.js', '.css', '.html', '.htm', '.md', '.csv', '.c', '.h']} onCancel={() => setOpenPicker(false)} onPick={(picked) => { setOpenPicker(false); void load(picked.uri); }} />
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 230, backgroundColor: '#c0c0c0' },
  menu: { height: 25, flexDirection: 'row', alignItems: 'center', gap: 17, paddingHorizontal: 7, borderBottomWidth: 1, borderBottomColor: '#808080' },
  menuText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10, textDecorationLine: 'underline' },
  toolbarScroll: { flexGrow: 0, borderTopWidth: 1, borderTopColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#808080' },
  toolbar: { minHeight: 37, flexDirection: 'row', alignItems: 'center', gap: 3, padding: 4 },
  button: { ...raised, minWidth: 42, height: 27, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center' },
  buttonPressed: { ...inset, backgroundColor: '#aaa' }, buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  nameRow: { height: 29, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 5 }, label: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  nameInput: { ...inset, flex: 1, height: 22, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: '#fff', color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  editorFrame: { flex: 1, margin: 4, backgroundColor: '#fff', ...inset }, noWrapContent: { minWidth: 1200 },
  editor: { flex: 1, minHeight: 300, padding: 5, backgroundColor: '#fff', color: '#111', fontFamily: 'MSW98UI', fontSize: 11 }, editorNoWrap: { width: 1200 },
  status: { height: 22, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 5, paddingHorizontal: 5, ...inset }, statusText: { flexShrink: 1, color: '#222', fontFamily: 'MSW98UI', fontSize: 8 },
});
