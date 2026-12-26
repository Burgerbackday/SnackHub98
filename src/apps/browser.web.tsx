import { createElement, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AppLanguage } from './catalog';
import { BROWSER_HOME, BrowserChrome } from './browser-ui';

type WebTab = { id: number; history: string[]; index: number; address: string; loading: boolean; reloadKey: number };
const newTab = (id: number): WebTab => ({ id, history: [BROWSER_HOME], index: 0, address: BROWSER_HOME, loading: true, reloadKey: 0 });

export function BrowserApp({ language }: { language: AppLanguage; openApp?: (id: import('./catalog').AppId) => void }) {
  const nextId = useRef(2);
  const [tabs, setTabs] = useState<WebTab[]>([newTab(1)]);
  const [activeId, setActiveId] = useState(1);
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const patchTab = (id: number, update: (tab: WebTab) => WebTab) => setTabs((items) => items.map((tab) => tab.id === id ? update(tab) : tab));
  const navigate = (next: string) => patchTab(active.id, (tab) => ({ ...tab, history: [...tab.history.slice(0, tab.index + 1), next], index: tab.index + 1, address: next, loading: true }));
  const addTab = () => { if (tabs.length >= 5) return; const id = nextId.current++; setTabs((items) => [...items, newTab(id)]); setActiveId(id); };
  const closeTab = (id: number) => {
    if (tabs.length === 1) { setTabs([newTab(id)]); return; }
    const index = tabs.findIndex((tab) => tab.id === id); const remaining = tabs.filter((tab) => tab.id !== id); setTabs(remaining);
    if (activeId === id) setActiveId(remaining[Math.max(0, index - 1)]?.id ?? remaining[0].id);
  };

  return <BrowserChrome language={language} address={active.address} loading={active.loading} canGoBack={active.index > 0} canGoForward={active.index < active.history.length - 1} onNavigate={navigate} onAddressChange={(address) => patchTab(active.id, (tab) => ({ ...tab, address }))} onBack={() => patchTab(active.id, (tab) => { const index = Math.max(0, tab.index - 1); return { ...tab, index, address: tab.history[index], loading: true }; })} onForward={() => patchTab(active.id, (tab) => { const index = Math.min(tab.history.length - 1, tab.index + 1); return { ...tab, index, address: tab.history[index], loading: true }; })} onStop={() => patchTab(active.id, (tab) => ({ ...tab, loading: false }))} onRefresh={() => patchTab(active.id, (tab) => ({ ...tab, reloadKey: tab.reloadKey + 1, loading: true }))} onHome={() => navigate(BROWSER_HOME)} tabs={tabs.map((tab) => ({ id: tab.id, title: new URL(tab.history[tab.index]).hostname || 'New tab' }))} activeTabId={active.id} onSelectTab={setActiveId} onCloseTab={closeTab} onNewTab={addTab}>
    <View style={styles.stack}>{tabs.map((tab) => { const tabUrl = tab.history[tab.index]; return <View key={tab.id} pointerEvents={tab.id === active.id ? 'auto' : 'none'} style={[styles.layer, tab.id !== active.id && styles.hidden]}>
      {createElement('iframe', { key: `${tabUrl}-${tab.reloadKey}`, src: tabUrl, title: `Internet Explorer tab ${tab.id}`, onLoad: () => patchTab(tab.id, (item) => ({ ...item, loading: false })), style: { width: '100%', height: '100%', border: 0, display: 'block', backgroundColor: '#fff' }, allow: 'autoplay; encrypted-media; clipboard-read; clipboard-write', sandbox: 'allow-forms allow-scripts allow-same-origin allow-pointer-lock allow-presentation allow-downloads' })}
      {/^(https?:\/\/)?(localhost|127\.|10\.|192\.168\.|172\.)/i.test(tabUrl) && <View pointerEvents="none" style={styles.localBadge}><Text style={styles.localBadgeText}>{language === 'es' ? 'Sesión local' : 'Local session'}</Text></View>}
    </View>; })}</View>
  </BrowserChrome>;
}

const styles = StyleSheet.create({
  stack: { flex: 1, position: 'relative', backgroundColor: '#fff' }, layer: { ...StyleSheet.absoluteFill }, hidden: { left: -10000, opacity: 0 },
  localBadge: { position: 'absolute', left: 7, bottom: 7, paddingHorizontal: 7, paddingVertical: 4, backgroundColor: '#c0c0c0', borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#404040', borderBottomColor: '#404040' }, localBadgeText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
});
