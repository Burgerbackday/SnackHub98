import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { runConference, type ConferenceDecision, type ConferenceOpinion } from '../lib/conference-client';
import type { AppLanguage } from './catalog';
import type { AiEngineMode } from '../lib/network-config';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { nextAnomalyExposure, terminalAnomalyResponse } from '../lib/burning-one-anomaly';

const identities = [
  { id: 'pleroma', name: 'Pleroma', role: 'Defensor de las personas' },
  { id: 'ouroboros', name: 'Ouroboros', role: 'Estratega pragmático' },
  { id: 'samsara', name: 'Samsara', role: 'Crítico de riesgos' },
] as const;
const englishRoles = { pleroma: 'People advocate', ouroboros: 'Pragmatic strategist', samsara: 'Risk critic' } as const;

export function ConferenceApp({ language, experimentalTextEngine, aiEngineMode, lanEndpoint }: { language: AppLanguage; experimentalTextEngine: boolean; aiEngineMode: AiEngineMode; lanEndpoint: string }) {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const pageRef = useRef<ScrollView>(null);
  const anomalyExposure = useRef(0);
  const [scenario, setScenario] = useState(language === 'es' ? 'Sólo podemos implementar una función esta semana.' : 'We can only implement one feature this week.');
  const [choicesText, setChoicesText] = useState(language === 'es' ? 'Modo offline\nRecordatorios\nExportación de datos' : 'Offline mode\nReminders\nData export');
  const [factsText, setFactsText] = useState(language === 'es' ? 'Sólo hay una semana.\nSólo se puede elegir una función.' : 'There is only one week.\nOnly one feature can be chosen.');
  const [thinking, setThinking] = useState<ConferenceOpinion['id'] | null>(null);
  const [result, setResult] = useState<ConferenceDecision | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    pageRef.current?.scrollTo({ y: 0, animated: false });
  }, [isLandscape]);

  const execute = async () => {
    const choices = choicesText.split('\n').map((item) => item.trim()).filter(Boolean);
    const facts = factsText.split('\n').map((item) => item.trim()).filter(Boolean);
    if (!scenario.trim() || choices.length < 2 || facts.length === 0) { setError(language === 'es' ? 'Completa la situación, dos opciones y un hecho.' : 'Complete the situation, two choices and one fact.'); return; }
    setError(''); setResult(null);
    try {
      const exposure = nextAnomalyExposure(anomalyExposure.current, [scenario, ...choices, ...facts].join('\n'));
      anomalyExposure.current = exposure;
      const interruption = terminalAnomalyResponse(exposure, language);
      if (interruption) throw new Error(interruption);
      setResult(await runConference({ endpoint: aiEngineMode === 'lan' ? lanEndpoint : 'local://qwen3-vl-2b', model: 'qwen3-vl:2b', scenario, choices, facts, language, onThinking: setThinking, anomalyExposure: exposure }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally { setThinking(null); }
  };

  return <ScrollView ref={pageRef} keyboardDismissMode="interactive" style={styles.root} contentContainerStyle={[styles.content, isLandscape && styles.contentLandscape]} keyboardShouldPersistTaps="handled">
    <View style={styles.board}>
      <View style={styles.boardHeader}><Text style={styles.boardTitle}>MICROSOFT DECISION COUNCIL 1.0</Text><Text style={styles.state}>{thinking ? (language === 'es' ? 'PROCESANDO' : 'PROCESSING') : result ? (language === 'es' ? 'DECISIÓN' : 'DECISION') : (language === 'es' ? 'EN ESPERA' : 'STANDBY')}</Text></View>
      <View style={[styles.triangle, isLandscape && styles.agentsLandscape]}>
        {identities.map((identity, index) => {
          const opinion = result?.opinions.find((item) => item.id === identity.id);
          return <View key={identity.id} style={[styles.agent, isLandscape ? styles.agentLandscape : index === 0 ? styles.agentTop : index === 1 ? styles.agentLeft : styles.agentRight, thinking === identity.id && styles.agentThinking]}>
            <Text style={styles.agentTitle}>0{index + 1}  {identity.name.toUpperCase()}</Text><Text style={styles.role}>{(language === 'en' ? englishRoles[identity.id] : identity.role).toUpperCase()}</Text>
            <ScrollView style={styles.opinion}><Text style={styles.opinionText}>{thinking === identity.id ? (language === 'es' ? 'Pensando desde mi función…' : 'Thinking from my role…') : opinion ? `“${opinion.reason}”\n\n${language === 'es' ? 'Riesgo' : 'Risk'}: ${opinion.risk}` : (language === 'es' ? 'Sin opinión todavía.' : 'No opinion yet.')}</Text></ScrollView>
            <Text numberOfLines={1} style={styles.vote}>{opinion ? `${opinion.choice} · ${Math.round(opinion.confidence * 100)}%` : (language === 'es' ? 'SIN VOTO' : 'NO VOTE')}</Text>
          </View>;
        })}
      </View>
    </View>

    <View style={[styles.form, isLandscape && styles.formLandscape]}>
      <Text style={styles.localStatus}>{thinking ? `${language === 'es' ? 'Generando opinión de' : 'Generating opinion from'} ${identities.find((item) => item.id === thinking)?.name ?? 'agent'}…` : aiEngineMode === 'lan' ? `LAN AI Wrapper · ${lanEndpoint}` : `${experimentalTextEngine ? 'Qwen2.5 3B Q4 · EXPERIMENTAL' : 'Qwen3-VL 2B Q4'} · ${language === 'es' ? 'configurado en AI Engine Wizard' : 'configured in AI Engine Wizard'}`}</Text>
      <Text style={styles.label}>{language === 'es' ? 'Situación' : 'Situation'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} multiline value={scenario} onChangeText={setScenario} style={[styles.input, styles.multiline]} />
      <View style={styles.formColumns}><View style={styles.column}><Text style={styles.label}>{language === 'es' ? 'Opciones' : 'Choices'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} multiline value={choicesText} onChangeText={setChoicesText} style={[styles.input, styles.multiline]} /></View><View style={styles.column}><Text style={styles.label}>{language === 'es' ? 'Estado obligatorio' : 'Required facts'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} multiline value={factsText} onChangeText={setFactsText} style={[styles.input, styles.multiline]} /></View></View>
      <SoundPressable disabled={!!thinking} onPress={() => void execute()} style={[styles.button, !!thinking && styles.disabled]}><Image source={require('../../assets/icons/win98/conference.png')} style={styles.runIcon} /><Text style={styles.buttonText}>{thinking ? (language === 'es' ? 'Procesando…' : 'Processing…') : (language === 'es' ? 'Ejecutar una ronda' : 'Run one round')}</Text></SoundPressable>
      {!!error && <Text style={styles.error}>{error}</Text>}
      {result && <View style={styles.decision}><Text style={styles.sectionTitle}>{language === 'es' ? 'Decisión' : 'Decision'}: {result.winner}</Text>{Object.entries(result.tally).map(([choice, score]) => <Text key={choice} style={styles.decisionLine}>• {choice}: {score.votes} {language === 'es' ? 'voto(s)' : 'vote(s)'}</Text>)}</View>}
    </View>
  </ScrollView>;
}

const bevel = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#808080', borderLeftColor: '#808080', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#c0c0c0' }, content: { padding: 5, gap: 6 }, board: { ...inset, padding: 5, backgroundColor: '#008080' }, boardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 5, marginBottom: 6 }, boardTitle: { flex: 1, color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 11 }, state: { ...bevel, paddingHorizontal: 6, paddingVertical: 3, color: '#111', backgroundColor: '#c0c0c0', fontFamily: 'MSW98UIBold', fontSize: 10 }, triangle: { minHeight: 438, position: 'relative' }, agent: { ...bevel, position: 'absolute', width: '47%', height: 194, padding: 3, backgroundColor: '#c0c0c0' }, agentTop: { top: 0, left: '26.5%' }, agentLeft: { left: 0, bottom: 0 }, agentRight: { right: 0, bottom: 0 }, agentThinking: { backgroundColor: '#d4d0c8' }, agentTitle: { paddingHorizontal: 4, paddingVertical: 3, color: '#fff', backgroundColor: '#000080', fontFamily: 'MSW98UIBold', fontSize: 11, textAlign: 'center' }, role: { padding: 3, color: '#222', fontFamily: 'MSW98UIBold', fontSize: 9, textAlign: 'center' }, opinion: { ...inset, flex: 1, padding: 4, backgroundColor: '#fff' }, opinionText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 11, lineHeight: 14 }, vote: { ...inset, marginTop: 3, padding: 3, color: '#111', backgroundColor: '#ffffe1', fontFamily: 'MSW98UIBold', fontSize: 10, textAlign: 'center' },
  contentLandscape: { padding: 4, gap: 5 }, agentsLandscape: { minHeight: 174, position: 'relative', flexDirection: 'row', gap: 5 }, agentLandscape: { position: 'relative', top: undefined, bottom: undefined, left: undefined, right: undefined, flex: 1, width: undefined, height: 170 },
  form: { ...bevel, padding: 8, backgroundColor: '#c0c0c0', gap: 4 }, sectionTitle: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 14 }, label: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 11, marginTop: 3 }, input: { ...inset, minHeight: 34, padding: 6, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 12 }, multiline: { minHeight: 67, textAlignVertical: 'top' }, formColumns: { flexDirection: 'row', gap: 6 }, column: { flex: 1, gap: 3 }, button: { ...bevel, alignSelf: 'flex-start', marginTop: 5, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#c0c0c0', flexDirection: 'row', alignItems: 'center', gap: 5 }, runIcon: { width: 18, height: 18, resizeMode: 'contain' }, buttonText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 12 }, disabled: { opacity: 0.6 }, error: { color: '#a00000', fontFamily: 'MSW98UIBold', fontSize: 11 }, decision: { ...inset, marginTop: 4, padding: 7, backgroundColor: '#ffffe1' }, decisionLine: { color: '#222', fontFamily: 'MSW98UI', fontSize: 11 },
  formLandscape: { paddingHorizontal: 12 },
  engineRow: { flexDirection: 'row', gap: 3 }, engineButton: { ...bevel, paddingHorizontal: 9, paddingVertical: 5, backgroundColor: '#c0c0c0' }, engineActive: { ...inset, backgroundColor: '#aaa' }, engineText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 11 }, engineTextActive: { color: '#111', fontFamily: 'MSW98UIBold' }, localStatus: { ...inset, padding: 6, color: '#075c16', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 11 },
});
