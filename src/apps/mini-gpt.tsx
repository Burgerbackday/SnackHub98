import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useRef, useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { runMiniChat } from '../lib/chat-client';
import type { LocalChatMessage } from '../lib/local-llm';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { publishWebStudioBrief } from '../lib/web-studio-events';
import type { AiEngineMode } from '../lib/network-config';
import { ClassicMenuBar } from '../components/classic-menu-bar';
import { VirtualFilePicker } from '../components/virtual-file-picker';
import type { AppId, AppLanguage } from './catalog';
import { anomalyPhaseResponse, nextAnomalyExposure } from '../lib/burning-one-anomaly';
import { playSystemSound } from '../lib/system-sounds';

type DisplayMessage = LocalChatMessage & { id: number; imageUri?: string; imageName?: string };

export function MiniGptApp({ language, openApp, endTask, experimentalTextEngine, aiEngineMode, lanEndpoint }: { language: AppLanguage; openApp: (id: AppId) => void; endTask: (id: AppId) => void; experimentalTextEngine: boolean; aiEngineMode: AiEngineMode; lanEndpoint: string }) {
  const es = language === 'es';
  const scroll = useRef<ScrollView>(null);
  const nextId = useRef(2);
  const anomalyExposure = useRef(0);
  const [messages, setMessages] = useState<DisplayMessage[]>([{ id: 1, role: 'assistant', content: es ? 'Hola. Soy Mini GPT con Qwen Vision. Puedes escribirme o adjuntar una imagen.' : 'Hello. I am Mini GPT with Qwen Vision. You can write to me or attach an image.' }]);
  const [draft, setDraft] = useState('');
  const localEngine = aiEngineMode !== 'lan';
  const endpoint = lanEndpoint;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [error, setError] = useState('');
  const [imageUri, setImageUri] = useState<string>();
  const [imageName, setImageName] = useState<string>();
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [memoryError, setMemoryError] = useState(false);

  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 20); }, [messages, thinking]);

  const send = async () => {
    const content = draft.trim() || (imageUri ? (es ? 'Describe y analiza esta imagen.' : 'Describe and analyze this image.') : '');
    if (!content || thinking) return;
    if (locked) { void playSystemSound('error'); setMemoryError(true); return; }
    const attachedUri = imageUri;
    const userMessage: DisplayMessage = { id: nextId.current++, role: 'user', content, imageUri: attachedUri, imageName };
    const nextMessages = [...messages, userMessage];
    const exposure = nextAnomalyExposure(anomalyExposure.current, content);
    anomalyExposure.current = exposure;
    setMessages(nextMessages); setDraft(''); setImageUri(undefined); setImageName(undefined); setError(''); setLoadProgress(0);
    const anomalyResponse = anomalyPhaseResponse(exposure, language);
    if (anomalyResponse) {
      setMessages([...nextMessages, { id: nextId.current++, role: 'assistant', content: anomalyResponse }]);
      if (exposure >= 4) setLocked(true);
      return;
    }
    setThinking(true);
    try {
      const answer = await runMiniChat({ endpoint: localEngine ? 'local://qwen3-vl-2b' : endpoint, model: 'qwen3-vl:2b', language, messages: nextMessages.map(({ role, content: text }) => ({ role, content: text })), imageUri: attachedUri, onLoadProgress: setLoadProgress, anomalyExposure: exposure });
      setMessages((items) => [...items, { id: nextId.current++, role: 'assistant', content: answer || (es ? 'No pude formular una respuesta.' : 'I could not form a response.') }]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally { setThinking(false); }
  };

  const clear = () => {
    anomalyExposure.current = 0;
    setLocked(false); setMemoryError(false);
    setMessages([{ id: nextId.current++, role: 'assistant', content: es ? 'Conversación nueva. ¿En qué estás pensando?' : 'New conversation. What are you thinking about?' }]);
    setError('');
    setImageUri(undefined); setImageName(undefined);
  };

  const attachImage = () => {
    if (Platform.OS === 'web') return;
    setImagePickerOpen(true);
  };

  const analyzeForWeb = async () => {
    if (!imageUri || thinking) return;
    const request = es
      ? `Analiza esta referencia visual para que otro agente pueda recrear una interfaz web inspirada en ella. ${draft.trim() ? `Petición del usuario: ${draft.trim()}` : ''} Devuelve un brief compacto con: estructura, proporciones, colores, tipografía, componentes, comportamiento y detalles importantes. No escribas código todavía.`
      : `Analyze this visual reference so another agent can recreate a web interface inspired by it. ${draft.trim() ? `User request: ${draft.trim()}` : ''} Return a compact brief covering structure, proportions, colors, typography, components, behavior and important details. Do not write code yet.`;
    setThinking(true); setError(''); setLoadProgress(0);
    try {
      const answer = await runMiniChat({ endpoint: 'local://qwen3-vl-2b', model: 'qwen3-vl:2b', language, messages: [{ role: 'user', content: request }], imageUri, onLoadProgress: setLoadProgress });
      const brief = answer || request;
      setMessages((items) => [...items, { id: nextId.current++, role: 'user', content: request, imageUri, imageName }, { id: nextId.current++, role: 'assistant', content: brief }]);
      publishWebStudioBrief({ brief, imageName });
      setImageUri(undefined); setImageName(undefined); setDraft('');
      openApp('web-studio');
    } catch (caught) { setError(caught instanceof Error ? caught.message : String(caught)); }
    finally { setThinking(false); }
  };

  return <View style={styles.root}>
    <ClassicMenuBar menus={[
      { id: 'file', label: es ? 'Archivo' : 'File', items: [{ label: es ? 'Nuevo chat' : 'New chat', onPress: clear }] },
      { id: 'tools', label: es ? 'Herramientas' : 'Tools', items: [{ label: es ? 'Conexión…' : 'Connection…', onPress: () => setSettingsOpen((open) => !open) }] },
      { id: 'help', label: es ? 'Ayuda' : 'Help', items: [] },
    ]} />
    <View style={styles.header}><View style={styles.robot}><Text style={styles.robotFace}>▪ᴗ▪</Text></View><View style={styles.headerCopy}><Text style={styles.product}>MINI GPT 0.98</Text><Text style={styles.subtitle}>{es ? 'Asistente experimental de bolsillo' : 'Experimental pocket assistant'}</Text></View><View style={[styles.led, thinking && styles.ledBusy]} /></View>
    <View style={styles.toolbar}><Text style={styles.engineLabel}>{es ? 'Motor:' : 'Engine:'}</Text><Text style={styles.engineBadge}>{localEngine ? 'LOCAL' : 'LAN'}</Text></View>
    {settingsOpen && <View style={styles.settings}><Text style={styles.settingsTitle}>{es ? 'Motor administrado por AI Engine Wizard' : 'Engine managed by AI Engine Wizard'}</Text><Text style={styles.choiceText}>{localEngine ? (experimentalTextEngine ? 'Qwen2.5 3B · Local experimental' : 'Qwen3-VL 2B · Local standard') : `LAN Wrapper · ${endpoint}`}</Text></View>}
    <ScrollView ref={scroll} style={styles.transcript} contentContainerStyle={styles.transcriptContent} keyboardShouldPersistTaps="handled">
      {messages.map((message) => <View key={message.id} style={[styles.message, message.role === 'user' ? styles.userMessage : styles.assistantMessage]}><Text style={styles.messageAuthor}>{message.role === 'user' ? (es ? 'TÚ' : 'YOU') : 'MINI GPT'}</Text>{message.imageUri && <Image source={{ uri: message.imageUri }} resizeMode="contain" style={styles.messageImage} />}<Text selectable style={styles.messageText}>{message.content}</Text>{message.imageName && <Text numberOfLines={1} style={styles.imageCaption}>{message.imageName}</Text>}</View>)}
      {thinking && <View style={[styles.message, styles.assistantMessage]}><Text style={styles.messageAuthor}>MINI GPT</Text><Text style={styles.thinkingText}>{localEngine && loadProgress > 0 && loadProgress < 100 ? `${es ? 'Cargando Qwen' : 'Loading Qwen'}… ${Math.round(loadProgress)}%` : (es ? 'Analizando con Qwen…' : 'Analyzing with Qwen…')}</Text></View>}
    </ScrollView>
    {!!error && <View style={styles.errorBox}><Text style={styles.error}>{error}</Text></View>}
    {imageUri && <View style={styles.attachment}><Image source={{ uri: imageUri }} style={styles.attachmentThumb} /><Text numberOfLines={1} style={styles.attachmentName}>{imageName}</Text><SoundPressable disabled={thinking} onPress={() => void analyzeForWeb()} style={styles.webButton}><Text style={styles.webButtonText}>{es ? 'Enviar a Web Studio' : 'Send to Web Studio'}</Text></SoundPressable><SoundPressable accessibilityLabel={es ? 'Quitar imagen' : 'Remove image'} onPress={() => { setImageUri(undefined); setImageName(undefined); }} style={styles.removeAttachment}><View style={styles.closeShape}><View style={[styles.closeStroke, styles.closeA]} /><View style={[styles.closeStroke, styles.closeB]} /></View></SoundPressable></View>}
    <View style={styles.composer}><SoundPressable disabled={thinking || Platform.OS === 'web'} onPress={attachImage} style={[styles.attach, (thinking || Platform.OS === 'web') && styles.disabled]}><Text style={styles.attachText}>IMG</Text></SoundPressable><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} multiline value={draft} onChangeText={setDraft} editable={!thinking} placeholder={es ? 'Escribe o adjunta una imagen…' : 'Type or attach an image…'} placeholderTextColor="#777" style={styles.input} onSubmitEditing={() => void send()} blurOnSubmit /><SoundPressable disabled={(!draft.trim() && !imageUri) || thinking} onPress={() => void send()} style={[styles.send, ((!draft.trim() && !imageUri) || thinking) && styles.disabled]}><Text style={styles.sendText}>{es ? 'Enviar >' : 'Send >'}</Text></SoundPressable></View>
    <View style={styles.status}><Text numberOfLines={1} style={styles.statusText}>{thinking ? (es ? 'Generando respuesta…' : 'Generating response…') : `${messages.length} ${es ? 'mensaje(s) · contexto reciente: 8' : 'message(s) · recent context: 8'}`}</Text><Text style={styles.statusText}>{aiEngineMode === 'lan' ? 'LAN WRAPPER' : experimentalTextEngine ? 'Qwen2.5 3B / VL 2B' : 'Qwen3-VL 2B'}</Text></View>
    <VirtualFilePicker visible={imagePickerOpen} language={language} title={es ? 'Adjuntar imagen desde C:\\' : 'Attach Image from C:\\'} extensions={['.png', '.jpg', '.jpeg', '.webp', '.heic']} onCancel={() => setImagePickerOpen(false)} onPick={(picked) => { setImagePickerOpen(false); setImageUri(picked.uri); setImageName(picked.name); setError(''); }} />
    {memoryError && <View style={styles.memoryShade}><View style={styles.memoryDialog}><View style={styles.memoryTitle}><Text style={styles.memoryTitleText}>{es ? 'Mini GPT — Error de memoria' : 'Mini GPT — Memory Error'}</Text></View><View style={styles.memoryBody}><View style={styles.memoryIcon}><Text style={styles.memoryIconText}>!</Text></View><Text style={styles.memoryCopy}>{es ? 'El programa ha desbordado su memoria disponible y debe cerrarse. Inicie una nueva conversación.' : 'The program exceeded its available memory and must close. Start a new conversation.'}</Text></View><SoundPressable onPress={() => { setMemoryError(false); endTask('mini-gpt'); }} style={styles.memoryOk}><Text style={styles.memoryOkText}>{es ? 'Aceptar' : 'OK'}</Text></SoundPressable></View></View>}
  </View>;
}

