import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useRef, useState } from 'react';
import { Image, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import { requestFileManagerNavigate } from '../lib/file-manager-events';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import type { AppId, AppLanguage } from './catalog';
import { BROWSER_HOME, BrowserChrome } from './browser-ui';
import { inferDownloadMetadata } from '../lib/download-metadata';

const desktopBrowserScript = `
  (() => {
    const keepInsideDesktop = () => {
      document.querySelectorAll('a[target]').forEach((link) => link.removeAttribute('target'));
      document.querySelectorAll('video').forEach((video) => { video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', ''); });
    };
    window.open = function(url) { if (typeof url === 'string' && url.length) window.location.href = url; return window; };
    document.addEventListener('DOMContentLoaded', keepInsideDesktop);
    document.addEventListener('click', (event) => {
      const link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
      if (!link) return;
      if (link.hasAttribute('target')) link.removeAttribute('target');
      const href = link.href || '';
      const suggestedName = link.getAttribute('download') || link.textContent || '';
      if (suggestedName || /\.(pdf|zip|txt|csv|json|jpe?g|png|gif|mp3|m4a|wav|mp4|mov)(?:$|[?#])/i.test(href)) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'download-hint', url: href, name: suggestedName.trim().slice(0, 160) }));
      }
    }, true);
    new MutationObserver(keepInsideDesktop).observe(document.documentElement, { childList: true, subtree: true });
    keepInsideDesktop();
  })();
  true;
`;

type BrowserTab = { id: number; url: string; title: string; loading: boolean; canGoBack: boolean; canGoForward: boolean; error: string; reloadKey: number };
type DownloadItem = { id: number; name: string; url: string; progress: number; status: 'downloading' | 'complete' | 'error'; uri?: string; error?: string };
const newTab = (id: number): BrowserTab => ({ id, url: BROWSER_HOME, title: 'New tab', loading: true, canGoBack: false, canGoForward: false, error: '', reloadKey: 0 });
const virtualRoot = new Directory(Paths.document, 'Win98C');
const downloadsDirectory = new Directory(virtualRoot, 'Downloads');
const folderIcon = require('../../assets/icons/win98/files/folder.png');

async function downloadMetadata(url: string, hint = '') {
  let contentType = '';
  let disposition = '';
  try {
    const response = await fetch(url, { method: 'HEAD' });
    contentType = response.headers.get('content-type') ?? '';
    disposition = response.headers.get('content-disposition') ?? '';
  } catch { /* Some servers reject HEAD; the URL remains a safe fallback. */ }
  return inferDownloadMetadata(url, contentType, disposition, hint);
}

function availableFile(directory: Directory, name: string) {
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let candidate = new File(directory, name);
  let index = 2;
  while (candidate.exists) candidate = new File(directory, `${base} (${index++})${extension}`);
  return candidate;
}

function windowsPath(directory: Directory) {
  const relative = decodeURIComponent(directory.uri).split('/Win98C/')[1] ?? '';
  return relative ? `C:\\${relative.replaceAll('/', '\\').replace(/\\$/, '')}` : 'C:\\';
}

export function BrowserApp({ language, openApp }: { language: AppLanguage; openApp?: (id: AppId) => void }) {
  const refs = useRef<Record<number, WebView | null>>({});
  const nextId = useRef(2);
  const [tabs, setTabs] = useState<BrowserTab[]>([newTab(1)]);
  const [activeId, setActiveId] = useState(1);
  const [compact, setCompact] = useState(false);
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [browserArea, setBrowserArea] = useState({ width: 640, height: 430 });
  const [pendingDownload, setPendingDownload] = useState<{ url: string; originalName: string; extension: string; mime: string } | null>(null);
  const [saveDirectory, setSaveDirectory] = useState(downloadsDirectory);
  const [saveName, setSaveName] = useState('');
  const [saveType, setSaveType] = useState<'original' | 'all'>('original');
  const [saveError, setSaveError] = useState('');
  const downloadId = useRef(1);
  const downloadHint = useRef<{ url: string; name: string; at: number } | null>(null);
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const patchTab = (id: number, patch: Partial<BrowserTab>) => setTabs((items) => items.map((tab) => tab.id === id ? { ...tab, ...patch } : tab));
  const navigate = (next: string) => patchTab(active.id, { url: next, error: '' });
  const onNavigation = (id: number, state: WebViewNavigation) => patchTab(id, { url: state.url, title: state.title || state.url, loading: state.loading, canGoBack: state.canGoBack, canGoForward: state.canGoForward });
  const addTab = () => { if (tabs.length >= 5) return; const id = nextId.current++; setTabs((items) => [...items, newTab(id)]); setActiveId(id); setCompact(false); };
  const closeTab = (id: number) => {
    if (tabs.length === 1) { setTabs([newTab(id)]); return; }
    const index = tabs.findIndex((tab) => tab.id === id);
    const remaining = tabs.filter((tab) => tab.id !== id);
    setTabs(remaining);
    if (activeId === id) setActiveId(remaining[Math.max(0, index - 1)]?.id ?? remaining[0].id);
    delete refs.current[id];
  };
  useEffect(() => {
    try {
      if (!downloadsDirectory.exists) return;
      const stored = downloadsDirectory.list().filter((item): item is File => item instanceof File);
      setDownloads(stored.map((file, index) => ({ id: -(index + 1), name: file.name, url: '', progress: 1, status: 'complete', uri: file.uri })));
    } catch { /* A missing or temporarily unavailable directory is simply empty. */ }
  }, []);
  const requestSaveAs = async (url: string) => {
    if (!virtualRoot.exists) virtualRoot.create({ intermediates: true, idempotent: true });
    if (!downloadsDirectory.exists) downloadsDirectory.create({ intermediates: true, idempotent: true });
    const recentHint = downloadHint.current && Date.now() - downloadHint.current.at < 8000 && (!downloadHint.current.url || downloadHint.current.url === url) ? downloadHint.current.name : '';
    const metadata = await downloadMetadata(url, recentHint);
    setPendingDownload({ url, originalName: metadata.name, extension: metadata.extension, mime: metadata.mime });
    setSaveDirectory(downloadsDirectory);
    setSaveName(metadata.name);
    setSaveType('original');
    setSaveError('');
  };
  const beginDownload = async (url: string, target: File) => {
    const id = downloadId.current++;
    setDownloads((items) => [{ id, name: target.name, url, progress: 0, status: 'downloading' }, ...items]);
    setDownloadsOpen(true);
    try {
      const saved = await File.downloadFileAsync(url, target, { onProgress: ({ bytesWritten, totalBytes }) => {
        const progress = totalBytes > 0 ? Math.max(0, Math.min(1, bytesWritten / totalBytes)) : 0;
        setDownloads((items) => items.map((item) => item.id === id ? { ...item, progress } : item));
      } });
      setDownloads((items) => items.map((item) => item.id === id ? { ...item, progress: 1, status: 'complete', uri: saved.uri } : item));
    } catch (reason) {
      setDownloads((items) => items.map((item) => item.id === id ? { ...item, status: 'error', error: reason instanceof Error ? reason.message : String(reason) } : item));
    }
  };
  const confirmSave = () => {
    if (!pendingDownload) return;
    let clean = saveName.trim().replace(/[\\/:*?"<>|]/g, '_');
    if (!clean) { setSaveError(language === 'es' ? 'Escribe un nombre de archivo.' : 'Enter a file name.'); return; }
    if (saveType === 'original' && pendingDownload.extension && !clean.toLowerCase().endsWith(pendingDownload.extension.toLowerCase())) clean += pendingDownload.extension;
    const target = availableFile(saveDirectory, clean);
    const url = pendingDownload.url;
    setPendingDownload(null);
    void beginDownload(url, target);
  };
  const folders = (() => { try { return saveDirectory.list().filter((item): item is Directory => item instanceof Directory && item.name !== 'Recycled'); } catch { return []; } })();
  const canGoFolderUp = saveDirectory.uri.replace(/\/$/, '') !== virtualRoot.uri.replace(/\/$/, '');
  const goFolderUp = () => {
    if (!canGoFolderUp) return;
    const relative = decodeURIComponent(saveDirectory.uri).split('/Win98C/')[1] ?? '';
    const pieces = relative.split('/').filter(Boolean); pieces.pop();
    setSaveDirectory(pieces.length ? new Directory(virtualRoot, ...pieces) : virtualRoot);
  };
  const openDownloads = () => {
    if (!downloadsDirectory.exists) downloadsDirectory.create({ intermediates: true, idempotent: true });
    requestFileManagerNavigate(downloadsDirectory.uri);
    openApp?.('files');
  };

  return <BrowserChrome language={language} address={active.url} loading={active.loading} canGoBack={active.canGoBack} canGoForward={active.canGoForward} onNavigate={navigate} onBack={() => refs.current[active.id]?.goBack()} onForward={() => refs.current[active.id]?.goForward()} onStop={() => refs.current[active.id]?.stopLoading()} onRefresh={() => refs.current[active.id]?.reload()} onHome={() => navigate(BROWSER_HOME)} compact={compact} tabs={tabs.map(({ id, title }) => ({ id, title }))} activeTabId={active.id} onSelectTab={(id) => { setActiveId(id); setCompact(false); }} onCloseTab={closeTab} onNewTab={addTab}>
    <View onLayout={({ nativeEvent }) => setBrowserArea(nativeEvent.layout)} style={styles.webStack}>{tabs.map((tab) => <View key={tab.id} pointerEvents={tab.id === active.id ? 'auto' : 'none'} style={[styles.webLayer, tab.id !== active.id && styles.hiddenLayer]}>
      <WebView key={tab.reloadKey} ref={(view) => { refs.current[tab.id] = view; }} source={{ uri: tab.url }} onNavigationStateChange={(state) => onNavigation(tab.id, state)} onLoadStart={() => patchTab(tab.id, { loading: true, error: '' })} onLoadEnd={() => patchTab(tab.id, { loading: false })} onScroll={({ nativeEvent }) => { if (tab.id === active.id) setCompact(nativeEvent.contentOffset.y > 28); }} onError={({ nativeEvent }) => patchTab(tab.id, { loading: false, error: nativeEvent.description })} onOpenWindow={({ nativeEvent }) => patchTab(tab.id, { url: nativeEvent.targetUrl })} onMessage={({ nativeEvent }) => { try { const message = JSON.parse(nativeEvent.data) as { type?: string; url?: string; name?: string }; if (message.type === 'download-hint') downloadHint.current = { url: message.url ?? '', name: message.name ?? '', at: Date.now() }; } catch { /* Ignore page messages that are not ours. */ } }} onFileDownload={({ nativeEvent }) => void requestSaveAs(nativeEvent.downloadUrl)} injectedJavaScriptBeforeContentLoaded={desktopBrowserScript} contentMode="desktop" hideKeyboardAccessoryView={false} allowsBackForwardNavigationGestures allowsInlineMediaPlayback allowsPictureInPictureMediaPlayback={false} allowsAirPlayForMediaPlayback={false} mediaPlaybackRequiresUserAction={false} setSupportMultipleWindows={false} javaScriptCanOpenWindowsAutomatically={false} javaScriptEnabled domStorageEnabled sharedCookiesEnabled thirdPartyCookiesEnabled style={styles.webView} />
      {!!tab.error && <View style={styles.error}><Text style={styles.errorTitle}>{language === 'es' ? 'Internet Explorer no puede abrir esta página' : 'Internet Explorer cannot open this page'}</Text><Text style={styles.errorText}>{tab.error}</Text><Text onPress={() => patchTab(tab.id, { reloadKey: tab.reloadKey + 1, error: '' })} style={styles.errorLink}>{language === 'es' ? 'Intentar de nuevo' : 'Try again'}</Text><Text onPress={() => Linking.openURL(tab.url)} style={styles.errorLink}>{language === 'es' ? 'Abrir en Safari' : 'Open in Safari'}</Text></View>}
    </View>)}
      <View style={styles.downloadDock}><SoundPressable onPress={() => setDownloadsOpen((value) => !value)} style={styles.downloadButton}><Text style={styles.downloadButtonText}>{language === 'es' ? 'Descargas' : 'Downloads'}{downloads.length ? ` (${downloads.length})` : ''}</Text></SoundPressable>{downloads.some((item) => item.status === 'complete') && <SoundPressable onPress={openDownloads} style={styles.downloadButton}><Text style={styles.downloadButtonText}>{language === 'es' ? 'Abrir carpeta' : 'Open folder'}</Text></SoundPressable>}</View>
      {downloadsOpen && <View style={styles.downloadPanel}><View style={styles.downloadTitleRow}><Text style={styles.downloadTitle}>{language === 'es' ? 'Descargas de Internet Explorer' : 'Internet Explorer Downloads'}</Text><SoundPressable onPress={() => setDownloadsOpen(false)} style={styles.panelClose}><Text style={styles.panelCloseText}>X</Text></SoundPressable></View><ScrollView style={styles.downloadList} contentContainerStyle={styles.downloadListContent}>{downloads.length === 0 ? <Text style={styles.downloadEmpty}>{language === 'es' ? 'No hay descargas.' : 'No downloads.'}</Text> : downloads.map((item) => <View key={item.id} style={styles.downloadRow}><Text numberOfLines={1} style={styles.downloadName}>{item.name}</Text><Text style={[styles.downloadState, item.status === 'error' && styles.downloadError]}>{item.status === 'downloading' ? `${Math.round(item.progress * 100)}%` : item.status === 'complete' ? (language === 'es' ? 'Completada' : 'Complete') : (language === 'es' ? 'Error' : 'Error')}</Text><View style={styles.progressFrame}><View style={[styles.progressFill, { width: `${Math.round(item.progress * 100)}%` }]} /></View>{item.error && <Text numberOfLines={2} style={styles.downloadErrorText}>{item.error}</Text>}</View>)}</ScrollView><View style={styles.downloadActions}><SoundPressable onPress={openDownloads} style={styles.downloadButton}><Text style={styles.downloadButtonText}>{language === 'es' ? 'Abrir C:\\Downloads' : 'Open C:\\Downloads'}</Text></SoundPressable><SoundPressable onPress={() => setDownloads((items) => items.filter((item) => item.status === 'downloading'))} style={styles.downloadButton}><Text style={styles.downloadButtonText}>{language === 'es' ? 'Limpiar lista' : 'Clear list'}</Text></SoundPressable></View></View>}
      {pendingDownload && <View style={styles.saveShade}><View style={[styles.saveDialog, { width: Math.min(520, Math.max(250, browserArea.width - 10)), maxHeight: Math.max(1, browserArea.height - 8) }]}><View style={styles.saveTitleRow}><Text style={styles.saveTitle}>{language === 'es' ? 'Guardar como' : 'Save As'}</Text><SoundPressable onPress={() => setPendingDownload(null)} style={styles.panelClose}><Text style={styles.panelCloseText}>X</Text></SoundPressable></View><View style={styles.saveLocationRow}><Text style={styles.saveLabel}>{language === 'es' ? 'Guardar en:' : 'Save in:'}</Text><View style={styles.locationInset}><Text numberOfLines={1} style={styles.locationText}>{windowsPath(saveDirectory)}</Text></View><SoundPressable disabled={!canGoFolderUp} onPress={goFolderUp} style={[styles.smallButton, !canGoFolderUp && styles.disabledButton]}><Text style={styles.smallButtonText}>..</Text></SoundPressable></View><ScrollView style={[styles.folderList, { height: Math.max(44, Math.min(145, browserArea.height - 260)) }]} contentContainerStyle={styles.folderListContent}>{folders.length ? folders.map((folder) => <SoundPressable key={folder.uri} onPress={() => setSaveDirectory(folder)} style={styles.folderRow}><Image source={folderIcon} style={styles.folderIcon} /><Text numberOfLines={1} style={styles.folderName}>{folder.name}</Text></SoundPressable>) : <Text style={styles.emptyFolderText}>{language === 'es' ? 'Esta carpeta no contiene subcarpetas.' : 'This folder contains no subfolders.'}</Text>}</ScrollView><View style={styles.saveFieldRow}><Text style={styles.saveLabel}>{language === 'es' ? 'Nombre:' : 'File name:'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={saveName} onChangeText={(value) => { setSaveName(value); setSaveError(''); }} onProxySubmitText={confirmSave} onSubmitEditing={confirmSave} autoCapitalize="none" autoCorrect={false} selectTextOnFocus style={styles.saveInput} /></View><View style={styles.saveFieldRow}><Text style={styles.saveLabel}>{language === 'es' ? 'Tipo:' : 'Save as type:'}</Text><View style={styles.typeChoices}><SoundPressable onPress={() => setSaveType('original')} style={[styles.typeChoice, saveType === 'original' && styles.typeChoiceActive]}><Text numberOfLines={2} style={styles.typeChoiceText}>{`${language === 'es' ? 'Formato original' : 'Original format'}${pendingDownload.extension ? ` (${pendingDownload.extension})` : ''}${pendingDownload.mime ? ` - ${pendingDownload.mime}` : ''}`}</Text></SoundPressable><SoundPressable onPress={() => setSaveType('all')} style={[styles.typeChoice, saveType === 'all' && styles.typeChoiceActive]}><Text numberOfLines={2} style={styles.typeChoiceText}>{language === 'es' ? 'Todos los archivos (*.*)' : 'All files (*.*)'}</Text></SoundPressable></View></View>{browserArea.height >= 390 && <Text style={styles.formatHint}>{language === 'es' ? 'El formato original conserva el tipo enviado por el servidor. Cambiar la extensión no convierte el contenido.' : 'Original format preserves the server file type. Changing the extension does not convert the contents.'}</Text>}{!!saveError && <Text style={styles.saveError}>{saveError}</Text>}<View style={styles.saveActions}><SoundPressable onPress={confirmSave} style={styles.downloadButton}><Text style={styles.downloadButtonText}>{language === 'es' ? 'Guardar' : 'Save'}</Text></SoundPressable><SoundPressable onPress={() => setPendingDownload(null)} style={styles.downloadButton}><Text style={styles.downloadButtonText}>{language === 'es' ? 'Cancelar' : 'Cancel'}</Text></SoundPressable></View></View></View>}
    </View>
  </BrowserChrome>;
}

const styles = StyleSheet.create({
  webStack: { flex: 1, position: 'relative', backgroundColor: '#fff' }, webLayer: { ...StyleSheet.absoluteFill, bottom: 26 }, hiddenLayer: { left: -10000, opacity: 0 }, webView: { flex: 1, backgroundColor: '#fff' },
  downloadDock: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 27, flexDirection: 'row', justifyContent: 'flex-end', gap: 4, padding: 2, backgroundColor: '#c0c0c0', borderTopWidth: 1, borderTopColor: '#808080' }, downloadButton: { minWidth: 82, minHeight: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7, backgroundColor: '#c0c0c0', borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#202020', borderBottomColor: '#202020' }, downloadButtonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  downloadPanel: { position: 'absolute', right: 4, bottom: 29, width: 380, maxWidth: '94%', maxHeight: '76%', padding: 3, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', zIndex: 40, elevation: 40 }, downloadTitleRow: { height: 26, flexDirection: 'row', alignItems: 'center', paddingLeft: 6, backgroundColor: '#000080' }, downloadTitle: { flex: 1, color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 10 }, panelClose: { width: 21, height: 20, alignItems: 'center', justifyContent: 'center', marginRight: 2, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' }, panelCloseText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 10 }, downloadList: { maxHeight: 250, marginTop: 3, backgroundColor: '#fff', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' }, downloadListContent: { padding: 5, gap: 5 }, downloadEmpty: { padding: 10, color: '#444', fontFamily: 'MSW98UI', fontSize: 10 }, downloadRow: { padding: 5, backgroundColor: '#f5f5f5', borderWidth: 1, borderColor: '#b0b0b0' }, downloadName: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 10 }, downloadState: { marginTop: 2, color: '#075c16', fontFamily: 'MSW98UI', fontSize: 9 }, downloadError: { color: '#a00000' }, progressFrame: { height: 12, marginTop: 4, padding: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#606060' }, progressFill: { height: 8, backgroundColor: '#000080' }, downloadErrorText: { marginTop: 3, color: '#a00000', fontFamily: 'MSW98UI', fontSize: 8 }, downloadActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 5, paddingTop: 5 },
  saveShade: { ...StyleSheet.absoluteFill, zIndex: 90, elevation: 90, alignItems: 'center', justifyContent: 'center', padding: 4, backgroundColor: 'rgba(0,0,0,.24)' }, saveDialog: { width: 520, maxWidth: '100%', padding: 3, overflow: 'hidden', backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', shadowColor: '#000', shadowOpacity: .45, shadowOffset: { width: 4, height: 4 }, shadowRadius: 0 }, saveTitleRow: { height: 27, flexDirection: 'row', alignItems: 'center', paddingLeft: 6, backgroundColor: '#000080' }, saveTitle: { flex: 1, color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 11 }, saveLocationRow: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 5, padding: 5 }, saveLabel: { width: 74, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, locationInset: { flex: 1, minHeight: 24, justifyContent: 'center', paddingHorizontal: 5, backgroundColor: '#fff', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#fff', borderBottomColor: '#fff' }, locationText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, smallButton: { width: 30, minHeight: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' }, smallButtonText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 10 }, disabledButton: { opacity: .45 }, folderList: { flexShrink: 1, marginHorizontal: 5, backgroundColor: '#fff', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#fff', borderBottomColor: '#fff' }, folderListContent: { flexGrow: 1, padding: 4, gap: 2 }, folderRow: { minHeight: 31, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 5 }, folderIcon: { width: 23, height: 23, resizeMode: 'contain' }, folderName: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, emptyFolderText: { padding: 8, color: '#666', fontFamily: 'MSW98UI', fontSize: 9 }, saveFieldRow: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 5, paddingTop: 5 }, saveInput: { flex: 1, minHeight: 27, paddingHorizontal: 5, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 10, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#fff', borderBottomColor: '#fff' }, typeChoices: { flex: 1, flexDirection: 'row', gap: 4 }, typeChoice: { flex: 1, minHeight: 29, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' }, typeChoiceActive: { borderTopColor: '#202020', borderLeftColor: '#202020', borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#aaa' }, typeChoiceText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 8, lineHeight: 10, textAlign: 'center' }, formatHint: { marginLeft: 84, marginRight: 5, marginTop: 5, color: '#555', fontFamily: 'MSW98UI', fontSize: 8, lineHeight: 11 }, saveError: { marginLeft: 84, marginTop: 4, color: '#a00000', fontFamily: 'MSW98UI', fontSize: 9 }, saveActions: { minHeight: 37, flexDirection: 'row', justifyContent: 'flex-end', gap: 6, padding: 7 },
  error: { ...StyleSheet.absoluteFill, padding: 24, gap: 10, backgroundColor: '#fff' }, errorTitle: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 18 }, errorText: { color: '#222', fontFamily: 'MSW98UI', fontSize: 12 }, errorLink: { color: '#0000ee', fontFamily: 'MSW98UI', fontSize: 12, textDecorationLine: 'underline' },
});
