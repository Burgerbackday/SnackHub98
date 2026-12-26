import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Battery from 'expo-battery';
import * as Device from 'expo-device';
import { Paths } from 'expo-file-system';
import { getNativeSystemSnapshot, type DeviceSystemSnapshot } from 'device-telemetry';
import { getLocalModelStatus, releaseLocalModel, stopLocalGeneration, subscribeLocalModelStatus, type LocalModelPhase } from '../lib/local-llm';
import type { AppId, AppRenderContext } from './catalog';
import { getBurningOneAnomaly, subscribeBurningOneAnomaly } from '../lib/burning-one-anomaly';

const phaseLabels: Record<LocalModelPhase, { es: string; en: string }> = {
  unloaded: { es: 'No cargado', en: 'Not loaded' }, loading: { es: 'Cargando', en: 'Loading' }, idle: { es: 'En memoria · inactivo', en: 'In memory · idle' }, generating: { es: 'Generando', en: 'Generating' }, stopping: { es: 'Deteniendo', en: 'Stopping' }, releasing: { es: 'Liberando memoria', en: 'Releasing memory' }, error: { es: 'Error', en: 'Error' },
};

function duration(ms: number) {
  if (!ms) return '—';
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function uptime(started: number, current = Date.now()) {
  const total = Math.max(0, Math.floor((current - started) / 1000));
  const hours = Math.floor(total / 3600); const minutes = Math.floor((total % 3600) / 60); const seconds = total % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function systemUptime(seconds: number | null) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const days = Math.floor(seconds / 86400); const hours = Math.floor((seconds % 86400) / 3600); const minutes = Math.floor((seconds % 3600) / 60);
  return `${days ? `${days}d ` : ''}${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function bytes(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value) || value < 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB']; let amount = value; let unit = 0;
  while (amount >= 1024 && unit < units.length - 1) { amount /= 1024; unit += 1; }
  return `${amount.toFixed(unit >= 3 ? 1 : 0)} ${units[unit]}`;
}

function RetroButton({ label, disabled, onPress }: { label: string; disabled?: boolean; onPress: () => void }) {
  return <SoundPressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, pressed && !disabled && styles.buttonPressed, disabled && styles.disabled]}><Text style={styles.buttonText}>{label}</Text></SoundPressable>;
}

export function TaskManagerApp({ language, tasks, activateTask, minimizeTask, endTask, endAllTasks, powerState: power }: AppRenderContext) {
  const es = language === 'es';
  const [tab, setTab] = useState<'applications' | 'performance'>('applications');
  const [selectedId, setSelectedId] = useState<AppId | null>(tasks.find((task) => task.active)?.id ?? tasks[0]?.id ?? null);
  const [model, setModel] = useState(getLocalModelStatus());
  const [now, setNow] = useState(() => Date.now());
  const [started] = useState(() => Date.now());
  const [actionError, setActionError] = useState('');
  const [nativeSystem, setNativeSystem] = useState<DeviceSystemSnapshot | null>(() => getNativeSystemSnapshot());
  const [deviceUptime, setDeviceUptime] = useState<number | null>(null);
  const [disk, setDisk] = useState<{ total: number | null; available: number | null }>({ total: null, available: null });
  const [anomaly, setAnomaly] = useState(getBurningOneAnomaly());
  const selected = tasks.find((task) => task.id === selectedId);
  const visible = tasks.filter((task) => !task.minimized).length;
  const activity = model.phase === 'generating' ? 100 : model.phase === 'loading' ? Math.max(6, Math.min(100, model.loadProgress)) : model.phase === 'stopping' || model.phase === 'releasing' ? 65 : model.phase === 'idle' ? 8 : 0;
  const orderedTasks = useMemo(() => [...tasks].sort((a, b) => b.order - a.order), [tasks]);
  const phantomVisible = anomaly.illuminated && Math.floor(now / 1000) % 17 < 4;

  useEffect(() => subscribeLocalModelStatus(setModel), []);
  useEffect(() => subscribeBurningOneAnomaly(setAnomaly), []);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    if (!selectedId || tasks.some((task) => task.id === selectedId)) return undefined;
    const timer = setTimeout(() => setSelectedId(tasks[0]?.id ?? null), 0);
    return () => clearTimeout(timer);
  }, [selectedId, tasks]);
  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      if (mounted) setNativeSystem(getNativeSystemSnapshot());
      try { const value = await Device.getUptimeAsync(); if (mounted) setDeviceUptime(value / 1000); } catch { if (mounted) setDeviceUptime(null); }
      try { if (mounted) setDisk({ total: Paths.totalDiskSpace, available: Paths.availableDiskSpace }); } catch { if (mounted) setDisk({ total: null, available: null }); }
    };
    void refresh(); const timer = setInterval(() => void refresh(), 5000);
    return () => { mounted = false; clearInterval(timer); };
  }, []);

  const stopModel = async () => { setActionError(''); try { await stopLocalGeneration(); } catch (reason) { setActionError(reason instanceof Error ? reason.message : String(reason)); } };
  const unloadModel = async () => { setActionError(''); try { await releaseLocalModel(); } catch (reason) { setActionError(reason instanceof Error ? reason.message : String(reason)); } };

  return <View style={styles.root}>
    <View style={styles.tabs}><SoundPressable onPress={() => setTab('applications')} style={[styles.tab, tab === 'applications' && styles.activeTab]}><Text style={styles.tabText}>{es ? 'Aplicaciones' : 'Applications'}</Text></SoundPressable><SoundPressable onPress={() => setTab('performance')} style={[styles.tab, tab === 'performance' && styles.activeTab]}><Text style={styles.tabText}>{es ? 'Rendimiento' : 'Performance'}</Text></SoundPressable></View>
    {tab === 'applications' ? <>
      <View style={styles.listHeader}><Text style={[styles.headerText, styles.taskColumn]}>{es ? 'Tarea' : 'Task'}</Text><Text style={[styles.headerText, styles.statusColumn]}>{es ? 'Estado' : 'Status'}</Text></View>
      <ScrollView style={styles.taskList} contentContainerStyle={styles.taskListContent}>
        {orderedTasks.map((task) => <SoundPressable key={task.id} onPress={() => setSelectedId(task.id)} onLongPress={() => activateTask(task.id)} style={[styles.taskRow, task.id === selectedId && styles.selectedRow]}><Text numberOfLines={1} style={[styles.taskText, styles.taskColumn, task.id === selectedId && styles.selectedText]}>{task.title}</Text><Text numberOfLines={1} style={[styles.taskText, styles.statusColumn, task.id === selectedId && styles.selectedText]}>{task.minimized ? (es ? 'Minimizada' : 'Minimized') : task.active ? (es ? 'En ejecución' : 'Running') : task.maximized ? (es ? 'Maximizada' : 'Maximized') : (es ? 'Lista' : 'Ready')}</Text></SoundPressable>)}
        {phantomVisible && <View style={styles.taskRow}><Text numberOfLines={1} style={[styles.taskText, styles.taskColumn]}>BURNING~1</Text><Text numberOfLines={1} style={[styles.taskText, styles.statusColumn]}>{es ? 'Esperando · 0 KB' : 'Waiting · 0 KB'}</Text></View>}
        {!tasks.length && <Text style={styles.empty}>{es ? 'No hay aplicaciones abiertas.' : 'No applications are running.'}</Text>}
      </ScrollView>
      <View style={styles.summary}><Text style={styles.summaryText}>{tasks.length} {es ? 'tarea(s)' : 'task(s)'} · {visible} {es ? 'visible(s)' : 'visible'}</Text><Text style={styles.summaryText}>{es ? 'Sesión' : 'Session'} {uptime(started, now)}</Text></View>
      <View style={styles.actions}><RetroButton disabled={!selected} label={es ? 'Cambiar a' : 'Switch To'} onPress={() => selected && activateTask(selected.id)} /><RetroButton disabled={!selected || selected?.id === 'task-manager'} label={selected?.minimized ? (es ? 'Restaurar' : 'Restore') : (es ? 'Minimizar' : 'Minimize')} onPress={() => selected && (selected.minimized ? activateTask(selected.id) : minimizeTask(selected.id))} /><RetroButton disabled={!selected} label={es ? 'Finalizar tarea' : 'End Task'} onPress={() => selected && endTask(selected.id)} /><RetroButton disabled={tasks.filter((task) => task.id !== 'task-manager').length === 0} label={es ? 'Cerrar las demás' : 'End Others'} onPress={endAllTasks} /></View>
    </> : <ScrollView style={styles.performance} contentContainerStyle={styles.performanceContent} nestedScrollEnabled alwaysBounceVertical showsVerticalScrollIndicator>
      <View style={styles.group}><Text style={styles.legend}>{es ? 'Motor de IA local' : 'Local AI engine'}</Text><View style={styles.metric}><Text style={styles.metricName}>{es ? 'Modelo' : 'Model'}</Text><Text numberOfLines={1} style={styles.metricValue}>{model.model}</Text></View><View style={styles.metric}><Text style={styles.metricName}>{es ? 'Estado' : 'State'}</Text><Text style={styles.metricValue}>{phaseLabels[model.phase][language]}</Text></View><View style={styles.metric}><Text style={styles.metricName}>{es ? 'Contexto' : 'Context'}</Text><Text style={styles.metricValue}>{model.contextSize.toLocaleString()} tokens</Text></View><View style={styles.metric}><Text style={styles.metricName}>{es ? 'Generaciones' : 'Generations'}</Text><Text style={styles.metricValue}>{model.generations}</Text></View><View style={styles.metric}><Text style={styles.metricName}>{es ? 'Última duración' : 'Last duration'}</Text><Text style={styles.metricValue}>{duration(model.lastDurationMs)}</Text></View>
        <Text style={styles.graphLabel}>{es ? 'Actividad del motor' : 'Engine activity'} · {Math.round(activity)}%</Text><View style={styles.graph}><View style={[styles.graphFill, { width: `${activity}%` }]} /></View>{model.phase === 'loading' && <Text style={styles.note}>{es ? `Carga informada por llama.rn: ${Math.round(model.loadProgress)}%` : `Load reported by llama.rn: ${Math.round(model.loadProgress)}%`}</Text>}
        <View style={styles.modelActions}><RetroButton disabled={model.phase !== 'generating'} label={es ? 'Detener generación' : 'Stop Generation'} onPress={() => void stopModel()} /><RetroButton disabled={model.phase === 'unloaded' || model.phase === 'loading' || model.phase === 'generating' || model.phase === 'stopping' || model.phase === 'releasing'} label={es ? 'Liberar modelo' : 'Unload Model'} onPress={() => void unloadModel()} /></View>
      </View>
      <View style={styles.group}><Text style={styles.legend}>{es ? 'Energía y temperatura' : 'Power and temperature'}</Text>
        <View style={styles.metric}><Text style={styles.metricName}>{es ? 'Batería' : 'Battery'}</Text><Text style={styles.metricValue}>{power.batteryLevel >= 0 ? `${Math.round(power.batteryLevel * 100)}%` : (es ? 'No disponible' : 'Unavailable')}</Text></View>
        <View style={styles.metric}><Text style={styles.metricName}>{es ? 'Alimentación' : 'Power source'}</Text><Text style={styles.metricValue}>{power.batteryState === Battery.BatteryState.CHARGING ? (es ? 'Cargando' : 'Charging') : power.batteryState === Battery.BatteryState.FULL ? (es ? 'Carga completa' : 'Full') : power.batteryState === Battery.BatteryState.UNPLUGGED ? (es ? 'Batería' : 'Battery') : (es ? 'Desconocida' : 'Unknown')}</Text></View>
        <View style={styles.metric}><Text style={styles.metricName}>{es ? 'Bajo consumo' : 'Low Power Mode'}</Text><Text style={styles.metricValue}>{power.lowPowerMode ? (es ? 'Activado' : 'On') : (es ? 'Desactivado' : 'Off')}</Text></View>
        <View style={styles.metric}><Text style={styles.metricName}>{es ? 'Estado térmico' : 'Thermal state'}</Text><Text style={[styles.metricValue, (nativeSystem?.thermalState === 'serious' || nativeSystem?.thermalState === 'critical') && styles.warningValue]}>{nativeSystem ? ({ nominal: es ? 'Nominal' : 'Nominal', fair: es ? 'Elevado' : 'Fair', serious: es ? 'Serio' : 'Serious', critical: es ? 'Crítico' : 'Critical', unknown: es ? 'Desconocido' : 'Unknown' }[nativeSystem.thermalState]) : (es ? 'Requiere build nativa' : 'Requires native build')}</Text></View>
        {(nativeSystem?.thermalState === 'serious' || nativeSystem?.thermalState === 'critical') && <Text style={styles.warning}>{es ? 'El dispositivo está limitando rendimiento por temperatura. Detén generaciones largas y permite que se enfríe.' : 'The device is thermally throttling. Stop long generations and allow it to cool down.'}</Text>}
        <Text style={styles.note}>{es ? 'iOS sólo expone categorías térmicas; no muestra una temperatura exacta en grados.' : 'iOS exposes thermal categories only; it does not provide an exact temperature in degrees.'}</Text>
      </View>
      <View style={styles.group}><Text style={styles.legend}>{es ? 'Dispositivo' : 'Device'}</Text>
        <View style={styles.metric}><Text style={styles.metricName}>{es ? 'Modelo' : 'Model'}</Text><Text numberOfLines={2} style={styles.metricValue}>{Device.modelName ?? (Device.isDevice ? (es ? 'Dispositivo Apple' : 'Apple device') : (es ? 'Simulador' : 'Simulator'))}</Text></View>
        <View style={styles.metric}><Text style={styles.metricName}>{es ? 'Sistema' : 'System'}</Text><Text style={styles.metricValue}>{`${Device.osName ?? Platform.OS} ${Device.osVersion ?? ''}`.trim()}</Text></View>
        <View style={styles.metric}><Text style={styles.metricName}>{es ? 'Arquitectura' : 'Architecture'}</Text><Text numberOfLines={2} style={styles.metricValue}>{Device.supportedCpuArchitectures?.join(', ') || '—'}</Text></View>
        <View style={styles.metric}><Text style={styles.metricName}>{es ? 'Procesadores activos' : 'Active processors'}</Text><Text style={styles.metricValue}>{nativeSystem ? `${nativeSystem.activeProcessorCount} / ${nativeSystem.processorCount}` : '—'}</Text></View>
        <View style={styles.metric}><Text style={styles.metricName}>{es ? 'Memoria física' : 'Physical memory'}</Text><Text style={styles.metricValue}>{bytes(nativeSystem?.physicalMemory ?? Device.totalMemory)}</Text></View>
        <View style={styles.metric}><Text style={styles.metricName}>{es ? 'Tiempo encendido' : 'System uptime'}</Text><Text style={styles.metricValue}>{systemUptime(nativeSystem?.systemUptime ?? deviceUptime)}</Text></View>
      </View>
      <View style={styles.group}><Text style={styles.legend}>{es ? 'Almacenamiento' : 'Storage'}</Text>
        <View style={styles.metric}><Text style={styles.metricName}>{es ? 'Capacidad' : 'Capacity'}</Text><Text style={styles.metricValue}>{bytes(disk.total)}</Text></View>
        <View style={styles.metric}><Text style={styles.metricName}>{es ? 'Disponible' : 'Available'}</Text><Text style={styles.metricValue}>{bytes(disk.available)}</Text></View>
        {disk.total != null && disk.available != null && disk.total > 0 && <><Text style={styles.graphLabel}>{es ? 'Espacio utilizado' : 'Used space'} · {Math.round((1 - disk.available / disk.total) * 100)}%</Text><View style={styles.graph}><View style={[styles.diskFill, { width: `${Math.max(0, Math.min(100, (1 - disk.available / disk.total) * 100))}%` }]} /></View></>}
      </View>
      <View style={styles.group}><Text style={styles.legend}>Panes98 Plus!</Text><View style={styles.metric}><Text style={styles.metricName}>{es ? 'Ventanas abiertas' : 'Open windows'}</Text><Text style={styles.metricValue}>{tasks.length}</Text></View><View style={styles.metric}><Text style={styles.metricName}>{es ? 'Tiempo de sesión' : 'Session time'}</Text><Text style={styles.metricValue}>{uptime(started, now)}</Text></View><Text style={styles.note}>{es ? 'La RAM física es la memoria total del dispositivo, no el consumo actual de Panes98 Plus!. iOS no ofrece una cifra pública equivalente al Administrador de tareas para toda la memoria del sistema.' : 'Physical memory is the device total, not Panes98 Plus! current usage. iOS does not expose a public Task Manager equivalent for all system memory.'}</Text></View>
      {!!(model.error || actionError) && <Text style={styles.error}>{actionError || model.error}</Text>}
    </ScrollView>}
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, padding: 7, backgroundColor: '#c0c0c0' }, tabs: { height: 29, flexDirection: 'row', alignItems: 'flex-end', paddingLeft: 5 }, tab: { ...raised, height: 24, justifyContent: 'center', paddingHorizontal: 11, backgroundColor: '#a8a8a8' }, activeTab: { height: 27, backgroundColor: '#c0c0c0', borderBottomColor: '#c0c0c0', zIndex: 2 }, tabText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  listHeader: { height: 25, flexDirection: 'row', marginTop: -1, paddingHorizontal: 5, alignItems: 'center', backgroundColor: '#c0c0c0', ...raised }, headerText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 9 }, taskColumn: { flex: 1 }, statusColumn: { width: 105 }, taskList: { flex: 1, backgroundColor: '#fff', ...inset }, taskListContent: { padding: 3 }, taskRow: { minHeight: 26, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5 }, selectedRow: { backgroundColor: '#000080' }, taskText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, selectedText: { color: '#fff' }, empty: { padding: 12, color: '#555', fontFamily: 'MSW98UI', fontSize: 10 }, summary: { minHeight: 24, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 5, alignItems: 'center', ...inset }, summaryText: { color: '#333', fontFamily: 'MSW98UI', fontSize: 9 }, actions: { minHeight: 43, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 5, paddingTop: 7 }, button: { ...raised, minHeight: 29, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#c0c0c0' }, buttonPressed: { ...inset }, buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, disabled: { opacity: 0.45 },
  performance: { flex: 1, minHeight: 0, marginTop: -1, backgroundColor: '#c0c0c0', ...raised }, performanceContent: { flexGrow: 1, padding: 12, gap: 16, paddingBottom: 48 }, group: { minWidth: 0, padding: 9, gap: 7, borderWidth: 1, borderColor: '#808080' }, legend: { alignSelf: 'flex-start', marginTop: -17, paddingHorizontal: 4, color: '#111', backgroundColor: '#c0c0c0', fontFamily: 'MSW98UI', fontSize: 10 }, metric: { minHeight: 25, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#aaa' }, metricName: { width: '43%', maxWidth: 155, paddingRight: 5, color: '#333', fontFamily: 'MSW98UI', fontSize: 9 }, metricValue: { flex: 1, minWidth: 0, color: '#111', fontFamily: 'MSW98UIBold', fontSize: 9 }, warningValue: { color: '#a00000' }, graphLabel: { marginTop: 4, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, graph: { height: 28, padding: 3, backgroundColor: '#000', ...inset }, graphFill: { height: '100%', backgroundColor: '#00c000' }, diskFill: { height: '100%', backgroundColor: '#0000c0' }, note: { color: '#444', fontFamily: 'MSW98UI', fontSize: 8, lineHeight: 12 }, warning: { padding: 5, color: '#a00000', backgroundColor: '#ffffe1', borderWidth: 1, borderColor: '#a00000', fontFamily: 'MSW98UIBold', fontSize: 8, lineHeight: 12 }, modelActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 3 }, error: { padding: 6, color: '#a00000', backgroundColor: '#fff0f0', fontFamily: 'MSW98UI', fontSize: 9, borderWidth: 1, borderColor: '#a00000' },
});
