import { Image, StyleSheet, Text, View } from 'react-native';
import type { AppLanguage } from './catalog';

export function PdfReaderApp({ language }: { language: AppLanguage }) {
  return <View style={styles.root}><Image source={require('../../assets/icons/win98/pdf-reader.png')} style={styles.icon} /><Text style={styles.title}>{language === 'es' ? 'El lector PDF está disponible en la aplicación nativa.' : 'The PDF reader is available in the native application.'}</Text><Text style={styles.text}>{language === 'es' ? 'La versión para iOS ofrece zoom nítido, pellizco y apertura desde Mi PC.' : 'The iOS version provides sharp zoom, pinch gestures and opening from My Computer.'}</Text></View>;
}

const styles = StyleSheet.create({ root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 9, padding: 18, backgroundColor: '#c0c0c0' }, icon: { width: 48, height: 48 }, title: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 14, textAlign: 'center' }, text: { color: '#222', fontFamily: 'MSW98UI', fontSize: 11, textAlign: 'center' } });
