import { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderHandlers } from 'react-native';
import { LAYOUT, MAIN_CANVAS_HEIGHT, MAIN_CANVAS_WIDTH, SHADE_CANVAS_HEIGHT } from '../catalog/layout-geometry';
import type { NormalizedSkin, SimulatedPlaybackState } from '../types';
import { BitmapText } from './bitmap-text';
import { MonoStereoIndicator, PlayStateIndicator, TimeDisplay } from './digit-display';
import { Sprite } from './sprite';
import { SpriteButton } from './sprite-button';
import { BalanceSlider, PositionSlider, VolumeSlider } from './sprite-slider';

interface MainWindowProps {
  skin: NormalizedSkin;
  playbackState: SimulatedPlaybackState;
  onPlay?: () => void;
  onPause?: () => void;
  onStop?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onSeek?: (seconds: number) => void;
  onVolumeChange?: (volume: number) => void;
  onBalanceChange?: (balance: number) => void;
  onToggleShuffle?: () => void;
  onToggleRepeat?: () => void;
  onToggleEq?: () => void;
  onTogglePlaylist?: () => void;
  onToggleShade?: () => void;
  onMinimize?: () => void;
  onClose?: () => void;
  spectrum?: number[];
  titlePanHandlers?: GestureResponderHandlers;
  scale?: number;
}

const SpectrumAnalyzer = memo(({ values, colors }: { values: number[]; colors: string[] }) => {
  const [peaks, setPeaks] = useState(() => Array(19).fill(0) as number[]);
  const peakRef = useRef(peaks);
  useEffect(() => {
    const levels = Array.from({ length: 19 }, (_, index) => Math.max(0, Math.min(16, Math.round((values[index] ?? 0) * 16))));
    const next = peakRef.current.map((peak, index) => Math.max(levels[index], peak - 1));
    peakRef.current = next;
    setPeaks(next);
  }, [values]);
  return <View pointerEvents="none" style={styles.spectrum}>{Array.from({ length: 19 }, (_, column) => {
    const level = Math.max(0, Math.min(16, Math.round((values[column] ?? 0) * 16)));
    return <View key={column} style={styles.spectrumColumn}>{Array.from({ length: level }, (_, row) => <View key={row} style={[styles.spectrumPixel, { bottom: row, backgroundColor: colors[Math.max(2, 17 - row)] ?? '#18a408' }]} />)}{peaks[column] > 0 && <View style={[styles.spectrumPixel, { bottom: Math.min(15, peaks[column] - 1), backgroundColor: colors[23] ?? '#969696' }]} />}</View>;
  })}</View>;
});
SpectrumAnalyzer.displayName = 'SpectrumAnalyzer';

