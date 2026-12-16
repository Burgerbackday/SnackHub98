import { Directory, File, Paths } from 'expo-file-system';

export type VbControlKind = 'label' | 'button' | 'input' | 'checkbox' | 'panel';
export type VbControl = {
  id: number;
  kind: VbControlKind;
  name: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  script?: string;
};
export type VbAppPackage = {
  format: 'snackhub-vbapp';
  version: 1;
  id: string;
  title: string;
  installedAt: number;
  form: { width: number; height: number; controls: VbControl[] };
};

const root = new Directory(Paths.document, 'Win98C');
const programFiles = new Directory(root, 'Program Files');
const appsRoot = new Directory(programFiles, 'VB Apps');
const listeners = new Set<() => void>();
let requestedAppId: string | null = null;

function safeId(value: string) {
  const normalized = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return normalized || `vb-app-${Date.now()}`;
}

function ensureRoot() {
  if (!appsRoot.exists) appsRoot.create({ intermediates: true, idempotent: true });
}

export function installVbApp(input: { title: string; controls: VbControl[]; width: number; height: number }) {
  ensureRoot();
  const id = safeId(input.title);
  const directory = new Directory(appsRoot, id);
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  const manifest: VbAppPackage = {
    format: 'snackhub-vbapp', version: 1, id, title: input.title.trim() || 'Project1', installedAt: Date.now(),
    form: { width: input.width, height: input.height, controls: input.controls.map((control) => ({ ...control })) },
  };
  const file = new File(directory, 'app.vbapp');
  if (!file.exists) file.create();
  file.write(JSON.stringify(manifest, null, 2));
  listeners.forEach((listener) => listener());
  return manifest;
}

export function listInstalledVbApps(): VbAppPackage[] {
  ensureRoot();
  return appsRoot.list().flatMap((item) => {
    if (!(item instanceof Directory)) return [];
    const file = new File(item, 'app.vbapp');
    if (!file.exists) return [];
    try {
      const value = JSON.parse(file.textSync()) as VbAppPackage;
      return value.format === 'snackhub-vbapp' && value.version === 1 ? [value] : [];
    } catch { return []; }
  }).sort((a, b) => a.title.localeCompare(b.title));
}

export function uninstallVbApp(id: string) {
  const directory = new Directory(appsRoot, safeId(id));
  if (directory.exists) directory.delete();
  listeners.forEach((listener) => listener());
}

export function requestVbAppRun(id: string) {
  requestedAppId = id;
  listeners.forEach((listener) => listener());
}

export function consumeRequestedVbApp() {
  const value = requestedAppId;
  requestedAppId = null;
  return value;
}

export function subscribeVbApps(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

type RuntimeControl = VbControl & { value: string | boolean; visible: boolean; enabled: boolean };
export type VbRuntimeState = { controls: RuntimeControl[]; variables: Record<string, string | number | boolean>; message: string | null; error: string | null };

export function createVbRuntimeState(app: VbAppPackage): VbRuntimeState {
  return { controls: app.form.controls.map((control) => ({ ...control, value: control.kind === 'checkbox' ? false : control.text, visible: true, enabled: true })), variables: {}, message: null, error: null };
}

function stripQuotes(value: string) {
  const trimmed = value.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) return trimmed.slice(1, -1);
  return null;
}

