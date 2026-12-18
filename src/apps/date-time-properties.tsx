import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SoundPressable } from '../components/sound-pressable';
import { runMiniChat } from '../lib/chat-client';
import {
  createCalendarEvent,
  getCalendarAuthorization,
  getCalendarEvents,
  removeCalendarEvent,
  requestCalendarAccess,
  type CalendarEvent,
} from 'eventkit-calendar';

type Props = { language: 'en' | 'es' };

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_ES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DAYS_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAYS_ES = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

function WinButton({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <SoundPressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, pressed && !disabled && styles.inset, disabled && styles.disabled]}><Text style={styles.buttonText}>{label}</Text></SoundPressable>;
}

function parseTime(value: string, fallbackHour: number) {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return { hour: fallbackHour, minute: 0 };
  return { hour: Math.min(23, Number(match[1])), minute: Math.min(59, Number(match[2])) };
}

export function DateTimeProperties({ language }: Props) {
  const es = language === 'es';
  const [now, setNow] = useState(new Date());
  const [cursor, setCursor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState(new Date().getDate());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [status, setStatus] = useState('notDetermined');
  const [tab, setTab] = useState<'date' | 'zone'>('date');
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [copilotPrompt, setCopilotPrompt] = useState('');
  const [copilotBusy, setCopilotBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [removePending, setRemovePending] = useState<string | null>(null);

  const selectedDate = useMemo(() => new Date(cursor.getFullYear(), cursor.getMonth(), selectedDay), [cursor, selectedDay]);
  const monthStart = useMemo(() => new Date(cursor.getFullYear(), cursor.getMonth(), 1), [cursor]);
  const monthEnd = useMemo(() => new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1), [cursor]);

  const refresh = useCallback(async () => {
    try {
      const nextStatus = await getCalendarAuthorization();
      setStatus(nextStatus);
      if (nextStatus === 'authorized' || nextStatus === 'fullAccess') setEvents(await getCalendarEvents(monthStart, monthEnd));
      else setEvents([]);
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }, [monthEnd, monthStart]);

  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      // Pull changes made in Calendar whenever Panes98 Plus! becomes active again.
      if (nextState === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(monthStart.getDay()).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  while (cells.length % 7) cells.push(null);
  const selectedEvents = events.filter((event) => {
    const dayStart = new Date(selectedDate); dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart); dayEnd.setDate(dayEnd.getDate() + 1);
    const eventStart = new Date(event.start);
    const eventEnd = new Date(event.end);
    // EventKit returns overlapping events. Keep multi-day and overnight events
    // visible on every date they occupy instead of only on their start date.
    return eventStart < dayEnd && eventEnd > dayStart;
  });

  const changeMonth = (delta: number) => {
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1);
    setCursor(next);
    setSelectedDay(1);
    setRemovePending(null);
  };
  const requestAccess = async () => {
    setMessage('');
    const next = await requestCalendarAccess();
    setStatus(next);
    await refresh();
  };
  const addEvent = async () => {
    const startParts = parseTime(startTime, 9);
    const endParts = parseTime(endTime, 10);
    const start = new Date(selectedDate); start.setHours(startParts.hour, startParts.minute, 0, 0);
    const end = new Date(selectedDate); end.setHours(endParts.hour, endParts.minute, 0, 0);
    if (end <= start) end.setTime(start.getTime() + 60 * 60 * 1000);
    try {
      await createCalendarEvent(title || (es ? 'Nuevo evento' : 'New event'), start, end, 'Created by Panes98 Plus!', location);
      setEditing(false); setTitle(''); setLocation(''); setMessage(es ? 'Evento guardado en el calendario.' : 'Event saved to Calendar.');
      await refresh();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : String(reason)); }
  };
  const removeEvent = async (event: CalendarEvent) => {
    if (removePending !== event.id) { setRemovePending(event.id); setMessage(es ? 'Pulsa Quitar otra vez para confirmar.' : 'Press Remove again to confirm.'); return; }
    try { await removeCalendarEvent(event.id); setRemovePending(null); setMessage(es ? 'Evento eliminado.' : 'Event removed.'); await refresh(); }
    catch (reason) { setMessage(reason instanceof Error ? reason.message : String(reason)); }
  };
  const prepareWithCopilot = async () => {
    const request = copilotPrompt.trim();
    if (!request || copilotBusy) return;
    setCopilotBusy(true); setMessage('');
    try {
      const today = new Date();
      const raw = await runMiniChat({
        endpoint: 'local://qwen3-vl-2b', model: 'qwen3-vl:2b', language,
        systemPrompt: `You convert one natural-language calendar request into JSON. Today is ${today.toISOString().slice(0, 10)} and the device time zone is ${Intl.DateTimeFormat().resolvedOptions().timeZone}. Resolve relative dates from today. Return exactly one JSON object and no markdown: {"title":"short title","date":"YYYY-MM-DD","start":"HH:MM","end":"HH:MM","location":"place or empty","summary":"brief interpretation"}. Never invent a place. If duration is missing use one hour.`,
        messages: [{ role: 'user', content: request }],
      });
      const match = raw.match(/\{[\s\S]*\}/);
      if (!match) throw new Error(es ? 'Copilot no devolvió una propuesta válida.' : 'Copilot did not return a valid proposal.');
      const plan = JSON.parse(match[0]) as { title?: string; date?: string; start?: string; end?: string; location?: string; summary?: string };
      const dateMatch = String(plan.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!dateMatch || !/^\d{1,2}:\d{2}$/.test(String(plan.start || '')) || !/^\d{1,2}:\d{2}$/.test(String(plan.end || ''))) throw new Error(es ? 'La fecha u hora propuesta no fue válida.' : 'The proposed date or time was invalid.');
      const proposed = new Date(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3]));
      if (Number.isNaN(proposed.getTime())) throw new Error(es ? 'Copilot no pudo interpretar la fecha.' : 'Copilot could not interpret the date.');
      setCursor(new Date(proposed.getFullYear(), proposed.getMonth(), 1)); setSelectedDay(proposed.getDate());
      setTitle(String(plan.title || (es ? 'Nuevo evento' : 'New event')).slice(0, 120));
      setStartTime(String(plan.start)); setEndTime(String(plan.end)); setLocation(String(plan.location || '').slice(0, 180));
      setEditing(true); setMessage(`${es ? 'Propuesta preparada' : 'Proposal prepared'}${plan.summary ? `: ${String(plan.summary).slice(0, 220)}` : '.'} ${es ? 'Revísala y pulsa Guardar.' : 'Review it and press Save.'}`);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : String(reason)); }
    finally { setCopilotBusy(false); }
  };

  const hour = now.getHours() % 12 + now.getMinutes() / 60;
  const minute = now.getMinutes() + now.getSeconds() / 60;
  const second = now.getSeconds();
  const monthNames = es ? MONTHS_ES : MONTHS_EN;
  const dayNames = es ? DAYS_ES : DAYS_EN;

  return <View style={styles.root}>
    <View style={styles.tabs}>
      <SoundPressable onPress={() => setTab('date')} style={[styles.tab, tab === 'date' && styles.tabActive]}><Text style={styles.tabText}>{es ? 'Fecha y hora' : 'Date & Time'}</Text></SoundPressable>
      <SoundPressable onPress={() => setTab('zone')} style={[styles.tab, tab === 'zone' && styles.tabActive]}><Text style={styles.tabText}>{es ? 'Zona horaria' : 'Time Zone'}</Text></SoundPressable>
    </View>
    {tab === 'zone' ? <View style={styles.group}><Text style={styles.legend}>{es ? 'Zona horaria actual' : 'Current time zone'}</Text><Text style={styles.zone}>{Intl.DateTimeFormat().resolvedOptions().timeZone}</Text><Text style={styles.help}>{es ? 'La zona horaria pertenece a iOS y se muestra aquí en modo de sólo lectura.' : 'The time zone is managed by iOS and shown here read-only.'}</Text></View> : <>
      <View style={styles.topRow}>
        <View style={[styles.group, styles.dateGroup]}><Text style={styles.legend}>{es ? 'Fecha' : 'Date'}</Text>
          <View style={styles.monthRow}><WinButton label={'<'} onPress={() => changeMonth(-1)} /><View style={styles.monthName}><Text style={styles.monthText}>{monthNames[cursor.getMonth()]} {cursor.getFullYear()}</Text></View><WinButton label={'>'} onPress={() => changeMonth(1)} /></View>
          <View style={styles.calendar}><View style={styles.weekRow}>{dayNames.map((day, index) => <Text key={`${day}-${index}`} style={styles.weekDay}>{day}</Text>)}</View><View style={styles.days}>{cells.map((day, index) => <SoundPressable key={index} disabled={!day} onPress={() => day && setSelectedDay(day)} style={[styles.dayCell, day === selectedDay && styles.daySelected]}><Text style={[styles.dayText, day === selectedDay && styles.dayTextSelected]}>{day ?? ''}</Text></SoundPressable>)}</View></View>
        </View>
        <View style={[styles.group, styles.timeGroup]}><Text style={styles.legend}>{es ? 'Hora' : 'Time'}</Text><View style={styles.clock}><View style={styles.clockRimBlack} /><View style={styles.clockRimWhite} /><View style={styles.clockCenterShadow} /><View style={styles.clockCenterHighlight} /><View style={styles.clockCenter} />{Array.from({ length: 12 }, (_, index) => <View key={index} style={[styles.tickPivot, { transform: [{ rotate: `${index * 30}deg` }] }]}><View style={styles.tickBlack} /><View style={styles.tickWhite} /><View style={styles.tick} /></View>)}<View style={[styles.handPivot, { transform: [{ rotate: `${hour * 30}deg` }] }]}><View style={[styles.handBlack, styles.hourHandBlack]} /><View style={[styles.handWhite, styles.hourHandWhite]} /><View style={[styles.hand, styles.hourHand]} /></View><View style={[styles.handPivot, { transform: [{ rotate: `${minute * 6}deg` }] }]}><View style={[styles.handBlack, styles.minuteHandBlack]} /><View style={[styles.handWhite, styles.minuteHandWhite]} /><View style={[styles.hand, styles.minuteHand]} /></View><View style={[styles.handPivot, { transform: [{ rotate: `${second * 6}deg` }] }]}><View style={[styles.handBlack, styles.secondHandBlack]} /><View style={[styles.hand, styles.secondHand]} /></View></View><View style={styles.digital}><Text style={styles.digitalText}>{now.toLocaleTimeString(es ? 'es-MX' : 'en-US')}</Text></View></View>
      </View>
      <View style={styles.zoneLine}><Text style={styles.zoneLineText}>{es ? 'Zona horaria actual:' : 'Current time zone:'} {Intl.DateTimeFormat().resolvedOptions().timeZone}</Text></View>
      <View style={[styles.group, styles.eventsGroup]}><Text style={styles.legend}>{es ? 'Eventos del día' : 'Events for this date'}</Text>
        <View style={styles.copilot}><Text style={styles.copilotTitle}>CALENDAR COPILOT</Text><Text style={styles.copilotHint}>{es ? 'Para mejor rendimiento, conecta el dispositivo a la corriente durante la generación.' : 'For best performance, connect the device to power during generation.'}</Text><TextInput multiline value={copilotPrompt} onChangeText={setCopilotPrompt} editable={!copilotBusy} placeholder={es ? 'Ej.: Reunión con Ana mañana a las 4 en Café Central por 45 minutos' : 'Example: Meeting with Ana tomorrow at 4 at Central Cafe for 45 minutes'} placeholderTextColor="#666" style={styles.copilotInput} /><WinButton disabled={!copilotPrompt.trim() || copilotBusy} label={copilotBusy ? (es ? 'Preparando...' : 'Preparing...') : (es ? 'Preparar evento' : 'Prepare event')} onPress={() => void prepareWithCopilot()} /></View>
        {(status !== 'authorized' && status !== 'fullAccess') ? <View style={styles.permission}><Text style={styles.help}>{status === 'denied' ? (es ? 'El acceso al calendario fue denegado. Actívalo en Ajustes de iOS.' : 'Calendar access was denied. Enable it in iOS Settings.') : (es ? 'Permite acceso a Calendario para ver y editar eventos.' : 'Allow Calendar access to view and edit events.')}</Text><WinButton label={es ? 'Permitir acceso...' : 'Allow access...'} onPress={() => void requestAccess()} /></View> : <>
          <View style={styles.actionRow}><WinButton label={editing ? (es ? 'Cancelar nuevo' : 'Cancel new') : (es ? 'Agregar...' : 'Add...')} onPress={() => { setEditing(!editing); setRemovePending(null); }} /><WinButton label={es ? 'Sincronizar' : 'Sync'} onPress={() => void refresh()} /><Text style={styles.selectedDate}>{selectedDate.toLocaleDateString(es ? 'es-MX' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' })}</Text></View>
          {editing && <View style={styles.editor}><TextInput value={title} onChangeText={setTitle} placeholder={es ? 'Nombre del evento' : 'Event title'} placeholderTextColor="#666" style={[styles.input, styles.titleInput]} /><TextInput value={location} onChangeText={setLocation} placeholder={es ? 'Lugar' : 'Location'} placeholderTextColor="#666" style={[styles.input, styles.locationInput]} /><TextInput value={startTime} onChangeText={setStartTime} keyboardType="numbers-and-punctuation" style={styles.input} /><Text style={styles.toText}>{es ? 'a' : 'to'}</Text><TextInput value={endTime} onChangeText={setEndTime} keyboardType="numbers-and-punctuation" style={styles.input} /><WinButton label={es ? 'Guardar' : 'Save'} onPress={() => void addEvent()} /></View>}
          <ScrollView nestedScrollEnabled style={styles.eventScroll} contentContainerStyle={styles.eventList}>{selectedEvents.length ? selectedEvents.map((event) => <View key={event.id} style={[styles.eventRow, removePending === event.id && styles.eventPending]}><View style={styles.eventCopy}><Text style={styles.eventTitle}>{event.title}</Text><Text style={styles.eventTime}>{event.allDay ? (es ? 'Todo el día' : 'All day') : `${new Date(event.start).toLocaleTimeString(es ? 'es-MX' : 'en-US', { hour: '2-digit', minute: '2-digit' })} - ${new Date(event.end).toLocaleTimeString(es ? 'es-MX' : 'en-US', { hour: '2-digit', minute: '2-digit' })}`} · {event.calendar}{event.location ? ` · ${event.location}` : ''}</Text></View><WinButton label={removePending === event.id ? (es ? 'Confirmar' : 'Confirm') : (es ? 'Quitar' : 'Remove')} onPress={() => void removeEvent(event)} /></View>) : <Text style={styles.help}>{es ? 'No hay eventos para esta fecha.' : 'There are no events on this date.'}</Text>}</ScrollView>
        </>}{!!message && <Text style={styles.message}>{message}</Text>}
      </View>
    </>}
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { width: '100%', minHeight: 470, gap: 8, backgroundColor: '#c0c0c0' }, tabs: { height: 29, flexDirection: 'row', alignItems: 'flex-end', paddingLeft: 8 }, tab: { height: 25, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#b8b8b8', ...raised }, tabActive: { height: 29, marginBottom: -2, backgroundColor: '#c0c0c0', borderBottomColor: '#c0c0c0', zIndex: 2 }, tabText: { fontFamily: 'MSW98UI', fontSize: 10, color: '#111' },
  topRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, group: { position: 'relative', minWidth: 220, padding: 12, paddingTop: 18, borderWidth: 1, borderColor: '#808080', borderTopColor: '#fff', borderLeftColor: '#fff' }, legend: { position: 'absolute', top: -8, left: 9, paddingHorizontal: 4, backgroundColor: '#c0c0c0', color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, dateGroup: { flex: 1.1 }, timeGroup: { flex: 0.9, alignItems: 'center' }, monthRow: { flexDirection: 'row', alignItems: 'center', gap: 5 }, monthName: { flex: 1, height: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', ...inset }, monthText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, calendar: { marginTop: 7, backgroundColor: '#fff', ...inset }, weekRow: { height: 24, flexDirection: 'row', alignItems: 'center', backgroundColor: '#808080' }, weekDay: { width: '14.285%', textAlign: 'center', color: '#ddd', fontFamily: 'MSW98UI', fontSize: 9 }, days: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 4 }, dayCell: { width: '14.285%', height: 23, alignItems: 'center', justifyContent: 'center' }, daySelected: { backgroundColor: '#000080' }, dayText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, dayTextSelected: { color: '#fff' },
  clock: { width: 142, height: 142, borderRadius: 71, marginBottom: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, clockRimBlack: { position: 'absolute', width: 136, height: 136, borderRadius: 68, borderWidth: 2, borderStyle: 'dotted', borderColor: '#606060' }, clockRimWhite: { position: 'absolute', left: 4, top: 3, width: 134, height: 134, borderRadius: 67, borderWidth: 2, borderStyle: 'dotted', borderColor: '#fff' }, clockCenterShadow: { position: 'absolute', left: 67, top: 67, width: 11, height: 11, backgroundColor: '#555', transform: [{ rotate: '45deg' }], zIndex: 3 }, clockCenterHighlight: { position: 'absolute', left: 64, top: 64, width: 11, height: 11, backgroundColor: '#fff', transform: [{ rotate: '45deg' }], zIndex: 4 }, clockCenter: { position: 'absolute', width: 9, height: 9, backgroundColor: '#008f8f', transform: [{ rotate: '45deg' }], zIndex: 5 }, tickPivot: { position: 'absolute', width: 7, height: 126, alignItems: 'center' }, tickBlack: { position: 'absolute', top: 2, left: 3, width: 5, height: 6, backgroundColor: '#505050' }, tickWhite: { position: 'absolute', top: 0, left: 0, width: 5, height: 6, backgroundColor: '#fff' }, tick: { position: 'absolute', top: 1, left: 2, width: 4, height: 5, backgroundColor: '#008f8f' }, handPivot: { position: 'absolute', width: 9, height: 112, alignItems: 'center' }, handBlack: { position: 'absolute', top: 17, left: 5, width: 6, backgroundColor: '#505050' }, handWhite: { position: 'absolute', top: 13, left: 0, width: 6, backgroundColor: '#fff' }, hand: { position: 'absolute', top: 15, left: 3, width: 4, backgroundColor: '#008f8f' }, hourHand: { height: 39 }, hourHandBlack: { height: 41 }, hourHandWhite: { height: 41 }, minuteHand: { height: 48 }, minuteHandBlack: { height: 50 }, minuteHandWhite: { height: 50 }, secondHand: { width: 1, height: 52, backgroundColor: '#333' }, secondHandBlack: { top: 15, left: 5, width: 1, height: 54 }, digital: { minWidth: 118, height: 27, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: '#fff', ...inset }, digitalText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 11 }, zoneLine: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 8 }, zoneLineText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, zone: { padding: 12, color: '#000080', backgroundColor: '#fff', fontFamily: 'MSW98UIBold', fontSize: 12, ...inset },
  eventsGroup: { minHeight: 210 }, copilot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 8, padding: 6, backgroundColor: '#d4d0c8', ...raised }, copilotTitle: { width: '100%', color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 9 }, copilotHint: { width: '100%', color: '#555', fontFamily: 'MSW98UI', fontSize: 7, lineHeight: 9 }, copilotInput: { flex: 1, minWidth: 210, minHeight: 42, maxHeight: 68, padding: 5, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 9, textAlignVertical: 'top', ...inset }, permission: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, actionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 }, selectedDate: { flex: 1, color: '#111', fontFamily: 'MSW98UIBold', fontSize: 9, textTransform: 'capitalize' }, editor: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5, marginTop: 7 }, input: { width: 62, height: 27, paddingHorizontal: 5, paddingVertical: 3, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 9, ...inset }, titleInput: { flex: 1, minWidth: 150 }, locationInput: { flex: 1, minWidth: 120 }, toText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, eventScroll: { maxHeight: 120, marginTop: 7, backgroundColor: '#fff', ...inset }, eventList: { padding: 5, gap: 4 }, eventRow: { minHeight: 37, flexDirection: 'row', alignItems: 'center', gap: 5, padding: 4, borderBottomWidth: 1, borderBottomColor: '#bbb' }, eventPending: { backgroundColor: '#ffffc0' }, eventCopy: { flex: 1, minWidth: 0 }, eventTitle: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 9 }, eventTime: { color: '#444', fontFamily: 'MSW98UI', fontSize: 8 }, help: { flexShrink: 1, color: '#444', fontFamily: 'MSW98UI', fontSize: 8, lineHeight: 11 }, message: { marginTop: 5, padding: 5, color: '#111', backgroundColor: '#ffffc0', fontFamily: 'MSW98UI', fontSize: 8, ...inset },
  button: { minWidth: 34, height: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: '#c0c0c0', ...raised }, buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, disabled: { opacity: 0.45 }, inset,
});
