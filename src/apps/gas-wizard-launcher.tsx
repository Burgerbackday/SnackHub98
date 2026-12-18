import { Component, Suspense, lazy, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

// Native vehicle dependencies must not be evaluated while the desktop boots.
const GasWizard = lazy(() => import('./gas-wizard'));

class GasWizardBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) { return { error }; }

  render() {
    if (this.state.error) return <View style={styles.panel}>
      <Text style={styles.title}>Gas Wizard</Text>
      <Text style={styles.copy}>No se pudo abrir Gas Wizard. Si acabas de actualizar el proyecto, recompila e instala Panes98 Plus! para incluir los módulos de ubicación, sensores y OCR.</Text>
      <Text selectable style={styles.copy}>{this.state.error.message}</Text>
    </View>;
    return this.props.children;
  }
}

export default function GasWizardLauncher() {
  return <GasWizardBoundary><Suspense fallback={<View style={styles.panel}><Text style={styles.copy}>Abriendo Gas Wizard…</Text></View>}><GasWizard /></Suspense></GasWizardBoundary>;
}

const styles = StyleSheet.create({
  panel: { flex: 1, padding: 14, gap: 10, backgroundColor: '#c0c0c0' },
  title: { fontFamily: 'MSW98UIBold', fontSize: 14, color: '#000080' },
  copy: { fontFamily: 'MSW98UI', fontSize: 12, color: '#111' },
});