const bevel = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#808080', borderLeftColor: '#808080', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#c0c0c0' }, header: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 9, padding: 7, backgroundColor: '#d4d0c8', borderBottomWidth: 1, borderBottomColor: '#808080' }, robot: { ...bevel, width: 43, height: 39, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, robotFace: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 15 }, headerCopy: { flex: 1 }, product: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 16 }, subtitle: { color: '#333', fontFamily: 'MSW98UI', fontSize: 10 }, led: { width: 11, height: 11, borderWidth: 1, borderColor: '#404040', backgroundColor: '#168c36' }, ledBusy: { backgroundColor: '#e3b31a' }, toolbar: { minHeight: 25, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5, borderBottomWidth: 1, borderBottomColor: '#808080' }, toolButton: { ...bevel, paddingHorizontal: 7, paddingVertical: 4 }, toolPressed: { ...inset }, toolText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, engineLabel: { color: '#333', fontFamily: 'MSW98UI', fontSize: 9 }, engineBadge: { marginLeft: 'auto', paddingHorizontal: 5, color: '#075c16', fontFamily: 'MSW98UIBold', fontSize: 9 }, settings: { ...inset, margin: 4, padding: 7, gap: 5, backgroundColor: '#d4d0c8' }, settingsTitle: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 11 }, engineRow: { flexDirection: 'row', gap: 4 }, choice: { ...bevel, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 7, paddingVertical: 5 }, choiceActive: { ...inset, backgroundColor: '#aaa' }, radio: { width: 12, height: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: '#222', backgroundColor: '#fff' }, radioDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#111' }, choiceText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, fieldLabel: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, endpoint: { ...inset, minHeight: 27, paddingHorizontal: 5, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 10 }, transcript: { flex: 1, margin: 4, ...inset, backgroundColor: '#fff' }, transcriptContent: { padding: 7, gap: 7 }, message: { maxWidth: '88%', padding: 6 }, assistantMessage: { alignSelf: 'flex-start', backgroundColor: '#ffffe1', borderWidth: 1, borderColor: '#b8b870' }, userMessage: { alignSelf: 'flex-end', backgroundColor: '#dce8ff', borderWidth: 1, borderColor: '#7890b8' }, messageAuthor: { marginBottom: 3, color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 9 }, messageText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 11, lineHeight: 15 }, thinkingText: { color: '#555', fontFamily: 'MSW98UI', fontSize: 11, fontStyle: 'italic' }, errorBox: { marginHorizontal: 4, padding: 5, backgroundColor: '#fff0f0', borderWidth: 1, borderColor: '#a00000' }, error: { color: '#a00000', fontFamily: 'MSW98UI', fontSize: 10 }, composer: { minHeight: 62, flexDirection: 'row', alignItems: 'stretch', gap: 5, padding: 4 }, input: { ...inset, flex: 1, minHeight: 52, maxHeight: 92, padding: 6, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 11, textAlignVertical: 'top' }, send: { ...bevel, minWidth: 67, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: '#c0c0c0' }, sendText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 11 }, status: { height: 22, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 5, ...inset }, statusText: { color: '#333', fontFamily: 'MSW98UI', fontSize: 9 }, disabled: { opacity: 0.45 },
  messageImage: { width: 210, height: 130, marginBottom: 5, backgroundColor: '#000' }, imageCaption: { marginTop: 3, color: '#555', fontFamily: 'MSW98UI', fontSize: 8 }, attachment: { ...inset, minHeight: 39, marginHorizontal: 4, padding: 3, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#d4d0c8' }, attachmentThumb: { width: 34, height: 30, backgroundColor: '#fff' }, attachmentName: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, webButton: { ...bevel, minHeight: 27, justifyContent: 'center', paddingHorizontal: 6, backgroundColor: '#c0c0c0' }, webButtonText: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 8 }, removeAttachment: { ...bevel, width: 25, height: 25, alignItems: 'center', justifyContent: 'center' }, closeShape: { width: 14, height: 14 }, closeStroke: { position: 'absolute', left: 6, top: 0, width: 2, height: 14, backgroundColor: '#111' }, closeA: { transform: [{ rotate: '45deg' }] }, closeB: { transform: [{ rotate: '-45deg' }] }, attach: { ...bevel, width: 43, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, attachText: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 9 },
  memoryShade: { ...StyleSheet.absoluteFill, zIndex: 200, alignItems: 'center', justifyContent: 'center', padding: 12, backgroundColor: 'rgba(0,0,0,.26)' }, memoryDialog: { width: 330, maxWidth: '96%', padding: 3, backgroundColor: '#c0c0c0', ...bevel }, memoryTitle: { minHeight: 24, justifyContent: 'center', paddingHorizontal: 5, backgroundColor: '#000080' }, memoryTitleText: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 10 }, memoryBody: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 }, memoryIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: '#f2d21c', borderWidth: 2, borderColor: '#111' }, memoryIconText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 22 }, memoryCopy: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 10, lineHeight: 14 }, memoryOk: { ...bevel, alignSelf: 'center', minWidth: 82, minHeight: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 8, backgroundColor: '#c0c0c0' }, memoryOkText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 10 },
});
