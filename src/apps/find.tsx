import { SoundPressable } from '../components/sound-pressable';
import { useState } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { requestFileManagerNavigate } from '../lib/file-manager-events';
import { requestNotepadOpen } from '../lib/notepad-events';
import { requestWordPadOpen } from '../lib/wordpad-events';
import { requestPdfOpen } from '../lib/pdf-events';
import { getMediaOpenTarget, requestMediaOpen } from '../lib/media-events';
import type { AppId, AppLanguage } from './catalog';

const root = new Directory(Paths.document, 'Win98C');
type Result = { name: string; uri: string; relative: string; directory: boolean; extension: string; size: number };
const text = new Set(['.txt', '.log', '.ini', '.bat', '.cfg', '.md', '.c', '.h', '.html', '.htm', '.css', '.js']);
const media = new Set(['.mp3', '.wav', '.m4a', '.aac', '.flac', '.mp4', '.mov', '.m4v', '.webm']);
const findIcon = require('../../assets/icons/win98/find.png');
const folderIcon = require('../../assets/icons/win98/files/folder.png');
const fileIcon = require('../../assets/icons/win98/files/document.png');

export function FindApp({ language, openApp }: { language: AppLanguage; openApp: (id: AppId) => void }) {
  const es = language === 'es';
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(es ? 'Escribe todo o parte del nombre.' : 'Type all or part of the file name.');

  const search = () => {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle) return;
    setBusy(true);
    setTimeout(() => {
      try {
        const found: Result[] = [];
        const walk = (directory: Directory, prefix = 'C:\\') => {
          for (const item of directory.list()) {
            if (item.name === '.recycle-index.json') continue;
            const isDirectory = item instanceof Directory;
            const relative = `${prefix}${item.name}`;
            if (item.name.toLocaleLowerCase().includes(needle)) {
              const info = item.info();
              found.push({ name: item.name, uri: item.uri, relative, directory: isDirectory, extension: isDirectory ? '' : (item as File).extension.toLowerCase(), size: info.size ?? 0 });
            }
            if (isDirectory && found.length < 250) walk(item, `${relative}\\`);
          }
        };
        if (root.exists) walk(root);
        setResults(found); setStatus(es ? `${found.length} resultado(s).` : `${found.length} result(s).`);
      } catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
      setBusy(false);
    }, 10);
  };
  const open = (result: Result) => {
    if (result.directory) { requestFileManagerNavigate(result.uri); openApp('files'); }
    else if (text.has(result.extension)) { requestNotepadOpen(result.uri); openApp('notepad'); }
    else if (result.extension === '.docx') { requestWordPadOpen(result.uri); openApp('notes'); }
    else if (result.extension === '.pdf') { requestPdfOpen(result.uri, result.name); openApp('pdf'); }
    else if (media.has(result.extension)) { const player = getMediaOpenTarget(); requestMediaOpen(result.uri, result.name); openApp(player); }
    else { requestFileManagerNavigate(new File(result.uri).parentDirectory.uri); openApp('files'); }
  };
  return <View style={styles.root}><View style={styles.banner}><Image source={findIcon} style={styles.hero} /><View><Text style={styles.title}>{es ? 'Buscar archivos o carpetas' : 'Find Files or Folders'}</Text><Text style={styles.subtitle}>{es ? 'Busca dentro de Mi PC.' : 'Search inside My Computer.'}</Text></View></View><View style={styles.form}><Text style={styles.label}>{es ? 'Nombre:' : 'Named:'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={query} onChangeText={setQuery} onSubmitEditing={search} autoCapitalize="none" style={styles.input} /><SoundPressable disabled={busy} onPress={search} style={styles.button}><Text style={styles.buttonText}>{busy ? (es ? 'Buscando…' : 'Searching…') : (es ? 'Buscar ahora' : 'Find Now')}</Text></SoundPressable></View><View style={styles.header}><Text style={[styles.headerText, styles.nameColumn]}>{es ? 'Nombre' : 'Name'}</Text><Text style={[styles.headerText, styles.pathColumn]}>{es ? 'En carpeta' : 'In Folder'}</Text></View><ScrollView style={styles.list}>{results.map((result) => <SoundPressable key={result.uri} onPress={() => open(result)} style={styles.row}><Image source={result.directory ? folderIcon : fileIcon} style={styles.icon} /><Text numberOfLines={1} style={[styles.rowText, styles.nameColumn]}>{result.name}</Text><Text numberOfLines={1} style={[styles.rowText, styles.pathColumn]}>{result.relative}</Text></SoundPressable>)}</ScrollView><View style={styles.status}><Text style={styles.statusText}>{status}</Text></View></View>;
}
const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: '#c0c0c0' }, banner: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, backgroundColor: '#fff' }, hero: { width: 42, height: 42 }, title: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 14 }, subtitle: { color: '#444', fontFamily: 'MSW98UI', fontSize: 9, marginTop: 3 }, form: { minHeight: 45, flexDirection: 'row', alignItems: 'center', gap: 6, padding: 7 }, label: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, input: { ...inset, flex: 1, height: 25, paddingHorizontal: 5, backgroundColor: '#fff', color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, button: { ...raised, minWidth: 85, height: 27, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 }, buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, header: { height: 25, flexDirection: 'row', paddingLeft: 30, backgroundColor: '#c0c0c0', ...raised }, headerText: { padding: 5, color: '#111', fontFamily: 'MSW98UIBold', fontSize: 8, borderRightWidth: 1, borderRightColor: '#808080' }, nameColumn: { width: '38%' }, pathColumn: { flex: 1 }, list: { flex: 1, backgroundColor: '#fff', ...inset }, row: { minHeight: 26, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 5 }, icon: { width: 18, height: 18 }, rowText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, status: { height: 23, justifyContent: 'center', paddingHorizontal: 6, ...inset }, statusText: { color: '#333', fontFamily: 'MSW98UI', fontSize: 8 } });
