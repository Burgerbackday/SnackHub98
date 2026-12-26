import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Constants from 'expo-constants';
import { Directory, File, Paths } from 'expo-file-system';
import { runMiniChat } from '../lib/chat-client';
import { compileAndRunC } from '../lib/mini-c';
import { subscribeTerminalEvents } from '../lib/terminal-events';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import type { LocalChatMessage } from '../lib/local-llm';
import type { AppId, AppLanguage } from './catalog';
import { getLanEndpoint, subscribeLanEndpoint } from '../lib/network-config';
import { useDesktopTheme } from '../theme/desktop-theme';
import { anomalyPhaseResponse, markBurningOneDiscovered, nextAnomalyExposure } from '../lib/burning-one-anomaly';

const developmentHost = Constants.expoConfig?.hostUri?.split(':')[0];
const defaultEndpoint = process.env.EXPO_PUBLIC_CONFERENCE_URL || (Platform.OS === 'web' ? 'http://127.0.0.1:4174' : `http://${developmentHost || '127.0.0.1'}:4174`);
type Line = { id: number; text: string; tone?: 'normal' | 'dim' | 'ai' | 'error' };
type FsItem = Directory | File;
type PendingC = { source: string; inputs: string[]; output: string; request: string };

let dosRoot: Directory | null = null;

function ensureDosDrive() {
  dosRoot ??= new Directory(Paths.document, 'Win98C');
  if (!dosRoot.exists) dosRoot.create({ intermediates: true, idempotent: true });
  const docs = new Directory(dosRoot, 'My Documents');
  if (!docs.exists) docs.create({ intermediates: true, idempotent: true });
  const system = new Directory(dosRoot, 'Windows', 'System');
  if (!system.exists) system.create({ intermediates: true, idempotent: true });
  const recycled = new Directory(dosRoot, 'Recycled');
  if (!recycled.exists) recycled.create({ intermediates: true, idempotent: true });
  const welcome = new File(dosRoot, 'welcome.txt');
  if (!welcome.exists) { welcome.create(); welcome.write('Welcome to Panes98 Plus!\n\nThis C: drive belongs to your app. Create folders, import files and explore safely.'); }
  return dosRoot;
}

function pathParts(input: string, currentPath: string) {
  const cleaned = input.trim().replace(/^"|"$/g, '').replaceAll('/', '\\');
  const absolute = /^c:/i.test(cleaned) || cleaned.startsWith('\\');
  const source = absolute ? cleaned.replace(/^c:/i, '').replace(/^\\+/, '') : `${currentPath.replace(/^C:\\?/i, '')}\\${cleaned}`;
  const parts: string[] = [];
  for (const part of source.split('\\').filter(Boolean)) {
    if (part === '.') continue;
    if (part === '..') parts.pop(); else parts.push(part);
  }
  return parts;
}

function findChild(directory: Directory, name: string) {
  return directory.list().find((item) => item.name.toLowerCase() === name.toLowerCase());
}

function resolveExisting(input: string, currentPath: string): { item: FsItem; path: string } | null {
  const root = ensureDosDrive();
  const parts = pathParts(input || '.', currentPath);
  let item: FsItem = root;
  const canonical: string[] = [];
  for (const part of parts) {
    if (!(item instanceof Directory)) return null;
    const child = findChild(item, part);
    if (!child) return null;
    item = child;
    canonical.push(child.name);
  }
  return { item, path: canonical.length ? `C:\\${canonical.join('\\')}` : 'C:\\' };
}

function resolveDestination(input: string, currentPath: string) {
  const parts = pathParts(input, currentPath);
  const name = parts.pop();
  if (!name) return null;
  const parentPath = `C:\\${parts.join('\\')}`;
  const resolved = resolveExisting(parentPath, 'C:\\');
  return resolved?.item instanceof Directory ? { parent: resolved.item, name } : null;
}

