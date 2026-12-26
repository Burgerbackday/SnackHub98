import { SoundPressable } from '../components/sound-pressable';
import { useState, type ReactNode } from 'react';
import { Image, type ImageSourcePropType, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import type { AppLanguage } from './catalog';

export const BROWSER_HOME = 'https://example.com';
const browserIcons = {
  home: require('../../assets/icons/win98/browser/home.png'),
  refresh: require('../../assets/icons/win98/browser/refresh.png'),
  internet: require('../../assets/icons/win98/browser/internet.png'),
} satisfies Record<string, ImageSourcePropType>;

export function normalizeAddress(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return BROWSER_HOME;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(localhost|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})(:\d+)?(\/.*)?$/i.test(trimmed)) return `http://${trimmed}`;
  if (/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) return `https://${trimmed}`;
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
}

type BrowserChromeProps = {
  language: AppLanguage;
  address: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  onNavigate: (url: string) => void;
  onAddressChange?: (value: string) => void;
  onBack: () => void;
  onForward: () => void;
  onStop: () => void;
  onRefresh: () => void;
  onHome: () => void;
  compact?: boolean;
  tabs?: { id: number; title: string }[];
  activeTabId?: number;
  onSelectTab?: (id: number) => void;
  onCloseTab?: (id: number) => void;
  onNewTab?: () => void;
  children: ReactNode;
};

function NavArrow({ direction, disabled }: { direction: 'back' | 'forward'; disabled?: boolean }) {
  return <View style={[styles.navArrow, direction === 'forward' && styles.navArrowForward, disabled && styles.navArrowDisabled]}><View style={styles.navArrowHead} /><View style={styles.navArrowStem} /></View>;
}

function ToolButton({ symbol, icon, arrow, label, disabled, dense, onPress }: { symbol?: string; icon?: ImageSourcePropType; arrow?: 'back' | 'forward'; label: string; disabled?: boolean; dense?: boolean; onPress: () => void }) {
  return <SoundPressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.toolButton, dense && styles.toolButtonDense, pressed && !disabled && styles.toolPressed, disabled && styles.toolDisabled]}>
    {arrow ? <NavArrow direction={arrow} disabled={disabled} /> : icon ? <Image source={icon} resizeMode="contain" style={[styles.toolIcon, dense && styles.toolIconDense]} /> : <Text style={[styles.toolSymbol, dense && styles.toolSymbolDense]}>{symbol}</Text>}{!dense && <Text style={styles.toolLabel}>{label}</Text>}
  </SoundPressable>;
}

export function BrowserChrome({ language, address, loading, canGoBack, canGoForward, onNavigate, onAddressChange, onBack, onForward, onStop, onRefresh, onHome, compact = false, tabs = [], activeTabId, onSelectTab, onCloseTab, onNewTab, children }: BrowserChromeProps) {
  const { width, height } = useWindowDimensions();
  const [chromeSize, setChromeSize] = useState({ width, height });
  const go = () => onNavigate(normalizeAddress(address));
  const es = language === 'es';
  const dense = chromeSize.height < 520 || chromeSize.width < 720;

  return <View onLayout={({ nativeEvent }) => setChromeSize(nativeEvent.layout)} style={styles.root}>
    {!compact && <View style={[styles.toolbar, dense && styles.toolbarDense]}>
      <ToolButton arrow="back" label={es ? 'Atrás' : 'Back'} dense={dense} disabled={!canGoBack} onPress={onBack} />
      <ToolButton arrow="forward" label={es ? 'Adelante' : 'Forward'} dense={dense} disabled={!canGoForward} onPress={onForward} />
      <View style={styles.separator} />
      <ToolButton symbol="X" label={es ? 'Detener' : 'Stop'} dense={dense} disabled={!loading} onPress={onStop} />
      <ToolButton icon={browserIcons.refresh} label={es ? 'Actualizar' : 'Refresh'} dense={dense} onPress={onRefresh} />
      <ToolButton icon={browserIcons.home} label={es ? 'Inicio' : 'Home'} dense={dense} onPress={onHome} />
    </View>}
    <View style={[styles.addressRow, dense && styles.addressRowDense]}>
      <Text style={styles.addressLabel}>{es ? 'Dirección' : 'Address'}</Text>
      <View style={styles.addressInset}><Text style={styles.pageIcon}>▧</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} value={address} onChangeText={(value) => onAddressChange?.(value)} onProxySubmitText={(value) => onNavigate(normalizeAddress(value))} onSubmitEditing={go} autoCapitalize="none" autoCorrect={false} keyboardType="default" returnKeyType="go" selectTextOnFocus style={styles.addressInput} /></View>
      <SoundPressable onPress={go} style={({ pressed }) => [styles.goButton, pressed && styles.toolPressed]}><NavArrow direction="forward" /><Text style={styles.goText}>{es ? 'Ir' : 'Go'}</Text></SoundPressable>
    </View>
    {!dense && !compact && <View style={styles.linksRow}><Text style={styles.linksLabel}>{es ? 'Vínculos' : 'Links'}</Text><Text style={styles.link}>Microsoft</Text><Text style={styles.link}>Windows Update</Text><Text style={styles.link}>Web</Text></View>}
    {!!tabs.length && <View style={styles.tabStrip}>{tabs.map((tab) => <SoundPressable key={tab.id} onPress={() => onSelectTab?.(tab.id)} style={[styles.browserTab, tab.id === activeTabId && styles.browserTabActive]}><Text numberOfLines={1} style={styles.browserTabText}>{tab.title || (es ? 'Nueva página' : 'New page')}</Text><SoundPressable accessibilityLabel={es ? 'Cerrar pestaña' : 'Close tab'} onPress={() => onCloseTab?.(tab.id)} hitSlop={5} style={styles.tabClose}><View style={styles.tabCloseShape}><View style={[styles.tabCloseStroke, styles.tabCloseA]} /><View style={[styles.tabCloseStroke, styles.tabCloseB]} /></View></SoundPressable></SoundPressable>)}<SoundPressable disabled={tabs.length >= 5} onPress={onNewTab} style={[styles.newTab, tabs.length >= 5 && styles.toolDisabled]}><Text style={styles.newTabText}>+</Text></SoundPressable></View>}
    <View style={styles.viewport}>{children}</View>
    <View style={styles.statusBar}><View style={styles.statusMain}><Text numberOfLines={1} style={styles.statusText}>{loading ? (es ? 'Abriendo página…' : 'Opening page…') : (es ? 'Listo' : 'Done')}</Text></View><View style={styles.statusZone}><Image source={browserIcons.internet} resizeMode="contain" style={styles.zoneIcon} /><Text style={styles.statusText}>Internet</Text></View></View>
  </View>;
}

