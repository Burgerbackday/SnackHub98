import { memo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { NormalizedSkin } from '../types';
import { Sprite } from './sprite';

// ─── Volume Slider ────────────────────────────────────────────────────────────

interface VolumeSliderProps {
  skin: NormalizedSkin;
  volume: number; // 0 to 100
  onChange: (volume: number) => void;
  style?: StyleProp<ViewStyle>;
}

export const VolumeSlider = memo(({ skin, volume, onChange, style }: VolumeSliderProps) => {
  const [dragging, setDragging] = useState(false);
  const containerWidth = 68;
  const thumbWidth = 14;
  const maxTravel = containerWidth - thumbWidth;

  const clampVol = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        setDragging(true);
        const x = evt.nativeEvent.locationX - thumbWidth / 2;
        const newVol = clampVol((x / maxTravel) * 100);
        onChange(newVol);
      },
      onPanResponderMove: (evt) => {
        const x = evt.nativeEvent.locationX - thumbWidth / 2;
        const newVol = clampVol((x / maxTravel) * 100);
        onChange(newVol);
      },
      onPanResponderRelease: () => setDragging(false),
      onPanResponderTerminate: () => setDragging(false),
    })
  ).current;

  // Background frame in VOLUME.BMP: 28 frames stacked vertically at 15px step
  const frameIndex = Math.max(0, Math.min(27, Math.round((volume / 100) * 27)));
  const bgY = frameIndex * 15;
  const thumbX = Math.max(0, Math.min(maxTravel, (volume / 100) * maxTravel));

  return (
    <View style={[styles.sliderContainer, { width: containerWidth, height: 13 }, style]} {...panResponder.panHandlers}>
      {/* Background Frame */}
      <Sprite
        skin={skin}
        sheet="VOLUME"
        rect={{ name: `VOL_BG_${frameIndex}`, x: 0, y: bgY, width: containerWidth, height: 13 }}
      />
      {/* Thumb */}
      <View style={[styles.thumbWrapper, { left: thumbX, top: 1 }]}>
        <Sprite
          skin={skin}
          sheet="VOLUME"
          spriteName={dragging ? 'MAIN_VOLUME_THUMB_ACTIVE' : 'MAIN_VOLUME_THUMB'}
        />
      </View>
    </View>
  );
});

VolumeSlider.displayName = 'VolumeSlider';

// ─── Balance Slider ───────────────────────────────────────────────────────────

interface BalanceSliderProps {
  skin: NormalizedSkin;
  balance: number; // -100 to 100
  onChange: (balance: number) => void;
  style?: StyleProp<ViewStyle>;
}

export const BalanceSlider = memo(({ skin, balance, onChange, style }: BalanceSliderProps) => {
  const [dragging, setDragging] = useState(false);
  const containerWidth = 38;
  const thumbWidth = 14;
  const maxTravel = containerWidth - thumbWidth;

  const clampBal = (b: number) => Math.max(-100, Math.min(100, Math.round(b)));

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        setDragging(true);
        const x = evt.nativeEvent.locationX - thumbWidth / 2;
        const newBal = clampBal(((x / maxTravel) * 2 - 1) * 100);
        onChange(newBal);
      },
      onPanResponderMove: (evt) => {
        const x = evt.nativeEvent.locationX - thumbWidth / 2;
        const newBal = clampBal(((x / maxTravel) * 2 - 1) * 100);
        onChange(newBal);
      },
      onPanResponderRelease: () => setDragging(false),
      onPanResponderTerminate: () => setDragging(false),
    })
  ).current;

  // Background frame in BALANCE.BMP: 28 frames stacked vertically at 15px step, x starts at 9
  const frameIndex = Math.max(0, Math.min(27, Math.round((Math.abs(balance) / 100) * 27)));
  const bgY = frameIndex * 15;
  const thumbX = Math.max(0, Math.min(maxTravel, ((balance + 100) / 200) * maxTravel));

  return (
    <View style={[styles.sliderContainer, { width: containerWidth, height: 13 }, style]} {...panResponder.panHandlers}>
      {/* Background Frame */}
      <Sprite
        skin={skin}
        sheet="BALANCE"
        rect={{ name: `BAL_BG_${frameIndex}`, x: 9, y: bgY, width: containerWidth, height: 13 }}
      />
      {/* Thumb */}
      <View style={[styles.thumbWrapper, { left: thumbX, top: 1 }]}>
        <Sprite
          skin={skin}
          sheet="BALANCE"
          spriteName={dragging ? 'MAIN_BALANCE_THUMB_ACTIVE' : 'MAIN_BALANCE_THUMB'}
        />
      </View>
    </View>
  );
});
BalanceSlider.displayName = 'BalanceSlider';

// ─── Position Seekbar Slider ──────────────────────────────────────────────────

interface PositionSliderProps {
  skin: NormalizedSkin;
  timeElapsed: number; // in seconds
  duration: number;    // in seconds
  onSeek: (seconds: number) => void;
  style?: StyleProp<ViewStyle>;
}

export const PositionSlider = memo(({ skin, timeElapsed, duration, onSeek, style }: PositionSliderProps) => {
  const [dragging, setDragging] = useState(false);
  const [scrubPosition, setScrubPosition] = useState<number | null>(null);
  const containerWidth = 248;
  const thumbWidth = 29;
  const maxTravel = containerWidth - thumbWidth;

  const effectiveTime = dragging && scrubPosition !== null ? scrubPosition : timeElapsed;
  const progressRatio = duration > 0 ? Math.max(0, Math.min(1, effectiveTime / duration)) : 0;
  const thumbX = Math.round(progressRatio * maxTravel);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        setDragging(true);
        if (duration <= 0) return;
        const x = evt.nativeEvent.locationX - thumbWidth / 2;
        const ratio = Math.max(0, Math.min(1, x / maxTravel));
        setScrubPosition(ratio * duration);
      },
      onPanResponderMove: (evt) => {
        if (duration <= 0) return;
        const x = evt.nativeEvent.locationX - thumbWidth / 2;
        const ratio = Math.max(0, Math.min(1, x / maxTravel));
        setScrubPosition(ratio * duration);
      },
      onPanResponderRelease: (evt) => {
        setDragging(false);
        if (duration <= 0) return;
        const x = evt.nativeEvent.locationX - thumbWidth / 2;
        const ratio = Math.max(0, Math.min(1, x / maxTravel));
        const seekTarget = ratio * duration;
        setScrubPosition(null);
        onSeek(seekTarget);
      },
      onPanResponderTerminate: () => {
        setDragging(false);
        setScrubPosition(null);
      },
    })
  ).current;

  return (
    <View style={[styles.sliderContainer, { width: containerWidth, height: 10 }, style]} {...panResponder.panHandlers}>
      {/* Background Track */}
      <Sprite skin={skin} sheet="POSBAR" spriteName="MAIN_POSITION_SLIDER_BACKGROUND" />
      {/* Thumb */}
      <View style={[styles.thumbWrapper, { left: thumbX, top: 0 }]}>
        <Sprite
          skin={skin}
          sheet="POSBAR"
          spriteName={dragging ? 'MAIN_POSITION_SLIDER_THUMB_ACTIVE' : 'MAIN_POSITION_SLIDER_THUMB'}
        />
      </View>
    </View>
  );
});
PositionSlider.displayName = 'PositionSlider';

const styles = StyleSheet.create({
  sliderContainer: {
    position: 'absolute',
    overflow: 'hidden',
  },
  thumbWrapper: {
    position: 'absolute',
  },
});
