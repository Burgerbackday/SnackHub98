import { Image, StyleSheet, Text, View } from 'react-native';
import type { AppLanguage } from './catalog';

export function FileManagerApp({ language }: { language: AppLanguage; openApp?: (id: 'terminal' | 'notes' | 'music' | 'pdf') => void }) {
  const es = language === 'es';
  return <View style={styles.root}>
    <View style={styles.warning}>
      <Image source={require('../../assets/icons/win98/files/warning.png')} resizeMode="contain" style={styles.icon} />
      <View style={styles.copy}>
        <Text style={styles.title}>{es ? 'Unidad C: no disponible en la sesión web' : 'C: drive unavailable in the web session'}</Text>
        <Text style={styles.text}>{es ? 'El administrador de archivos usa el almacenamiento seguro del teléfono. Ábrelo desde la aplicación nativa de iOS o Android.' : 'File Manager uses the phone’s secure storage. Open it from the native iOS or Android application.'}</Text>
        <Text style={styles.text}>{es ? 'La versión web permanece aislada para evitar que Metro intente cargar un módulo de filesystem nativo.' : 'The web version stays isolated so Metro does not attempt to load a native filesystem module.'}</Text>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 18, backgroundColor: '#c0c0c0' },
  warning: { width: 480, maxWidth: '94%', flexDirection: 'row', gap: 14, padding: 16, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020', backgroundColor: '#c0c0c0' },
  icon: { width: 35, height: 35 }, copy: { flex: 1, gap: 8 },
  title: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 13 },
  text: { color: '#111', fontFamily: 'MSW98UI', fontSize: 11, lineHeight: 15 },
});
