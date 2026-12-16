import { useCallback, useEffect, useMemo, useState } from 'react';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import * as XLSX from 'xlsx';
import { ClassicMenuBar } from '../components/classic-menu-bar';
import { SaveAsDialog, type SaveAsTarget } from '../components/save-as-dialog';
import { SoundPressable } from '../components/sound-pressable';
import { VirtualFilePicker } from '../components/virtual-file-picker';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import { cellAddress, columnName, displayCell, evaluateCell, type SpreadsheetCells } from '../lib/spreadsheet-formulas';
import { onSpreadsheetOpen, publishSpreadsheetSaved } from '../lib/spreadsheet-events';
import type { AppLanguage } from './catalog';

const ROWS = 20;
const COLUMNS = 10;
function starterCells(): SpreadsheetCells {
  return { A1: 'Item', B1: 'Amount', A2: 'Example A', B2: '12', A3: 'Example B', B3: '8', A4: 'Total', B4: '=SUM(B2:B3)' };
}

function ensureExtension(name: string) {
  return name.toLowerCase().endsWith('.xlsx') ? name : `${name.replace(/\.[^.]+$/, '')}.xlsx`;
}

function buildWorkbook(cells: SpreadsheetCells) {
  const sheet: XLSX.WorkSheet = {};
  for (let row = 0; row < ROWS; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      const address = cellAddress(row, column);
      const raw = cells[address] ?? '';
      if (!raw) continue;
      if (raw.startsWith('=')) {
        let cached: string | number = '';
        try { cached = evaluateCell(address, cells); } catch { cached = ''; }
        sheet[address] = typeof cached === 'number' ? { t: 'n', f: raw.slice(1), v: cached } : { t: 's', f: raw.slice(1), v: String(cached) };
      } else {
        const numeric = Number(raw.trim());
        sheet[address] = raw.trim() && Number.isFinite(numeric) ? { t: 'n', v: numeric } : { t: 's', v: raw };
      }
    }
  }
  sheet['!ref'] = `A1:${cellAddress(ROWS - 1, COLUMNS - 1)}`;
  sheet['!cols'] = Array.from({ length: COLUMNS }, (_, index) => ({ wch: index === 0 ? 18 : 14 }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Sheet1');
  return workbook;
}

function readWorkbook(bytes: Uint8Array) {
  const workbook = XLSX.read(bytes, { type: 'array', cellFormula: true });
  if (!workbook.SheetNames.length) throw new Error('Workbook has no sheets.');
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const range = sheet['!ref'] ? XLSX.utils.decode_range(sheet['!ref']) : null;
  if (range && (range.e.r >= ROWS || range.e.c >= COLUMNS)) throw new Error(`This editor supports the first sheet from A1 to ${cellAddress(ROWS - 1, COLUMNS - 1)}.`);
  const cells: SpreadsheetCells = {};
  for (let row = 0; row < ROWS; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      const address = cellAddress(row, column);
      const cell = sheet[address];
      if (!cell) continue;
      cells[address] = cell.f ? `=${cell.f}` : String(cell.v ?? '');
    }
  }
  return cells;
}

