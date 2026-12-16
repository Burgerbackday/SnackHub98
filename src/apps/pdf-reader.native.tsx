import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import Pdf, { type PdfRef } from 'react-native-pdf';
import { extractTextFromPage, getPageCount } from 'expo-pdf-text-extract';
import { onPdfOpen } from '../lib/pdf-events';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import type { AppLanguage } from './catalog';
import { VirtualFilePicker } from '../components/virtual-file-picker';

const readerIcon = require('../../assets/icons/win98/pdf-reader.png');
const MIN_SCALE = 0.6;
const MAX_SCALE = 4;
const bookProgressFile = new File(Paths.document, 'pdf-book-progress.json');
type BookRecord = {
  name: string;
  page: number;
  pages: number;
  updatedAt: number;
  book?: boolean;
  notes?: Record<string, string>;
};
type BookProgress = Record<string, BookRecord>;
async function readBookProgress() { if (!bookProgressFile.exists) return {} as BookProgress; try { return JSON.parse(await bookProgressFile.text()) as BookProgress; } catch { return {} as BookProgress; } }
function writeBookProgress(progress: BookProgress) { if (!bookProgressFile.exists) bookProgressFile.create(); bookProgressFile.write(JSON.stringify(progress)); }

export function PdfReaderApp({ language }: { language: AppLanguage }) {
  const es = language === 'es';
  const pdfRef = useRef<PdfRef>(null);
  const [file, setFile] = useState<{ uri: string; name: string } | null>(null);
  const [scale, setScale] = useState(1);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(0);
  const [pageDraft, setPageDraft] = useState('1');
  const [fitPolicy, setFitPolicy] = useState<0 | 1>(0);
  const [mode, setMode] = useState<'page' | 'reading'>('page');
  const [readingText, setReadingText] = useState('');
  const [readingBusy, setReadingBusy] = useState(false);
  const [readingFontSize, setReadingFontSize] = useState(18);
  const [error, setError] = useState('');
  const [bookMode, setBookMode] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);

  const openDocument = async (uri: string, name: string) => {
    const progress = await readBookProgress();
    const saved = progress[uri];
    const savedPage = saved?.page ?? 1;
    setFile({ uri, name }); setScale(1); setPages(saved?.pages ?? 0); setPage(savedPage); setPageDraft(String(savedPage)); setReadingText(''); setError(''); setBookMode(Boolean(saved && saved.book !== false));
    setNoteDraft(saved?.notes?.[String(savedPage)] ?? ''); setNoteSaved(false); setNotesOpen(false);
    setMode(saved && saved.book !== false ? 'reading' : 'page');
  };

  useEffect(() => onPdfOpen((uri, name) => { void openDocument(uri, name || decodeURIComponent(uri.split('/').pop() || 'document.pdf')); }), []);

  const choosePdf = () => setPickerOpen(true);
  useEffect(() => {
    if (!file || !bookMode || page < 1) return;
    const timer = setTimeout(() => { void readBookProgress().then((progress) => {
      const previous = progress[file.uri];
      progress[file.uri] = { ...previous, name: file.name, page, pages, updatedAt: Date.now(), book: true };
      writeBookProgress(progress);
    }); }, 250);
    return () => clearTimeout(timer);
  }, [bookMode, file, page, pages]);
  const toggleBook = async () => {
    if (!file) return;
    const progress = await readBookProgress();
    const previous = progress[file.uri];
    if (bookMode) {
      if (previous?.notes && Object.keys(previous.notes).length) progress[file.uri] = { ...previous, name: file.name, page: page || 1, pages, updatedAt: Date.now(), book: false };
      else delete progress[file.uri];
    } else { progress[file.uri] = { ...previous, name: file.name, page: page || 1, pages, updatedAt: Date.now(), book: true }; setMode('reading'); }
    writeBookProgress(progress); setBookMode((value) => !value);
  };
  const saveNote = async () => {
    if (!file || page < 1) return;
    const progress = await readBookProgress();
    const previous = progress[file.uri];
    const notes = { ...(previous?.notes ?? {}) };
    const value = noteDraft.trim();
    if (value) notes[String(page)] = value;
    else delete notes[String(page)];
    progress[file.uri] = {
      ...previous,
      name: file.name,
      page,
      pages,
      updatedAt: Date.now(),
      book: previous?.book ?? bookMode,
      notes,
    };
    writeBookProgress(progress);
    setNoteSaved(true);
  };
  const zoom = (delta: number) => setScale((value) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round((value + delta) * 10) / 10)));
  const goToPage = (requested: number) => {
    if (!pages) return;
    const next = Math.max(1, Math.min(pages, Math.round(requested) || 1));
    pdfRef.current?.setPage(next); setPage(next); setPageDraft(String(next)); setError('');
  };

  useEffect(() => {
    if (!file || mode !== 'reading') return;
    let active = true;
    void (async () => {
      if (active) { setReadingBusy(true); setReadingText(''); setError(''); }
      try {
        const count = pages || await getPageCount(file.uri);
        if (!active) return;
        setPages(count);
        const safePage = Math.max(1, Math.min(count, page || 1));
        const text = await extractTextFromPage(file.uri, safePage);
        if (!active) return;
        setPage(safePage); setPageDraft(String(safePage));
        setReadingText(text.trim());
      } catch (reason) { if (active) setError(reason instanceof Error ? reason.message : String(reason)); }
      finally { if (active) setReadingBusy(false); }
    })();
    return () => { active = false; };
  }, [file, mode, page, pages]);

  useEffect(() => {
    if (!file || page < 1) return;
    let active = true;
    void readBookProgress().then((progress) => {
      if (!active) return;
      setNoteDraft(progress[file.uri]?.notes?.[String(page)] ?? '');
      setNoteSaved(false);
    });
    return () => { active = false; };
  }, [file, page]);

  return <View style={styles.root}>
    <View style={styles.toolbar}>
      <SoundPressable onPress={choosePdf} style={styles.button}><Image source={readerIcon} style={styles.smallIcon} /><Text style={styles.buttonText}>{es ? 'Abrir' : 'Open'}</Text></SoundPressable>
      <SoundPressable disabled={!file} onPress={() => void toggleBook()} style={[styles.bookButton, bookMode && styles.bookActive, !file && styles.disabled]}><Text style={[styles.buttonText, bookMode && styles.bookActiveText]}>{bookMode ? (es ? 'Leyendo libro' : 'Reading Book') : (es ? 'Leer libro' : 'Read Book')}</Text></SoundPressable>
      <SoundPressable disabled={!file} onPress={() => setNotesOpen((value) => !value)} style={[styles.notesButton, notesOpen && styles.pressed, !file && styles.disabled]}><Text style={styles.buttonText}>{es ? 'Notas' : 'Notes'}</Text></SoundPressable>
      <View style={styles.separator} />
      <SoundPressable disabled={!file} onPress={() => setMode((value) => value === 'page' ? 'reading' : 'page')} style={[styles.modeButton, mode === 'reading' && styles.pressed, !file && styles.disabled]}><Text style={styles.buttonText}>{mode === 'reading' ? (es ? 'Página original' : 'Original page') : (es ? 'Modo lectura' : 'Reading mode')}</Text></SoundPressable>
      <View style={styles.separator} />
      <SoundPressable disabled={!file || (mode === 'page' ? scale <= MIN_SCALE : readingFontSize <= 12)} onPress={() => mode === 'page' ? zoom(-0.2) : setReadingFontSize((value) => Math.max(12, value - 2))} style={[styles.squareButton, (!file || (mode === 'page' ? scale <= MIN_SCALE : readingFontSize <= 12)) && styles.disabled]}><Text style={styles.zoomText}>−</Text></SoundPressable>
      <SoundPressable disabled={!file} onPress={() => mode === 'page' ? setScale(1) : setReadingFontSize(18)} style={[styles.percentButton, !file && styles.disabled]}><Text style={styles.buttonText}>{mode === 'page' ? `${Math.round(scale * 100)}%` : `${readingFontSize} pt`}</Text></SoundPressable>
      <SoundPressable disabled={!file || (mode === 'page' ? scale >= MAX_SCALE : readingFontSize >= 32)} onPress={() => mode === 'page' ? zoom(0.2) : setReadingFontSize((value) => Math.min(32, value + 2))} style={[styles.squareButton, (!file || (mode === 'page' ? scale >= MAX_SCALE : readingFontSize >= 32)) && styles.disabled]}><Text style={styles.zoomText}>+</Text></SoundPressable>
      <View style={styles.separator} />
      <SoundPressable disabled={!file || page <= 1} onPress={() => goToPage((page || 1) - 1)} style={[styles.squareButton, (!file || page <= 1) && styles.disabled]}><PixelArrow direction="left" /></SoundPressable>
      <Text style={styles.pageLabel}>{es ? 'Pág.' : 'Page'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} editable={!!file} keyboardType="number-pad" value={pageDraft} onChangeText={setPageDraft} onSubmitEditing={() => goToPage(Number(pageDraft))} selectTextOnFocus style={styles.pageInput} /><Text style={styles.pageTotal}>/ {pages || '—'}</Text>
      <SoundPressable disabled={!file} onPress={() => goToPage(Number(pageDraft))} style={[styles.goButton, !file && styles.disabled]}><Text style={styles.buttonText}>{es ? 'Ir' : 'Go'}</Text></SoundPressable>
      <SoundPressable disabled={!file || !pages || page >= pages} onPress={() => goToPage((page || 1) + 1)} style={[styles.squareButton, (!file || !pages || page >= pages) && styles.disabled]}><PixelArrow direction="right" /></SoundPressable>
      {mode === 'page' && <SoundPressable disabled={!file} onPress={() => { setFitPolicy((value) => value === 0 ? 1 : 0); setScale(1); }} style={[styles.fitButton, !file && styles.disabled]}><Text style={styles.buttonText}>{fitPolicy === 0 ? (es ? 'Ancho' : 'Width') : (es ? 'Página' : 'Page')}</Text></SoundPressable>}
      <Text numberOfLines={1} style={styles.filename}>{file?.name ?? (es ? 'Ningún documento abierto' : 'No document open')}</Text>
    </View>
    <View style={styles.viewer}>
      {file ? mode === 'page' ? <Pdf ref={pdfRef} key={file.uri} source={{ uri: file.uri, cache: true }} page={page || 1} scale={scale} minScale={MIN_SCALE} maxScale={MAX_SCALE} fitPolicy={fitPolicy} spacing={10} enablePaging={false} enableAnnotationRendering enableDoubleTapZoom enableTextSelection onLoadComplete={(count) => { setPages(count); setPage((current) => current || 1); setPageDraft((current) => current || '1'); setError(''); }} onPageChanged={(next, count) => { setPage(next); setPageDraft(String(next)); setPages(count); }} onScaleChanged={(next) => setScale(Math.round(next * 10) / 10)} onError={(reason) => setError(String(reason))} style={styles.pdf} /> : <ScrollView style={styles.reading} contentContainerStyle={styles.readingContent}>{readingBusy ? <Text style={styles.readingNotice}>{es ? 'Extrayendo texto de esta página…' : 'Extracting text from this page…'}</Text> : readingText ? <Text selectable style={[styles.readingText, { fontSize: readingFontSize, lineHeight: Math.round(readingFontSize * 1.45) }]}>{readingText}</Text> : <View style={styles.noText}><Text style={styles.emptyTitle}>{es ? 'Esta página no contiene texto extraíble' : 'This page has no extractable text'}</Text><Text style={styles.emptyText}>{es ? 'Probablemente es una página escaneada. Para reformatearla sería necesario agregar OCR.' : 'It is probably a scanned page. Reformatting it would require OCR.'}</Text></View>}</ScrollView> : <View style={styles.empty}><Image source={readerIcon} style={styles.emptyIcon} /><Text style={styles.emptyTitle}>{es ? 'Visor de documentos PDF' : 'PDF Document Viewer'}</Text><Text style={styles.emptyText}>{es ? 'Abre un PDF o haz doble clic en uno desde Mi PC.' : 'Open a PDF or double-click one from My Computer.'}</Text><Text style={styles.emptyText}>{es ? 'Usa los botones o pellizca la página para ampliar las letras.' : 'Use the buttons or pinch the page to enlarge text.'}</Text><SoundPressable onPress={choosePdf} style={styles.button}><Text style={styles.buttonText}>{es ? 'Abrir documento…' : 'Open document…'}</Text></SoundPressable></View>}
      {!!error && <View style={styles.errorBox}><Text style={styles.error}>{error}</Text></View>}
      {file && notesOpen && <View style={styles.notesPanel}>
        <View style={styles.notesTitleBar}><Text style={styles.notesTitle}>{es ? `Notas de la página ${page || 1}` : `Notes for page ${page || 1}`}</Text><SoundPressable onPress={() => setNotesOpen(false)} style={styles.notesClose}><Text style={styles.notesCloseText}>×</Text></SoundPressable></View>
        <ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} multiline value={noteDraft} onChangeText={(value) => { setNoteDraft(value); setNoteSaved(false); }} onBlur={() => { if (!noteSaved) void saveNote(); }} placeholder={es ? 'Escribe una nota para esta página…' : 'Write a note for this page…'} placeholderTextColor="#707070" textAlignVertical="top" style={styles.noteInput} />
        <View style={styles.noteActions}><Text style={styles.noteHint}>{noteSaved ? (es ? 'Nota guardada' : 'Note saved') : (es ? 'Se guarda dentro de la biblioteca del lector.' : 'Saved in the reader library.')}</Text><SoundPressable onPress={() => void saveNote()} style={styles.button}><Text style={styles.buttonText}>{es ? 'Guardar nota' : 'Save note'}</Text></SoundPressable></View>
      </View>}
    </View>
    <View style={styles.status}><Text style={styles.statusText}>{file ? `${bookMode ? '[BOOK] ' : ''}${es ? 'Página' : 'Page'} ${page || 1} / ${pages || '…'}` : (es ? 'Listo' : 'Ready')}</Text><Text style={styles.statusText}>{bookMode ? (es ? 'Progreso y notas guardados para este libro' : 'Progress and notes saved for this book') : (es ? 'Las notas se guardan aunque no actives Leer libro' : 'Notes are saved even outside Reading Book mode')}</Text></View>
    <VirtualFilePicker visible={pickerOpen} language={language} title={es ? 'Abrir documento PDF' : 'Open PDF Document'} extensions={['.pdf']} onCancel={() => setPickerOpen(false)} onPick={(picked) => { setPickerOpen(false); void openDocument(picked.uri, picked.name); }} />
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
function PixelArrow({ direction }: { direction: 'left' | 'right' }) {
  return <View style={[styles.arrow, direction === 'right' && styles.arrowRight]}><View style={styles.arrowHead} /><View style={styles.arrowStem} /></View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#c0c0c0' }, toolbar: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4, borderBottomWidth: 1, borderBottomColor: '#808080' }, button: { ...raised, minHeight: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 9, backgroundColor: '#c0c0c0' }, bookButton: { ...raised, minWidth: 82, height: 30, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7, backgroundColor: '#c0c0c0' }, notesButton: { ...raised, minWidth: 48, height: 30, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: '#c0c0c0' }, bookActive: { ...inset, backgroundColor: '#000080' }, bookActiveText: { color: '#fff', fontFamily: 'MSW98UIBold' }, modeButton: { ...raised, minWidth: 82, height: 30, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: '#c0c0c0' }, pressed: { borderTopColor: '#404040', borderLeftColor: '#404040', borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#b4b4b4' }, squareButton: { ...raised, width: 31, height: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, percentButton: { ...raised, minWidth: 58, height: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, fitButton: { ...raised, minWidth: 49, height: 30, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, backgroundColor: '#c0c0c0' }, goButton: { ...raised, minWidth: 31, height: 30, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, backgroundColor: '#c0c0c0' }, disabled: { opacity: 0.45 }, smallIcon: { width: 18, height: 18, resizeMode: 'contain' }, buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 11 }, zoomText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 18, lineHeight: 20 }, pageLabel: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, pageInput: { ...inset, width: 40, height: 28, paddingHorizontal: 4, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 10, textAlign: 'center' }, pageTotal: { color: '#333', fontFamily: 'MSW98UI', fontSize: 9 }, separator: { width: 2, height: 29, marginHorizontal: 2, borderLeftWidth: 1, borderLeftColor: '#808080', borderRightWidth: 1, borderRightColor: '#fff' }, filename: { flex: 1, marginLeft: 5, color: '#222', fontFamily: 'MSW98UI', fontSize: 11 }, arrow: { width: 16, height: 12, flexDirection: 'row', alignItems: 'center' }, arrowRight: { transform: [{ rotate: '180deg' }] }, arrowHead: { width: 0, height: 0, borderTopWidth: 6, borderBottomWidth: 6, borderRightWidth: 7, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderRightColor: '#111' }, arrowStem: { width: 8, height: 4, backgroundColor: '#111' }, viewer: { ...inset, flex: 1, marginHorizontal: 4, backgroundColor: '#707070', overflow: 'hidden' }, pdf: { flex: 1, backgroundColor: '#707070' }, reading: { flex: 1, backgroundColor: '#fff' }, readingContent: { flexGrow: 1, paddingHorizontal: 20, paddingVertical: 16 }, readingText: { width: '100%', color: '#111', fontFamily: 'MSW98UI' }, readingNotice: { color: '#555', fontFamily: 'MSW98UI', fontSize: 12, textAlign: 'center', marginTop: 30 }, noText: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 }, empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 18, backgroundColor: '#fff' }, emptyIcon: { width: 48, height: 48, resizeMode: 'contain' }, emptyTitle: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 16 }, emptyText: { color: '#222', fontFamily: 'MSW98UI', fontSize: 11, textAlign: 'center' }, errorBox: { position: 'absolute', left: 8, right: 8, bottom: 8, padding: 7, borderWidth: 1, borderColor: '#a00000', backgroundColor: '#fff0f0' }, error: { color: '#a00000', fontFamily: 'MSW98UI', fontSize: 11 }, notesPanel: { ...raised, position: 'absolute', right: 8, top: 8, bottom: 8, width: '42%', minWidth: 260, maxWidth: 460, padding: 4, backgroundColor: '#c0c0c0' }, notesTitleBar: { height: 28, paddingLeft: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#000080' }, notesTitle: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 12 }, notesClose: { ...raised, width: 24, height: 22, marginRight: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, notesCloseText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 17, lineHeight: 18 }, noteInput: { ...inset, flex: 1, marginTop: 5, padding: 7, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 13 }, noteActions: { minHeight: 39, paddingTop: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }, noteHint: { flex: 1, color: '#333', fontFamily: 'MSW98UI', fontSize: 9 }, status: { ...inset, minHeight: 25, margin: 4, marginTop: 2, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#c0c0c0' }, statusText: { color: '#222', fontFamily: 'MSW98UI', fontSize: 10 },
});