function resolveValue(raw: string, state: VbRuntimeState): string | number | boolean {
  const value = raw.trim();
  const quoted = stripQuotes(value);
  if (quoted !== null) return quoted.replace(/\\n/g, '\n');
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (/^(true|false)$/i.test(value)) return value.toLowerCase() === 'true';
  if (value.includes('&')) return value.split('&').map((part) => String(resolveValue(part, state))).join('');
  const arithmetic = value.match(/^(.+?)\s*([+*/-])\s*(.+)$/);
  if (arithmetic) {
    const left = Number(resolveValue(arithmetic[1], state)); const right = Number(resolveValue(arithmetic[3], state));
    if (!Number.isFinite(left) || !Number.isFinite(right)) return 0;
    if (arithmetic[2] === '+') return left + right;
    if (arithmetic[2] === '-') return left - right;
    if (arithmetic[2] === '*') return left * right;
    return right === 0 ? 0 : left / right;
  }
  const property = value.match(/^([A-Za-z_]\w*)\.(Caption|Text|Value|Visible|Enabled)$/i);
  if (property) {
    const control = state.controls.find((item) => item.name.toLowerCase() === property[1].toLowerCase());
    if (!control) return '';
    const key = property[2].toLowerCase();
    if (key === 'caption' || key === 'text') return control.text;
    if (key === 'value') return control.value;
    if (key === 'visible') return control.visible;
    return control.enabled;
  }
  return state.variables[value.toLowerCase()] ?? value;
}

function conditionPasses(raw: string, state: VbRuntimeState) {
  const match = raw.match(/^(.+?)\s*(<>|>=|<=|=|>|<)\s*(.+)$/);
  if (!match) return Boolean(resolveValue(raw, state));
  const left = resolveValue(match[1], state); const right = resolveValue(match[3], state);
  if (match[2] === '=') return String(left) === String(right);
  if (match[2] === '<>') return String(left) !== String(right);
  const a = Number(left); const b = Number(right);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return match[2] === '>' ? a > b : match[2] === '<' ? a < b : match[2] === '>=' ? a >= b : a <= b;
}

export function runVbScript(script: string, current: VbRuntimeState): VbRuntimeState {
  let state: VbRuntimeState = { ...current, controls: current.controls.map((control) => ({ ...control })), variables: { ...current.variables }, message: null, error: null };
  const lines = script.replace(/\r/g, '').split(/\n|:/).map((line) => line.trim()).filter((line) => line && !line.startsWith("'"));
  if (lines.length > 80) return { ...state, error: 'Script stopped: maximum of 80 instructions.' };
  const execute = (line: string) => {
    const ifLine = line.match(/^If\s+(.+?)\s+Then\s+(.+)$/i);
    if (ifLine) { if (conditionPasses(ifLine[1], state)) execute(ifLine[2]); return; }
    const msg = line.match(/^MsgBox\s+(.+)$/i);
    if (msg) { state.message = String(resolveValue(msg[1], state)); return; }
    const assignment = line.match(/^(?:Set\s+)?([A-Za-z_]\w*)\.(Caption|Text|Value|Visible|Enabled)\s*=\s*(.+)$/i);
    if (assignment) {
      const control = state.controls.find((item) => item.name.toLowerCase() === assignment[1].toLowerCase());
      if (!control) throw new Error(`Control not found: ${assignment[1]}`);
      const value = resolveValue(assignment[3], state); const key = assignment[2].toLowerCase();
      if (key === 'caption' || key === 'text') control.text = String(value);
      else if (key === 'value') control.value = value as string | boolean;
      else if (key === 'visible') control.visible = Boolean(value);
      else control.enabled = Boolean(value);
      return;
    }
    const variable = line.match(/^(?:Let\s+)?([A-Za-z_]\w*)\s*=\s*(.+)$/i);
    if (variable) { state.variables[variable[1].toLowerCase()] = resolveValue(variable[2], state); return; }
    const toggle = line.match(/^Toggle\s+([A-Za-z_]\w*)$/i);
    if (toggle) {
      const control = state.controls.find((item) => item.name.toLowerCase() === toggle[1].toLowerCase());
      if (!control) throw new Error(`Control not found: ${toggle[1]}`);
      control.value = !Boolean(control.value); return;
    }
    throw new Error(`Unsupported instruction: ${line}`);
  };
  try { lines.forEach(execute); } catch (error) { state = { ...state, error: error instanceof Error ? error.message : String(error) }; }
  return state;
}
