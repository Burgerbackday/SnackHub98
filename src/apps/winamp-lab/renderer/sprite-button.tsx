import { memo, useState } from 'react';
import { StyleSheet, type Insets, type StyleProp, type ViewStyle } from 'react-native';
import { SoundPressable } from '../../../components/sound-pressable';
import type { NormalizedSkin, SkinBitmapKey } from '../types';
import { Sprite } from './sprite';

interface SpriteButtonProps {
  skin: NormalizedSkin;
  sheet: SkinBitmapKey;
  normalSprite: string;
  activeSprite: string;
  selected?: boolean;
  selectedSprite?: string;
  selectedActiveSprite?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  hitSlop?: Insets;
  accessibilityLabel?: string;
}

export const SpriteButton = memo(
  ({
    skin,
    sheet,
    normalSprite,
    activeSprite,
    selected = false,
    selectedSprite,
    selectedActiveSprite,
    onPress,
    style,
    hitSlop,
    accessibilityLabel,
  }: SpriteButtonProps) => {
    const [pressed, setPressed] = useState(false);

    let currentSpriteName = normalSprite;
    if (selected) {
      if (pressed && selectedActiveSprite) {
        currentSpriteName = selectedActiveSprite;
      } else if (selectedSprite) {
        currentSpriteName = selectedSprite;
      } else if (pressed) {
        currentSpriteName = activeSprite;
      }
    } else if (pressed) {
      currentSpriteName = activeSprite;
    }

    return (
      <SoundPressable
        accessibilityLabel={accessibilityLabel}
        hitSlop={hitSlop}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={[styles.container, style]}
      >
        <Sprite skin={skin} sheet={sheet} spriteName={currentSpriteName} />
      </SoundPressable>
    );
  }
);

SpriteButton.displayName = 'SpriteButton';

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
  },
});