const raised = { borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#404040', borderBottomColor: '#404040' } as const;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#c0c0c0' },
  toolbar: { minHeight: 54, flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: 4, paddingVertical: 2, borderBottomWidth: 1, borderBottomColor: '#808080', gap: 1 },
  toolbarDense: { minHeight: 34, height: 34, alignItems: 'center' },
  toolButton: { minWidth: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, paddingVertical: 2 },
  toolButtonDense: { minWidth: 37, height: 29, paddingVertical: 0 },
  toolPressed: { ...raised, borderTopColor: '#404040', borderLeftColor: '#404040', borderRightColor: '#fff', borderBottomColor: '#fff' },
  toolDisabled: { opacity: 0.38 },
  toolSymbol: { height: 25, color: '#1a365d', fontFamily: 'MSW98UIBold', fontSize: 22, lineHeight: 25 },
  toolSymbolDense: { height: 21, fontSize: 18, lineHeight: 21 },
  toolIcon: { width: 25, height: 25 },
  toolIconDense: { width: 20, height: 20 },
  navArrow: { width: 25, height: 22, justifyContent: 'center' },
  navArrowForward: { transform: [{ rotate: '180deg' }] },
  navArrowDisabled: { opacity: 0.45 },
  navArrowHead: { width: 0, height: 0, borderTopWidth: 8, borderBottomWidth: 8, borderRightWidth: 11, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderRightColor: '#244b78' },
  navArrowStem: { position: 'absolute', left: 10, top: 8, width: 13, height: 6, backgroundColor: '#244b78' },
  toolLabel: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  separator: { width: 2, marginHorizontal: 2, borderLeftWidth: 1, borderLeftColor: '#808080', borderRightWidth: 1, borderRightColor: '#fff' },
  addressRow: { height: 29, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, gap: 5, borderTopWidth: 1, borderTopColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#808080' },
  addressRowDense: { height: 25 },
  addressLabel: { color: '#111', fontFamily: 'MSW98UI', fontSize: 11 },
  addressInset: { flex: 1, height: 22, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 3, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#808080', borderLeftColor: '#808080', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#fff' },
  pageIcon: { color: '#2851ab', fontFamily: 'MSW98UIBold', fontSize: 13, marginRight: 3 },
  addressInput: { flex: 1, height: 21, padding: 0, color: '#111', fontFamily: 'MSW98UI', fontSize: 11, outlineStyle: 'none' } as never,
  goButton: { ...raised, height: 23, minWidth: 42, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: '#c0c0c0' },
  goText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  linksRow: { height: 23, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 14, paddingHorizontal: 7, borderTopWidth: 1, borderTopColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#808080' },
  linksLabel: { color: '#555', fontFamily: 'MSW98UI', fontSize: 10 },
  link: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  tabStrip: { height: 27, flexDirection: 'row', alignItems: 'flex-end', gap: 2, paddingHorizontal: 3, paddingTop: 3, backgroundColor: '#c0c0c0', borderBottomWidth: 1, borderBottomColor: '#404040' },
  browserTab: { maxWidth: 150, minWidth: 76, height: 23, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 7, paddingRight: 3, borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 1, borderRightColor: '#505050', backgroundColor: '#a8a8a8' },
  browserTabActive: { height: 25, backgroundColor: '#fff', borderBottomColor: '#fff' }, browserTabText: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 9 }, tabClose: { width: 15, height: 15, alignItems: 'center', justifyContent: 'center' }, tabCloseShape: { width: 10, height: 10 }, tabCloseStroke: { position: 'absolute', left: 4, top: 0, width: 2, height: 10, backgroundColor: '#333' }, tabCloseA: { transform: [{ rotate: '45deg' }] }, tabCloseB: { transform: [{ rotate: '-45deg' }] },
  newTab: { width: 25, height: 23, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#404040', borderBottomColor: '#404040' }, newTabText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 15 },
  viewport: { flex: 1, margin: 2, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#404040', borderLeftColor: '#404040', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#fff', overflow: 'hidden' },
  statusBar: { height: 23, flexDirection: 'row', gap: 3, padding: 2 },
  statusMain: { flex: 1, justifyContent: 'center', paddingHorizontal: 4, borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: '#808080', borderLeftColor: '#808080', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#fff', borderBottomColor: '#fff' },
  statusZone: { width: 104, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 4, borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: '#808080', borderLeftColor: '#808080', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#fff', borderBottomColor: '#fff' },
  zoneIcon: { width: 14, height: 14 },
  statusText: { color: '#222', fontFamily: 'MSW98UI', fontSize: 10 },
});
