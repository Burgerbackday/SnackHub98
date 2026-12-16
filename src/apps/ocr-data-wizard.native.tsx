import { SoundPressable } from '../components/sound-pressable';
import { useState } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import { extractTextFromPage, getPageCount } from 'expo-pdf-text-extract';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { extractLocalStructuredData } from '../lib/local-llm';
import { VirtualFilePicker, type VirtualPickedFile } from '../components/virtual-file-picker';
import type { AppLanguage } from './catalog';

type DataKind = 'table' | 'contacts' | 'tasks' | 'events';
type Source = { uri: string; name: string; mime: string; image: boolean; text?: string };
type Table = { title: string; columns: string[]; rows: string[][] };
const wizardIcon = require('../../assets/icons/win98/classic-programs/imaging.png');
const fileIcon = require('../../assets/icons/win98/files/document.png');
const imageIcon = require('../../assets/icons/win98/files/image.png');

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;

function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <SoundPressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, pressed && styles.pressed, disabled && styles.disabled]}><Text style={styles.buttonText}>{label}</Text></SoundPressable>;
}

function mimeForName(name: string) {
  const extension = name.toLowerCase().split('.').pop();
  if (['png', 'jpg', 'jpeg', 'webp', 'heic'].includes(extension || '')) return `image/${extension === 'jpg' ? 'jpeg' : extension}`;
  if (extension === 'pdf') return 'application/pdf';
  if (extension === 'json') return 'application/json';
  if (extension === 'csv') return 'text/csv';
  return 'text/plain';
}

async function readSource(asset: VirtualPickedFile): Promise<Source> {
  const mime = mimeForName(asset.name);
  const image = mime.startsWith('image/') || /\.(png|jpe?g|webp|heic)$/i.test(asset.name);
  if (image) return { uri: asset.uri, name: asset.name, mime, image: true };
  if (mime === 'application/pdf' || /\.pdf$/i.test(asset.name)) {
    const pages = await getPageCount(asset.uri);
    const chunks: string[] = [];
    for (let page = 1; page <= Math.min(pages, 5); page += 1) chunks.push(`[Page ${page}]\n${await extractTextFromPage(asset.uri, page)}`);
    return { uri: asset.uri, name: asset.name, mime: 'application/pdf', image: false, text: chunks.join('\n\n') };
  }
  return { uri: asset.uri, name: asset.name, mime, image: false, text: await new File(asset.uri).text() };
}

function csvCell(value: string) { return `"${value.replace(/"/g, '""')}"`; }
function safeName(value: string) { return value.replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '') || 'ocr_data'; }

