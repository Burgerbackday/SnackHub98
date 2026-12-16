import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useState } from 'react';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { createDocx, readDocx, type DocxFormatting } from '../lib/docx';
import { onWordPadOpen, publishWordPadSaved } from '../lib/wordpad-events';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { SaveAsDialog, type SaveAsTarget } from '../components/save-as-dialog';
import { ClassicMenuBar } from '../components/classic-menu-bar';
import { VirtualFilePicker } from '../components/virtual-file-picker';
import type { AppLanguage } from './catalog';

const defaultFormatting: DocxFormatting = { bold: false, italic: false, alignment: 'left', fontSize: 12 };

function Tool({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return <SoundPressable onPress={onPress} style={[styles.tool, active && styles.toolActive]}><Text style={[styles.toolText, active && styles.toolTextActive]}>{label}</Text></SoundPressable>;
}

export function WordPadApp({ language }: { language: AppLanguage }) {
  const es = language === 'es';
  const [text, setText] = useState('');
  const [name, setName] = useState('Document1.docx');
  const [uri, setUri] = useState<string | null>(null);
  const [formatting, setFormatting] = useState(defaultFormatting);
  const [status, setStatus] = useState(es ? 'Documento nuevo' : 'New document');
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [openPicker, setOpenPicker] = useState(false);

  const load = async (nextUri: string) => {
    try {
      const file = new File(nextUri);
      setText(await readDocx(await file.bytes()));
      setName(file.name);
      setUri(nextUri);
      setStatus(es ? 'Documento abierto' : 'Document opened');
    } catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
  };

  useEffect(() => onWordPadOpen((nextUri) => { void load(nextUri); }), [es]);

  const save = async (saveAs = false) => {
    if (saveAs || !uri) { setSaveAsOpen(true); return; }
    try {
      const target = new File(uri);
      const bytes = await createDocx(text, formatting);
      if (!target.exists) target.create();
      target.write(bytes);
      setName(target.name);
      setUri(target.uri);
      setStatus(es ? `Guardado en C:\\My Documents\\${target.name}` : `Saved to C:\\My Documents\\${target.name}`);
      publishWordPadSaved();
    } catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
  };
  const saveTo = async (choice: SaveAsTarget) => {
    const finalName = choice.name.toLowerCase().endsWith('.docx') ? choice.name : `${choice.name}.docx`;
    const target = new File(choice.directory, finalName);
    const bytes = await createDocx(text, formatting);
    if (!target.exists) target.create(); target.write(bytes);
    setName(target.name); setUri(target.uri); setSaveAsOpen(false);
    setStatus(`${es ? 'Guardado en' : 'Saved to'} ${choice.windowsPath.toLowerCase().endsWith('.docx') ? choice.windowsPath : `${choice.windowsPath}.docx`}`);
    publishWordPadSaved();
  };

  const share = async () => {
    if (!uri) { await save(); return; }
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', dialogTitle: name });
  };

  const newDocument = () => { setText(''); setName('Document1.docx'); setUri(null); setFormatting(defaultFormatting); setStatus(es ? 'Documento nuevo' : 'New document'); };

  return <View style={styles.root}>
    <ClassicMenuBar menus={[
      { id: 'file', label: es ? 'Archivo' : 'File', items: [
        { label: es ? 'Nuevo' : 'New', shortcut: 'Ctrl+N', onPress: newDocument }, { label: es ? 'Abrir…' : 'Open…', shortcut: 'Ctrl+O', onPress: () => setOpenPicker(true) }, { separator: true, label: '' },
        { label: es ? 'Guardar' : 'Save', shortcut: 'Ctrl+S', onPress: () => void save() }, { label: es ? 'Guardar como…' : 'Save As…', onPress: () => void save(true) }, { label: es ? 'Compartir…' : 'Share…', onPress: () => void share() },
      ] },
      { id: 'edit', label: es ? 'Edición' : 'Edit' }, { id: 'view', label: es ? 'Ver' : 'View' }, { id: 'insert', label: es ? 'Insertar' : 'Insert' }, { id: 'format', label: es ? 'Formato' : 'Format' }, { id: 'help', label: es ? 'Ayuda' : 'Help' },
    ]} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.toolbarScroll} contentContainerStyle={styles.toolbar}>
      <Tool label="B" active={formatting.bold} onPress={() => setFormatting((value) => ({ ...value, bold: !value.bold }))} /><Tool label="I" active={formatting.italic} onPress={() => setFormatting((value) => ({ ...value, italic: !value.italic }))} />
      <Tool label="Left" active={formatting.alignment === 'left'} onPress={() => setFormatting((value) => ({ ...value, alignment: 'left' }))} /><Tool label="Center" active={formatting.alignment === 'center'} onPress={() => setFormatting((value) => ({ ...value, alignment: 'center' }))} /><Tool label="Right" active={formatting.alignment === 'right'} onPress={() => setFormatting((value) => ({ ...value, alignment: 'right' }))} />
      <Tool label="A-" onPress={() => setFormatting((value) => ({ ...value, fontSize: Math.max(8, value.fontSize - 1) }))} /><Text style={styles.size}>{formatting.fontSize}</Text><Tool label="A+" onPress={() => setFormatting((value) => ({ ...value, fontSize: Math.min(36, value.fontSize + 1) }))} />
    </ScrollView>
    <View style={styles.nameRow}><Text style={styles.nameLabel}>{es ? 'Nombre:' : 'Name:'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={name} onChangeText={setName} autoCapitalize="none" style={styles.nameInput} /></View>
    <View style={styles.ruler}><Text style={styles.rulerText}>1       2       3       4       5       6       7</Text></View>
    <ScrollView keyboardDismissMode="interactive" style={styles.paperArea} contentContainerStyle={styles.paperAreaContent} keyboardShouldPersistTaps="handled"><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} multiline value={text} onChangeText={setText} placeholder={es ? 'Escribe el documento aquí…' : 'Type your document here…'} placeholderTextColor="#888" textAlign={formatting.alignment} style={[styles.paper, { fontSize: formatting.fontSize, fontFamily: formatting.bold ? 'MSW98UIBold' : 'MSW98UI', fontStyle: formatting.italic ? 'italic' : 'normal' }]} /></ScrollView>
    <View style={styles.status}><Text numberOfLines={1} style={styles.statusText}>{status}</Text><Text style={styles.statusText}>{text.length} {es ? 'caracteres' : 'characters'}</Text></View>
    <SaveAsDialog key={`${saveAsOpen}-${name}`} visible={saveAsOpen} language={language} defaultName={name} onCancel={() => setSaveAsOpen(false)} onSave={saveTo} />
    <VirtualFilePicker visible={openPicker} language={language} title={es ? 'Abrir documento WordPad' : 'Open WordPad Document'} extensions={['.docx']} onCancel={() => setOpenPicker(false)} onPick={(picked) => { setOpenPicker(false); void load(picked.uri); }} />
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 260, backgroundColor: '#c0c0c0' },
  menu: { height: 25, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 7, borderBottomWidth: 1, borderBottomColor: '#808080' }, menuText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10, textDecorationLine: 'underline' },
  toolbarScroll: { flexGrow: 0, borderTopWidth: 1, borderTopColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#808080' }, toolbar: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 3, padding: 4 },
  tool: { ...raised, minWidth: 29, height: 27, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }, toolActive: { ...inset, backgroundColor: '#aaa' }, toolText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, toolTextActive: { fontFamily: 'MSW98UIBold' }, separator: { width: 1, height: 27, marginHorizontal: 3, backgroundColor: '#777' }, size: { width: 22, textAlign: 'center', color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  nameRow: { height: 30, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6 }, nameLabel: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, nameInput: { ...inset, flex: 1, height: 23, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: '#fff', color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  ruler: { height: 19, marginHorizontal: 8, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: '#fff', ...inset }, rulerText: { color: '#555', fontFamily: 'MSW98UI', fontSize: 8 },
  paperArea: { flex: 1, margin: 5, backgroundColor: '#808080', ...inset }, paperAreaContent: { flexGrow: 1, alignItems: 'center', padding: 8 }, paper: { width: '94%', minHeight: 360, padding: 22, color: '#111', backgroundColor: '#fff', textAlignVertical: 'top', shadowColor: '#000', shadowOpacity: 0.35, shadowOffset: { width: 3, height: 3 }, shadowRadius: 0 },
  status: { height: 23, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4, paddingHorizontal: 5, ...inset }, statusText: { flexShrink: 1, color: '#222', fontFamily: 'MSW98UI', fontSize: 9 },
});
