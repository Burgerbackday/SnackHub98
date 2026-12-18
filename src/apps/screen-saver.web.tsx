import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';

export function ScreenSaver({ width, height, onDismiss }: { width: number; height: number; onDismiss: () => void }) {
  const scale = useRef(new Animated.Value(0.7)).current;
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => { const animation = Animated.loop(Animated.parallel([Animated.sequence([Animated.timing(scale, { toValue: 2.8, duration: 7000, useNativeDriver: true }), Animated.timing(scale, { toValue: .7, duration: 7000, useNativeDriver: true })]), Animated.timing(spin, { toValue: 1, duration: 14000, useNativeDriver: true })])); animation.start(); return () => animation.stop(); }, [scale, spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return <SoundPressable onPress={onDismiss} style={[styles.root, { width, height }]}><Animated.View style={[styles.fractal, { transform: [{ rotate }, { scale }] }]}><Text style={styles.pattern}>*  * *  * *  *{`\n`} **   **   **{`\n`}* * * ** * * *{`\n`} ** * ** * **{`\n`}*  MANDELBROT  *</Text></Animated.View><Text style={styles.dismiss}>Move or tap to return to Panes98 Plus!</Text></SoundPressable>;
}
const styles = StyleSheet.create({ root: { position: 'absolute', top: 0, left: 0, zIndex: 5000, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' }, fractal: { width: 240, height: 190, borderRadius: 95, alignItems: 'center', justifyContent: 'center', backgroundColor: '#00105a', borderWidth: 22, borderColor: '#a000d0' }, pattern: { color: '#00ffff', fontFamily: 'monospace', fontSize: 12, textAlign: 'center' }, dismiss: { position: 'absolute', bottom: 9, color: '#aaa', fontFamily: 'MSW98UI', fontSize: 8 } });
