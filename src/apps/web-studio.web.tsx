import { StyleSheet, Text, View } from 'react-native';
import type { AppLanguage } from './catalog';

export function WebStudioApp({ language }: { language: AppLanguage; experimentalTextEngine: boolean }) {
  return <View style={styles.root}><Text style={styles.title}>MINI CODEX WEB</Text><Text style={styles.copy}>{language === 'es' ? 'El editor visual y su vista previa aislada están disponibles en la development build nativa.' : 'The visual editor and isolated preview are available in the native development build.'}</Text></View>;
}

const styles = StyleSheet.create({ root: { flex: 1, padding: 20, gap: 12, backgroundColor: '#c0c0c0' }, title: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 18 }, copy: { color: '#111', fontFamily: 'MSW98UI', fontSize: 12 } });