export function OcrDataWizardApp({ language, experimentalTextEngine, aiEngineMode, openApp }: { language: AppLanguage; experimentalTextEngine: boolean; aiEngineMode: import('../lib/network-config').AiEngineMode; openApp: (id: import('./catalog').AppId) => void }) {
  const es = language === 'es';
  const [step, setStep] = useState(0);
  const [source, setSource] = useState<Source | null>(null);
  const [kind, setKind] = useState<DataKind>('table');
  const [table, setTable] = useState<Table | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  const choose = () => {
    setError(''); setSaved('');
    setPickerOpen(true);
  };
  const acceptSource = async (picked: VirtualPickedFile) => {
    setPickerOpen(false);
    try { setSource(await readSource(picked)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const extract = async () => {
    if (!source || busy) return;
    setBusy(true); setProgress(0); setError(''); setSaved('');
    try {
      const result = await extractLocalStructuredData({ kind, language, documentText: source.text, imageUri: source.image ? source.uri : undefined, onLoadProgress: setProgress });
      setTable(result); setStep(2);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };
  const editCell = (row: number, column: number, value: string) => setTable((current) => current ? { ...current, rows: current.rows.map((cells, rowIndex) => rowIndex === row ? cells.map((cell, columnIndex) => columnIndex === column ? value : cell) : cells) } : current);
  const save = (format: 'csv' | 'json') => {
    if (!table) return;
    try {
      const directory = new Directory(Paths.document, 'Win98C', 'My Documents', 'OCR Exports');
      if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const name = `${safeName(table.title)}_${stamp}.${format}`;
      const file = new File(directory, name); file.create({ overwrite: true });
      if (format === 'csv') file.write([table.columns.map(csvCell).join(','), ...table.rows.map((row) => table.columns.map((_, index) => csvCell(row[index] ?? '')).join(','))].join('\n'));
      else file.write(JSON.stringify(table.rows.map((row) => Object.fromEntries(table.columns.map((column, index) => [column, row[index] ?? '']))), null, 2));
      setSaved(`C:\\My Documents\\OCR Exports\\${name}`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const reset = () => { setStep(0); setSource(null); setTable(null); setError(''); setSaved(''); setProgress(0); };

  const kinds: { id: DataKind; en: string; es: string; detailEn: string; detailEs: string }[] = [
    { id: 'table', en: 'Table or form', es: 'Tabla o formulario', detailEn: 'Rows, labels, amounts and general structured fields.', detailEs: 'Filas, etiquetas, cantidades y campos estructurados.' },
    { id: 'contacts', en: 'Contacts', es: 'Contactos', detailEn: 'Names, phones, email addresses and organizations.', detailEs: 'Nombres, teléfonos, correos y organizaciones.' },
    { id: 'tasks', en: 'Tasks', es: 'Tareas', detailEn: 'Action items, owners, due dates and status.', detailEs: 'Acciones, responsables, fechas límite y estado.' },
    { id: 'events', en: 'Events', es: 'Eventos', detailEn: 'Titles, dates, times, locations and attendees.', detailEs: 'Títulos, fechas, horas, lugares y asistentes.' },
  ];

  return <View style={styles.root}>
    <View style={styles.header}><Image source={wizardIcon} style={styles.headerIcon} /><View style={styles.headerCopy}><Text style={styles.title}>OCR DATA WIZARD</Text><Text style={styles.subtitle}>{es ? 'Asistente de extracción estructurada con Qwen' : 'Structured extraction assistant powered by Qwen'}</Text></View><Text style={styles.step}>{es ? 'Paso' : 'Step'} {step + 1} / 3</Text></View>
    <View style={styles.body}>
      {step === 0 && <ScrollView style={styles.pageScroll} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"><Text style={styles.heading}>{es ? 'Selecciona un documento o imagen' : 'Select a document or image'}</Text><Text style={styles.copy}>{es ? 'El asistente acepta archivos del disco virtual C: en formato imagen, PDF, TXT, CSV y JSON. Los PDF procesan las primeras cinco páginas.' : 'The wizard accepts image, PDF, TXT, CSV and JSON files from the virtual C: drive. PDF extraction processes the first five pages.'}</Text><View style={styles.sourceBox}>{source ? <><Image source={source.image ? imageIcon : fileIcon} style={styles.sourceIcon} /><View style={styles.sourceCopy}><Text numberOfLines={1} style={styles.sourceName}>{source.name}</Text><Text style={styles.small}>{source.image ? (es ? 'Imagen · se usará Qwen Vision' : 'Image · Qwen Vision will be used') : `${source.mime || 'Document'} · ${source.text?.length ?? 0} ${es ? 'caracteres' : 'characters'}`}</Text></View></> : <Text style={styles.empty}>{es ? 'No hay ninguna fuente seleccionada.' : 'No source selected.'}</Text>}</View><Button label={es ? 'Examinar C:\\…' : 'Browse C:\\…'} onPress={choose} /></ScrollView>}
      {step === 1 && <ScrollView style={styles.pageScroll} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"><Text style={styles.heading}>{es ? '¿Qué datos deseas extraer?' : 'What data should be extracted?'}</Text><Text style={styles.copy}>{es ? 'Elige la estructura que mejor describa el contenido.' : 'Choose the structure that best describes the content.'}</Text><View style={styles.kindList}>{kinds.map((item) => <SoundPressable key={item.id} onPress={() => setKind(item.id)} style={[styles.kindRow, kind === item.id && styles.kindSelected]}><View style={styles.radio}>{kind === item.id && <View style={styles.dot} />}</View><View style={styles.kindCopy}><Text style={styles.kindTitle}>{es ? item.es : item.en}</Text><Text style={styles.small}>{es ? item.detailEs : item.detailEn}</Text></View></SoundPressable>)}<View style={styles.enginePanel}><Text style={styles.engine}>{aiEngineMode === 'lan' ? `LAN Wrapper · ${source?.image ? 'Vision OCR' : 'Structured text'}` : source?.image ? 'Qwen3-VL 2B · Vision' : experimentalTextEngine ? 'Qwen2.5 3B · Experimental text engine' : 'Qwen3-VL 2B · Standard text engine'}</Text></View></View></ScrollView>}
      {step === 2 && table && <View style={styles.results}><View style={styles.resultToolbar}><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={table.title} onChangeText={(title) => setTable((current) => current ? { ...current, title } : current)} style={styles.titleInput} /><Button label="CSV" onPress={() => save('csv')} /><Button label="JSON" onPress={() => save('json')} /></View><View style={styles.tableViewport}><ScrollView horizontal directionalLockEnabled bounces={false} style={styles.tableHorizontal} contentContainerStyle={styles.tableHorizontalContent}><View style={styles.tableGrid}><View style={styles.tableRow}>{table.columns.map((column, index) => <View key={`${column}-${index}`} style={styles.headerCell}><Text numberOfLines={2} style={styles.headerText}>{column}</Text></View>)}</View><ScrollView nestedScrollEnabled directionalLockEnabled bounces={false} keyboardShouldPersistTaps="handled" style={styles.tableBody} contentContainerStyle={styles.tableBodyContent}>{table.rows.map((row, rowIndex) => <View key={rowIndex} style={styles.tableRow}>{table.columns.map((_, columnIndex) => <ProxyTextInput key={columnIndex} inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={row[columnIndex] ?? ''} onChangeText={(value) => editCell(rowIndex, columnIndex, value)} multiline style={styles.cell} />)}</View>)}</ScrollView></View></ScrollView></View><Text style={styles.small}>{table.rows.length} {es ? 'registro(s). Desliza arriba/abajo para ver las filas y lateralmente para ver columnas.' : 'record(s). Scroll up/down for rows and sideways for columns.'}</Text></View>}
    </View>
    <View style={styles.bottomDock}>
      {!!error && <Text numberOfLines={2} style={styles.error}>{error}</Text>}{!!saved && <SoundPressable onPress={() => openApp('files')}><Text numberOfLines={2} style={styles.saved}>{es ? 'Guardado en ' : 'Saved to '}{saved} · {es ? 'Abrir Mi PC' : 'Open My Computer'}</Text></SoundPressable>}
      <View style={styles.footer}>{step > 0 && <Button label={es ? '< Atrás' : '< Back'} onPress={() => setStep((value) => value - 1)} disabled={busy} />}<View style={styles.spacer} />{step === 0 && <Button label={es ? 'Configurar escaneo >' : 'Scan setup >'} onPress={() => setStep(1)} disabled={!source} />}{step === 1 && <Button label={busy ? `${es ? 'Extrayendo' : 'Extracting'} ${progress > 0 ? `${Math.round(progress)}%` : '...'}` : (es ? 'Escanear y extraer >' : 'Scan and extract >')} onPress={() => void extract()} disabled={busy} />}{step === 2 && <Button label={es ? 'Nueva extracción' : 'New extraction'} onPress={reset} />}</View>
    </View>
    <VirtualFilePicker visible={pickerOpen} language={language} title={es ? 'Abrir fuente OCR' : 'Open OCR Source'} extensions={['.png', '.jpg', '.jpeg', '.webp', '.heic', '.pdf', '.txt', '.csv', '.json']} onCancel={() => setPickerOpen(false)} onPick={(picked) => void acceptSource(picked)} />
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: '#c0c0c0' }, header: { minHeight: 68, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#808080' }, headerIcon: { width: 43, height: 43, resizeMode: 'contain' }, headerCopy: { flex: 1 }, title: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 16 }, subtitle: { marginTop: 3, color: '#333', fontFamily: 'MSW98UI', fontSize: 9 }, step: { color: '#555', fontFamily: 'MSW98UI', fontSize: 9 }, body: { flex: 1, minHeight: 0, overflow: 'hidden', margin: 8, backgroundColor: '#c0c0c0', ...inset }, pageScroll: { flex: 1, minHeight: 0 }, page: { flexGrow: 1, gap: 12, padding: 14, paddingBottom: 24 }, heading: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 14 }, copy: { color: '#222', fontFamily: 'MSW98UI', fontSize: 10, lineHeight: 14 }, sourceBox: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, backgroundColor: '#fff', ...inset }, sourceIcon: { width: 42, height: 42, resizeMode: 'contain' }, sourceCopy: { flex: 1, gap: 4 }, sourceName: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 11 }, empty: { color: '#666', fontFamily: 'MSW98UI', fontSize: 10 }, small: { color: '#444', fontFamily: 'MSW98UI', fontSize: 8, lineHeight: 11 }, kindList: { minHeight: 230, backgroundColor: '#fff', ...inset }, kindListContent: { flexGrow: 1, padding: 2, paddingBottom: 10 }, kindRow: { minHeight: 53, flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 8, borderBottomWidth: 1, borderBottomColor: '#808080' }, kindSelected: { backgroundColor: '#fff' }, radio: { width: 15, height: 15, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', ...inset }, dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#000' }, kindCopy: { flex: 1, gap: 2 }, kindTitle: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 10 }, enginePanel: { paddingHorizontal: 8, paddingVertical: 9, backgroundColor: '#c0c0c0' }, engine: { color: '#006000', fontFamily: 'MSW98UIBold', fontSize: 8 }, results: { flex: 1, minHeight: 0, gap: 6, padding: 7 }, resultToolbar: { minHeight: 34, flexDirection: 'row', gap: 5 }, titleInput: { flex: 1, minWidth: 100, paddingHorizontal: 6, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UIBold', fontSize: 10, ...inset }, tableViewport: { flex: 1, minHeight: 80, overflow: 'hidden', backgroundColor: '#fff', ...inset }, tableHorizontal: { flex: 1 }, tableHorizontalContent: { minWidth: '100%', height: '100%' }, tableGrid: { height: '100%' }, tableBody: { flex: 1, minHeight: 0 }, tableBodyContent: { paddingBottom: 8 }, tableRow: { flexDirection: 'row' }, headerCell: { width: 135, minHeight: 38, justifyContent: 'center', padding: 5, backgroundColor: '#c0c0c0', borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#808080' }, headerText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 9 }, cell: { width: 135, minHeight: 38, padding: 5, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 9, borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#b0b0b0', textAlignVertical: 'top' }, bottomDock: { flexShrink: 0, backgroundColor: '#c0c0c0', borderTopWidth: 1, borderTopColor: '#808080' }, footer: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 8, borderTopWidth: 1, borderTopColor: '#fff' }, spacer: { flex: 1 }, button: { minWidth: 78, minHeight: 29, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, backgroundColor: '#c0c0c0', ...raised }, pressed: { ...inset }, disabled: { opacity: 0.45 }, buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, error: { flexShrink: 0, padding: 6, color: '#a00000', backgroundColor: '#fff0f0', fontFamily: 'MSW98UI', fontSize: 9 }, saved: { flexShrink: 0, padding: 6, color: '#000080', backgroundColor: '#ffffdd', fontFamily: 'MSW98UI', fontSize: 8, textDecorationLine: 'underline' },
});
