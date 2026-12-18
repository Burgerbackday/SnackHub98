import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SoundPressable } from '../components/sound-pressable';
import { getLocalModelStatus, subscribeLocalModelStatus } from '../lib/local-llm';
import { getSnackHubHostState, subscribeSnackHubHostState, type SnackHubHostState } from 'apple-lan-discovery';
import type { AppId, AppLanguage } from './catalog';

export function SystemVersionApp({ language, openApp }: { language: AppLanguage; openApp: (id: AppId) => void }) {
  const es = language === 'es';
  const [host, setHost] = useState<SnackHubHostState>(() => getSnackHubHostState());
  const [model, setModel] = useState(() => getLocalModelStatus());
  useEffect(() => {
    const hostSubscription = subscribeSnackHubHostState(setHost);
    const removeModelListener = subscribeLocalModelStatus(setModel);
    return () => { hostSubscription?.remove(); removeModelListener(); };
  }, []);
  const modelAvailable = model.phase !== 'error';
  return <View style={styles.root}>
    <View style={styles.banner}><View style={styles.mark}><Text style={styles.markText}>98</Text></View><View style={styles.heading}><Text style={styles.product}>Panes98 Plus!</Text><Text style={styles.edition}>{es ? 'Edición Plus! · Estación host' : 'Plus! Edition · Host workstation'}</Text></View></View>
    <View style={styles.rule} />
    <Text style={styles.copy}>{es ? 'Entorno: estación host Expo/React Native con motor de inferencia local.' : 'Environment: Expo/React Native host workstation with a local inference engine.'}</Text>
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{es ? 'Comunicación de red' : 'Network communication'}</Text>
      <View style={styles.statusRow}><View style={[styles.light, host.running ? styles.online : styles.offline]} /><Text style={styles.copy}>{`_snackhub._tcp: ${host.running ? (es ? 'activo' : 'active') : (es ? 'inactivo' : 'inactive')}`}</Text></View>
      <Text style={styles.detail}>{host.running ? `${es ? 'Puerto' : 'Port'} ${host.port ?? '—'} · Bonjour` : (es ? 'El servicio no está publicado.' : 'The service is not being advertised.')}</Text>
      <View style={styles.statusRow}><View style={[styles.light, modelAvailable ? styles.online : styles.offline]} /><Text style={styles.copy}>{es ? `Motor local disponible para prestar inferencia: ${modelAvailable ? 'sí' : 'no'}` : `Local engine available to lend inference: ${modelAvailable ? 'yes' : 'no'}`}</Text></View>
      <Text style={styles.detail}>{model.model} · {model.phase}</Text>
    </View>
    <View style={styles.buttons}><SoundPressable onPress={() => openApp('network')} style={styles.button}><Text style={styles.buttonText}>{es ? 'Ver Red' : 'View Network'}</Text></SoundPressable><SoundPressable onPress={() => openApp('settings')} style={styles.button}><Text style={styles.buttonText}>{es ? 'Panel de control' : 'Control Panel'}</Text></SoundPressable></View>
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, padding: 15, gap: 10, backgroundColor: '#c0c0c0' }, banner: { flexDirection: 'row', alignItems: 'center', gap: 12 }, mark: { width: 55, height: 55, alignItems: 'center', justifyContent: 'center', backgroundColor: '#008080', ...inset }, markText: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 25 }, heading: { flex: 1, gap: 3 }, product: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 23 }, edition: { color: '#222', fontFamily: 'MSW98UI', fontSize: 10 }, rule: { height: 1, backgroundColor: '#808080', borderBottomWidth: 1, borderBottomColor: '#fff' }, copy: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10, lineHeight: 14 }, group: { gap: 7, padding: 10, backgroundColor: '#c0c0c0', ...inset }, groupTitle: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 11 }, statusRow: { flexDirection: 'row', alignItems: 'center', gap: 7 }, light: { width: 10, height: 10, borderWidth: 1, borderColor: '#222' }, online: { backgroundColor: '#00a000' }, offline: { backgroundColor: '#c00000' }, detail: { marginLeft: 17, color: '#444', fontFamily: 'MSW98UI', fontSize: 8 }, buttons: { marginTop: 'auto', flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }, button: { minWidth: 92, minHeight: 29, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9, backgroundColor: '#c0c0c0', ...raised }, buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
});
