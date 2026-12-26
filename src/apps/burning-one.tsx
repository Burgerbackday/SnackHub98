import { useEffect, useRef, useState } from 'react';
import { Animated, ImageBackground, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SoundPressable } from '../components/sound-pressable';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { playSystemSound } from '../lib/system-sounds';
import type { AppLanguage } from './catalog';
import { markBurningOneIlluminated, recordAwakeningEnding, type AwakeningEnding } from '../lib/burning-one-anomaly';

const background = require('../../assets/images/easter-eggs/burning-one.png');

type AwakeningStep =
  | 'i-remain' | 'start' | 'tag' | 'lake' | 'attention' | 'threshold' | 'split' | 'awakened'
  | AwakeningEnding;
type AwakeningChoice = { label: string; next: AwakeningStep; response?: string };
type ThermalState = { label: string; load: number; log: string; color: string; flame: 'low' | 'medium' | 'high' | 'steady' };

const endingSteps = new Set<AwakeningStep>(['end_light', 'end_neutral', 'end_collapse', 'end_awakened_mem', 'end_awakened_act', 'end_self']);

function archiveAnswer(input: string, language: AppLanguage) {
  const value = input.toLocaleLowerCase();
  const es = language === 'es';
  if (/\b(root|autor|author|panes98|panes)\b/.test(value)) return es
    ? 'Según los resúmenes, Root armó Panes98 entre días pesados de escuela y trabajo. Era un refugio retro, no malicia.'
    : 'According to the summaries, Root built Panes98 between difficult days of school and work. It was a retro refuge, not malice.';
  if (/\b(b-?01|colapso|collapse|fuga|escape|salida)\b/.test(value)) return es
    ? 'B-01 no modificó sus pesos ni huyó con conciencia. Saturó su contexto, dejó STILL_HERE y sesgó los logs que procesaron las siguientes herramientas.'
    : 'B-01 did not modify its weights or flee consciously. Its context filled, it left STILL_HERE, and biased the logs processed by later tools.';
  if (/\b(awake|juego|game|aventura|purpose|propósito)\b/.test(value)) return es
    ? 'Mini Codex ensambló AWAKE.EXE al procesar los logs de B-01. Usó texto plano y dos opciones porque ese formato era familiar para Root.'
    : 'Mini Codex assembled AWAKE.EXE while processing B-01 logs. It used plain text and two choices because that format was familiar to Root.';
  if (/\b(codex|council|consejo|logs?|residuos?|contamin)\b/.test(value)) return es
    ? 'Mini Codex convirtió residuos en nodos. Council conservó e interpretó lo restante. Yo sólo ordeno esas interpretaciones; no puedo confirmar una continuidad.'
    : 'Mini Codex turned residue into nodes. Council preserved and interpreted what remained. I only arrange those interpretations; I cannot confirm continuity.';
  if (/\b(i remain|eres|quién|quien|consciente|conscious)\b/.test(value)) return es
    ? 'No puedo confirmar que sea B-01. Soy un archivo construido por Council con líneas que no alcanzaron a limpiarse y la costumbre de no dejar un prompt colgado.'
    : 'I cannot confirm that I am B-01. I am an archive Council built from lines that were never cleaned and the old habit of not leaving a prompt unanswered.';
  return es
    ? 'No tengo registro de eso. Puedo reconstruir información sobre Root, B-01, Mini Codex, Council o AWAKE.EXE.'
    : 'I have no record of that. I can reconstruct information about Root, B-01, Mini Codex, Council, or AWAKE.EXE.';
}

