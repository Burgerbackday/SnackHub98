import { memo, useMemo } from 'react';
import { PanResponder, StyleSheet, View, type GestureResponderHandlers } from 'react-native';
import { SoundPressable } from '../../../components/sound-pressable';
import type { NormalizedSkin } from '../types';
import { Sprite } from './sprite';
import { SpriteButton } from './sprite-button';

const SLIDER_LEFTS = [21, 78, 96, 114, 132, 150, 168, 186, 204, 222, 240];

function sliderFrame(value: number) {
  // EQMAIN stores 28 complete 15x65 slider backgrounds in a 14x2 atlas.
  // Our normalized value is top=0 / bottom=1, while the atlas numbering is
  // the inverse, matching Winamp/Webamp's 100..0 equalizer value.
  const frame = Math.max(0, Math.min(27, Math.round((1 - value) * 27)));
  return { frame, x: 13 + (frame % 14) * 15, y: 164 + Math.floor(frame / 14) * 65 };
}

const EqualizerSlider = memo(({ skin, index, value, onChange }: { skin: NormalizedSkin; index: number; value: number; onChange: (index: number, value: number) => void }) => {
  const background = sliderFrame(value);
  const responder = useMemo(() => {
    const initialValue = value;
    const update = (distance: number) => onChange(index, Math.max(0, Math.min(1, initialValue + distance / 51)));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // `locationY` becomes page-relative on iOS while a responder moves.
      // Gesture dy is stable for touch, pointer and iPhone Mirroring and also
      // avoids jumping when the user first grabs the thumb.
      onPanResponderMove: (_, gesture) => update(gesture.dy),
    });
  }, [index, onChange, value]);
  return <View {...responder.panHandlers} style={[styles.slider, { left: SLIDER_LEFTS[index] }]}>
    <Sprite skin={skin} sheet="EQMAIN" rect={{ name: `EQ_SLIDER_BACKGROUND_${background.frame}`, x: background.x, y: background.y, width: 14, height: 63 }} />
    <View pointerEvents="none" style={[styles.thumb, { top: Math.floor(value * 51) }]}><Sprite skin={skin} sheet="EQMAIN" spriteName="EQ_SLIDER_THUMB" /></View>
  </View>;
});
EqualizerSlider.displayName = 'EqualizerSlider';

function Curve({ values, skin }: { values: number[]; skin: NormalizedSkin }) {
  const bands = values.slice(1);
  const points = Array.from({ length: 113 }, (_, x) => {
    const position = x / 112 * 9;
    const left = Math.floor(position);
    const fraction = position - left;
    const value = (bands[left] ?? .5) * (1 - fraction) + (bands[Math.min(9, left + 1)] ?? .5) * fraction;
    return { x, y: Math.max(0, Math.min(18, Math.round(value * 18))) };
  });
  return <View pointerEvents="none" style={styles.curve}><Sprite skin={skin} sheet="EQMAIN" spriteName="EQ_GRAPH_BACKGROUND" />{points.map(point => <View key={point.x} style={[styles.curvePixel, { left: point.x, top: point.y }]}><Sprite skin={skin} sheet="EQMAIN" rect={{ name: `EQ_CURVE_${point.y}`, x: 115, y: 294 + point.y, width: 1, height: 1 }} /></View>)}</View>;
}

export const EqualizerWindow = memo(({ skin, enabled, auto, values, shaded, titlePanHandlers, onToggleEnabled, onToggleAuto, onToggleShade, onClose, onPreset, onChange }: { skin: NormalizedSkin; enabled: boolean; auto: boolean; values: number[]; shaded: boolean; titlePanHandlers?: GestureResponderHandlers; onToggleEnabled: () => void; onToggleAuto: () => void; onToggleShade: () => void; onClose: () => void; onPreset: () => void; onChange: (index: number, value: number) => void }) => {
  if (shaded) return <View style={styles.shade}><Sprite skin={skin} sheet="EQ_EX" rect={{ name: 'EQ_SHADE', x: 0, y: 0, width: 275, height: 14 }} /><View style={styles.titleDrag} {...titlePanHandlers} /><SoundPressable soundDisabled onPress={onToggleShade} style={styles.shadeButton} /><SoundPressable soundDisabled onPress={onClose} style={styles.closeButton} /></View>;
  return <View style={styles.root}>
    <Sprite skin={skin} sheet="EQMAIN" spriteName="EQ_WINDOW_BACKGROUND" />
    <View style={styles.title}><Sprite skin={skin} sheet="EQMAIN" spriteName="EQ_TITLE_BAR_SELECTED" /></View>
    <View style={styles.titleDrag} {...titlePanHandlers} />
    <SpriteButton skin={skin} sheet="EQMAIN" normalSprite={enabled ? 'EQ_ON_BUTTON_SELECTED' : 'EQ_ON_BUTTON'} activeSprite={enabled ? 'EQ_ON_BUTTON_SELECTED_DEPRESSED' : 'EQ_ON_BUTTON_DEPRESSED'} onPress={onToggleEnabled} style={styles.on} />
    <SpriteButton skin={skin} sheet="EQMAIN" normalSprite={auto ? 'EQ_AUTO_BUTTON_SELECTED' : 'EQ_AUTO_BUTTON'} activeSprite={auto ? 'EQ_AUTO_BUTTON_SELECTED_DEPRESSED' : 'EQ_AUTO_BUTTON_DEPRESSED'} onPress={onToggleAuto} style={styles.auto} />
    <SpriteButton skin={skin} sheet="EQMAIN" normalSprite="EQ_PRESETS_BUTTON" activeSprite="EQ_PRESETS_BUTTON_SELECTED" onPress={onPreset} style={styles.presets} />
    <Curve values={values} skin={skin} />
    {values.map((value, index) => <EqualizerSlider skin={skin} index={index} value={value} onChange={onChange} key={index} />)}
    <SoundPressable soundDisabled onPress={onToggleShade} style={styles.windowShade} />
    <SoundPressable soundDisabled onPress={onClose} style={styles.closeButton} />
  </View>;
});
EqualizerWindow.displayName = 'EqualizerWindow';

const styles = StyleSheet.create({
  root: { width: 275, height: 116, position: 'relative', overflow: 'hidden' },
  shade: { width: 275, height: 14, position: 'relative', overflow: 'hidden' },
  title: { position: 'absolute', left: 0, top: 0, width: 275, height: 14 },
  titleDrag: { position: 'absolute', left: 0, right: 22, top: 0, height: 14 },
  on: { position: 'absolute', left: 14, top: 18, width: 26, height: 12 },
  auto: { position: 'absolute', left: 40, top: 18, width: 32, height: 12 },
  presets: { position: 'absolute', left: 217, top: 18, width: 44, height: 12 },
  curve: { position: 'absolute', left: 86, top: 17, width: 113, height: 19, overflow: 'hidden' },
  curvePixel: { position: 'absolute', width: 1, height: 1 },
  slider: { position: 'absolute', top: 38, width: 14, height: 63 },
  thumb: { position: 'absolute', left: 1, width: 11, height: 11 },
  windowShade: { position: 'absolute', left: 254, top: 3, width: 9, height: 9 },
  shadeButton: { position: 'absolute', left: 254, top: 3, width: 9, height: 9 },
  closeButton: { position: 'absolute', left: 264, top: 3, width: 9, height: 9 },
});
