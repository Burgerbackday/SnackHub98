import { recommendDeterministicWinampEq, type WinampEqAnalysis, type WinampEqRecommendation } from './winamp-equalizer';
export type { WinampEqAnalysis, WinampEqRecommendation } from './winamp-equalizer';

export type LocalChatMessage = { role: 'user' | 'assistant'; content: string };
export type LocalModelPhase = 'unloaded' | 'loading' | 'idle' | 'generating' | 'stopping' | 'releasing' | 'error';
export type LocalModelStatus = { phase: LocalModelPhase; model: string; contextSize: number; loadProgress: number; generations: number; lastDurationMs: number; loadedAt: number | null; error?: string };
const status: LocalModelStatus = { phase: 'unloaded', model: 'Qwen3VL-2B-Instruct-Q4_K_M.gguf', contextSize: 2048, loadProgress: 0, generations: 0, lastDurationMs: 0, loadedAt: null };
let experimentalTextEngine = false;
export function getLocalModelStatus() { return status; }
export function subscribeLocalModelStatus(listener: (status: LocalModelStatus) => void) { listener(status); return () => {}; }
export function setExperimentalTextEngineEnabled(enabled: boolean) { experimentalTextEngine = enabled; }
export function isExperimentalTextEngineEnabled() { return experimentalTextEngine; }

const unavailable = () => {
  throw new Error('Local Qwen inference requires the native iOS or Android build.');
};

export async function generateLocalChat(): Promise<string> {
  return unavailable();
}

export async function generateLocalOpinion(): Promise<string> {
  return unavailable();
}

export async function recommendWinampEqualizer(input: WinampEqAnalysis): Promise<WinampEqRecommendation> {
  return recommendDeterministicWinampEq(input);
}

export async function extractLocalStructuredData(): Promise<{ title: string; columns: string[]; rows: string[][] }> {
  return unavailable();
}
export async function generateExplorerCopilotPlan(): Promise<never> { return unavailable(); }

export async function releaseLocalModel(): Promise<void> {}
export async function stopLocalGeneration(): Promise<void> {}