export function SpreadsheetApp({ language }: { language: AppLanguage }) {
  const es = language === 'es';
  const [cells, setCells] = useState<SpreadsheetCells>(() => starterCells());
  const [selected, setSelected] = useState('A1');
  const [editor, setEditor] = useState('Item');
  const [currentUri, setCurrentUri] = useState<string | null>(null);
  const [currentName, setCurrentName] = useState('Book1.xlsx');
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState(es ? 'Listo' : 'Ready');
  const [openPicker, setOpenPicker] = useState(false);
  const [saveDialog, setSaveDialog] = useState(false);

  const selectCell = useCallback((address: string) => {
    setSelected(address);
    setEditor(cells[address] ?? '');
  }, [cells]);

  const commit = useCallback(() => {
    setCells((current) => ({ ...current, [selected]: editor }));
    setDirty(true);
    setStatus(es ? `${selected} actualizado` : `${selected} updated`);
  }, [editor, es, selected]);

  const openUri = useCallback(async (uri: string, name?: string) => {
    try {
      const file = new File(uri);
      const next = readWorkbook(await file.bytes());
      setCells(next); setSelected('A1'); setEditor(next.A1 ?? '');
      setCurrentUri(uri); setCurrentName(name ?? file.name); setDirty(false);
      setStatus(es ? `Abierto: ${name ?? file.name}` : `Opened: ${name ?? file.name}`);
    } catch (reason) { setStatus(reason instanceof Error ? reason.message : String(reason)); }
  }, [es]);

  useEffect(() => onSpreadsheetOpen((uri) => void openUri(uri)), [openUri]);

  const writeTo = useCallback(async (uri: string) => {
    const output = XLSX.write(buildWorkbook(cells), { type: 'array', bookType: 'xlsx', compression: true });
    new File(uri).write(new Uint8Array(output as ArrayBuffer));
  }, [cells]);

  const saveToTarget = useCallback(async (target: SaveAsTarget) => {
    const name = ensureExtension(target.name);
    const file = new File(target.directory, name);
    await writeTo(file.uri);
    setCurrentUri(file.uri); setCurrentName(name); setDirty(false); setSaveDialog(false);
    setStatus(es ? `Guardado en ${target.windowsPath.replace(target.name, name)}` : `Saved to ${target.windowsPath.replace(target.name, name)}`);
    publishSpreadsheetSaved();
  }, [es, writeTo]);

  const save = useCallback(async () => {
    if (!currentUri) { setSaveDialog(true); return; }
    try { await writeTo(currentUri); setDirty(false); setStatus(es ? 'Libro guardado.' : 'Workbook saved.'); publishSpreadsheetSaved(); }
    catch (reason) { setStatus(reason instanceof Error ? reason.message : String(reason)); }
  }, [currentUri, es, writeTo]);

  const exportFile = useCallback(async () => {
    try {
      if (!currentUri || dirty) await save();
      if (!currentUri) { setStatus(es ? 'Guarda el libro antes de exportarlo.' : 'Save the workbook before exporting it.'); return; }
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(currentUri, { mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', dialogTitle: currentName });
    } catch (reason) { setStatus(reason instanceof Error ? reason.message : String(reason)); }
  }, [currentName, currentUri, dirty, es, save]);

  const menus = useMemo(() => [
    { id: 'file', label: es ? 'Archivo' : 'File', items: [
      { label: es ? 'Nuevo' : 'New', shortcut: 'Ctrl+N', onPress: () => { const next = starterCells(); setCells(next); setSelected('A1'); setEditor(next.A1); setCurrentUri(null); setCurrentName('Book1.xlsx'); setDirty(false); setStatus(es ? 'Libro nuevo.' : 'New workbook.'); } },
      { label: es ? 'Abrir...' : 'Open...', shortcut: 'Ctrl+O', onPress: () => setOpenPicker(true) },
      { separator: true, label: '' },
      { label: es ? 'Guardar' : 'Save', shortcut: 'Ctrl+S', onPress: () => void save() },
      { label: es ? 'Guardar como...' : 'Save As...', onPress: () => setSaveDialog(true) },
      { label: es ? 'Exportar a iOS...' : 'Export to iOS...', onPress: () => void exportFile() },
    ] },
    { id: 'edit', label: es ? 'Edición' : 'Edit', items: [
      { label: es ? 'Borrar celda' : 'Clear Cell', onPress: () => { setEditor(''); setCells((current) => ({ ...current, [selected]: '' })); setDirty(true); } },
      { label: es ? 'Borrar toda la hoja' : 'Clear Sheet', onPress: () => { setCells({}); setEditor(''); setDirty(true); } },
    ] },
    { id: 'insert', label: es ? 'Insertar' : 'Insert', items: ['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT'].map((name) => ({ label: `${name}(...)`, onPress: () => setEditor(`=${name}()`)})) },
    { id: 'help', label: es ? 'Ayuda' : 'Help', items: [{ label: es ? 'Fórmulas compatibles' : 'Supported formulas', onPress: () => setStatus(es ? 'Usa +, -, *, /, ^, referencias (A1) y SUM, AVERAGE, MIN, MAX, COUNT.' : 'Use +, -, *, /, ^, cell references (A1), and SUM, AVERAGE, MIN, MAX, COUNT.') }] },
  ], [es, exportFile, save, selected]);

  return <View style={styles.app}>
    <ClassicMenuBar menus={menus} />
    <View style={styles.toolbar}>
      <Text style={styles.nameBox}>{selected}</Text>
      <Text style={styles.fx}>fx</Text>
      <ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={editor} onChangeText={setEditor} onSubmitEditing={commit} autoCapitalize="none" autoCorrect={false} style={styles.formulaInput} />
      <SoundPressable onPress={commit} style={styles.applyButton}><Text style={styles.applyText}>{es ? 'Aplicar' : 'Apply'}</Text></SoundPressable>
    </View>
    <View style={styles.sheetFrame}>
      <ScrollView horizontal bounces={false} contentContainerStyle={styles.horizontalContent}>
        <View style={styles.grid}>
          <View style={styles.row}><View style={[styles.headerCell, styles.rowHeader]} /><View style={styles.columns}>{Array.from({ length: COLUMNS }, (_, column) => <View key={column} style={styles.headerCell}><Text style={styles.headerText}>{columnName(column)}</Text></View>)}</View></View>
          <ScrollView style={styles.gridRows} bounces={false} contentContainerStyle={styles.rowsContent}>
            {Array.from({ length: ROWS }, (_, row) => <View key={row} style={styles.row}>
              <View style={[styles.headerCell, styles.rowHeader]}><Text style={styles.headerText}>{row + 1}</Text></View>
              {Array.from({ length: COLUMNS }, (_, column) => {
                const address = cellAddress(row, column);
                return <SoundPressable key={address} onPress={() => selectCell(address)} style={[styles.cell, address === selected && styles.selectedCell]}><Text numberOfLines={1} style={styles.cellText}>{displayCell(address, cells)}</Text></SoundPressable>;
              })}
            </View>)}
          </ScrollView>
        </View>
      </ScrollView>
    </View>
    <View style={styles.tabs}><View style={styles.activeTab}><Text style={styles.tabText}>Sheet1</Text></View><View style={styles.tabFill} /></View>
    <View style={styles.statusBar}><Text numberOfLines={1} style={styles.statusText}>{dirty ? '* ' : ''}{currentName} · {status}</Text><Text style={styles.statusText}>{selected}</Text></View>
    <VirtualFilePicker visible={openPicker} language={language} title={es ? 'Abrir libro' : 'Open Workbook'} extensions={['.xlsx', '.xls']} onCancel={() => setOpenPicker(false)} onPick={(file) => { setOpenPicker(false); void openUri(file.uri, file.name); }} />
    <SaveAsDialog key={`${saveDialog}-${currentName}`} visible={saveDialog} language={language} title={es ? 'Guardar libro como' : 'Save Workbook As'} defaultName={currentName} onCancel={() => setSaveDialog(false)} onSave={saveToTarget} />
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: '#c0c0c0' },
  toolbar: { minHeight: 39, flexDirection: 'row', alignItems: 'center', gap: 5, padding: 5, borderBottomWidth: 1, borderBottomColor: '#808080' },
  nameBox: { ...inset, width: 54, minHeight: 27, padding: 6, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 10, textAlign: 'center' },
  fx: { width: 22, color: '#111', fontFamily: 'MSW98UIBold', fontSize: 11, textAlign: 'center' },
  formulaInput: { ...inset, flex: 1, minHeight: 28, paddingHorizontal: 6, color: '#111', backgroundColor: '#fff', fontFamily: 'MSW98UI', fontSize: 10 },
  applyButton: { ...raised, minWidth: 67, minHeight: 29, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 }, applyText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  sheetFrame: { ...inset, flex: 1, margin: 4, overflow: 'hidden', backgroundColor: '#808080' }, horizontalContent: { minWidth: 804, height: '100%' }, grid: { height: '100%' }, gridRows: { flex: 1 },
  columns: { flexDirection: 'row' }, row: { flexDirection: 'row' }, rowsContent: { paddingBottom: 4 },
  headerCell: { width: 76, height: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0', ...raised }, rowHeader: { width: 38 }, headerText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 9 },
  cell: { width: 76, height: 27, justifyContent: 'center', paddingHorizontal: 4, backgroundColor: '#fff', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#a0a0a0', borderBottomColor: '#a0a0a0' }, selectedCell: { borderWidth: 2, borderColor: '#000', paddingHorizontal: 3 }, cellText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
  tabs: { height: 25, flexDirection: 'row', paddingLeft: 40, borderTopWidth: 1, borderTopColor: '#fff' }, activeTab: { ...raised, minWidth: 80, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }, tabText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, tabFill: { flex: 1 },
  statusBar: { minHeight: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, borderTopWidth: 2, borderTopColor: '#fff' }, statusText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9 },
});
