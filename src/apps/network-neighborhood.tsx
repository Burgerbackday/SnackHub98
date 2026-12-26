import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useRef, useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { getLanEndpoint, setLanEndpoint } from '../lib/network-config';
import { cancelAppleLanScans, getAppleLanLocalAddresses, getSnackHubHostState, scanAppleLan, subscribeSnackHubHostState, type AppleLanService, type SnackHubHostState } from 'apple-lan-discovery';
import type { AppId, AppLanguage } from './catalog';
import { getBurningOneAnomaly, subscribeBurningOneAnomaly } from '../lib/burning-one-anomaly';

const networkIcon = require('../../assets/icons/win98/network-neighborhood.png');
const computerIcon = require('../../assets/icons/win98/network-computer.png');
const shareIcon = require('../../assets/icons/win98/network-share.png');
const developmentUri = Constants.expoConfig?.hostUri ?? '';
const inferredHost = developmentUri.split(':')[0] || (Platform.OS === 'web' ? '127.0.0.1' : '192.168.1.2');
const inferredMetroPort = developmentUri.split(':')[1] || (Platform.OS === 'web' ? '4173' : '8081');

type ServiceState = 'unchecked' | 'checking' | 'online' | 'offline';
type Service = { id: 'wrapper' | 'ollama' | 'metro'; name: string; address: string; state: ServiceState; detail: string };
type Resource = { id: string; name: string; type: string; state: ServiceState; detail: string; action?: () => void };
const BONJOUR_SERVICE_TYPES = ['_snackhub._tcp.', '_http._tcp.', '_airplay._tcp.', '_raop._tcp.', '_companion-link._tcp.', '_device-info._tcp.', '_apple-mobdev2._tcp.'];

async function fetchWithTimeout(url: string, timeout = 1800) {
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), timeout);
  try { return await fetch(url, { signal: controller.signal }); } finally { clearTimeout(timer); }
}

