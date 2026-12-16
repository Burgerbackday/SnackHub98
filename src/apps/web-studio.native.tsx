import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useMemo, useState } from 'react';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths } from 'expo-file-system';
import JSZip from 'jszip';
import { InteractionManager, ScrollView, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { generateLocalWebProject, superviseLocalWebBrief } from '../lib/local-llm';
import type { WebStudioStageUpdate, WebStudioSupervision } from '../lib/local-llm';
import { subscribeWebStudioBriefs } from '../lib/web-studio-events';
import { SaveAsDialog, type SaveAsTarget } from '../components/save-as-dialog';
import { ClassicMenuBar } from '../components/classic-menu-bar';
import { VirtualFilePicker, type VirtualPickedFile } from '../components/virtual-file-picker';
import type { AppLanguage } from './catalog';
import { playSystemSound } from '../lib/system-sounds';

type Project = { html: string; css: string; js: string };
type FileKey = keyof Project;

const starter: Project = {
  html: `<main class="card">\n  <h1>Mini Web Studio</h1>\n  <p>Your web experiment is ready.</p>\n  <button id="hello">Test JavaScript</button>\n</main>`,
  css: `* { box-sizing: border-box; }\nbody { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: Arial, sans-serif; background: #008080; }\n.card { width: min(520px, 90%); padding: 24px; background: #fff; border: 2px outset #ddd; }\nbutton { padding: 8px 14px; }`,
  js: `document.querySelector('#hello').addEventListener('click', () => {\n  alert('Hello from Mini Web Studio!');\n});`,
};

const names: Record<FileKey, string> = { html: 'index.html', css: 'styles.css', js: 'script.js' };

function projectHtml(project: Project) {
  const body = /<html[\s>]/i.test(project.html)
    ? project.html
      .replace(/<link[^>]+href=["']styles\.css["'][^>]*>\s*/i, '')
      .replace(/<script[^>]+src=["']script\.js["'][^>]*><\/script>\s*/i, '')
      .replace(/<\/head>/i, `<style>${project.css}</style></head>`)
      .replace(/<\/body>/i, `<script>${project.js.replace(/<\/script/gi, '<\\/script')}</script></body>`)
    : `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${project.css}</style></head><body>${project.html}<script>${project.js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
  return body;
}

function executableProjectHtml(project: Project) {
  if (/<html[\s>]/i.test(project.html)) {
    let document = project.html;
    if (!/<link[^>]+styles\.css/i.test(document)) document = document.replace(/<\/head>/i, '  <link rel="stylesheet" href="styles.css">\n</head>');
    if (!/<script[^>]+script\.js/i.test(document)) document = document.replace(/<\/body>/i, '  <script src="script.js"></script>\n</body>');
    return document;
  }
  return `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width,initial-scale=1">\n  <link rel="stylesheet" href="styles.css">\n</head>\n<body>\n${project.html}\n  <script src="script.js"></script>\n</body>\n</html>`;
}

function projectDirectory() {
  const directory = new Directory(Paths.document, 'Win98C', 'MiniWeb');
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  return directory;
}

function saveProject(project: Project, destination = projectDirectory()) {
  const directory = destination;
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  (Object.keys(names) as FileKey[]).forEach((key) => {
    const file = new File(directory, names[key]);
    if (!file.exists) file.create();
    file.write(key === 'html' ? executableProjectHtml(project) : project[key]);
  });
  const assets = new Directory(directory, 'assets');
  if (!assets.exists) assets.create({ idempotent: true });
  const manifest = new File(directory, 'webproject.json');
  if (!manifest.exists) manifest.create();
  manifest.write(JSON.stringify({ name: directory.name, entry: 'index.html', styles: 'styles.css', script: 'script.js', assets: 'assets/' }, null, 2));
}

async function addDirectoryToZip(zip: JSZip, directory: Directory, prefix: string) {
  for (const item of directory.list()) {
    if (item instanceof Directory) await addDirectoryToZip(zip, item, `${prefix}${item.name}/`);
    else zip.file(`${prefix}${item.name}`, await item.bytes());
  }
}

function loadSavedProject() {
  try {
    const directory = projectDirectory();
    const loaded = { ...starter };
    let found = false;
    (Object.keys(names) as FileKey[]).forEach((key) => {
      const file = new File(directory, names[key]);
      if (file.exists) { loaded[key] = file.textSync(); found = true; }
    });
    return found ? loaded : starter;
  } catch { return starter; }
}

function legacyProjectExists() {
  const directory = projectDirectory();
  return (Object.keys(names) as FileKey[]).some((key) => new File(directory, names[key]).exists);
}

function listAssetNames(uri: string | null) {
  if (!uri) return [];
  try {
    const directory = new Directory(uri, 'assets');
    return directory.exists ? directory.list().filter((item) => item instanceof File).map((item) => item.name).sort() : [];
  } catch { return []; }
}

export function WebStudioApp({ language, experimentalTextEngine, aiEngineMode }: { language: AppLanguage; experimentalTextEngine: boolean; aiEngineMode: import('../lib/network-config').AiEngineMode }) {
  const es = language === 'es';
  const [project, setProject] = useState<Project>(loadSavedProject);
  const [active, setActive] = useState<FileKey>('html');
  const [brief, setBrief] = useState('');
  const [reference, setReference] = useState('');
  const [preview, setPreview] = useState(false);
  const [focusPreview, setFocusPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState(es ? 'Proyecto listo.' : 'Project ready.');
  const [error, setError] = useState('');
  const [auditReport, setAuditReport] = useState('');
  const [auditedBrief, setAuditedBrief] = useState('');
  const [supervision, setSupervision] = useState<WebStudioSupervision | null>(null);
  const [stages, setStages] = useState<WebStudioStageUpdate[]>([]);
  const [buildCycle, setBuildCycle] = useState(0);
  const [nextCyclePrompt, setNextCyclePrompt] = useState<{ score: number; issues: string[] } | null>(null);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [projectUri, setProjectUri] = useState<string | null>(() => legacyProjectExists() ? projectDirectory().uri : null);
  const [projectPath, setProjectPath] = useState(() => legacyProjectExists() ? 'C:\\MiniWeb' : '');
  const [assets, setAssets] = useState<string[]>(() => listAssetNames(legacyProjectExists() ? projectDirectory().uri : null));
  const [qualityHistory, setQualityHistory] = useState<number[]>([]);
  const [supervisorSession, setSupervisorSession] = useState(1);
  const html = useMemo(() => projectHtml(project), [project]);

  useEffect(() => {
    return subscribeWebStudioBriefs((incoming) => {
      setBrief(incoming.brief); setReference(incoming.imageName ?? 'Visual reference'); setAuditReport(''); setAuditedBrief(''); setSupervision(null); setStages([]); setBuildCycle(0); setNextCyclePrompt(null);
      if (incoming.project) { setProject(incoming.project); setProjectUri(null); setProjectPath(''); setAssets([]); setPreview(true); setStatus(es ? 'Proyecto importado. Usa Guardar para elegir una carpeta.' : 'Project imported. Use Save to choose a folder.'); }
      else { setPreview(false); setStatus(es ? 'Brief visual recibido de Mini GPT.' : 'Visual brief received from Mini GPT.'); }
    });
  }, [es]);

  const save = () => {
    if (!projectUri) { setSaveAsOpen(true); return; }
    try { saveProject(project, new Directory(projectUri)); setStatus(`${es ? 'Guardado en' : 'Saved to'} ${projectPath}`); setError(''); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const saveAs = (target: SaveAsTarget) => {
    const destination = new Directory(target.directory, target.name);
    saveProject(project, destination); setProjectUri(destination.uri); setProjectPath(target.windowsPath);
    refreshAssets(destination.uri);
    setStatus(`${es ? 'Guardado en' : 'Saved to'} ${target.windowsPath}`); setError('');
  };
  const saveAsAfterDismiss = (target: SaveAsTarget) => {
    setSaveAsOpen(false);
    setStatus(es ? 'Guardando proyecto…' : 'Saving project…');
    InteractionManager.runAfterInteractions(() => {
      setTimeout(() => {
        try { saveAs(target); }
        catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); setStatus(es ? 'No se pudo guardar el proyecto.' : 'Could not save the project.'); }
      }, 40);
    });
  };

  const refreshAssets = (uri = projectUri) => {
    setAssets(listAssetNames(uri));
  };
  const importAssets = () => {
    if (!projectUri) { setStatus(es ? 'Guarda el proyecto antes de importar recursos.' : 'Save the project before importing assets.'); setSaveAsOpen(true); return; }
    setAssetPickerOpen(true);
  };
  const acceptAssets = async (picked: VirtualPickedFile[]) => {
    setAssetPickerOpen(false);
    if (!projectUri || !picked.length) return;
    try {
      const directory = new Directory(projectUri, 'assets');
      if (!directory.exists) directory.create({ idempotent: true });
      for (const asset of picked) {
        const safe = asset.name.replace(/[\\/:*?"<>|]/g, '_');
        await new File(asset.uri).copy(new File(directory, safe));
      }
      refreshAssets();
      setStatus(es ? `${picked.length} recurso(s) importado(s) desde C:\\ en assets/.` : `${picked.length} asset(s) imported from C:\\ into assets/.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const exportProject = async () => {
    if (!projectUri) { setSaveAsOpen(true); return; }
    try {
      saveProject(project, new Directory(projectUri));
      const directory = new Directory(projectUri);
      const zip = new JSZip();
      await addDirectoryToZip(zip, directory, `${directory.name}/`);
      const archive = new File(Paths.cache, `${directory.name}.zip`);
      if (archive.exists) archive.delete();
      archive.create();
      archive.write(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(archive.uri, { mimeType: 'application/zip', dialogTitle: es ? 'Exportar proyecto web' : 'Export web project' });
      setStatus(es ? 'Proyecto autocontenido listo para exportar.' : 'Self-contained project ready to export.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  const newProject = () => {
    setProject(starter); setProjectUri(null); setProjectPath(''); setAssets([]); setBrief(''); setReference(''); setSupervision(null); setStages([]); setAuditReport(''); setQualityHistory([]); setBuildCycle(0); setNextCyclePrompt(null); setPreview(false); setStatus(es ? 'Proyecto nuevo sin guardar.' : 'New unsaved project.');
  };
  const resetSupervisor = () => {
    setSupervisorSession((value) => value + 1); setSupervision(null); setStages([]); setBuildCycle(0); setNextCyclePrompt(null); setQualityHistory([]); setAuditReport('');
    setStatus(es ? 'Nueva conversación del supervisor iniciada.' : 'New supervisor conversation started.');
  };

  const reviewPrompt = async () => {
    if (!brief.trim() || busy) return;
    setBusy(true); setProgress(0); setError(''); setStages([]); setAuditReport('');
    setStatus(es ? 'El supervisor está revisando el encargo…' : 'The supervisor is reviewing the request…');
    try {
      const result = await superviseLocalWebBrief({ brief: `[Supervisor session ${supervisorSession}]\n${brief}`, language, onLoadProgress: setProgress });
      setSupervision(result);
      setStatus(es ? 'Revisión lista. Autoriza o edita el brief técnico.' : 'Review ready. Authorize or edit the technical brief.');
      void playSystemSound('notify');
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); setStatus(es ? 'El supervisor no pudo revisar el encargo.' : 'The supervisor could not review the request.'); void playSystemSound('error'); }
    finally { setBusy(false); }
  };

  const generate = async (improvement = false) => {
    if (!supervision?.refinedBrief.trim() || busy) return;
    const cycle = improvement ? Math.min(3, buildCycle + 1) : 1;
    const assetContext = assets.length ? ` ${language === 'es' ? 'Recursos locales disponibles' : 'Available local assets'}: ${assets.map((name) => `assets/${name}`).join(', ')}.` : '';
    const cycleBrief = improvement
      ? `${language === 'es' ? 'Mejora el proyecto existente sin perder sus funciones.' : 'Improve the existing project without losing its functions.'} ${supervision.refinedBrief} ${nextCyclePrompt?.issues.length ? `${language === 'es' ? 'Corrige especialmente' : 'Correct especially'}: ${nextCyclePrompt.issues.join(', ')}.` : ''}${assetContext}`
      : `${supervision.refinedBrief}${assetContext}`;
    setBuildCycle(cycle); setNextCyclePrompt(null); setBusy(true); setProgress(0); setError(''); setStages([]); setPreview(false); setStatus(`${es ? 'Ciclo' : 'Cycle'} ${cycle}/3 · ${es ? 'Iniciando HTML…' : 'Starting HTML…'}`);
    try {
      const result = await generateLocalWebProject({
        brief: cycleBrief,
        current: project,
        language,
        approvedBlueprint: `${supervision.blueprint}\nChecks: ${supervision.checks}\n${improvement ? `Improvement cycle ${cycle}: raise the quality score and correct prior audit warnings.` : ''}`,
        onLoadProgress: setProgress,
        onFile: (kind, value) => { setProject((current) => ({ ...current, [kind]: value })); setActive(kind); setPreview(false); },
        onStage: (update) => {
          setStages((current) => [...current.filter((item) => item.stage !== update.stage), update]);
          setStatus(update.detail);
        },
      });
      setProject(result.project);
      if (projectUri) saveProject(result.project, new Directory(projectUri)); else setSaveAsOpen(true);
      setPreview(true); setAuditReport(result.report); setAuditedBrief(supervision.refinedBrief);
      const history = [...qualityHistory, result.qualityScore].slice(-3);
      setQualityHistory(history);
      const severeRegression = history.length >= 2 && history[history.length - 1] <= history[history.length - 2] - 12;
      const repeatedLowScore = history.length >= 3 && history.slice(-2).every((score) => score < 60);
      if (severeRegression || repeatedLowScore) {
        setSupervision(null); setNextCyclePrompt(null); setSupervisorSession((value) => value + 1);
        setStatus(es ? 'La calidad cayó. Se abrió una conversación nueva del supervisor; revisa nuevamente el encargo.' : 'Quality regressed. A fresh supervisor conversation was opened; review the request again.');
      } else if (cycle < 3 && result.qualityScore < 85) setNextCyclePrompt({ score: result.qualityScore, issues: result.qualityIssues });
      setStatus(result.audited
        ? (es ? 'Proyecto construido, auditado y guardado.' : 'Project built, audited and saved.')
        : (es ? 'Proyecto recuperado y guardado; consulta el reporte.' : 'Project recovered and saved; review the report.'));
      void playSystemSound('tada');
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); setStatus(es ? 'No se pudo generar el proyecto.' : 'Project generation failed.'); void playSystemSound('error'); }
    finally { setBusy(false); }
  };

  return <View style={styles.root}>
    <ClassicMenuBar menus={[
      { id: 'file', label: es ? 'Archivo' : 'File', items: [
        { label: es ? 'Nuevo' : 'New', shortcut: 'Ctrl+N', onPress: newProject },
        { label: es ? 'Guardar' : 'Save', shortcut: 'Ctrl+S', onPress: save },
        { label: es ? 'Guardar como…' : 'Save As…', onPress: () => setSaveAsOpen(true) },
        { label: es ? 'Importar recursos…' : 'Import Assets…', onPress: importAssets },
        { label: es ? 'Exportar proyecto…' : 'Export Project…', onPress: () => void exportProject() },
      ] },
      { id: 'view', label: es ? 'Ver' : 'View', items: [
        { label: preview ? (es ? 'Mostrar código' : 'Show Code') : (es ? 'Vista previa' : 'Preview'), onPress: () => setPreview((value) => { if (value) setFocusPreview(false); return !value; }) },
        { label: focusPreview ? (es ? 'Mostrar panel' : 'Show Panel') : (es ? 'Vista previa completa' : 'Full Preview'), disabled: !preview, onPress: () => setFocusPreview((value) => !value) },
      ] },
      { id: 'supervisor', label: es ? 'Supervisor' : 'Supervisor', items: [
        { label: es ? 'Nueva conversación' : 'New Conversation', onPress: resetSupervisor },
        { label: es ? `Sesión ${supervisorSession}` : `Session ${supervisorSession}`, disabled: true },
      ] },
      { id: 'help', label: es ? 'Ayuda' : 'Help' },
    ]} />
    <View style={styles.toolbar}>
      <Text style={styles.brand}>MINI CODEX WEB</Text>
      <SoundPressable onPress={() => setPreview((value) => { if (value) setFocusPreview(false); return !value; })} style={[styles.button, preview && styles.buttonPressed]}><Text style={styles.buttonText}>{preview ? (es ? 'Código' : 'Code') : (es ? 'Ejecutar' : 'Run')}</Text></SoundPressable>
      <SoundPressable disabled={!preview} onPress={() => setFocusPreview((value) => !value)} style={[styles.button, focusPreview && styles.buttonPressed, !preview && styles.disabled]}><Text style={styles.buttonText}>{focusPreview ? (es ? 'Panel' : 'Panel') : (es ? 'Vista completa' : 'Full Preview')}</Text></SoundPressable>
    </View>
    <View style={styles.workspace}>
      {!focusPreview && <ScrollView style={styles.briefPane} contentContainerStyle={styles.briefPaneContent} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
        <Text style={styles.panelTitle}>{es ? 'REFERENCIA VISUAL' : 'VISUAL REFERENCE'}</Text>
        {!!reference && <Text numberOfLines={1} style={styles.reference}>{reference}</Text>}
        {!!assets.length && <View style={styles.assetsBox}><Text style={styles.auditLabel}>ASSETS/</Text>{assets.map((name) => <Text numberOfLines={1} key={name} style={styles.assetName}>{name}</Text>)}</View>}
        <ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} multiline value={brief} onChangeText={(value) => { setBrief(value); setSupervision(null); setStages([]); }} placeholder={es ? 'Describe una interfaz o envíala desde Mini GPT…' : 'Describe an interface or send it from Mini GPT…'} placeholderTextColor="#666" textAlignVertical="top" style={styles.briefInput} />
        {!supervision && <SoundPressable disabled={!brief.trim() || busy} onPress={() => void reviewPrompt()} style={[styles.generate, (!brief.trim() || busy) && styles.disabled]}><Text style={styles.generateText}>{busy ? `${es ? 'Supervisando' : 'Supervising'} ${progress > 0 ? `${Math.round(progress)}%` : '...'}` : (es ? 'Revisar con supervisor' : 'Review with supervisor')}</Text></SoundPressable>}
        {!!supervision && <View style={styles.supervisionBox}>
          <Text style={styles.auditTitle}>{es ? 'AUTORIZACIÓN DEL SUPERVISOR' : 'SUPERVISOR AUTHORIZATION'}</Text>
          <Text style={styles.auditLabel}>{es ? 'Brief técnico editable:' : 'Editable technical brief:'}</Text>
          <ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} multiline value={supervision.refinedBrief} onChangeText={(value) => setSupervision((current) => current ? { ...current, refinedBrief: value } : current)} textAlignVertical="top" style={styles.refinedInput} />
          <ScrollView style={styles.supervisionScroll}><Text style={styles.auditLabel}>{es ? 'Plano:' : 'Blueprint:'}</Text><Text style={styles.auditText}>{supervision.blueprint}</Text><Text style={styles.auditLabel}>{es ? 'Pruebas:' : 'Checks:'}</Text><Text style={styles.auditText}>{supervision.checks}</Text></ScrollView>
          <View style={styles.authorizationButtons}><SoundPressable disabled={busy} onPress={() => setSupervision(null)} style={styles.smallButton}><Text style={styles.smallButtonText}>{es ? 'Regresar' : 'Back'}</Text></SoundPressable><SoundPressable disabled={busy} onPress={() => void generate(false)} style={[styles.smallButton, styles.authorizeButton]}><Text style={styles.smallButtonText}>{busy ? (es ? 'Construyendo…' : 'Building…') : (es ? 'Autorizar y construir' : 'Authorize & build')}</Text></SoundPressable></View>
        </View>}
        {!!stages.length && <View style={styles.processBox}><Text style={styles.auditTitle}>{es ? 'PROCESO DE CONSTRUCCIÓN' : 'BUILD PROCESS'}</Text><ScrollView>{stages.map((item) => <View key={item.stage} style={styles.stageRow}><View style={[styles.stageLight, item.state === 'passed' ? styles.stagePassed : item.state === 'warning' ? styles.stageWarning : styles.stageRunning]} /><Text style={styles.stageText}>{item.detail}</Text></View>)}</ScrollView></View>}
        {!!nextCyclePrompt && <View style={styles.cyclePrompt}>
          <Text style={styles.auditTitle}>{es ? `CICLO ${buildCycle} COMPLETADO` : `CYCLE ${buildCycle} COMPLETE`}</Text>
          <Text style={styles.auditText}>{es ? `Calificación ${nextCyclePrompt.score}/100. ¿Autorizar otro ciclo para intentar mejorarla?` : `Score ${nextCyclePrompt.score}/100. Authorize another cycle to try to improve it?`}</Text>
          {!!nextCyclePrompt.issues.length && <Text style={styles.auditText}>{nextCyclePrompt.issues.join(', ')}</Text>}
          <View style={styles.authorizationButtons}><SoundPressable onPress={() => setNextCyclePrompt(null)} style={styles.smallButton}><Text style={styles.smallButtonText}>{es ? 'Conservar resultado' : 'Keep result'}</Text></SoundPressable><SoundPressable onPress={() => void generate(true)} style={[styles.smallButton, styles.authorizeButton]}><Text style={styles.smallButtonText}>{es ? `Autorizar ciclo ${buildCycle + 1}` : `Authorize cycle ${buildCycle + 1}`}</Text></SoundPressable></View>
        </View>}
        {!!auditReport && <View style={styles.auditBox}>
          <Text style={styles.auditTitle}>{es ? 'REPORTE DEL AUDITOR' : 'AUDITOR REPORT'}</Text>
          <ScrollView nestedScrollEnabled style={styles.auditScroll}>
            <Text style={styles.auditLabel}>{es ? 'Encargo original:' : 'Original request:'}</Text>
            <Text style={styles.auditText}>{auditedBrief}</Text>
            <Text style={styles.auditLabel}>{es ? 'Resultado:' : 'Result:'}</Text>
            <Text style={styles.auditText}>{auditReport}</Text>
          </ScrollView>
        </View>}
      </ScrollView>}
      <View style={styles.editorPane}>
        {preview ? <WebView key={html} originWhitelist={['*']} source={{ html, baseUrl: projectUri ? `${projectUri}/` : undefined }} javaScriptEnabled domStorageEnabled allowFileAccess allowsInlineMediaPlayback style={styles.preview} /> : <>
          <View style={styles.tabs}>{(Object.keys(names) as FileKey[]).map((key) => <SoundPressable key={key} onPress={() => setActive(key)} style={[styles.tab, active === key && styles.activeTab]}><Text style={styles.tabText}>{names[key]}</Text></SoundPressable>)}</View>
          <ScrollView style={styles.editorScroll} keyboardShouldPersistTaps="handled"><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} multiline autoCapitalize="none" autoCorrect={false} value={project[active]} onChangeText={(value) => setProject((current) => ({ ...current, [active]: value }))} textAlignVertical="top" style={styles.editor} /></ScrollView>
        </>}
      </View>
    </View>
    {!!error && <Text style={styles.error}>{error}</Text>}
    <View style={styles.status}><Text numberOfLines={1} style={styles.statusText}>{status}</Text><Text style={styles.statusText}>{aiEngineMode === 'lan' ? 'LAN WRAPPER' : experimentalTextEngine ? 'Qwen2.5 3B EXP' : 'Qwen3-VL 2B'} · {projectPath || (es ? 'Sin guardar' : 'Unsaved')}</Text></View>
    <SaveAsDialog key={String(saveAsOpen)} visible={saveAsOpen} language={language} defaultName="MiniWeb Project" title={es ? 'Guardar proyecto como' : 'Save Project As'} onCancel={() => setSaveAsOpen(false)} onSave={saveAsAfterDismiss} />
    <VirtualFilePicker visible={assetPickerOpen} language={language} title={es ? 'Importar recursos desde C:\\' : 'Import Assets from C:\\'} multiple onCancel={() => setAssetPickerOpen(false)} onPickMany={(picked) => void acceptAssets(picked)} />
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#c0c0c0' }, toolbar: { minHeight: 43, flexDirection: 'row', alignItems: 'center', gap: 6, padding: 5, borderBottomWidth: 1, borderBottomColor: '#808080' }, brand: { flex: 1, color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 14 }, button: { ...raised, minHeight: 29, justifyContent: 'center', paddingHorizontal: 10 }, buttonPressed: { ...inset }, buttonText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 10 },
  workspace: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 5, padding: 5 }, briefPane: { width: '31%', minWidth: 170, backgroundColor: '#d4d0c8', ...inset }, briefPaneContent: { padding: 7, gap: 6 }, panelTitle: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 10 }, reference: { color: '#000080', fontFamily: 'MSW98UI', fontSize: 9 }, assetsBox: { maxHeight: 72, padding: 4, backgroundColor: '#fff', ...inset }, assetName: { color: '#111', fontFamily: 'MSW98UI', fontSize: 8 }, briefInput: { height: 105, minHeight: 64, padding: 6, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 10, ...inset }, generate: { ...raised, minHeight: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, generateText: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 10 }, disabled: { opacity: 0.45 }, auditBox: { maxHeight: 145, minHeight: 82, padding: 5, backgroundColor: '#ffffe1', ...inset }, auditTitle: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 9, marginBottom: 3 }, auditScroll: { flexGrow: 0 }, auditLabel: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 8, marginTop: 2 }, auditText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 8, lineHeight: 11 }, supervisionBox: { maxHeight: 230, minHeight: 160, padding: 5, gap: 3, backgroundColor: '#ffffe1', ...inset }, refinedInput: { minHeight: 48, maxHeight: 72, padding: 4, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 8, ...inset }, supervisionScroll: { maxHeight: 62 }, authorizationButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 5 }, smallButton: { ...raised, minHeight: 25, justifyContent: 'center', paddingHorizontal: 7, backgroundColor: '#c0c0c0' }, authorizeButton: { flex: 1 }, smallButtonText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 8, textAlign: 'center' }, processBox: { maxHeight: 128, minHeight: 62, padding: 5, backgroundColor: '#fff', ...inset }, cyclePrompt: { minHeight: 92, padding: 6, gap: 4, backgroundColor: '#ffffe1', ...inset }, stageRow: { minHeight: 18, flexDirection: 'row', alignItems: 'center', gap: 5 }, stageLight: { width: 8, height: 8, borderWidth: 1, borderColor: '#404040' }, stageRunning: { backgroundColor: '#ffff00' }, stagePassed: { backgroundColor: '#008000' }, stageWarning: { backgroundColor: '#c08000' }, stageText: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 8 },
  editorPane: { flex: 1, minWidth: 0, backgroundColor: '#fff', ...inset }, tabs: { height: 28, flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 3, gap: 2, backgroundColor: '#c0c0c0' }, tab: { ...raised, height: 23, justifyContent: 'center', paddingHorizontal: 8, backgroundColor: '#a8a8a8' }, activeTab: { height: 25, backgroundColor: '#fff', borderBottomColor: '#fff' }, tabText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, editorScroll: { flex: 1 }, editor: { minHeight: 600, padding: 8, color: '#101060', backgroundColor: '#fff', fontFamily: 'Courier', fontSize: 11, lineHeight: 15 }, preview: { flex: 1, backgroundColor: '#fff' }, error: { padding: 5, color: '#a00000', backgroundColor: '#fff0f0', fontFamily: 'MSW98UI', fontSize: 9 }, status: { height: 22, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 5, ...inset }, statusText: { color: '#333', fontFamily: 'MSW98UI', fontSize: 9 },
});
