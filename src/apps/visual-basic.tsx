import { SoundPressable } from '../components/sound-pressable';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Image, PanResponder, ScrollView, StyleSheet, Text, View } from 'react-native';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { publishWebStudioBrief, type WebProject } from '../lib/web-studio-events';
import { installVbApp, requestVbAppRun, type VbControl, type VbControlKind } from '../lib/vb-apps';
import type { AppId, AppLanguage } from './catalog';

type ControlKind = VbControlKind;
type Control = VbControl;

const toolboxIcon = require('../../assets/icons/win98/vb-toolbox.png');
const buildIcon = require('../../assets/icons/win98/vb-build.png');
const formWidth = 520;
const formHeight = 340;
const defaults: Record<ControlKind, Omit<Control, 'id' | 'x' | 'y'>> = {
  label: { kind: 'label', name: 'Label', text: 'Label', width: 90, height: 24 },
  button: { kind: 'button', name: 'Command', text: 'Command Button', width: 112, height: 31 },
  input: { kind: 'input', name: 'Text', text: '', width: 145, height: 29 },
  checkbox: { kind: 'checkbox', name: 'Check', text: 'Check Box', width: 112, height: 25 },
  panel: { kind: 'panel', name: 'Frame', text: 'Frame', width: 170, height: 95 },
};

function safeName(value: string, fallback: string) { const clean = value.replace(/[^A-Za-z0-9_]/g, ''); return /^[A-Za-z_]/.test(clean) ? clean : fallback; }
function htmlEscape(value: string) { return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;'); }
function jsEscape(value: string) { return value.replaceAll('\\', '\\\\').replaceAll("'", "\\'").replaceAll('\n', '\\n'); }

function exportProject(controls: Control[], title: string): WebProject {
  const ordered = [...controls].sort((a, b) => a.kind === 'panel' && b.kind !== 'panel' ? -1 : a.kind !== 'panel' && b.kind === 'panel' ? 1 : a.id - b.id);
  const html = `<main class="vb-form" aria-label="${htmlEscape(title)}">\n  <header class="vb-title">${htmlEscape(title)}</header>\n  <section class="vb-surface">\n${ordered.map((control) => {
    const id = safeName(control.name, `${control.kind}${control.id}`);
    const style = `left:${control.x}px;top:${control.y}px;width:${control.width}px;height:${control.height}px`;
    if (control.kind === 'button') return `    <button id="${id}" class="vb-control vb-button" style="${style}">${htmlEscape(control.text)}</button>`;
    if (control.kind === 'input') return `    <input id="${id}" class="vb-control vb-input" style="${style}" value="${htmlEscape(control.text)}" aria-label="${id}">`;
    if (control.kind === 'checkbox') return `    <label class="vb-control vb-check" style="${style}"><input id="${id}" type="checkbox"> ${htmlEscape(control.text)}</label>`;
    if (control.kind === 'panel') return `    <fieldset id="${id}" class="vb-control vb-panel" style="${style}"><legend>${htmlEscape(control.text)}</legend></fieldset>`;
    return `    <span id="${id}" class="vb-control vb-label" style="${style}">${htmlEscape(control.text)}</span>`;
  }).join('\n')}\n  </section>\n</main>`;
  const css = `*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#008080;font-family:"MS Sans Serif",Arial,sans-serif}.vb-form{width:${formWidth}px;max-width:96vw;background:#c0c0c0;border:2px outset #fff;box-shadow:2px 2px #111}.vb-title{height:27px;padding:5px 7px;color:#fff;font-weight:bold;background:linear-gradient(90deg,#000080,#3f78d4)}.vb-surface{position:relative;width:100%;height:${formHeight}px;overflow:hidden;background:#c0c0c0}.vb-control{position:absolute;font:13px "MS Sans Serif",Arial,sans-serif}.vb-button{background:#c0c0c0;border:2px outset #fff}.vb-button:active{border-style:inset}.vb-input{padding:3px;background:#fff;border:2px inset #fff}.vb-check{display:flex;align-items:center}.vb-label{display:flex;align-items:center}.vb-panel{margin:0;border:2px groove #fff}`;
  const buttons = controls.filter((control) => control.kind === 'button');
  const js = buttons.length ? buttons.map((control) => { const id = safeName(control.name, `button${control.id}`); return `document.getElementById('${id}')?.addEventListener('click',()=>alert('${jsEscape(control.text)}'));`; }).join('\n') : `console.log('Form loaded');`;
  return { html, css, js };
}

function DesignerControl({ control, selected, onSelect }: { control: Control; selected: boolean; onSelect: () => void }) {
  return <SoundPressable soundDisabled onPress={(event) => { event.stopPropagation(); onSelect(); }} style={[styles.designerControl, { left: control.x, top: control.y, width: control.width, height: control.height }, control.kind === 'panel' && styles.designPanel, selected && styles.selected]}>
    {control.kind === 'input' ? <View style={styles.fakeInput}><Text numberOfLines={1} style={styles.controlText}>{control.text}</Text></View> : control.kind === 'button' ? <View style={styles.fakeButton}><Text numberOfLines={1} style={styles.controlText}>{control.text}</Text></View> : control.kind === 'checkbox' ? <View style={styles.checkRow}><View style={styles.checkBox} /><Text numberOfLines={1} style={styles.controlText}>{control.text}</Text></View> : control.kind === 'panel' ? <Text numberOfLines={1} style={styles.legend}>{control.text}</Text> : <Text numberOfLines={1} style={styles.controlText}>{control.text}</Text>}
    {selected && <><View style={[styles.handle, styles.handleTL]} /><View style={[styles.handle, styles.handleTR]} /><View style={[styles.handle, styles.handleBL]} /><View style={[styles.handle, styles.handleBR]} /></>}
  </SoundPressable>;
}

function MoveGizmo({ control, onMoveDelta, onActiveChange }: { control: Control; onMoveDelta: (dx: number, dy: number) => void; onActiveChange: (active: boolean) => void }) {
  const responder = useMemo(() => {
    let previousDx = 0;
    let previousDy = 0;
    return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onShouldBlockNativeResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      previousDx = 0;
      previousDy = 0;
      onActiveChange(true);
    },
    onPanResponderMove: (_, gesture) => {
      onMoveDelta(gesture.dx - previousDx, gesture.dy - previousDy);
      // PanResponder reports cumulative deltas, so retain the consumed portion
      // inside this gesture handler rather than causing a render for every axis.
      // eslint-disable-next-line react-hooks/immutability
      previousDx = gesture.dx;
      previousDy = gesture.dy;
    },
    onPanResponderRelease: () => onActiveChange(false),
    onPanResponderTerminate: () => onActiveChange(false),
    });
  }, [onActiveChange, onMoveDelta]);
  const left = Math.max(0, Math.min(formWidth - 46, control.x + control.width - 20));
  const top = Math.max(0, Math.min(formHeight - 46, control.y - 22));
  return <View accessibilityLabel="Move selected control" {...responder.panHandlers} style={[styles.moveGizmo, { left, top }]}>
    <View style={styles.gizmoHorizontal} /><View style={styles.gizmoVertical} />
    <View style={[styles.gizmoArrow, styles.gizmoArrowUp]} /><View style={[styles.gizmoArrow, styles.gizmoArrowRight]} />
    <View style={[styles.gizmoArrow, styles.gizmoArrowDown]} /><View style={[styles.gizmoArrow, styles.gizmoArrowLeft]} />
    <View style={styles.gizmoCenter} />
  </View>;
}