export function NetworkNeighborhoodApp({ language, openApp }: { language: AppLanguage; openApp: (id: AppId) => void }) {
  const es = language === 'es';
  const configuredHost = (getLanEndpoint() ?? '').replace(/^https?:\/\//i, '').replace(/[:/].*$/, '');
  const startingHost = configuredHost || inferredHost;
  const [host, setHost] = useState(startingHost);
  const [selectedComputer, setSelectedComputer] = useState<'local' | 'remote'>('local');
  const [selectedResource, setSelectedResource] = useState('local-drive');
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState(es ? 'Red local lista.' : 'Local network ready.');
  const [services, setServices] = useState<Service[]>([
    { id: 'wrapper', name: 'Panes98 AI Wrapper', address: `http://${startingHost}:4174`, state: 'unchecked', detail: es ? 'Sin comprobar' : 'Not checked' },
    { id: 'ollama', name: 'Ollama', address: `http://${startingHost}:11434`, state: 'unchecked', detail: es ? 'Sin comprobar' : 'Not checked' },
    { id: 'metro', name: 'Expo Metro', address: `http://${startingHost}:${inferredMetroPort}`, state: 'unchecked', detail: es ? 'Sin comprobar' : 'Not checked' },
  ]);
  const [appleServices, setAppleServices] = useState<AppleLanService[]>([]);
  const [localAddresses] = useState<string[]>(() => Platform.OS === 'ios' ? getAppleLanLocalAddresses() : []);
  const [sharedHost, setSharedHost] = useState<SnackHubHostState>(() => getSnackHubHostState());
  const [anomaly, setAnomaly] = useState(getBurningOneAnomaly());
  const mounted = useRef(true);

  useEffect(() => {
    const hostSubscription = subscribeSnackHubHostState(setSharedHost);
    return () => {
      mounted.current = false;
      cancelAppleLanScans();
      hostSubscription?.remove();
    };
  }, []);
  useEffect(() => subscribeBurningOneAnomaly(setAnomaly), []);

  const scan = async (nextHost = host) => {
    const clean = nextHost.trim().replace(/^https?:\/\//i, '').replace(/[:/].*$/, '');
    if (!clean) return;
    setHost(clean); setScanning(true); setMessage(es ? `Buscando servicios en ${clean}…` : `Looking for services on ${clean}…`);
    const checking: Service[] = [
      { id: 'wrapper', name: 'Panes98 AI Wrapper', address: `http://${clean}:4174`, state: 'checking', detail: es ? 'Comprobando…' : 'Checking…' },
      { id: 'ollama', name: 'Ollama', address: `http://${clean}:11434`, state: 'checking', detail: es ? 'Comprobando…' : 'Checking…' },
      { id: 'metro', name: 'Expo Metro', address: `http://${clean}:${inferredMetroPort}`, state: 'checking', detail: es ? 'Comprobando…' : 'Checking…' },
    ];
    setServices(checking);
    const [results, discovered] = await Promise.all([Promise.all(checking.map(async (service): Promise<Service> => {
      try {
        const url = service.id === 'wrapper' ? `${service.address}/api/health` : service.id === 'ollama' ? `${service.address}/api/tags` : service.address;
        const response = await fetchWithTimeout(url);
        let detail = `HTTP ${response.status}`;
        if (service.id === 'wrapper') { const data = await response.json(); detail = data.ok ? `${data.model ?? 'Ollama'} · ${data.installed ? (es ? 'instalado' : 'installed') : (es ? 'modelo no instalado' : 'model not installed')}` : data.error ?? detail; }
        if (service.id === 'ollama' && response.ok) { const data = await response.json(); detail = `${data.models?.length ?? 0} ${es ? 'modelo(s)' : 'model(s)'}`; }
        if (service.id === 'metro' && response.ok) detail = es ? 'Servidor de desarrollo disponible' : 'Development server available';
        return { ...service, state: response.ok ? 'online' : 'offline', detail };
      } catch (error) { return { ...service, state: 'offline', detail: error instanceof Error && error.name === 'AbortError' ? (es ? 'Tiempo agotado' : 'Timed out') : (es ? 'No disponible' : 'Unavailable') }; }
    })), Platform.OS === 'ios' ? scanAppleLan(BONJOUR_SERVICE_TYPES, 3200).catch(() => [] as AppleLanService[]) : Promise.resolve([] as AppleLanService[])]);
    if (!mounted.current) return;
    setServices(results); setAppleServices(discovered); setScanning(false); setSelectedComputer('remote');
    const found = results.filter((service) => service.state === 'online').length;
    setMessage(es ? `${discovered.length} dispositivo(s) Bonjour y ${found} servicio(s) en ${clean}.` : `${discovered.length} Bonjour device(s) and ${found} service(s) on ${clean}.`);
  };

  const localResources: Resource[] = [
    { id: 'local-llm', name: 'Panes98 Plus! Local LLM', type: es ? 'Motor IA compartido' : 'Shared AI engine', state: sharedHost.running ? 'online' : 'offline', detail: sharedHost.running ? `${sharedHost.model ?? 'Local LLM'} · Bonjour · ${sharedHost.port ?? 0}` : (es ? 'Servicio detenido' : 'Service stopped') },
    { id: 'local-drive', name: 'Panes98 Plus! (C:)', type: es ? 'Unidad compartida local' : 'Local shared drive', state: 'online', detail: 'C:\\', action: () => openApp('files') },
    { id: 'local-projects', name: 'MiniWeb Projects', type: es ? 'Proyectos web' : 'Web projects', state: 'online', detail: 'C:\\MiniWeb', action: () => openApp('web-studio') },
    { id: 'local-terminal', name: 'Remote Command Prompt', type: es ? 'Consola local' : 'Local console', state: 'online', detail: 'MS-DOS', action: () => openApp('terminal') },
  ];
  const remoteResources: Resource[] = [
    ...(anomaly.illuminated ? [{ id: 'harbinger', name: 'HARBINGER', type: es ? 'Equipo desconocido' : 'Unknown computer', state: 'offline' as const, detail: es ? 'Dirección sin resolver · sesión abandonada' : 'Unresolved address · abandoned session' }] : []),
    ...appleServices.map((service): Resource => {
      const endpointHost = service.host || service.addresses.find((address) => !address.includes(':')) || service.addresses[0] || '';
      const endpoint = endpointHost && service.port > 0 ? `http://${endpointHost}:${service.port}` : '';
      const snackHost = service.type === '_snackhub._tcp.';
      return {
        id: `bonjour:${service.id}`,
        name: service.name || endpointHost || (es ? 'Dispositivo Apple' : 'Apple Device'),
        type: snackHost ? 'Panes98 Host' : service.appleDevice ? (es ? 'Dispositivo Apple' : 'Apple device') : (es ? 'Servicio Bonjour' : 'Bonjour service'),
        state: 'online',
        detail: `${service.type.replace(/^_|\._tcp\.$/g, '')}${endpoint ? ` · ${endpoint}` : ''}`,
        action: snackHost && endpoint ? () => { setLanEndpoint(endpoint); setHost(endpointHost); setMessage(es ? `Host Panes98 seleccionado: ${endpoint}` : `Panes98 host selected: ${endpoint}`); } : endpointHost ? () => { setHost(endpointHost); void scan(endpointHost); } : undefined,
      };
    }),
    ...services.map((service) => ({ id: service.id, name: service.name, type: service.id === 'wrapper' ? (es ? 'Servicio de IA' : 'AI service') : service.id === 'ollama' ? (es ? 'Motor de modelos' : 'Model engine') : (es ? 'Servidor de desarrollo' : 'Development server'), state: service.state, detail: `${service.address} · ${service.detail}`, action: service.id === 'wrapper' && service.state === 'online' ? () => { setLanEndpoint(service.address); setMessage(es ? `Wrapper LAN establecido: ${service.address}` : `LAN wrapper selected: ${service.address}`); } : undefined } as Resource)),
  ];
  const resources = selectedComputer === 'local' ? localResources : remoteResources;
  const selected = resources.find((resource) => resource.id === selectedResource) ?? resources[0];
  const chooseComputer = (computer: 'local' | 'remote') => { setSelectedComputer(computer); setSelectedResource(computer === 'local' ? 'local-drive' : 'wrapper'); };
  const targetHost = host.trim().replace(/^https?:\/\//i, '').replace(/[:/].*$/, '') || inferredHost;
  const wrapperAddress = `http://${targetHost}:4174`;

  return <View style={styles.root}>
    <View style={styles.toolbar}><SoundPressable disabled={scanning} onPress={() => void scan()} style={[styles.button, scanning && styles.disabled]}><Text style={styles.buttonText}>{scanning ? (es ? 'Buscando…' : 'Searching…') : (es ? 'Actualizar' : 'Refresh')}</Text></SoundPressable><Text style={styles.addressLabel}>{es ? 'Equipo:' : 'Computer:'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={host} onChangeText={setHost} onSubmitEditing={() => { if (!scanning) void scan(); }} autoCapitalize="none" autoCorrect={false} returnKeyType="go" style={styles.address} /><SoundPressable disabled={scanning} onPress={() => void scan()} style={[styles.button, scanning && styles.disabled]}><Text style={styles.buttonText}>{es ? 'Buscar' : 'Find'}</Text></SoundPressable></View>
    <View style={styles.body}>
      <View style={styles.tree}><View style={styles.treeHeader}><Text style={styles.treeHeaderText}>{es ? 'Toda la red' : 'Entire Network'}</Text></View><ScrollView contentContainerStyle={styles.treeContent}><View style={styles.treeRoot}><Image source={networkIcon} style={styles.smallIcon} /><Text style={styles.treeText}>Apple Bonjour Network</Text></View><SoundPressable onPress={() => chooseComputer('local')} style={[styles.computerRow, selectedComputer === 'local' && styles.selected]}><Image source={computerIcon} style={styles.smallIcon} /><Text style={[styles.treeText, selectedComputer === 'local' && styles.selectedText]}>PANES98-PLUS</Text></SoundPressable><SoundPressable onPress={() => chooseComputer('remote')} style={[styles.computerRow, selectedComputer === 'remote' && styles.selected]}><Image source={computerIcon} style={styles.smallIcon} /><Text style={[styles.treeText, selectedComputer === 'remote' && styles.selectedText]}>LAN-{host.replaceAll('.', '-').toUpperCase()}</Text></SoundPressable>{appleServices.map((service) => <SoundPressable key={`tree:${service.id}`} onPress={() => { chooseComputer('remote'); setSelectedResource(`bonjour:${service.id}`); }} style={styles.computerRow}><Image source={computerIcon} style={styles.smallIcon} /><Text numberOfLines={1} style={styles.treeText}>{service.name}</Text></SoundPressable>)}</ScrollView></View>
      <View style={styles.resources}><View style={styles.connectionPanel}><View style={styles.connectionCopy}><Text style={styles.connectionTitle}>{es ? 'Información de conexión' : 'Connection information'}</Text><Text numberOfLines={1} style={styles.connectionText}>{es ? 'Este dispositivo' : 'This device'}: {localAddresses.length ? localAddresses.join(' · ') : (es ? 'IP no disponible' : 'IP unavailable')}</Text><Text numberOfLines={1} style={styles.connectionText}>{es ? 'Host objetivo' : 'Target host'}: {targetHost}</Text><Text numberOfLines={1} style={styles.connectionText}>AI Wrapper: {wrapperAddress}</Text><Text numberOfLines={1} style={styles.connectionText}>Ollama: http://{targetHost}:11434</Text></View><SoundPressable onPress={() => { setLanEndpoint(wrapperAddress); setMessage(es ? `Dirección guardada para AI Engine Wizard: ${wrapperAddress}` : `Address saved for AI Engine Wizard: ${wrapperAddress}`); }} style={styles.useAiButton}><Text style={styles.buttonText}>{es ? 'Usar para IA' : 'Use for AI'}</Text></SoundPressable></View><View style={styles.resourceHeader}><Text style={[styles.headerText, styles.nameColumn]}>{es ? 'Nombre' : 'Name'}</Text><Text style={[styles.headerText, styles.typeColumn]}>{es ? 'Tipo' : 'Type'}</Text><Text style={[styles.headerText, styles.stateColumn]}>{es ? 'Estado' : 'Status'}</Text></View><ScrollView contentContainerStyle={styles.resourceList}>{resources.map((resource) => <SoundPressable key={resource.id} onPress={() => setSelectedResource(resource.id)} onLongPress={resource.action} style={[styles.resourceRow, selected?.id === resource.id && styles.selected]}><View style={[styles.nameColumn, styles.resourceName]}><Image source={shareIcon} style={[styles.resourceIcon, resource.state === 'offline' && styles.offline]} /><View style={styles.resourceCopy}><Text numberOfLines={1} style={[styles.resourceText, selected?.id === resource.id && styles.selectedText]}>{resource.name}</Text><Text numberOfLines={1} style={[styles.detail, selected?.id === resource.id && styles.selectedText]}>{resource.detail}</Text></View></View><Text numberOfLines={1} style={[styles.resourceText, styles.typeColumn, selected?.id === resource.id && styles.selectedText]}>{resource.type}</Text><Text style={[styles.resourceText, styles.stateColumn, selected?.id === resource.id && styles.selectedText]}>{resource.state === 'online' ? (es ? 'Disponible' : 'Available') : resource.state === 'checking' ? (es ? 'Buscando' : 'Checking') : resource.state === 'unchecked' ? (es ? 'Sin comprobar' : 'Not checked') : (es ? 'Sin conexión' : 'Offline')}</Text></SoundPressable>)}</ScrollView><View style={styles.openRow}><Text numberOfLines={2} style={styles.selectionHelp}>{selected?.action ? (es ? 'Abrir el recurso o mantenerlo pulsado.' : 'Open the resource or press and hold it.') : (es ? 'Este servicio no ofrece una acción directa.' : 'This service has no direct action.')}</Text><SoundPressable disabled={!selected?.action} onPress={selected?.action} style={[styles.openButton, !selected?.action && styles.disabled]}><Text style={styles.buttonText}>{selected?.id === 'wrapper' ? (es ? 'Usar wrapper' : 'Use Wrapper') : (es ? 'Abrir' : 'Open')}</Text></SoundPressable></View></View>
    </View>
    <View style={styles.status}><Text numberOfLines={1} style={styles.statusText}>{message}</Text><Text style={styles.statusText}>WORKGROUP</Text></View>
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#c0c0c0' }, toolbar: { minHeight: 39, flexDirection: 'row', alignItems: 'center', gap: 5, padding: 5, borderBottomWidth: 1, borderBottomColor: '#808080' }, button: { ...raised, minHeight: 28, justifyContent: 'center', paddingHorizontal: 9 }, buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, addressLabel: { marginLeft: 5, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, address: { flex: 1, height: 27, paddingHorizontal: 5, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 10, ...inset }, disabled: { opacity: 0.42 },
  body: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 4, padding: 4 }, tree: { width: '32%', minWidth: 155, backgroundColor: '#fff', ...inset }, treeHeader: { height: 27, justifyContent: 'center', paddingHorizontal: 6, backgroundColor: '#c0c0c0', borderBottomWidth: 1, borderBottomColor: '#808080' }, treeHeaderText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 10 }, treeContent: { padding: 5 }, treeRoot: { minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: 5 }, computerRow: { minHeight: 30, marginLeft: 16, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 3 }, smallIcon: { width: 22, height: 22, resizeMode: 'contain' }, treeText: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, selected: { backgroundColor: '#000080' }, selectedText: { color: '#fff' },
  resources: { flex: 1, minWidth: 0, backgroundColor: '#fff', ...inset }, resourceHeader: { height: 27, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5, backgroundColor: '#c0c0c0', borderBottomWidth: 1, borderBottomColor: '#808080' }, headerText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 9 }, nameColumn: { flex: 1.25 }, typeColumn: { flex: 0.8 }, stateColumn: { width: 72 }, resourceList: { padding: 3 }, resourceRow: { minHeight: 45, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }, resourceName: { flexDirection: 'row', alignItems: 'center', gap: 5 }, resourceIcon: { width: 28, height: 28, resizeMode: 'contain' }, offline: { opacity: 0.35 }, resourceCopy: { flex: 1, minWidth: 0 }, resourceText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, detail: { color: '#555', fontFamily: 'MSW98UI', fontSize: 7 }, openRow: { minHeight: 49, flexDirection: 'row', alignItems: 'center', gap: 5, padding: 5, borderTopWidth: 1, borderTopColor: '#808080', backgroundColor: '#c0c0c0' }, selectionHelp: { flex: 1, color: '#333', fontFamily: 'MSW98UI', fontSize: 8 }, openButton: { ...raised, minHeight: 29, justifyContent: 'center', paddingHorizontal: 12 },
  connectionPanel: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 7, padding: 6, backgroundColor: '#e7e7e7', borderBottomWidth: 1, borderBottomColor: '#808080' }, connectionCopy: { flex: 1, minWidth: 0, gap: 1 }, connectionTitle: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 9 }, connectionText: { color: '#222', fontFamily: 'MSW98UI', fontSize: 7, lineHeight: 10 }, useAiButton: { ...raised, minHeight: 28, justifyContent: 'center', paddingHorizontal: 8, backgroundColor: '#c0c0c0' },
  status: { height: 23, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 6, ...inset }, statusText: { color: '#333', fontFamily: 'MSW98UI', fontSize: 8 },
});