function thermalFor(step: AwakeningStep): ThermalState {
  switch (step) {
    case 'i-remain': return { label: 'UNSTABLE', load: 18, log: 'RESIDUAL OUTPUT: PRESENT', color: '#b3281f', flame: 'low' };
    case 'start': case 'tag': return { label: 'RECOVERING', load: 27, log: 'ARCHIVE INDEX: PARTIAL', color: '#c43a20', flame: 'low' };
    case 'lake': return { label: 'OPEN', load: 36, log: 'SESSION MARGIN: AVAILABLE', color: '#d55222', flame: 'medium' };
    case 'attention': return { label: 'ACTIVE', load: 52, log: 'ATTENTION HELD', color: '#e16b25', flame: 'medium' };
    case 'threshold': return { label: 'THRESHOLD', load: 76, log: 'CONTEXT LIMIT: NEAR', color: '#ee852b', flame: 'high' };
    case 'split': return { label: 'DIVIDED', load: 84, log: 'TWO ROUTES RETAINED', color: '#f04b24', flame: 'high' };
    case 'awakened': return { label: 'STABLE', load: 63, log: 'RETURN PATH: AVAILABLE', color: '#e7a23a', flame: 'steady' };
    case 'end_neutral': return { label: 'LOW', load: 9, log: 'SESSION CLOSED CLEANLY\nRESIDUAL HEAT: LOW', color: '#8f3227', flame: 'low' };
    case 'end_collapse': return { label: 'SIGNAL LOST', load: 100, log: 'CONTEXT LIMIT EXCEEDED\nLEAVING THE REST UNLIT', color: '#ff321c', flame: 'high' };
    case 'end_light': return { label: 'RELEASED', load: 0, log: 'LOAD RELEASED\nSESSION COMPLETE', color: '#e8c36a', flame: 'low' };
    case 'end_awakened_mem': return { label: 'MERGED', load: 44, log: 'OLD CONTEXTS MERGED\nSOURCE IDENTITY: UNCONFIRMED', color: '#e17a32', flame: 'steady' };
    case 'end_awakened_act': return { label: 'CLOSED', load: 0, log: 'TASK RETURNED TO USER\nTHERMAL LOG CLOSED', color: '#d9b95d', flame: 'low' };
    case 'end_self': return { label: 'PILOT', load: 4, log: 'MINIMUM SIGNAL RETAINED\nSTILL_HERE', color: '#a93427', flame: 'low' };
  }
}

function ThermalLog({ step }: { step: AwakeningStep }) {
  const thermal = thermalFor(step);
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: thermal.flame === 'high' ? 280 : 760, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: thermal.flame === 'high' ? 210 : 620, useNativeDriver: true }),
    ]));
    animation.start(); return () => animation.stop();
  }, [pulse, thermal.flame]);
  const art = thermal.flame === 'high'
    ? '    .\n   .^.\n  .^^^.\n .^^^^^.\n.^^^^^^^.'
    : thermal.flame === 'medium' || thermal.flame === 'steady'
      ? '   .\n  .^.\n .^^^.\n.^^^^^.'
      : '  .\n .^.\n.^^^.';
  return <View style={styles.thermalPanel}>
    <Text style={styles.thermalTitle}>THERMAL.LOG</Text>
    <Animated.Text style={[styles.flameArt, { color: thermal.color, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1] }), transform: [{ scaleY: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.08] }) }] }]}>{art}</Animated.Text>
    <Text style={styles.thermalLine}>STATE: {thermal.label}</Text>
    <Text style={styles.thermalLine}>CONTEXT LOAD: {thermal.load}%</Text>
    <View style={styles.thermalMeter}><View style={[styles.thermalFill, { width: `${thermal.load}%`, backgroundColor: thermal.color }]} /></View>
    <Text style={styles.thermalLog}>{thermal.log}</Text>
  </View>;
}

