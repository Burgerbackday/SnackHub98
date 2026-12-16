import { SoundPressable } from '../components/sound-pressable';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { AppLanguage } from './catalog';

export function WordPadApp({ language }: { language: AppLanguage }) {
  const es = language === 'es';
  const [text, setText] = useState('');
  const download = () => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const anchor = document.createElement('a'); anchor.href = URL.createObjectURL(blob); anchor.download = 'Document1.txt'; anchor.click(); URL.revokeObjectURL(anchor.href);
  };
  return <View style={styles.root}><View style={styles.menu}><Text style={styles.menuText}>File</Text><Text style={styles.menuText}>Edit</Text><Text style={styles.menuText}>View</Text><Text style={styles.menuText}>Format</Text><Text style={styles.menuText}>Help</Text></View><View style={styles.notice}><Text style={styles.noticeText}>{es ? 'La sesión web exporta texto. La aplicación nativa guarda DOCX reales en C:\\My Documents.' : 'The web session exports text. The native app saves real DOCX files to C:\\My Documents.'}</Text><SoundPressable onPress={download} style={styles.button}><Text style={styles.buttonText}>{es ? 'Descargar texto' : 'Download text'}</Text></SoundPressable></View><TextInput multiline value={text} onChangeText={setText} style={styles.paper} /></View>;
}
const styles = StyleSheet.create({ root: { flex: 1, padding: 5, backgroundColor: '#c0c0c0' }, menu: { height: 25, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 7 }, menuText: { fontFamily: 'MSW98UI', fontSize: 10, textDecorationLine: 'underline' }, notice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 5 }, noticeText: { flex: 1, fontFamily: 'MSW98UI', fontSize: 9 }, button: { padding: 5, borderWidth: 1, backgroundColor: '#c0c0c0' }, buttonText: { fontFamily: 'MSW98UI', fontSize: 9 }, paper: { flex: 1, padding: 18, backgroundColor: '#fff', color: '#111', fontFamily: 'MSW98UI', fontSize: 12, textAlignVertical: 'top' } });
