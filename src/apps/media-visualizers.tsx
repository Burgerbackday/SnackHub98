import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SoundPressable } from '../components/sound-pressable';
import type { AppLanguage } from './catalog';
import { Alchemy2Visualizer, AlchemyVisualizer, FractalVisualizer, WarlockVisualizer, type AudioFeatures } from './windows-media-player';
import { VisionVisualizer } from './vision-visualizer';

type DemoVisualizer = 'alchemy2' | 'vision' | 'warlock' | 'alchemy' | 'fractal';
const choices: { id: DemoVisualizer; label: string }[] = [
  { id: 'alchemy2', label: 'Alchemy 2' }, { id: 'vision', label: 'Vision' }, { id: 'warlock', label: 'Warlock' }, { id: 'alchemy', label: 'Alchemy 1' }, { id: 'fractal', label: 'Fractal' },
];

export function MediaVisualizersApp({ language }: { language: AppLanguage }) {
  const es = language === 'es';
  const [selected, setSelected] = useState<DemoVisualizer>('alchemy2');
  const [running, setRunning] = useState(false);
  const [time, setTime] = useState(0);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTime((value) => value + 0.08), 80);
    return () => clearInterval(timer);
  }, [running]);
  const bands = useMemo(() => Array.from({ length: 28 }, (_, index) => running ? Math.max(0.03, Math.min(1, 0.38 + Math.sin(time * 5.2 + index * 0.71) * 0.22 + Math.sin(time * 2.1 - index * 0.31) * 0.16)) : 0.025), [running, time]);
  const energy = running ? bands.reduce((sum, value) => sum + value, 0) / bands.length : 0;
  const features: AudioFeatures = { left: bands, right: [...bands].reverse(), centroid: 0.35 + Math.sin(time * 0.7) * 0.18, tone: 0.5 + Math.sin(time * 0.4) * 0.3, stereo: 0.3, balance: Math.sin(time) * 0.3, rise: Math.max(0, Math.sin(time * 3)) * 0.25, onset: Math.max(0, Math.sin(time * 2.5)), vocal: energy * 0.8, percussion: energy * 0.65 };
  const props = { bands, energy, active: running, name: 'TECHNICAL DEMO SIGNAL', position: running ? 'LIVE' : 'PAUSED' };
  return <View style={styles.root}>
    <View style={styles.toolbar}>{choices.map((choice) => <SoundPressable key={choice.id} onPress={() => setSelected(choice.id)} style={[styles.tab, selected === choice.id && styles.tabSelected]}><Text style={styles.tabText}>{choice.label}</Text></SoundPressable>)}<View style={styles.spacer} /><SoundPressable onPress={() => setRunning((value) => !value)} style={styles.run}><Text style={styles.runText}>{running ? (es ? 'Pausar' : 'Pause') : (es ? 'Iniciar demo' : 'Start demo')}</Text></SoundPressable></View>
    <View style={styles.viewport}>{selected === 'alchemy2' ? <Alchemy2Visualizer {...props} features={features} /> : selected === 'vision' ? <VisionVisualizer {...props} features={features} /> : selected === 'warlock' ? <WarlockVisualizer {...props} /> : selected === 'alchemy' ? <AlchemyVisualizer {...props} /> : <FractalVisualizer {...props} />}</View>
    <View style={styles.status}><Text style={styles.statusText}>{es ? 'Demo técnica · señal sintética · no reproduce audio' : 'Technical demo · synthetic signal · no audio playback'}</Text><Text style={[styles.statusText, running && styles.warning]}>{running ? (es ? 'Consumo elevado' : 'Higher power use') : (es ? 'Render detenido' : 'Rendering paused')}</Text></View>
  </View>;
}

const raised = { borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const styles = StyleSheet.create({ root: { flex: 1, minHeight: 0, backgroundColor: '#c0c0c0' }, toolbar: { minHeight: 31, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 3, padding: 4 }, tab: { minHeight: 22, justifyContent: 'center', paddingHorizontal: 7, backgroundColor: '#c0c0c0', ...raised }, tabSelected: { borderTopColor: '#404040', borderLeftColor: '#404040', borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#aaa' }, tabText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 8 }, spacer: { flex: 1 }, run: { minHeight: 24, justifyContent: 'center', paddingHorizontal: 9, backgroundColor: '#c0c0c0', ...raised }, runText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 8 }, viewport: { flex: 1, minHeight: 120, marginHorizontal: 4, backgroundColor: '#000', borderWidth: 2, borderTopColor: '#404040', borderLeftColor: '#404040', borderRightColor: '#fff', borderBottomColor: '#fff' }, status: { minHeight: 24, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 7 }, statusText: { color: '#222', fontFamily: 'MSW98UI', fontSize: 8 }, warning: { color: '#800000', fontFamily: 'MSW98UIBold' } });
