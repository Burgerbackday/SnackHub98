import { SoundPressable } from '../components/sound-pressable';
import { forwardRef, useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';

type Request = {
  value: string;
  multiline: boolean;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: TextInputProps['keyboardType'];
  onCommit: (value: string) => void;
  onSubmit?: (value: string) => void;
};

let enabled = false;
const listeners = new Set<(request: Request | null) => void>();

export function setKeyboardProxyEnabled(next: boolean) {
  enabled = next;
  if (!next) listeners.forEach((listener) => listener(null));
}

function openProxy(request: Request) { listeners.forEach((listener) => listener(request)); }

type ProxyTextInputProps = TextInputProps & { onProxySubmitText?: (value: string) => void };

export const ProxyTextInput = forwardRef<TextInput, ProxyTextInputProps>(function ProxyTextInput(props, ref) {
  const { onFocus, onChangeText, onSubmitEditing, onProxySubmitText, value, multiline, placeholder, secureTextEntry, keyboardType, ...rest } = props;
  return <TextInput {...rest} ref={ref} value={value} multiline={multiline} placeholder={placeholder} secureTextEntry={secureTextEntry} keyboardType={keyboardType} onChangeText={onChangeText} onSubmitEditing={onSubmitEditing} onFocus={(event) => {
    onFocus?.(event);
    if (!enabled || !onChangeText) return;
    event.currentTarget.blur();
    setTimeout(() => openProxy({ value: String(value ?? ''), multiline: !!multiline, placeholder, secureTextEntry, keyboardType, onCommit: onChangeText, onSubmit: onProxySubmitText }), 30);
  }} />;
});

export function KeyboardProxyWindow({ language }: { language: 'es' | 'en' }) {
  const [request, setRequest] = useState<Request | null>(null);
  const [draft, setDraft] = useState('');
  const input = useRef<TextInput>(null);
  useEffect(() => {
    const listener = (next: Request | null) => { setRequest(next); if (next) setDraft(next.value); };
    listeners.add(listener); return () => { listeners.delete(listener); };
  }, []);
  useEffect(() => { if (request) setTimeout(() => input.current?.focus(), 60); }, [request]);
  if (!request) return null;
  const close = () => { setRequest(null); Keyboard.dismiss(); };
  const commit = () => { request.onCommit(draft); request.onSubmit?.(draft); close(); };
  return <View style={styles.scrim} pointerEvents="box-none"><View style={styles.window}>
    <View style={styles.titleBar}><Text style={styles.title}>{language === 'es' ? 'Entrada asistida' : 'Assisted Input'}</Text><SoundPressable accessibilityLabel={language === 'es' ? 'Cerrar' : 'Close'} onPress={close} style={styles.close}><View style={styles.closeShape}><View style={[styles.closeStroke, styles.closeA]} /><View style={[styles.closeStroke, styles.closeB]} /></View></SoundPressable></View>
    <Text style={styles.hint}>{language === 'es' ? 'Escribe aquí. Enter aplicará el texto en la ventana original.' : 'Type here. Enter applies the text to the original window.'}</Text>
    <TextInput ref={input} value={draft} onChangeText={setDraft} multiline={request.multiline} placeholder={request.placeholder} secureTextEntry={request.secureTextEntry} keyboardType={request.keyboardType} autoCapitalize="none" autoCorrect={false} returnKeyType="done" submitBehavior="blurAndSubmit" onSubmitEditing={commit} style={[styles.input, request.multiline && styles.multiline]} />
    <View style={styles.actions}>{request.multiline && <SoundPressable onPress={() => setDraft((text) => `${text}\n`)} style={styles.button}><Text style={styles.buttonText}>{language === 'es' ? 'Nueva línea' : 'New line'}</Text></SoundPressable>}<SoundPressable onPress={close} style={styles.button}><Text style={styles.buttonText}>{language === 'es' ? 'Cancelar' : 'Cancel'}</Text></SoundPressable><SoundPressable onPress={commit} style={styles.button}><Text style={styles.buttonText}>{language === 'es' ? 'Aplicar' : 'Apply'}</Text></SoundPressable></View>
  </View></View>;
}

const bevel = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({ scrim: { ...StyleSheet.absoluteFill, zIndex: 2200, elevation: 2200, alignItems: 'center', paddingTop: 48 }, window: { ...bevel, width: '76%', maxWidth: 720, maxHeight: 250, padding: 3, backgroundColor: '#c0c0c0', shadowColor: '#000', shadowOpacity: 0.4, shadowOffset: { width: 4, height: 4 }, shadowRadius: 0 }, titleBar: { height: 26, flexDirection: 'row', alignItems: 'center', paddingLeft: 6, backgroundColor: '#000080' }, title: { flex: 1, color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 11 }, close: { ...bevel, width: 21, height: 20, marginRight: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, closeShape: { width: 13, height: 13 }, closeStroke: { position: 'absolute', left: 5, top: 0, width: 3, height: 13, backgroundColor: '#111' }, closeA: { transform: [{ rotate: '45deg' }] }, closeB: { transform: [{ rotate: '-45deg' }] }, hint: { paddingHorizontal: 5, paddingTop: 5, color: '#333', fontFamily: 'MSW98UI', fontSize: 9 }, input: { ...inset, minHeight: 39, maxHeight: 116, margin: 5, padding: 6, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 12 }, multiline: { minHeight: 72, textAlignVertical: 'top' }, actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 5, padding: 5, paddingTop: 0 }, button: { ...bevel, minWidth: 72, minHeight: 27, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7, backgroundColor: '#c0c0c0' }, buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 } });