function formatDosDate(timestamp: number | null) {
  const date = timestamp ? new Date(timestamp) : new Date();
  return `${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}/${String(date.getFullYear()).slice(-2)}  ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

function formatDir(directory: Directory, displayPath: string, wide: boolean) {
  const items = directory.list().sort((a, b) => a instanceof Directory === b instanceof Directory ? a.name.localeCompare(b.name) : a instanceof Directory ? -1 : 1);
  if (wide) {
    const names = items.map((item) => item instanceof Directory ? `[${item.name}]` : item.name);
    const rows: string[] = [];
    for (let index = 0; index < names.length; index += 4) rows.push(names.slice(index, index + 4).map((name) => name.padEnd(20)).join(''));
    return ` Volume in drive C is SNACK_HUB\n Volume Serial Number is 98A1-135M\n Directory of ${displayPath}\n\n${rows.join('\n')}\n         ${items.length} item(s)`;
  }
  let files = 0; let bytes = 0; let directories = 0;
  const rows = items.map((item) => {
    const info = item.info();
    if (item instanceof Directory) { directories += 1; return `${formatDosDate(info.modificationTime ?? null)}    <DIR>          ${item.name}`; }
    files += 1; bytes += info.size ?? 0;
    return `${formatDosDate(info.modificationTime ?? null)} ${String(info.size ?? 0).padStart(14)} ${item.name}`;
  });
  return ` Volume in drive C is SNACK_HUB\n Volume Serial Number is 98A1-135M\n Directory of ${displayPath}\n\n${rows.join('\n')}\n         ${files} file(s) ${bytes.toLocaleString()} bytes\n         ${directories} dir(s)  ${Paths.availableDiskSpace.toLocaleString()} bytes free`;
}

function treeLines(directory: Directory, prefix = ''): string[] {
  const folders = directory.list().filter((item): item is Directory => item instanceof Directory).sort((a, b) => a.name.localeCompare(b.name));
  return folders.flatMap((folder, index) => {
    const last = index === folders.length - 1;
    return [`${prefix}${last ? '└──' : '├──'}${folder.name}`, ...treeLines(folder, `${prefix}${last ? '   ' : '│  '}`)];
  });
}

function parseTwoArguments(value: string) {
  const matches = [...value.matchAll(/"([^"]+)"|(\S+)/g)].map((match) => match[1] ?? match[2]);
  return [matches[0], matches[1]] as const;
}

function ConsoleTool({ label, title, onPress }: { label: string; title: string; onPress?: () => void }) {
  const { theme } = useDesktopTheme();
  return <SoundPressable accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [styles.consoleTool, { backgroundColor: theme.colors.surface, borderTopColor: pressed ? theme.colors.darkShadow : theme.colors.highlight, borderLeftColor: pressed ? theme.colors.darkShadow : theme.colors.highlight, borderRightColor: pressed ? theme.colors.highlight : theme.colors.darkShadow, borderBottomColor: pressed ? theme.colors.highlight : theme.colors.darkShadow }]}><Text style={[styles.consoleToolText, { color: theme.colors.text }]}>{label}</Text></SoundPressable>;
}

export function TerminalApp({ language, experimentalTextEngine, openApp }: { language: AppLanguage; experimentalTextEngine: boolean; openApp: (id: AppId) => void }) {
  const { theme } = useDesktopTheme();
  const es = language === 'es';
  const scroll = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);
  const lineId = useRef(5);
  const [lines, setLines] = useState<Line[]>([
    { id: 1, text: 'Microsoft(R) Windows 98' }, { id: 2, text: '   (C)Copyright Microsoft Corp 1981-1998.' },
    { id: 3, text: '' }, { id: 4, text: es ? 'Escriba HELP para ver los comandos disponibles.' : 'Type HELP to list available commands.', tone: 'dim' },
  ]);
  const [draft, setDraft] = useState('');
  const [path, setPath] = useState('C:\\');
  const [chatMode, setChatMode] = useState(false);
  const [chatHistory, setChatHistory] = useState<LocalChatMessage[]>([]);
  const anomalyExposure = useRef(0);
  const [localEngine, setLocalEngine] = useState(Platform.OS !== 'web');
  const [endpoint, setEndpoint] = useState(getLanEndpoint() ?? defaultEndpoint);
  const [busy, setBusy] = useState(false);
  const [largeFont, setLargeFont] = useState(false);
  const [pendingC, setPendingC] = useState<PendingC | null>(null);

  const append = (...newLines: Omit<Line, 'id'>[]) => setLines((items) => [...items, ...newLines.map((line) => ({ ...line, id: lineId.current++ }))]);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 10); }, [lines, busy]);
  useEffect(() => subscribeLanEndpoint((value) => { setEndpoint(value); setLocalEngine(false); }), []);
  useEffect(() => subscribeTerminalEvents((event) => {
    append({ text: `${path}>${event.command}` });
    if (!event.cSource) { append({ text: event.output, tone: event.error ? 'error' : 'normal' }); return; }
    const result = compileAndRunC(event.cSource);
    if (result.output) append({ text: result.output });
    if (result.inputRequest) {
      setPendingC({ source: event.cSource, inputs: [], output: result.output, request: result.inputRequest.variables.join(', ') });
      return;
    }
    result.diagnostics.forEach((message) => append({ text: `mini-cc: error: ${message}`, tone: 'error' }));
    append({ text: `Program exited with code ${result.exitCode}.`, tone: result.exitCode ? 'error' : 'dim' });
  }), [path]);

  const runDos = async (raw: string) => {
    if (raw.trim().toLowerCase().replace(/\s+/g, ' ') === 'the burning one') {
      markBurningOneDiscovered();
      openApp('burning-one');
      return;
    }
    const [name = '', ...args] = raw.trim().split(/\s+/);
    const command = name.toLowerCase();
    const rest = raw.trim().slice(name.length).trim();
    if (!command) return;
    const fileCommands = new Set(['dir', 'cd', 'chdir', 'type', 'echo', 'md', 'mkdir', 'rd', 'rmdir', 'del', 'erase', 'copy', 'move', 'ren', 'rename', 'tree']);
    if (Platform.OS === 'web' && fileCommands.has(command)) {
      append({ text: es ? 'Los comandos de archivos requieren la aplicación nativa de iOS o Android.' : 'File commands require the native iOS or Android app.', tone: 'error' });
      return;
    }
    if (command === 'cls') { setLines([]); return; }
    if (command === 'help') append(
      { text: 'HELP  DIR [/W]  CD  CLS  VER  DATE  TIME  MEM  TREE' },
      { text: 'TYPE  ECHO [text] > file  MD  RD  DEL  COPY  MOVE  REN' },
      { text: 'MINICC file.c   Compiles and runs a Mini C program' },
      { text: 'WIN   CHATGPT   ENGINE [LOCAL|LAN]   ENDPOINT [URL]' },
      { text: es ? 'Los comandos de archivo usan la misma unidad C: que Mi PC.' : 'File commands use the same C: drive as My Computer.', tone: 'dim' },
      { text: es ? 'CHATGPT abre Mini GPT. EXIT vuelve a DOS.' : 'CHATGPT opens Mini GPT. EXIT returns to DOS.', tone: 'dim' },
    );
    else if (command === 'dir') {
      try {
        const wide = args.some((arg) => arg.toLowerCase() === '/w');
        const targetArg = args.filter((arg) => !arg.startsWith('/')).join(' ') || '.';
        const resolved = resolveExisting(targetArg, path);
        if (!resolved || !(resolved.item instanceof Directory)) append({ text: es ? 'Ruta no encontrada.' : 'Path not found.', tone: 'error' });
        else append({ text: formatDir(resolved.item, resolved.path, wide) });
      } catch (error) { append({ text: `File system error: ${error instanceof Error ? error.message : String(error)}`, tone: 'error' }); }
    }
    else if (command === 'cd' || command === 'chdir') {
      if (!rest) append({ text: path });
      else {
        const resolved = resolveExisting(rest, path);
        if (resolved?.item instanceof Directory) setPath(resolved.path);
        else append({ text: es ? 'El sistema no puede encontrar la ruta especificada.' : 'The system cannot find the path specified.', tone: 'error' });
      }
    }
    else if (command === 'ver') append({ text: 'Panes98 Plus! [Version 4.10.1998]' });
    else if (command === 'date') append({ text: `${es ? 'Fecha actual' : 'Current date'}: 10-27-1998` });
    else if (command === 'time') append({ text: `${es ? 'Hora actual' : 'Current time'}: ${new Date().toLocaleTimeString()}` });
    else if (command === 'echo') {
      const redirect = rest.match(/^(.*?)\s*>\s*(.+)$/);
      if (!redirect) append({ text: rest });
      else {
        const destination = resolveDestination(redirect[2], path);
        if (!destination) append({ text: es ? 'Ruta no encontrada.' : 'Path not found.', tone: 'error' });
        else {
          try { const file = new File(destination.parent, destination.name); if (!file.exists) file.create(); file.write(redirect[1]); }
          catch (error) { append({ text: error instanceof Error ? error.message : String(error), tone: 'error' }); }
        }
      }
    }
    else if (command === 'type') {
      const resolved = resolveExisting(rest, path);
      if (resolved?.item instanceof File) {
        try { append({ text: await resolved.item.text() }); } catch { append({ text: es ? 'No se puede leer el archivo.' : 'Unable to read the file.', tone: 'error' }); }
      } else append({ text: es ? 'Archivo no encontrado.' : 'File not found.', tone: 'error' });
    }
    else if (command === 'minicc' || command === 'cc') {
      const resolved = resolveExisting(rest, path);
      if (!(resolved?.item instanceof File) || !resolved.item.name.toLowerCase().endsWith('.c')) append({ text: 'Usage: MINICC file.c', tone: 'error' });
      else {
        try {
          const result = compileAndRunC(await resolved.item.text());
          if (result.output) append({ text: result.output });
          if (result.inputRequest) setPendingC({ source: await resolved.item.text(), inputs: [], output: result.output, request: result.inputRequest.variables.join(', ') });
          else {
            result.diagnostics.forEach((message) => append({ text: `mini-cc: error: ${message}`, tone: 'error' }));
            append({ text: `Program exited with code ${result.exitCode}.`, tone: result.exitCode ? 'error' : 'dim' });
          }
        } catch (error) { append({ text: error instanceof Error ? error.message : String(error), tone: 'error' }); }
      }
    }
    else if (command === 'md' || command === 'mkdir') {
      const destination = resolveDestination(rest, path);
      if (!destination) append({ text: es ? 'La sintaxis del comando no es correcta.' : 'The syntax of the command is incorrect.', tone: 'error' });
      else try { new Directory(destination.parent, destination.name).create(); } catch (error) { append({ text: error instanceof Error ? error.message : String(error), tone: 'error' }); }
    }
    else if (command === 'rd' || command === 'rmdir') {
      const resolved = resolveExisting(rest, path);
      if (!(resolved?.item instanceof Directory) || resolved.item.uri === ensureDosDrive().uri) append({ text: es ? 'Ruta no válida.' : 'Invalid path.', tone: 'error' });
      else if (resolved.item.list().length) append({ text: es ? 'El directorio no está vacío.' : 'The directory is not empty.', tone: 'error' });
      else try { resolved.item.delete(); } catch (error) { append({ text: error instanceof Error ? error.message : String(error), tone: 'error' }); }
    }
    else if (command === 'del' || command === 'erase') {
      const resolved = resolveExisting(rest, path);
      if (resolved?.item instanceof File) try { resolved.item.delete(); } catch (error) { append({ text: error instanceof Error ? error.message : String(error), tone: 'error' }); }
      else append({ text: es ? 'Archivo no encontrado.' : 'File not found.', tone: 'error' });
    }
    else if (command === 'copy' || command === 'move') {
      const [sourceArg, targetArg] = parseTwoArguments(rest);
      const source = sourceArg ? resolveExisting(sourceArg, path) : null;
      if (!source || !targetArg) append({ text: `Usage: ${command.toUpperCase()} source destination`, tone: 'error' });
      else {
        try {
          const existingTarget = resolveExisting(targetArg, path);
          let target: FsItem;
          if (existingTarget?.item instanceof Directory) target = source.item instanceof Directory ? new Directory(existingTarget.item, source.item.name) : new File(existingTarget.item, source.item.name);
          else {
            const destination = resolveDestination(targetArg, path);
            if (!destination) throw new Error(es ? 'Ruta no encontrada.' : 'Path not found.');
            target = source.item instanceof Directory ? new Directory(destination.parent, destination.name) : new File(destination.parent, destination.name);
          }
          if (command === 'copy') await source.item.copy(target, { overwrite: true }); else await source.item.move(target, { overwrite: true });
          append({ text: command === 'copy' ? '        1 file(s) copied.' : '        1 file(s) moved.' });
        } catch (error) { append({ text: error instanceof Error ? error.message : String(error), tone: 'error' }); }
      }
    }
    else if (command === 'ren' || command === 'rename') {
      const [sourceArg, newName] = parseTwoArguments(rest);
      const source = sourceArg ? resolveExisting(sourceArg, path) : null;
      if (!source || !newName || /[\\/:*?"<>|]/.test(newName)) append({ text: 'Usage: REN oldname newname', tone: 'error' });
      else try { source.item.rename(newName); } catch (error) { append({ text: error instanceof Error ? error.message : String(error), tone: 'error' }); }
    }
    else if (command === 'tree') {
      const resolved = resolveExisting(rest || '.', path);
      if (resolved?.item instanceof Directory) append({ text: `${resolved.path}\n${treeLines(resolved.item).join('\n') || (es ? 'No hay subdirectorios.' : 'No subdirectories exist.')}` });
      else append({ text: es ? 'Ruta no encontrada.' : 'Path not found.', tone: 'error' });
    }
    else if (command === 'mem') append({ text: `655,360 bytes total conventional memory\n613,824 bytes available to MS-DOS\n${localEngine ? `${experimentalTextEngine ? 'Qwen2.5 3B experimental text' : 'Qwen3-VL 2B'} model reserved in extended memory` : 'LAN inference: no local model reserved'}` });
    else if (command === 'win') append({ text: es ? 'Windows ya se está ejecutando.' : 'Windows is already running.' });
    else if (command === 'chatgpt' || command === 'chatgpt.exe') { setChatMode(true); append({ text: '' }, { text: 'MINI GPT TERMINAL 0.98', tone: 'ai' }, { text: es ? 'Escribe tu mensaje. /clear limpia el chat; exit vuelve a DOS.' : 'Type your message. /clear clears chat; exit returns to DOS.', tone: 'dim' }); }
    else if (command === 'engine') {
      if (!args[0]) append({ text: `ENGINE=${localEngine ? 'LOCAL' : 'LAN'}` });
      else if (args[0].toLowerCase() === 'local' && Platform.OS !== 'web') { setLocalEngine(true); append({ text: 'ENGINE=LOCAL' }); }
      else if (args[0].toLowerCase() === 'lan') { setLocalEngine(false); append({ text: 'ENGINE=LAN' }); }
      else append({ text: Platform.OS === 'web' ? 'LOCAL engine is unavailable in web sessions.' : 'Usage: ENGINE LOCAL|LAN', tone: 'error' });
    } else if (command === 'endpoint') { if (rest) { setEndpoint(rest); append({ text: `ENDPOINT=${rest}` }); } else append({ text: `ENDPOINT=${endpoint}` }); }
    else append({ text: `'${name}' ${es ? 'no se reconoce como un comando interno o externo.' : 'is not recognized as an internal or external command.'}`, tone: 'error' });
  };

  const submit = async (submittedValue?: string) => {
    const value = (submittedValue ?? draft).trim(); if (!value || busy) return;
    setDraft('');
    if (pendingC) {
      append({ text: value });
      const inputs = [...pendingC.inputs, value];
      const result = compileAndRunC(pendingC.source, inputs);
      const delta = result.output.startsWith(pendingC.output) ? result.output.slice(pendingC.output.length) : result.output;
      if (delta) append({ text: delta });
      if (result.inputRequest) setPendingC({ source: pendingC.source, inputs, output: result.output, request: result.inputRequest.variables.join(', ') });
      else {
        setPendingC(null);
        result.diagnostics.forEach((message) => append({ text: `mini-cc: error: ${message}`, tone: 'error' }));
        append({ text: `Program exited with code ${result.exitCode}.`, tone: result.exitCode ? 'error' : 'dim' });
      }
      return;
    }
    if (!chatMode) { append({ text: `${path}>${value}` }); await runDos(value); return; }
    if (['exit', '/exit', 'quit'].includes(value.toLowerCase())) { anomalyExposure.current = 0; append({ text: 'mini-gpt> exit' }, { text: es ? 'Volviendo a MS-DOS…' : 'Returning to MS-DOS…', tone: 'dim' }); setChatMode(false); return; }
    if (value.toLowerCase() === '/clear') { anomalyExposure.current = 0; setChatHistory([]); append({ text: es ? '[contexto de chat borrado]' : '[chat context cleared]', tone: 'dim' }); return; }
    append({ text: `you> ${value}` });
    const next = [...chatHistory, { role: 'user' as const, content: value }]; setChatHistory(next); setBusy(true);
    try {
      const exposure = nextAnomalyExposure(anomalyExposure.current, value);
      anomalyExposure.current = exposure;
      const answer = anomalyPhaseResponse(exposure, language) ?? await runMiniChat({ endpoint: localEngine ? 'local://qwen3-vl-2b' : endpoint, model: 'qwen3-vl:2b', language, messages: next, anomalyExposure: exposure });
      const reply = answer || (es ? 'No pude generar una respuesta.' : 'I could not generate a response.');
      setChatHistory((items) => [...items, { role: 'assistant', content: reply }]); append({ text: `mini-gpt> ${reply}`, tone: 'ai' });
    } catch (error) { append({ text: `ERROR: ${error instanceof Error ? error.message : String(error)}`, tone: 'error' }); }
    finally { setBusy(false); }
  };

  const consoleType = largeFont ? styles.consoleTypeLarge : styles.consoleType;

  useEffect(() => {
    if (!pendingC) return;
    setTimeout(() => { scroll.current?.scrollToEnd({ animated: true }); inputRef.current?.focus(); }, 40);
  }, [pendingC]);

  return <View style={[styles.root, { backgroundColor: theme.colors.surface }]}>
    <View style={[styles.consoleToolbar, { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.highlight, borderBottomColor: theme.colors.shadow }]}>
      <SoundPressable onPress={() => setLargeFont((value) => !value)} style={({ pressed }) => [styles.fontPicker, { backgroundColor: theme.colors.field, borderTopColor: pressed ? theme.colors.darkShadow : theme.colors.highlight, borderLeftColor: pressed ? theme.colors.darkShadow : theme.colors.highlight, borderRightColor: pressed ? theme.colors.highlight : theme.colors.darkShadow, borderBottomColor: pressed ? theme.colors.highlight : theme.colors.darkShadow }]}><Text style={[styles.fontPickerText, { color: theme.colors.text }]}>{largeFont ? '10 x 18' : '8 x 12'}</Text><View style={[styles.pickerArrow, { backgroundColor: theme.colors.surface, borderLeftColor: theme.colors.shadow }]}><View style={[styles.pickerTriangle, { borderTopColor: theme.colors.text }]} /></View></SoundPressable>
      <View style={[styles.toolbarDivider, { borderLeftColor: theme.colors.shadow, borderRightColor: theme.colors.highlight }]} />
      <ConsoleTool label="▦" title={es ? 'Marcar texto' : 'Mark text'} />
      <ConsoleTool label="▧" title={es ? 'Copiar' : 'Copy'} />
      <ConsoleTool label="▣" title={es ? 'Pegar' : 'Paste'} />
      <View style={[styles.toolbarDivider, { borderLeftColor: theme.colors.shadow, borderRightColor: theme.colors.highlight }]} />
      <ConsoleTool label="✥" title={es ? 'Pantalla completa' : 'Full screen'} />
      <ConsoleTool label="▤" title={es ? 'Propiedades' : 'Properties'} />
      <ConsoleTool label="A" title={es ? 'Cambiar fuente' : 'Change font'} onPress={() => setLargeFont((value) => !value)} />
    </View>
    <SoundPressable style={[styles.consoleWell, { backgroundColor: theme.colors.terminalBackground, borderTopColor: theme.colors.darkShadow, borderLeftColor: theme.colors.darkShadow, borderRightColor: theme.colors.highlight, borderBottomColor: theme.colors.highlight }]} onPress={() => inputRef.current?.focus()}>
      <ScrollView ref={scroll} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })} keyboardShouldPersistTaps="handled" style={[styles.output, { backgroundColor: theme.colors.terminalBackground }]} contentContainerStyle={styles.outputContent}>{lines.map((line) => <Text key={line.id} selectable style={[styles.line, consoleType, { color: theme.colors.terminalText }, line.tone === 'dim' && { color: theme.colors.terminalDim }, line.tone === 'ai' && { color: theme.colors.terminalAccent }, line.tone === 'error' && { color: theme.colors.terminalError }]}>{line.text || ' '}</Text>)}{busy && <Text style={[styles.line, consoleType, { color: theme.colors.terminalAccent }]}>mini-gpt&gt; {es ? 'pensando' : 'thinking'}<Text style={[styles.cursor, { color: theme.colors.terminalCursor }]}>_</Text></Text>}</ScrollView>
      {pendingC && <View style={[styles.inputNotice, { backgroundColor: theme.colors.terminalBackground, borderTopColor: theme.colors.terminalAccent }]}><Text style={[styles.inputNoticeText, consoleType, { color: theme.colors.terminalAccent }]}>{es ? `El programa espera: ${pendingC.request}` : `Program input: ${pendingC.request}`}</Text></View>}
      <View style={[styles.commandRow, { backgroundColor: theme.colors.terminalBackground }, pendingC && styles.commandRowWaiting, pendingC && { borderTopColor: theme.colors.terminalAccent }]}><Text style={[styles.prompt, consoleType, { color: theme.colors.terminalText }, (chatMode || pendingC) && { color: theme.colors.terminalAccent }]}>{pendingC ? `scanf(${pendingC.request})> ` : chatMode ? 'mini-gpt> ' : `${path}>`}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} ref={inputRef} value={draft} onChangeText={setDraft} onProxySubmitText={(value) => void submit(value)} onSubmitEditing={() => void submit()} editable={!busy} autoCapitalize="none" autoCorrect={false} returnKeyType="send" blurOnSubmit={false} selectionColor={theme.colors.terminalAccent} style={[styles.input, consoleType, { color: theme.colors.terminalText }]} /></View>
    </SoundPressable>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 2, backgroundColor: '#c0c0c0' },
  consoleToolbar: { height: 35, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#808080', backgroundColor: '#c0c0c0' },
  fontPicker: { width: 91, height: 27, flexDirection: 'row', alignItems: 'center', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040', backgroundColor: '#fff' },
  fontPickerText: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 11, textAlign: 'center' }, pickerArrow: { width: 20, height: '100%', alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: '#808080', backgroundColor: '#c0c0c0' }, pickerTriangle: { width: 0, height: 0, borderLeftWidth: 4, borderRightWidth: 4, borderTopWidth: 7, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#111' },
  toolbarDivider: { width: 2, height: 27, marginHorizontal: 1, borderLeftWidth: 1, borderLeftColor: '#808080', borderRightWidth: 1, borderRightColor: '#fff' },
  consoleTool: { width: 28, height: 27, alignItems: 'center', justifyContent: 'center', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040', backgroundColor: '#c0c0c0' },
  consoleToolPressed: { borderTopColor: '#404040', borderLeftColor: '#404040', borderRightColor: '#fff', borderBottomColor: '#fff' }, consoleToolText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 14 },
  consoleWell: { flex: 1, margin: 3, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#404040', borderLeftColor: '#404040', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#000' },
  output: { flex: 1, backgroundColor: '#000' }, outputContent: { paddingHorizontal: 5, paddingTop: 4 },
  line: { color: '#c0c0c0', fontFamily: 'MSW98UI' }, consoleType: { fontSize: 11, lineHeight: 13 }, consoleTypeLarge: { fontSize: 14, lineHeight: 18 },
  dim: { color: '#808080' }, ai: { color: '#59ff7a' }, error: { color: '#ff6868' }, cursor: { color: '#fff' },
  commandRow: { minHeight: 27, flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 5, backgroundColor: '#000' }, prompt: { color: '#c0c0c0', fontFamily: 'MSW98UI' }, input: { flex: 1, minHeight: 24, padding: 0, color: '#c0c0c0', fontFamily: 'MSW98UI', outlineStyle: 'none' } as never,
  commandRowWaiting: { minHeight: 34, paddingTop: 3, borderTopWidth: 1, borderTopColor: '#008000' }, inputNotice: { minHeight: 23, justifyContent: 'center', paddingHorizontal: 6, backgroundColor: '#002900', borderTopWidth: 1, borderTopColor: '#00a000' }, inputNoticeText: { color: '#59ff7a', fontFamily: 'MSW98UIBold' }, inputPrompt: { color: '#59ff7a' },
});