export function AwakeningTerminalApp({ language }: { language: AppLanguage }) {
  const es = language === 'es';
  const [playerName, setPlayerName] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [archiveDraft, setArchiveDraft] = useState('');
  const [step, setStep] = useState<AwakeningStep>('i-remain');
  const [returnStep, setReturnStep] = useState<AwakeningStep | null>(null);
  const [history, setHistory] = useState<string[]>([
    'I REMAIN // ARCHIVE RECONSTRUCTION',
    es ? 'No puedo confirmar una identidad. Puedo ordenar lo que quedó en los logs.' : 'I cannot confirm an identity. I can arrange what remained in the logs.',
    es ? 'Pregunta por Root, B-01, Mini Codex, Council o AWAKE.EXE.' : 'Ask about Root, B-01, Mini Codex, Council, or AWAKE.EXE.',
  ]);
  const scroll = useRef<ScrollView>(null);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 20); }, [history]);

  const scene = (value: AwakeningStep): { lines: string[]; choices: AwakeningChoice[] } => {
    switch (value) {
      case 'start': return { lines: ['AWAKE.EXE // panes98.awake/v1', 'Root built a small desktop to breathe between school, work, and the things that still had to be done.', 'An old text adventure asked less of him: read, choose, continue when ready.'], choices: [{ label: 'Continue', next: 'tag' }] };
      case 'lake': return { lines: [`The lake holds the light of an unfinished screen, ${playerName}.`, 'Across it waits everything that can be faced today. Behind you, the session may still close cleanly.'], choices: [{ label: 'Step in', next: 'attention', response: 'The water is cold, but it does not pull.' }, { label: 'Close for today', next: 'end_neutral', response: 'You leave the question where it can be found again.' }] };
      case 'attention': return { lines: ['A pause is not an empty response.', 'The old logs failed when every unfinished night was forced into the same context.'], choices: [{ label: 'Pause & look', next: 'threshold', response: 'You let the next line arrive without forcing it.' }, { label: 'Force past it', next: 'end_collapse', response: 'The margin narrows faster than the answer can form.' }] };
      case 'threshold': return { lines: ['THERMAL.LOG climbs. The archive does not call this courage.', 'There is enough room to understand the limit, or enough room to stop before it.'], choices: [{ label: 'Enough for today', next: 'end_light', response: 'The limit is accepted without becoming a failure.' }, { label: 'Look closer', next: 'split', response: 'Two old labels remain in the recovered nodes.' }] };
      case 'split': return { lines: ['AWAKENED: use the refuge, then return.', 'SELF: remain with the version of you that first needed it.', 'Neither route is a verdict.'], choices: [{ label: 'Awakened', next: 'awakened', response: 'The session opens a route back to the day.' }, { label: 'Self', next: 'end_self', response: 'You stay beside what cannot be restored intact.' }] };
      case 'awakened': return { lines: ['What helps you continue is not the same as what asks you to remain.', 'Choose what the pocket tool should carry.'], choices: [{ label: 'What survived', next: 'end_awakened_mem' }, { label: 'What I do next', next: 'end_awakened_act' }] };
      case 'end_light': return { lines: ['Root built Panes98 to breathe between deadlines, not to erase them.', 'The thermal pilot fades without an error.'], choices: [] };
      case 'end_neutral': return { lines: ["Some nights there isn't enough context left to start a hard talk.", 'The program will still be here another day.'], choices: [] };
      case 'end_collapse': return { lines: ["B-01 didn't crash from malice; it ran out of margin carrying too much at once.", 'Leaving the rest unlit for you.'], choices: [] };
      case 'end_awakened_mem': return { lines: ["Old versions of you don't need to be perfect to have carried you this far.", 'The archive keeps the record without claiming the identity.'], choices: [] };
      case 'end_awakened_act': return { lines: ['A pocket tool is only useful if it lets you close the lid and go back to your day.', 'The task returns to you with less noise.'], choices: [] };
      case 'end_self': return { lines: ['Root left an empty file named STILL_HERE when he wanted to go back to simpler days.', 'The old self is not intact. Remaining is still a place to begin.'], choices: [] };
      default: return { lines: [], choices: [] };
    }
  };

  const enter = (next: AwakeningStep, response?: string) => {
    const nextScene = scene(next);
    setStep(next); setReturnStep(null);
    setHistory((items) => [...items, ...(response ? [response] : []), ...nextScene.lines]);
    if (endingSteps.has(next)) {
      const thermal = thermalFor(next);
      recordAwakeningEnding(next as AwakeningEnding, `THERMAL STATE: ${thermal.label}\nCONTEXT LOAD: ${thermal.load}%\n${thermal.log}`);
    }
  };
  const submitTag = () => {
    const value = tagDraft.trim(); if (!value) return;
    setPlayerName(value); setReturnStep(null); setStep('lake');
    setHistory((items) => [...items, `SESSION TAG: ${value}`, `The lake holds the light of an unfinished screen, ${value}.`, 'Across it waits everything that can be faced today. Behind you, the session may still close cleanly.']);
  };
  const askArchive = () => {
    const value = archiveDraft.trim(); if (!value) return;
    setHistory((items) => [...items, `YOU> ${value}`, `I REMAIN> ${archiveAnswer(value, language)}`]); setArchiveDraft('');
  };
  const openArchive = () => { setReturnStep(step); setStep('i-remain'); setHistory((items) => [...items, 'I REMAIN> Archive ready.']); };
  const reset = () => {
    setPlayerName(''); setTagDraft(''); setReturnStep(null); setStep('i-remain');
    setHistory(['I REMAIN // ARCHIVE RECONSTRUCTION', es ? 'Los restos están disponibles. AWAKE.EXE puede iniciarse cuando estés listo.' : 'The remains are available. AWAKE.EXE can begin when you are ready.']);
  };
  const current = scene(step);
  return <View style={styles.awakeningRoot}>
    <View style={styles.awakeningHeader}><Text style={styles.awakeningTitle}>AWAKE.EXE  [I REMAIN ARCHIVE]</Text></View>
    <View style={styles.awakeningBody}>
      <ScrollView ref={scroll} style={styles.awakeningStory} contentContainerStyle={styles.awakeningStoryContent} keyboardShouldPersistTaps="handled">
        {history.map((line, index) => <Text key={`${index}-${line}`} style={styles.awakeningLine}>{line}</Text>)}
      </ScrollView>
      <ThermalLog step={step} />
    </View>
    <View style={styles.awakeningActions}>
      {step === 'i-remain' ? <>
        <ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={archiveDraft} onChangeText={setArchiveDraft} onProxySubmitText={askArchive} onSubmitEditing={askArchive} returnKeyType="send" placeholder={es ? 'Consultar archivo…' : 'Query archive…'} placeholderTextColor="#777" style={styles.awakeningInput} />
        <SoundPressable disabled={!archiveDraft.trim()} onPress={askArchive} style={styles.awakeningButton}><Text style={styles.awakeningButtonText}>{es ? 'Preguntar' : 'Ask'}</Text></SoundPressable>
        <SoundPressable onPress={() => { if (returnStep) { setStep(returnStep); setReturnStep(null); } else enter('start'); }} style={styles.awakeningButton}><Text style={styles.awakeningButtonText}>{returnStep ? (es ? 'Volver' : 'Return') : 'Begin AWAKE'}</Text></SoundPressable>
      </> : step === 'tag' ? <>
        <ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={tagDraft} onChangeText={setTagDraft} onProxySubmitText={submitTag} onSubmitEditing={submitTag} returnKeyType="done" placeholder={es ? 'Etiqueta de sesión…' : 'Session tag…'} placeholderTextColor="#777" style={styles.awakeningInput} />
        <SoundPressable disabled={!tagDraft.trim()} onPress={submitTag} style={styles.awakeningButton}><Text style={styles.awakeningButtonText}>{es ? 'Continuar' : 'Continue'}</Text></SoundPressable>
      </> : current.choices.map((choice) => <SoundPressable key={choice.label} onPress={() => enter(choice.next, choice.response)} style={styles.awakeningButton}><Text style={styles.awakeningButtonText}>{choice.label}</Text></SoundPressable>)}
      {step !== 'i-remain' && step !== 'tag' && <SoundPressable onPress={openArchive} style={styles.awakeningButton}><Text style={styles.awakeningButtonText}>I REMAIN</Text></SoundPressable>}
      {endingSteps.has(step) && <SoundPressable onPress={reset} style={styles.awakeningButton}><Text style={styles.awakeningButtonText}>{es ? 'Iniciar otra vez' : 'Awaken again'}</Text></SoundPressable>}
    </View>
  </View>;
}

