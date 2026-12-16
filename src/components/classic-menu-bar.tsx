import { SoundPressable } from './sound-pressable';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export type ClassicMenuItem = { label: string; shortcut?: string; disabled?: boolean; separator?: boolean; onPress?: () => void };
export type ClassicMenu = { id: string; label: string; items?: ClassicMenuItem[] };

export function ClassicMenuBar({ menus }: { menus: ClassicMenu[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const active = menus.find((menu) => menu.id === open);
  const left = Math.max(0, menus.slice(0, Math.max(0, menus.findIndex((menu) => menu.id === open))).reduce((sum, menu) => sum + Math.max(44, menu.label.length * 8 + 18), 0));
  return <View style={styles.bar}>
    {menus.map((menu) => <SoundPressable key={menu.id} onPress={() => menu.items?.length && setOpen((value) => value === menu.id ? null : menu.id)} style={[styles.menuButton, open === menu.id && styles.menuButtonActive]}><Text style={styles.menuText}>{menu.label}</Text></SoundPressable>)}
    {!!active?.items?.length && <View style={[styles.dropdown, { left }]}>{active.items.map((item, index) => item.separator
      ? <View key={`${active.id}-rule-${index}`} style={styles.rule} />
      : <SoundPressable key={`${active.id}-${index}`} disabled={item.disabled} onPress={() => { setOpen(null); item.onPress?.(); }} style={({ pressed }) => [styles.entry, pressed && !item.disabled && styles.entryPressed]}><Text style={[styles.entryText, item.disabled && styles.disabled]}>{item.label}</Text>{item.shortcut && <Text style={[styles.shortcut, item.disabled && styles.disabled]}>{item.shortcut}</Text>}</SoundPressable>)}</View>}
  </View>;
}

const raised = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;
const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  bar: { zIndex: 200, elevation: 200, height: 26, flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: 3, backgroundColor: '#c0c0c0', borderBottomWidth: 1, borderBottomColor: '#808080' },
  menuButton: { minWidth: 44, justifyContent: 'center', paddingHorizontal: 8 }, menuButtonActive: { ...inset }, menuText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10, textDecorationLine: 'underline' },
  dropdown: { ...raised, position: 'absolute', zIndex: 300, elevation: 300, top: 25, minWidth: 210, maxWidth: 320, padding: 3, backgroundColor: '#c0c0c0' },
  entry: { minHeight: 25, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10 }, entryPressed: { backgroundColor: '#000080' }, entryText: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 10 }, shortcut: { marginLeft: 18, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, disabled: { color: '#808080' },
  rule: { height: 2, marginVertical: 2, borderTopWidth: 1, borderTopColor: '#808080', borderBottomWidth: 1, borderBottomColor: '#fff' },
});
