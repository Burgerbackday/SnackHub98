import AsyncStorage from '@react-native-async-storage/async-storage';

export type WinampAutoEqMode = 'deterministic' | 'llm';
export type WinampEqAnalysis = { trackName: string; format: string; sampleRate: number; channels: number; spectrum: number[]; peak: number };
export type WinampEqRecommendation = { gains: number[]; reason: string; source: 'llm' | 'dsp' };

const STORAGE_KEY = 'snack_hub_winamp_auto_eq_v1';
let mode: WinampAutoEqMode = 'deterministic';
const listeners = new Set<(value: WinampAutoEqMode) => void>();

void AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
  if (stored === 'deterministic' || stored === 'llm') mode = stored;
}).catch(() => undefined).finally(() => listeners.forEach(listener => listener(mode)));

export function getWinampAutoEqMode() { return mode; }
export function setWinampAutoEqMode(value: WinampAutoEqMode) {
  mode = value;
  listeners.forEach(listener => listener(mode));
  void AsyncStorage.setItem(STORAGE_KEY, value);
}
export function subscribeWinampAutoEqMode(listener: (value: WinampAutoEqMode) => void) {
  listeners.add(listener); listener(mode);
  return () => { listeners.delete(listener); };
}

const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));

/** Conservative automatic EQ: spectral correction without a model or network. */
export function recommendDeterministicWinampEq(input: WinampEqAnalysis): WinampEqRecommendation {
  const bins = Array.from({ length: 20 }, (_, index) => clamp(Number.isFinite(input.spectrum[index]) ? input.spectrum[index] : 0, .0001, 1));
  const energy = Array.from({ length: 10 }, (_, band) => Math.sqrt((bins[band * 2] ** 2 + bins[band * 2 + 1] ** 2) / 2));
  const db = energy.map(value => 20 * Math.log10(value));
  const sorted = [...db].sort((a, b) => a - b);
  const median = (sorted[4] + sorted[5]) / 2;
  const target = [1.2, .8, .35, 0, 0, .15, .25, 0, -.35, -.7];
  const raw = db.map((value, index) => clamp((median + target[index] - value) * .38, -4, 4));
  const smooth = raw.map((value, index) => clamp(raw[Math.max(0, index - 1)] * .2 + value * .6 + raw[Math.min(9, index + 1)] * .2, -4, 4));
  const maximumBoost = Math.max(0, ...smooth);
  const peakHeadroom = input.peak > .92 ? (input.peak - .92) * 12 : 0;
  const preamp = clamp(-(maximumBoost + peakHeadroom + .4), -6, 0);
  return {
    gains: [preamp, ...smooth].map(value => Math.round(value * 10) / 10),
    reason: 'Corrección espectral determinística con suavizado y margen contra clipping.',
    source: 'dsp',
  };
}
