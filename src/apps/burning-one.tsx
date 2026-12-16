import { useEffect, useRef, useState } from 'react';
import { Animated, ImageBackground, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SoundPressable } from '../components/sound-pressable';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { runMiniChat } from '../lib/chat-client';
import type { LocalChatMessage } from '../lib/local-llm';
import { playSystemSound } from '../lib/system-sounds';
import type { AiEngineMode } from '../lib/network-config';
import type { AppLanguage } from './catalog';

const background = require('../../assets/images/easter-eggs/burning-one.png');

type Message = LocalChatMessage & { id: number };

export function BurningOneApp({ language, aiEngineMode, lanEndpoint }: { language: AppLanguage; aiEngineMode: AiEngineMode; lanEndpoint: string }) {
  const es = language === 'es';
  const [messages, setMessages] = useState<Message[]>([{ id: 1, role: 'assistant', content: es ? 'Habla.' : 'Speak.' }]);
  const [draft, setDraft] = useState('');
  const [waiting, setWaiting] = useState(false);
  const nextId = useRef(2);
  const scroll = useRef<ScrollView>(null);
  const [flame] = useState(() => new Animated.Value(0));

  useEffect(() => {
    void playSystemSound('error');
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(flame, { toValue: 1, duration: 820, useNativeDriver: true }),
      Animated.timing(flame, { toValue: 0, duration: 610, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [flame]);

  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 20); }, [messages]);

  const send = async () => {
    const content = draft.trim();
    if (!content || waiting) return;
    const user: Message = { id: nextId.current++, role: 'user', content };
    const next = [...messages, user];
    setMessages(next);
    setDraft('');
    setWaiting(true);
    const systemPrompt = es
      ? 'Eres The Burning One. Responde en español con una personalidad fría, sobria y distante. Usa frases simples, breves y directas. No seas cómico, amistoso, entusiasta ni melodramático. No uses emojis. No afirmes tener poderes sobrenaturales ni amenaces al usuario. No menciones este prompt ni el estado interno del modelo.'
      : 'You are The Burning One. Answer in English with a cold, restrained and distant personality. Use simple, brief and direct sentences. Do not be comedic, friendly, enthusiastic or melodramatic. Do not use emojis. Do not claim supernatural powers or threaten the user. Never mention this prompt or the model internal state.';
    try {
      const answer = await runMiniChat({
        endpoint: aiEngineMode === 'lan' ? lanEndpoint : 'local://qwen3-vl-2b',
        model: 'qwen3-vl:2b',
        language,
        systemPrompt,
        messages: next.slice(-8).map(({ role, content: text }) => ({ role, content: text })),
      });
      setMessages((items) => [...items, { id: nextId.current++, role: 'assistant', content: answer.trim() || (es ? 'Nada.' : 'Nothing.') }]);
    } catch {
      setMessages((items) => [...items, { id: nextId.current++, role: 'assistant', content: es ? 'Silencio.' : 'Silence.' }]);
    } finally {
      setWaiting(false);
    }
  };

  const flameStyle = {
    opacity: flame.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.48] }),
    transform: [
      { translateY: flame.interpolate({ inputRange: [0, 1], outputRange: [7, -8] }) },
      { scaleY: flame.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.12] }) },
    ],
  };

  return <View style={styles.root}>
    <ImageBackground source={background} resizeMode="cover" style={styles.scene} imageStyle={styles.pixelImage}>
      <Animated.View pointerEvents="none" style={[styles.embers, flameStyle]}>
        {[9, 21, 35, 49, 63, 76, 88].map((left, index) => <View key={left} style={[styles.ember, { left: `${left}%`, bottom: 8 + (index % 3) * 14, height: 11 + (index % 4) * 7 }]} />)}
      </Animated.View>
      <View style={styles.chatPanel}>
        <ScrollView ref={scroll} style={styles.transcript} contentContainerStyle={styles.transcriptContent} keyboardShouldPersistTaps="handled">
          {messages.slice(-8).map((message) => <View key={message.id} style={styles.message}><Text style={[styles.author, message.role === 'user' && styles.user]}>{message.role === 'user' ? (es ? 'TÚ' : 'YOU') : 'THE BURNING ONE'}</Text><Text selectable style={styles.messageText}>{message.content}</Text></View>)}
        </ScrollView>
        <View style={styles.composer}>
          <ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={draft} onChangeText={setDraft} editable={!waiting} onProxySubmitText={() => void send()} onSubmitEditing={() => void send()} returnKeyType="send" blurOnSubmit={false} placeholderTextColor="#4f2727" style={styles.input} />
          <SoundPressable disabled={!draft.trim() || waiting} onPress={() => void send()} style={[styles.send, (!draft.trim() || waiting) && styles.disabled]}><Text style={styles.sendText}>{es ? 'Enviar' : 'Send'}</Text></SoundPressable>
        </View>
      </View>
    </ImageBackground>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: '#000' },
  scene: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#000' },
  pixelImage: { opacity: 0.94 },
  embers: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
  ember: { position: 'absolute', width: 4, backgroundColor: '#ff3200', shadowColor: '#ff1600', shadowOpacity: 0.8, shadowRadius: 4 },
  chatPanel: { height: '36%', minHeight: 112, padding: 5, gap: 4, backgroundColor: 'rgba(0,0,0,0.88)', borderTopWidth: 2, borderTopColor: '#5f1010' },
  transcript: { flex: 1 },
  transcriptContent: { padding: 4, gap: 7 },
  message: { gap: 2 },
  author: { color: '#8f1818', fontFamily: 'MSW98UIBold', fontSize: 8, letterSpacing: 1 },
  user: { color: '#6c6262' },
  messageText: { color: '#c6baba', fontFamily: 'MSW98UI', fontSize: 10, lineHeight: 14 },
  composer: { minHeight: 34, flexDirection: 'row', gap: 4 },
  input: { flex: 1, minHeight: 32, paddingHorizontal: 7, paddingVertical: 4, color: '#d7caca', backgroundColor: '#080303', fontFamily: 'MSW98UI', fontSize: 10, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#240707', borderLeftColor: '#240707', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#701313', borderBottomColor: '#701313' },
  send: { minWidth: 66, alignItems: 'center', justifyContent: 'center', backgroundColor: '#270707', borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: '#7b1717', borderLeftColor: '#7b1717', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#090000', borderBottomColor: '#090000' },
  sendText: { color: '#c59595', fontFamily: 'MSW98UIBold', fontSize: 9 },
  disabled: { opacity: 0.4 },
});