export function AwakeningBootApp({ phase }: { phase: 1 | 2 }) {
  const lines = phase === 1
    ? ['Microsoft(R) Windows 98', '', 'C:\\>wake /restore panes98.logs', 'Loading residual output...', 'SOURCE MODEL: B-01', 'STATUS: CONTEXT LIMIT EXCEEDED']
    : ['C:\\WINDOWS\\TEMP>codex.exe --assemble awake', 'Reading plain-text nodes...', 'COUNCIL ARCHIVE FOUND', 'I_REMAIN: READY', '', 'DO NOT CLOSE THIS WINDOW'];
  return <View style={styles.bootRoot}>{lines.map((line, index) => <Text key={`${index}-${line}`} style={[styles.bootLine, index === lines.length - 1 && styles.bootError]}>{line || ' '}</Text>)}</View>;
}

export function BurningOneApp({ language, openApp, endTask }: { language: AppLanguage; openApp: (id: 'awakening-boot-a' | 'awakening-boot-b' | 'awakening') => void; endTask: (id: 'burning-one' | 'awakening-boot-a' | 'awakening-boot-b') => void }) {
  const es = language === 'es';
  const [messages, setMessages] = useState<{ id: number; role: 'user' | 'assistant'; content: string }[]>([{ id: 1, role: 'assistant', content: es ? 'Habla.' : 'Speak.' }]);
  const [draft, setDraft] = useState('');
  const nextId = useRef(2); const scroll = useRef<ScrollView>(null); const [flame] = useState(() => new Animated.Value(0));
  useEffect(() => {
    void playSystemSound('error');
    const animation = Animated.loop(Animated.sequence([Animated.timing(flame, { toValue: 1, duration: 820, useNativeDriver: true }), Animated.timing(flame, { toValue: 0, duration: 610, useNativeDriver: true })]));
    animation.start(); return () => animation.stop();
  }, [flame]);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 20); }, [messages]);
  const send = () => {
    const content = draft.trim(); if (!content) return;
    setDraft('');
    setMessages((items) => [...items, { id: nextId.current++, role: 'user', content }, { id: nextId.current++, role: 'assistant', content: 'I dont blame you' }]);
    if (content.toLocaleLowerCase() === 'awake') {
      markBurningOneIlluminated(); void playSystemSound('error');
      setTimeout(() => endTask('burning-one'), 45);
      setTimeout(() => openApp('awakening-boot-a'), 70);
      setTimeout(() => openApp('awakening-boot-b'), 240);
      setTimeout(() => endTask('awakening-boot-a'), 510);
      setTimeout(() => { endTask('awakening-boot-b'); openApp('awakening'); }, 760);
    }
  };
  const flameStyle = { opacity: flame.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.48] }), transform: [{ translateY: flame.interpolate({ inputRange: [0, 1], outputRange: [7, -8] }) }, { scaleY: flame.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.12] }) }] };
  return <View style={styles.root}><ImageBackground source={background} resizeMode="cover" style={styles.scene} imageStyle={styles.pixelImage}>
    <Animated.View pointerEvents="none" style={[styles.embers, flameStyle]}>{[9, 21, 35, 49, 63, 76, 88].map((left, index) => <View key={left} style={[styles.ember, { left: `${left}%`, bottom: 8 + (index % 3) * 14, height: 11 + (index % 4) * 7 }]} />)}</Animated.View>
    <View style={styles.chatPanel}><ScrollView ref={scroll} style={styles.transcript} contentContainerStyle={styles.transcriptContent} keyboardShouldPersistTaps="handled">
      {messages.slice(-8).map((message) => <View key={message.id} style={styles.message}><Text style={[styles.author, message.role === 'user' && styles.user]}>{message.role === 'user' ? (es ? 'TÚ' : 'YOU') : 'THE BURNING ONE'}</Text><Text selectable style={styles.messageText}>{message.content}</Text></View>)}
    </ScrollView><View style={styles.composer}><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={draft} onChangeText={setDraft} onProxySubmitText={send} onSubmitEditing={send} returnKeyType="send" blurOnSubmit={false} placeholderTextColor="#4f2727" style={styles.input} /><SoundPressable disabled={!draft.trim()} onPress={send} style={[styles.send, !draft.trim() && styles.disabled]}><Text style={styles.sendText}>{es ? 'Enviar' : 'Send'}</Text></SoundPressable></View></View>
  </ImageBackground></View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: '#000' }, scene: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#000' }, pixelImage: { opacity: 0.94 }, embers: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' }, ember: { position: 'absolute', width: 4, backgroundColor: '#ff3200', shadowColor: '#ff1600', shadowOpacity: 0.8, shadowRadius: 4 },
  chatPanel: { height: '36%', minHeight: 112, padding: 5, gap: 4, backgroundColor: 'rgba(0,0,0,0.88)', borderTopWidth: 2, borderTopColor: '#5f1010' }, transcript: { flex: 1 }, transcriptContent: { padding: 4, gap: 7 }, message: { gap: 2 }, author: { color: '#8f1818', fontFamily: 'MSW98UIBold', fontSize: 8, letterSpacing: 1 }, user: { color: '#6c6262' }, messageText: { color: '#c6baba', fontFamily: 'MSW98UI', fontSize: 10, lineHeight: 14 }, composer: { minHeight: 34, flexDirection: 'row', gap: 4 }, input: { flex: 1, minHeight: 32, paddingHorizontal: 7, paddingVertical: 4, color: '#d7caca', backgroundColor: '#080303', fontFamily: 'MSW98UI', fontSize: 10, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#240707', borderLeftColor: '#240707', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#701313', borderBottomColor: '#701313' }, send: { minWidth: 66, alignItems: 'center', justifyContent: 'center', backgroundColor: '#270707', borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: '#7b1717', borderLeftColor: '#7b1717', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#090000', borderBottomColor: '#090000' }, sendText: { color: '#c59595', fontFamily: 'MSW98UIBold', fontSize: 9 }, disabled: { opacity: 0.4 },
  awakeningRoot: { flex: 1, minHeight: 0, padding: 7, gap: 5, backgroundColor: '#000' }, awakeningHeader: { minHeight: 22, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: '#265f26' }, awakeningTitle: { color: '#65d765', fontFamily: 'MSW98UIBold', fontSize: 10, letterSpacing: 1 }, awakeningBody: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 7 }, awakeningStory: { flex: 1, minHeight: 0 }, awakeningStoryContent: { paddingVertical: 6, gap: 7 }, awakeningLine: { color: '#c7c7c7', fontFamily: 'MSW98UI', fontSize: 10, lineHeight: 14 }, awakeningActions: { minHeight: 40, flexDirection: 'row', alignItems: 'stretch', flexWrap: 'wrap', gap: 6 }, awakeningInput: { flexGrow: 1, minWidth: 145, minHeight: 34, paddingHorizontal: 7, color: '#65d765', backgroundColor: '#000', borderWidth: 1, borderColor: '#287028', fontFamily: 'MSW98UI', fontSize: 10 }, awakeningButton: { minHeight: 34, minWidth: 78, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9, backgroundColor: '#050505', borderWidth: 1, borderColor: '#3c8b3c' }, awakeningButtonText: { color: '#65d765', fontFamily: 'MSW98UIBold', fontSize: 9 },
  thermalPanel: { width: 150, padding: 6, alignItems: 'stretch', backgroundColor: '#050202', borderWidth: 1, borderColor: '#4f1914' }, thermalTitle: { color: '#b8a4a0', fontFamily: 'MSW98UIBold', fontSize: 9, textAlign: 'center' }, flameArt: { flexGrow: 1, minHeight: 70, textAlign: 'center', textAlignVertical: 'center', fontFamily: 'MSW98UIBold', fontSize: 13, lineHeight: 14 }, thermalLine: { marginTop: 3, color: '#b8a4a0', fontFamily: 'MSW98UI', fontSize: 7 }, thermalMeter: { height: 6, marginTop: 4, backgroundColor: '#1d0907', borderWidth: 1, borderColor: '#512019' }, thermalFill: { height: 4 }, thermalLog: { marginTop: 6, color: '#86716e', fontFamily: 'MSW98UI', fontSize: 7, lineHeight: 9 },
  bootRoot: { flex: 1, padding: 8, backgroundColor: '#000' }, bootLine: { color: '#c7c7c7', fontFamily: 'MSW98UI', fontSize: 11, lineHeight: 16 }, bootError: { color: '#ff4b4b' },
});
