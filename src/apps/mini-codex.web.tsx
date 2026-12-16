import { Image, StyleSheet, Text, View } from 'react-native';
import type { AppId, AppLanguage } from './catalog';

export function MiniCodexApp({ language }: { language: AppLanguage; openApp: (id: AppId) => void; experimentalTextEngine: boolean }) {
  return <View style={styles.root}><Image source={require('../../assets/icons/win98/mini-codex.png')} style={styles.icon} /><Text style={styles.title}>MINI CODEX</Text><Text style={styles.text}>{language === 'es' ? 'El editor con Qwen y la unidad C: están disponibles en la aplicación nativa.' : 'The Qwen editor and C: drive are available in the native application.'}</Text></View>;
}
const styles = StyleSheet.create({ root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 18, backgroundColor: '#c0c0c0' }, icon: { width: 48, height: 48 }, title: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 16 }, text: { color: '#222', fontFamily: 'MSW98UI', fontSize: 11, textAlign: 'center' } });