export const MainWindow = memo(
  ({
    skin,
    playbackState,
    onPlay,
    onPause,
    onStop,
    onPrevious,
    onNext,
    onSeek,
    onVolumeChange,
    onBalanceChange,
    onToggleShuffle,
    onToggleRepeat,
    onToggleEq,
    onTogglePlaylist,
    onToggleShade,
    onMinimize,
    onClose,
    spectrum = [],
    titlePanHandlers,
    scale = 1.0,
  }: MainWindowProps) => {
    const isShade = playbackState.windowShade;
    const canvasHeight = isShade ? SHADE_CANVAS_HEIGHT : MAIN_CANVAS_HEIGHT;

    return (
      <View
        style={[
          styles.outerViewport,
          {
            width: MAIN_CANVAS_WIDTH * scale,
            height: canvasHeight * scale,
          },
        ]}
      >
        <View
          style={[
            styles.canvas,
            {
              width: MAIN_CANVAS_WIDTH,
              height: canvasHeight,
              transform: [{ scale }],
            },
          ]}
        >
          {isShade ? (
            /* ─── Windowshade Mode (275 x 14) ─── */
            <>
              {/* Shade Background */}
              <Sprite skin={skin} sheet="TITLEBAR" spriteName="MAIN_SHADE_BACKGROUND_SELECTED" />

              <View style={styles.titleDrag} {...titlePanHandlers} />

              {/* Titlebar Control Buttons */}
              <SpriteButton
                skin={skin}
                sheet="TITLEBAR"
                normalSprite="MAIN_OPTIONS_BUTTON"
                activeSprite="MAIN_OPTIONS_BUTTON_ACTIVE"
                style={LAYOUT.buttons.options}
                accessibilityLabel="Options"
              />
              <SpriteButton
                skin={skin}
                sheet="TITLEBAR"
                normalSprite="MAIN_MINIMIZE_BUTTON"
                activeSprite="MAIN_MINIMIZE_BUTTON_ACTIVE"
                onPress={onMinimize}
                style={LAYOUT.buttons.minimize}
                accessibilityLabel="Minimize"
              />
              <SpriteButton
                skin={skin}
                sheet="TITLEBAR"
                normalSprite="MAIN_SHADE_BUTTON_SELECTED"
                activeSprite="MAIN_SHADE_BUTTON_SELECTED_ACTIVE"
                selected
                onPress={onToggleShade}
                style={LAYOUT.buttons.shade}
                accessibilityLabel="Toggle Windowshade"
              />
              <SpriteButton
                skin={skin}
                sheet="TITLEBAR"
                normalSprite="MAIN_CLOSE_BUTTON"
                activeSprite="MAIN_CLOSE_BUTTON_ACTIVE"
                onPress={onClose}
                style={LAYOUT.buttons.close}
                accessibilityLabel="Close"
              />

              {/* Shade Mini Transport Buttons */}
              <SpriteButton
                skin={skin}
                sheet="CBUTTONS"
                normalSprite="MAIN_PREVIOUS_BUTTON"
                activeSprite="MAIN_PREVIOUS_BUTTON_ACTIVE"
                onPress={onPrevious}
                style={LAYOUT.shade.previous}
              />
              <SpriteButton
                skin={skin}
                sheet="CBUTTONS"
                normalSprite="MAIN_PLAY_BUTTON"
                activeSprite="MAIN_PLAY_BUTTON_ACTIVE"
                onPress={onPlay}
                style={LAYOUT.shade.play}
              />
              <SpriteButton
                skin={skin}
                sheet="CBUTTONS"
                normalSprite="MAIN_PAUSE_BUTTON"
                activeSprite="MAIN_PAUSE_BUTTON_ACTIVE"
                onPress={onPause}
                style={LAYOUT.shade.pause}
              />
              <SpriteButton
                skin={skin}
                sheet="CBUTTONS"
                normalSprite="MAIN_STOP_BUTTON"
                activeSprite="MAIN_STOP_BUTTON_ACTIVE"
                onPress={onStop}
                style={LAYOUT.shade.stop}
              />
              <SpriteButton
                skin={skin}
                sheet="CBUTTONS"
                normalSprite="MAIN_NEXT_BUTTON"
                activeSprite="MAIN_NEXT_BUTTON_ACTIVE"
                onPress={onNext}
                style={LAYOUT.shade.next}
              />
            </>
          ) : (
            /* ─── Standard Main Window (275 x 116) ─── */
            <>
              {/* Main Window Background */}
              <Sprite skin={skin} sheet="MAIN" spriteName="MAIN_WINDOW_BACKGROUND" />

              {/* Title Bar Background */}
              <View style={LAYOUT.titleBar}>
                <Sprite skin={skin} sheet="TITLEBAR" spriteName="MAIN_TITLE_BAR_SELECTED" />
              </View>

              <View style={styles.titleDrag} {...titlePanHandlers} />

              {/* Title Bar Buttons */}
              <SpriteButton
                skin={skin}
                sheet="TITLEBAR"
                normalSprite="MAIN_OPTIONS_BUTTON"
                activeSprite="MAIN_OPTIONS_BUTTON_ACTIVE"
                style={LAYOUT.buttons.options}
                accessibilityLabel="Options"
              />
              <SpriteButton
                skin={skin}
                sheet="TITLEBAR"
                normalSprite="MAIN_MINIMIZE_BUTTON"
                activeSprite="MAIN_MINIMIZE_BUTTON_ACTIVE"
                onPress={onMinimize}
                style={LAYOUT.buttons.minimize}
                accessibilityLabel="Minimize"
              />
              <SpriteButton
                skin={skin}
                sheet="TITLEBAR"
                normalSprite="MAIN_SHADE_BUTTON"
                activeSprite="MAIN_SHADE_BUTTON_ACTIVE"
                onPress={onToggleShade}
                style={LAYOUT.buttons.shade}
                accessibilityLabel="Toggle Windowshade"
              />
              <SpriteButton
                skin={skin}
                sheet="TITLEBAR"
                normalSprite="MAIN_CLOSE_BUTTON"
                activeSprite="MAIN_CLOSE_BUTTON_ACTIVE"
                onPress={onClose}
                style={LAYOUT.buttons.close}
                accessibilityLabel="Close"
              />

              {/* Clutter Bar (O, A, I, D, V) */}
              <View style={LAYOUT.clutterBar.container}>
                <Sprite skin={skin} sheet="TITLEBAR" spriteName="MAIN_CLUTTER_BAR_BACKGROUND" />
              </View>

              {/* Status Indicator (Play / Pause / Stop) */}
              <PlayStateIndicator
                skin={skin}
                status={playbackState.status}
                style={LAYOUT.statusIndicator}
              />

              <SpectrumAnalyzer values={spectrum} colors={skin.colors} />

              {/* Time Display (Digit display) */}
              <TimeDisplay
                skin={skin}
                timeElapsed={playbackState.timeElapsed}
                duration={playbackState.duration}
                paused={playbackState.status === 'paused'}
                style={LAYOUT.time.container}
              />

              {/* Marquee Song Title */}
              <View style={LAYOUT.marquee}>
                <BitmapText skin={skin} text={playbackState.trackTitle} maxChars={30} scroll />
              </View>

              {/* KBPS and KHZ readouts */}
              <View style={LAYOUT.info.kbps}>
                <BitmapText skin={skin} text={`${playbackState.kbps}`} maxChars={3} scroll={false} />
              </View>
              <View style={LAYOUT.info.khz}>
                <BitmapText skin={skin} text={`${playbackState.khz}`} maxChars={2} scroll={false} />
              </View>

              {/* Mono / Stereo Indicator */}
              <MonoStereoIndicator
                skin={skin}
                isStereo={playbackState.isStereo}
                style={LAYOUT.info.monoStereo}
              />

              {/* Volume Slider */}
              <VolumeSlider
                skin={skin}
                volume={playbackState.volume}
                onChange={onVolumeChange || (() => {})}
                style={LAYOUT.volume.container}
              />

              {/* Balance Slider */}
              <BalanceSlider
                skin={skin}
                balance={playbackState.balance}
                onChange={onBalanceChange || (() => {})}
                style={LAYOUT.balance.container}
              />

              {/* Equalizer & Playlist Window Toggles */}
              <SpriteButton
                skin={skin}
                sheet="SHUFREP"
                normalSprite="MAIN_EQ_BUTTON"
                activeSprite="MAIN_EQ_BUTTON_ACTIVE"
                selected={playbackState.eqOpen}
                selectedSprite="MAIN_EQ_BUTTON_SELECTED"
                selectedActiveSprite="MAIN_EQ_BUTTON_SELECTED_ACTIVE"
                onPress={onToggleEq}
                style={LAYOUT.windows.eq}
                accessibilityLabel="Equalizer"
              />
              <SpriteButton
                skin={skin}
                sheet="SHUFREP"
                normalSprite="MAIN_PLAYLIST_BUTTON"
                activeSprite="MAIN_PLAYLIST_BUTTON_ACTIVE"
                selected={playbackState.playlistOpen}
                selectedSprite="MAIN_PLAYLIST_BUTTON_SELECTED"
                selectedActiveSprite="MAIN_PLAYLIST_BUTTON_SELECTED_ACTIVE"
                onPress={onTogglePlaylist}
                style={LAYOUT.windows.playlist}
                accessibilityLabel="Playlist"
              />

              {/* Position Seekbar Slider */}
              <PositionSlider
                skin={skin}
                timeElapsed={playbackState.timeElapsed}
                duration={playbackState.duration}
                onSeek={onSeek || (() => {})}
                style={LAYOUT.position.container}
              />

              {/* Transport Buttons */}
              <SpriteButton
                skin={skin}
                sheet="CBUTTONS"
                normalSprite="MAIN_PREVIOUS_BUTTON"
                activeSprite="MAIN_PREVIOUS_BUTTON_ACTIVE"
                onPress={onPrevious}
                style={LAYOUT.actions.previous}
                accessibilityLabel="Previous Track"
              />
              <SpriteButton
                skin={skin}
                sheet="CBUTTONS"
                normalSprite="MAIN_PLAY_BUTTON"
                activeSprite="MAIN_PLAY_BUTTON_ACTIVE"
                onPress={onPlay}
                style={LAYOUT.actions.play}
                accessibilityLabel="Play"
              />
              <SpriteButton
                skin={skin}
                sheet="CBUTTONS"
                normalSprite="MAIN_PAUSE_BUTTON"
                activeSprite="MAIN_PAUSE_BUTTON_ACTIVE"
                onPress={onPause}
                style={LAYOUT.actions.pause}
                accessibilityLabel="Pause"
              />
              <SpriteButton
                skin={skin}
                sheet="CBUTTONS"
                normalSprite="MAIN_STOP_BUTTON"
                activeSprite="MAIN_STOP_BUTTON_ACTIVE"
                onPress={onStop}
                style={LAYOUT.actions.stop}
                accessibilityLabel="Stop"
              />
              <SpriteButton
                skin={skin}
                sheet="CBUTTONS"
                normalSprite="MAIN_NEXT_BUTTON"
                activeSprite="MAIN_NEXT_BUTTON_ACTIVE"
                onPress={onNext}
                style={LAYOUT.actions.next}
                accessibilityLabel="Next Track"
              />
              <SpriteButton
                skin={skin}
                sheet="CBUTTONS"
                normalSprite="MAIN_EJECT_BUTTON"
                activeSprite="MAIN_EJECT_BUTTON_ACTIVE"
                style={LAYOUT.actions.eject}
                accessibilityLabel="Eject"
              />

              {/* Shuffle & Repeat Toggles */}
              <SpriteButton
                skin={skin}
                sheet="SHUFREP"
                normalSprite="MAIN_SHUFFLE_BUTTON"
                activeSprite="MAIN_SHUFFLE_BUTTON_ACTIVE"
                selected={playbackState.shuffle}
                selectedSprite="MAIN_SHUFFLE_BUTTON_SELECTED"
                selectedActiveSprite="MAIN_SHUFFLE_BUTTON_SELECTED_ACTIVE"
                onPress={onToggleShuffle}
                style={LAYOUT.shuffleRepeat.shuffle}
                accessibilityLabel="Shuffle"
              />
              <SpriteButton
                skin={skin}
                sheet="SHUFREP"
                normalSprite="MAIN_REPEAT_BUTTON"
                activeSprite="MAIN_REPEAT_BUTTON_ACTIVE"
                selected={playbackState.repeat}
                selectedSprite="MAIN_REPEAT_BUTTON_SELECTED"
                selectedActiveSprite="MAIN_REPEAT_BUTTON_SELECTED_ACTIVE"
                onPress={onToggleRepeat}
                style={LAYOUT.shuffleRepeat.repeat}
                accessibilityLabel="Repeat"
              />
            </>
          )}
        </View>
      </View>
    );
  }
);
MainWindow.displayName = 'MainWindow';

const styles = StyleSheet.create({
  outerViewport: {
    overflow: 'hidden',
    alignSelf: 'center',
  },
  canvas: {
    position: 'absolute',
    top: 0,
    left: 0,
    transformOrigin: 'top left',
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  spectrum: { position: 'absolute', left: 24, top: 43, width: 76, height: 16, flexDirection: 'row' },
  spectrumColumn: { position: 'relative', width: 3, height: 16, marginRight: 1 },
  spectrumPixel: { position: 'absolute', left: 0, width: 3, height: 1 },
  titleDrag: { position: 'absolute', left: 15, top: 0, width: 229, height: 14 },
});