function PropertyField({ label, value, onChange, numeric }: { label: string; value: string; onChange: (value: string) => void; numeric?: boolean }) {
  return <View style={styles.propertyRow}><Text style={styles.propertyLabel}>{label}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={value} onChangeText={onChange} keyboardType={numeric ? 'number-pad' : 'default'} autoCapitalize="none" autoCorrect={false} style={styles.propertyInput} /></View>;
}

export function VisualBasicApp({ language, openApp }: { language: AppLanguage; openApp: (id: AppId) => void }) {
  const es = language === 'es';
  const nextId = useRef(4);
  const [title, setTitle] = useState('Form1');
  const [controls, setControls] = useState<Control[]>([
    { id: 1, kind: 'label', name: 'Label1', text: 'Welcome to Form1', x: 28, y: 30, width: 150, height: 24 },
    { id: 2, kind: 'input', name: 'Text1', text: '', x: 28, y: 66, width: 185, height: 29 },
    { id: 3, kind: 'button', name: 'Command1', text: 'OK', x: 28, y: 112, width: 90, height: 31 },
  ]);
  const [selectedId, setSelectedId] = useState<number | null>(1);
  const [designerGestureActive, setDesignerGestureActive] = useState(false);
  const [status, setStatus] = useState(es ? 'Listo' : 'Ready');
  const selected = controls.find((control) => control.id === selectedId);
  const patchSelected = (patch: Partial<Control>) => setControls((items) => items.map((control) => control.id === selectedId ? { ...control, ...patch } : control));
  const moveSelected = useCallback((dx: number, dy: number) => setControls((items) => items.map((control) => control.id === selectedId ? { ...control, x: Math.round(Math.max(0, Math.min(formWidth - control.width, control.x + dx))), y: Math.round(Math.max(0, Math.min(formHeight - control.height, control.y + dy))) } : control)), [selectedId]);
  const setMoveGestureActive = useCallback((active: boolean) => setDesignerGestureActive(active), []);
  const numberValue = (value: string, fallback: number) => { const parsed = Number.parseInt(value, 10); return Number.isFinite(parsed) ? parsed : fallback; };
  const add = (kind: ControlKind) => {
    const id = nextId.current++; const source = defaults[kind];
    setControls((items) => [...items, { ...source, id, name: `${source.name}${id}`, x: 22 + (id * 13) % 210, y: 25 + (id * 17) % 170 }]);
    setSelectedId(id); setStatus(es ? `${source.name} agregado.` : `${source.name} added.`);
  };
  const exportToWeb = () => {
    const project = exportProject(controls, title);
    publishWebStudioBrief({ brief: `Visual Basic form ${title}, exported with ${controls.length} positioned controls. Preserve its Win98 layout while refining behavior.`, imageName: `${title}.frm`, project });
    setStatus(es ? 'Proyecto exportado a Mini Web Studio.' : 'Project exported to Mini Web Studio.'); openApp('web-studio');
  };
  const install = (launch: boolean) => {
    const app = installVbApp({ title, controls, width: formWidth, height: formHeight });
    setStatus(es ? `${app.title} instalado en C:\\Program Files\\VB Apps.` : `${app.title} installed in C:\\Program Files\\VB Apps.`);
    if (launch) { requestVbAppRun(app.id); openApp('vb-runtime'); }
  };

  return <View style={styles.root}>
    <View style={styles.toolbar}><Image source={buildIcon} style={styles.toolbarIcon} /><SoundPressable onPress={() => install(true)} style={styles.toolbarButton}><Text style={styles.toolbarButtonText}>{es ? 'Probar' : 'Run'}</Text></SoundPressable><SoundPressable onPress={() => install(false)} style={styles.toolbarButton}><Text style={styles.toolbarButtonText}>{es ? 'Instalar' : 'Install'}</Text></SoundPressable><SoundPressable onPress={exportToWeb} style={styles.toolbarButton}><Text style={styles.toolbarButtonText}>{es ? 'Exportar Web' : 'Export Web'}</Text></SoundPressable><View style={styles.divider} /><Text style={styles.projectName}>Project1 - Microsoft Visual Basic [design]</Text></View>
    <View style={styles.workbench}>
      <View style={styles.toolbox}><View style={styles.toolboxTitle}><Image source={toolboxIcon} style={styles.toolboxIcon} /><Text style={styles.toolboxTitleText}>Toolbox</Text></View>
        <View style={styles.toolGrid}><SoundPressable onPress={() => add('label')} style={styles.tool}><Text style={styles.toolGlyph}>A</Text><Text style={styles.toolName}>Label</Text></SoundPressable><SoundPressable onPress={() => add('button')} style={styles.tool}><Text style={styles.toolGlyph}>[OK]</Text><Text style={styles.toolName}>Button</Text></SoundPressable><SoundPressable onPress={() => add('input')} style={styles.tool}><Text style={styles.toolGlyph}>ab|</Text><Text style={styles.toolName}>TextBox</Text></SoundPressable><SoundPressable onPress={() => add('checkbox')} style={styles.tool}><Text style={styles.toolGlyph}>[x]</Text><Text style={styles.toolName}>CheckBox</Text></SoundPressable><SoundPressable onPress={() => add('panel')} style={styles.tool}><Text style={styles.toolGlyph}>xy</Text><Text style={styles.toolName}>Frame</Text></SoundPressable></View>
      </View>
      <ScrollView horizontal scrollEnabled={!designerGestureActive} directionalLockEnabled contentContainerStyle={styles.canvasScroll}><ScrollView scrollEnabled={!designerGestureActive} directionalLockEnabled contentContainerStyle={styles.canvasVertical}><View style={styles.formWindow}><View style={styles.formTitle}><Text style={styles.formTitleText}>{title}</Text></View><SoundPressable soundDisabled onPress={() => setSelectedId(null)} style={styles.formSurface}>{controls.map((control) => <DesignerControl key={control.id} control={control} selected={control.id === selectedId} onSelect={() => setSelectedId(control.id)} />)}{selected && <MoveGizmo control={selected} onMoveDelta={moveSelected} onActiveChange={setMoveGestureActive} />}</SoundPressable></View></ScrollView></ScrollView>
      <View style={styles.properties}><View style={styles.propertiesTitle}><Text style={styles.propertiesTitleText}>Properties</Text></View><Text style={styles.objectName}>{selected ? `${selected.name} · ${selected.kind}` : 'Form1 · Form'}</Text><ScrollView contentContainerStyle={styles.propertyList} keyboardShouldPersistTaps="handled">
        {!selected ? <><PropertyField label="Caption" value={title} onChange={setTitle} /><Text style={styles.scriptHelp}>{es ? 'Instalar crea un paquete .vbapp aislado. Probar instala y abre la aplicación.' : 'Install creates an isolated .vbapp package. Run installs and opens the application.'}</Text></> : <><PropertyField label="(Name)" value={selected.name} onChange={(name) => patchSelected({ name })} /><PropertyField label="Caption" value={selected.text} onChange={(text) => patchSelected({ text })} /><PropertyField numeric label="Left" value={String(selected.x)} onChange={(value) => patchSelected({ x: numberValue(value, selected.x) })} /><PropertyField numeric label="Top" value={String(selected.y)} onChange={(value) => patchSelected({ y: numberValue(value, selected.y) })} /><PropertyField numeric label="Width" value={String(selected.width)} onChange={(value) => patchSelected({ width: Math.max(20, numberValue(value, selected.width)) })} /><PropertyField numeric label="Height" value={String(selected.height)} onChange={(value) => patchSelected({ height: Math.max(18, numberValue(value, selected.height)) })} /><Text style={styles.scriptLabel}>{selected.kind === 'button' ? 'OnClick' : 'OnChange / OnClick'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={selected.script ?? ''} onChangeText={(script) => patchSelected({ script })} multiline autoCapitalize="none" autoCorrect={false} placeholder={'MsgBox "Hello"\nSet Label1.Caption = Text1.Value'} placeholderTextColor="#777" style={styles.scriptInput} /><Text style={styles.scriptHelp}>MsgBox, Set, Let, If ... Then, Toggle</Text><SoundPressable onPress={() => { setControls((items) => items.filter((control) => control.id !== selected.id)); setSelectedId(null); }} style={styles.deleteButton}><Text style={styles.deleteText}>{es ? 'Eliminar control' : 'Delete control'}</Text></SoundPressable></>}
      </ScrollView></View>
    </View>
    <View style={styles.status}><Text numberOfLines={1} style={styles.statusText}>{selected ? (es ? 'Arrastra la cruceta para mover el control; fuera de ella desplazas el formulario.' : 'Drag the cross to move the control; drag outside it to pan the form.') : status}</Text><Text style={styles.statusText}>{controls.length} controls</Text></View>
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#c0c0c0' }, toolbar: { height: 39, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 5, borderBottomWidth: 1, borderBottomColor: '#808080' }, toolbarIcon: { width: 18, height: 18, resizeMode: 'contain' }, toolbarButton: { ...raised, minHeight: 28, justifyContent: 'center', paddingHorizontal: 9 }, toolbarButtonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, divider: { width: 2, height: 28, marginHorizontal: 3, borderLeftWidth: 1, borderLeftColor: '#808080', borderRightWidth: 1, borderRightColor: '#fff' }, projectName: { flex: 1, color: '#333', fontFamily: 'MSW98UI', fontSize: 10 },
  workbench: { flex: 1, minHeight: 0, flexDirection: 'row', backgroundColor: '#808080' }, toolbox: { width: 116, margin: 3, backgroundColor: '#c0c0c0', ...raised }, toolboxTitle: { height: 27, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, backgroundColor: '#000080' }, toolboxIcon: { width: 18, height: 18 }, toolboxTitleText: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 10 }, toolGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: 4 }, tool: { ...raised, width: 52, height: 49, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, toolGlyph: { color: '#000', fontFamily: 'MSW98UIBold', fontSize: 12 }, toolName: { color: '#111', fontFamily: 'MSW98UI', fontSize: 8 },
  canvasScroll: { minWidth: 560, flexGrow: 1 }, canvasVertical: { minHeight: 390, padding: 17, alignItems: 'center', justifyContent: 'center' }, formWindow: { width: formWidth + 4, backgroundColor: '#c0c0c0', ...raised, shadowColor: '#000', shadowOpacity: 0.45, shadowOffset: { width: 3, height: 3 }, shadowRadius: 0 }, formTitle: { height: 25, justifyContent: 'center', paddingHorizontal: 6, backgroundColor: '#000080' }, formTitleText: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 10 }, formSurface: { position: 'relative', width: formWidth, height: formHeight, backgroundColor: '#c0c0c0' },
  designerControl: { position: 'absolute', zIndex: 2 }, selected: { borderWidth: 1, borderColor: '#000', borderStyle: 'dotted' }, designPanel: { zIndex: 1, borderWidth: 2, borderTopColor: '#808080', borderLeftColor: '#808080', borderRightColor: '#fff', borderBottomColor: '#fff' }, fakeButton: { ...raised, flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, fakeInput: { ...inset, flex: 1, justifyContent: 'center', paddingHorizontal: 4, backgroundColor: '#fff' }, checkRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }, checkBox: { width: 13, height: 13, backgroundColor: '#fff', ...inset }, controlText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, legend: { position: 'absolute', top: -7, left: 8, paddingHorizontal: 3, color: '#111', backgroundColor: '#c0c0c0', fontFamily: 'MSW98UI', fontSize: 9 }, handle: { position: 'absolute', width: 6, height: 6, backgroundColor: '#000' }, handleTL: { left: -4, top: -4 }, handleTR: { right: -4, top: -4 }, handleBL: { left: -4, bottom: -4 }, handleBR: { right: -4, bottom: -4 },
  moveGizmo: { position: 'absolute', zIndex: 20, elevation: 20, width: 46, height: 46 }, gizmoHorizontal: { position: 'absolute', left: 7, right: 7, top: 21, height: 4, backgroundColor: '#000080' }, gizmoVertical: { position: 'absolute', top: 7, bottom: 7, left: 21, width: 4, backgroundColor: '#000080' }, gizmoCenter: { position: 'absolute', left: 17, top: 17, width: 12, height: 12, backgroundColor: '#c0c0c0', borderWidth: 2, borderColor: '#000080' }, gizmoArrow: { position: 'absolute', width: 0, height: 0 }, gizmoArrowUp: { top: 0, left: 17, borderLeftWidth: 6, borderRightWidth: 6, borderBottomWidth: 9, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#000080' }, gizmoArrowRight: { right: 0, top: 17, borderTopWidth: 6, borderBottomWidth: 6, borderLeftWidth: 9, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: '#000080' }, gizmoArrowDown: { bottom: 0, left: 17, borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 9, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#000080' }, gizmoArrowLeft: { left: 0, top: 17, borderTopWidth: 6, borderBottomWidth: 6, borderRightWidth: 9, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderRightColor: '#000080' },
  properties: { width: 190, margin: 3, backgroundColor: '#c0c0c0', ...raised }, propertiesTitle: { height: 27, justifyContent: 'center', paddingHorizontal: 6, backgroundColor: '#000080' }, propertiesTitleText: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 10 }, objectName: { height: 27, padding: 6, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 9, ...inset }, propertyList: { padding: 3, paddingBottom: 20 }, propertyRow: { minHeight: 28, flexDirection: 'row' }, propertyLabel: { width: 65, padding: 5, color: '#111', fontFamily: 'MSW98UI', fontSize: 9, borderWidth: 1, borderColor: '#808080' }, propertyInput: { flex: 1, minHeight: 27, paddingHorizontal: 4, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 9, borderWidth: 1, borderColor: '#808080' }, deleteButton: { ...raised, minHeight: 29, alignItems: 'center', justifyContent: 'center', marginTop: 8 }, deleteText: { color: '#800000', fontFamily: 'MSW98UIBold', fontSize: 9 },
  scriptLabel: { marginTop: 7, color: '#111', fontFamily: 'MSW98UIBold', fontSize: 9 }, scriptInput: { minHeight: 94, marginTop: 3, padding: 5, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 9, textAlignVertical: 'top', ...inset }, scriptHelp: { paddingVertical: 5, color: '#555', fontFamily: 'MSW98UI', fontSize: 8, lineHeight: 11 },
  status: { height: 22, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingHorizontal: 5, ...inset }, statusText: { flexShrink: 1, color: '#333', fontFamily: 'MSW98UI', fontSize: 9 },
});
