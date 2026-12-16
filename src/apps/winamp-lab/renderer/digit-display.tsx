import { memo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SoundPressable } from '../../../components/sound-pressable';
import { LAYOUT } from '../catalog/layout-geometry';
import type { NormalizedSkin } from '../types';
import { Sprite } from './sprite';

interface TimeDisplayProps {
  skin: NormalizedSkin;
  timeElapsed: number; // in seconds
  duration: number;    // in seconds
  paused?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const TimeDisplay = memo(({ skin, timeElapsed, duration, paused = false, style }: TimeDisplayProps) => {
  const [showRemaining, setShowRemaining] = useState(false);

  const displaySeconds = showRemaining ? Math.max(0, duration - timeElapsed) : timeElapsed;
  const mins = Math.floor(displaySeconds / 60);
  const secs = Math.floor(displaySeconds % 60);

  const minStr = mins.toString().padStart(2, '0');
  const secStr = secs.toString().padStart(2, '0');

  // Winamp blanks the first minute digit if it's 0 (e.g. " 1:30")
  const m1 = minStr[0] === '0' ? 'DIGIT_BLANK' : `DIGIT_${minStr[0]}`;
  const m2 = `DIGIT_${minStr[1]}`;
  const s1 = `DIGIT_${secStr[0]}`;
  const s2 = `DIGIT_${secStr[1]}`;

  return (
    <SoundPressable
      onPress={() => setShowRemaining((prev) => !prev)}
      style={[styles.timeContainer, style]}
      accessibilityLabel={`Time: ${mins}:${secs}`}
    >
      {/* Minus sign if showing remaining time */}
      {showRemaining ? (
        <View style={styles.minusSignWrapper}>
          <Sprite skin={skin} sheet="NUMBERS" spriteName="MINUS_SIGN" />
        </View>
      ) : (
        <View style={styles.minusSignWrapper}>
          <Sprite skin={skin} sheet="NUMBERS" spriteName="NO_MINUS_SIGN" />
        </View>
      )}

      {/* 4 Digits */}
      <View style={styles.digitRow}>
        <Sprite skin={skin} sheet="NUMBERS" spriteName={m1} />
        <Sprite skin={skin} sheet="NUMBERS" spriteName={m2} />
        <View style={styles.digitSpacer} />
        <Sprite skin={skin} sheet="NUMBERS" spriteName={s1} />
        <Sprite skin={skin} sheet="NUMBERS" spriteName={s2} />
      </View>
    </SoundPressable>
  );
});
TimeDisplay.displayName = 'TimeDisplay';

interface MonoStereoIndicatorProps {
  skin: NormalizedSkin;
  isStereo: boolean;
  style?: StyleProp<ViewStyle>;
}

export const MonoStereoIndicator = memo(({ skin, isStereo, style }: MonoStereoIndicatorProps) => {
  return (
    <View style={[styles.monoStereoContainer, style]}>
      {/* Mono Indicator */}
      <View style={LAYOUT.info.mono}>
        <Sprite skin={skin} sheet="MONOSTER" spriteName={!isStereo ? 'MAIN_MONO_SELECTED' : 'MAIN_MONO'} />
      </View>
      {/* Stereo Indicator */}
      <View style={LAYOUT.info.stereo}>
        <Sprite skin={skin} sheet="MONOSTER" spriteName={isStereo ? 'MAIN_STEREO_SELECTED' : 'MAIN_STEREO'} />
      </View>
    </View>
  );
});
MonoStereoIndicator.displayName = 'MonoStereoIndicator';

interface PlayStateIndicatorProps {
  skin: NormalizedSkin;
  status: 'playing' | 'paused' | 'stopped';
  style?: StyleProp<ViewStyle>;
}

export const PlayStateIndicator = memo(({ skin, status, style }: PlayStateIndicatorProps) => {
  let spriteName = 'MAIN_STOPPED_INDICATOR';
  if (status === 'playing') spriteName = 'MAIN_PLAYING_INDICATOR';
  else if (status === 'paused') spriteName = 'MAIN_PAUSED_INDICATOR';

  return (
    <View style={[styles.playIndicatorContainer, style]}>
      <Sprite skin={skin} sheet="PLAYPAUS" spriteName={spriteName} />
    </View>
  );
});
PlayStateIndicator.displayName = 'PlayStateIndicator';

const styles = StyleSheet.create({
  timeContainer: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
  },
  minusSignWrapper: {
    position: 'absolute',
    left: -7,
    top: 6,
  },
  digitRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  digitSpacer: {
    width: 9, // Colon spacer area
  },
  monoStereoContainer: {
    position: 'absolute',
    flexDirection: 'row',
  },
  playIndicatorContainer: {
    position: 'absolute',
  },
});
