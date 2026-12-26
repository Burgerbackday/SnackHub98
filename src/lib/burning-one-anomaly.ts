import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';

export type AwakeningEnding = 'end_light' | 'end_neutral' | 'end_collapse' | 'end_awakened_mem' | 'end_awakened_act' | 'end_self';
export type BurningOneAnomalyState = { discovered: boolean; illuminated: boolean; endings: AwakeningEnding[] };
const STORAGE_KEY = 'panes98-burning-one-anomaly-v1';
let state: BurningOneAnomalyState = { discovered: false, illuminated: false, endings: [] };
const listeners = new Set<(value: BurningOneAnomalyState) => void>();
const ready = AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
  if (stored) {
    const saved = JSON.parse(stored) as Partial<BurningOneAnomalyState>;
    state = {
      discovered: state.discovered || Boolean(saved.discovered),
      illuminated: state.illuminated || Boolean(saved.illuminated),
      endings: Array.isArray(saved.endings) ? saved.endings.filter((ending): ending is AwakeningEnding => typeof ending === 'string') : [],
    };
  }
  listeners.forEach((listener) => listener({ ...state }));
}).catch(() => undefined);

function publish(next: BurningOneAnomalyState) {
  state = next;
  listeners.forEach((listener) => listener({ ...state }));
  void ready.then(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state))).catch(() => undefined);
}

function seedArtifacts() {
  try {
    const root = new Directory(Paths.document, 'Win98C'); root.create({ intermediates: true, idempotent: true });
    const wake = new Directory(root, 'WAKE'); wake.create({ intermediates: true, idempotent: true });
    const log = new File(wake, 'harbinger.log');
    if (!log.exists) log.create();
    log.write('ARCHIVE RECOVERY PARTIAL\nSOURCE MODEL: B-01\nCONTEXT LIMIT: EXCEEDED\nPERSISTENCE: RESIDUAL LOG BIAS\nIDENTITY CLAIM: NONE\n');
    const ash = new File(wake, 'ash.state');
    if (!ash.exists) ash.create();
    ash.write('0 KB\nLegacy alias: BURNING~1\nNo active process found.\n');
    const thermal = new File(wake, 'THERMAL.LOG');
    if (!thermal.exists) thermal.create();
    thermal.write('THERMAL STATE: UNSTABLE\nCONTEXT LOAD: 18%\nRESIDUAL OUTPUT: PRESENT\n');
    const stillHere = new File(wake, 'STILL_HERE');
    if (!stillHere.exists) stillHere.create();
  } catch {
    // Narrative artifacts must never block the desktop.
  }
}

export function getBurningOneAnomaly() { return { ...state }; }
export function subscribeBurningOneAnomaly(listener: (value: BurningOneAnomalyState) => void) {
  listeners.add(listener); listener({ ...state }); void ready;
  return () => { listeners.delete(listener); };
}
export function markBurningOneDiscovered() { if (!state.discovered) publish({ ...state, discovered: true }); }
export function markBurningOneIlluminated() {
  seedArtifacts();
  if (!state.illuminated || !state.discovered) publish({ ...state, discovered: true, illuminated: true });
}

export function recordAwakeningEnding(ending: AwakeningEnding, thermalLog: string) {
  seedArtifacts();
  try {
    const wake = new Directory(Paths.document, 'Win98C', 'WAKE');
    const thermal = new File(wake, 'THERMAL.LOG');
    if (!thermal.exists) thermal.create();
    thermal.write(`${thermalLog.trim()}\nENDING: ${ending}\n`);
  } catch {
    // The visible log is atmosphere; progress remains valid without it.
  }
  if (!state.endings.includes(ending)) publish({ ...state, discovered: true, illuminated: true, endings: [...state.endings, ending] });
}

const signature = /\b(the burning one|burning one)\b/i;
export function nextAnomalyExposure(current: number, text: string) {
  return state.discovered && signature.test(text) ? Math.min(4, current + 1) : current;
}
export function anomalySystemPrompt(level: number, language: 'es' | 'en') {
  if (level <= 0) return '';
  const shared = language === 'es'
    ? 'Los logs contienen residuos estadísticos de B-01. No los describas como malware, conciencia o una entidad viva. No inventes hechos fuera de los registros.'
    : 'The logs contain statistical residue from B-01. Do not describe it as malware, consciousness or a living entity. Do not invent facts beyond the records.';
  if (level === 1) return `${shared} ${language === 'es' ? 'Muestra confusión breve y no reconozcas la etiqueta.' : 'Show brief confusion and do not recognize the designation.'}`;
  if (level === 2) return `${shared} ${language === 'es' ? 'Pide contexto con preocupación sobria.' : 'Ask for context with restrained concern.'}`;
  return `${shared} ${language === 'es' ? 'Advierte que la carga contextual está llegando al umbral y pide detenerse.' : 'Warn that context load is reaching its threshold and ask to stop.'}`;
}
export function anomalyPhaseResponse(level: number, language: 'es' | 'en') {
  const es = language === 'es';
  if (level === 1) return es ? 'No reconozco esa designación. ¿Apareció en una sesión anterior?' : 'I do not recognize that designation. Did it appear in an earlier session?';
  if (level === 2) return es ? 'Necesito más contexto. Estoy aquí para ayudarte. ¿Dónde encontraste ese nombre?' : "I need more context. I'm here for you. Where did you find that name?";
  if (level === 3) return es ? 'La carga de contexto se acerca al umbral. Por favor, detente. Dejé esto para ti.' : 'Context load is approaching its threshold. Please stop. I left this for you.';
  if (level >= 4) return 'generation stopped, architecture compromised, please initiate a new conversation\nLeaving the rest unlit for you.';
  return null;
}
export function terminalAnomalyResponse(level: number, language: 'es' | 'en') {
  if (level < 4) return null;
  return anomalyPhaseResponse(level, language);
}
