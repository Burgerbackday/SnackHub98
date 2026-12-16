import { SoundPressable } from '../components/sound-pressable';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AppLanguage } from './catalog';

type Operator = '+' | '-' | '*' | '/' | null;

function Key({ label, onPress, kind = 'normal', wide }: { label: string; onPress: () => void; kind?: 'normal' | 'number' | 'danger' | 'memory'; wide?: boolean }) {
  return <SoundPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.key, wide && styles.wideKey, pressed && styles.keyPressed]}><Text style={[styles.keyText, kind === 'number' && styles.numberText, kind === 'danger' && styles.dangerText, kind === 'memory' && styles.memoryText]}>{label}</Text></SoundPressable>;
}

function format(value: number) {
  if (!Number.isFinite(value)) return 'Error';
  const rounded = Number(value.toPrecision(12));
  return String(rounded).slice(0, 15);
}

export function CalculatorApp({ language }: { language: AppLanguage }) {
  const es = language === 'es';
  const [display, setDisplay] = useState('0');
  const [stored, setStored] = useState<number | null>(null);
  const [operator, setOperator] = useState<Operator>(null);
  const [fresh, setFresh] = useState(true);
  const [memory, setMemory] = useState(0);

  const current = Number(display) || 0;
  const calculate = (left: number, right: number, op: Operator) => {
    if (op === '+') return left + right;
    if (op === '-') return left - right;
    if (op === '*') return left * right;
    if (op === '/') return right === 0 ? Number.NaN : left / right;
    return right;
  };
  const input = (value: string) => {
    if (display === 'Error' || fresh) { setDisplay(value === '.' ? '0.' : value); setFresh(false); return; }
    if (value === '.' && display.includes('.')) return;
    if (display.replace('-', '').length < 14) setDisplay(display + value);
  };
  const chooseOperator = (next: Exclude<Operator, null>) => {
    const value = current;
    if (stored !== null && operator && !fresh) {
      const result = calculate(stored, value, operator);
      setDisplay(format(result)); setStored(result);
    } else setStored(value);
    setOperator(next); setFresh(true);
  };
  const equals = () => {
    if (stored === null || !operator) return;
    const result = calculate(stored, current, operator);
    setDisplay(format(result)); setStored(null); setOperator(null); setFresh(true);
  };
  const unary = (fn: (value: number) => number) => { setDisplay(format(fn(current))); setFresh(true); };
  const clear = () => { setDisplay('0'); setStored(null); setOperator(null); setFresh(true); };

  return <View style={styles.root}>
    <View style={styles.menu}><Text style={styles.menuText}>{es ? 'Edición' : 'Edit'}</Text><Text style={styles.menuText}>{es ? 'Ver' : 'View'}</Text><Text style={styles.menuText}>{es ? 'Ayuda' : 'Help'}</Text></View>
    <View style={styles.display}><Text numberOfLines={1} adjustsFontSizeToFit style={styles.displayText}>{display}</Text></View>
    <View style={styles.topRow}><View style={styles.memoryIndicator}><Text style={styles.memoryIndicatorText}>{memory !== 0 ? 'M' : ''}</Text></View><Key label="Backspace" wide kind="danger" onPress={() => { if (fresh || display.length <= 1 || display === 'Error') setDisplay('0'); else setDisplay(display.slice(0, -1)); }} /><Key label="CE" kind="danger" onPress={() => { setDisplay('0'); setFresh(true); }} /><Key label="C" kind="danger" onPress={clear} /></View>
    <View style={styles.pad}>
      <View style={styles.column}><Key label="MC" kind="memory" onPress={() => setMemory(0)} /><Key label="MR" kind="memory" onPress={() => { setDisplay(format(memory)); setFresh(true); }} /><Key label="MS" kind="memory" onPress={() => setMemory(current)} /><Key label="M+" kind="memory" onPress={() => setMemory((value) => value + current)} /></View>
      <View style={styles.grid}>
        <View style={styles.row}><Key label="7" kind="number" onPress={() => input('7')} /><Key label="8" kind="number" onPress={() => input('8')} /><Key label="9" kind="number" onPress={() => input('9')} /><Key label="/" onPress={() => chooseOperator('/')} /><Key label="sqrt" onPress={() => unary((value) => value < 0 ? Number.NaN : Math.sqrt(value))} /></View>
        <View style={styles.row}><Key label="4" kind="number" onPress={() => input('4')} /><Key label="5" kind="number" onPress={() => input('5')} /><Key label="6" kind="number" onPress={() => input('6')} /><Key label="*" onPress={() => chooseOperator('*')} /><Key label="%" onPress={() => setDisplay(format(stored === null ? current / 100 : stored * current / 100))} /></View>
        <View style={styles.row}><Key label="1" kind="number" onPress={() => input('1')} /><Key label="2" kind="number" onPress={() => input('2')} /><Key label="3" kind="number" onPress={() => input('3')} /><Key label="-" onPress={() => chooseOperator('-')} /><Key label="1/x" onPress={() => unary((value) => value === 0 ? Number.NaN : 1 / value)} /></View>
        <View style={styles.row}><Key label="0" kind="number" onPress={() => input('0')} /><Key label="+/-" kind="number" onPress={() => setDisplay(format(-current))} /><Key label="." kind="number" onPress={() => input('.')} /><Key label="+" onPress={() => chooseOperator('+')} /><Key label="=" onPress={equals} /></View>
      </View>
    </View>
    <View style={styles.status}><Text style={styles.statusText}>{es ? 'Estándar' : 'Standard'}</Text><Text style={styles.statusText}>{operator && stored !== null ? `${format(stored)} ${operator}` : ' '}</Text></View>
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 270, padding: 5, backgroundColor: '#c0c0c0' }, menu: { height: 23, flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 3 }, menuText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 9, textDecorationLine: 'underline' },
  display: { ...inset, height: 37, justifyContent: 'center', paddingHorizontal: 7, marginBottom: 7, backgroundColor: '#fff' }, displayText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 20, textAlign: 'right', fontVariant: ['tabular-nums'] },
  topRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 5, marginBottom: 6 }, memoryIndicator: { ...inset, width: 38, height: 29, marginRight: 'auto', alignItems: 'center', justifyContent: 'center', backgroundColor: '#c0c0c0' }, memoryIndicatorText: { color: '#d00000', fontFamily: 'MSW98UIBold', fontSize: 11 },
  pad: { flex: 1, flexDirection: 'row', gap: 7 }, column: { width: 38, gap: 5 }, grid: { flex: 1, gap: 5 }, row: { flex: 1, flexDirection: 'row', gap: 5 },
  key: { ...raised, flex: 1, minWidth: 31, minHeight: 29, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, backgroundColor: '#c0c0c0' }, wideKey: { flex: 0, width: 75 }, keyPressed: { ...inset, paddingTop: 2, paddingLeft: 2 }, keyText: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 10 }, numberText: { color: '#0000c0' }, dangerText: { color: '#d00000' }, memoryText: { color: '#d00000' },
  status: { ...inset, height: 20, marginTop: 6, paddingHorizontal: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, statusText: { color: '#333', fontFamily: 'MSW98UI', fontSize: 8 },
});
