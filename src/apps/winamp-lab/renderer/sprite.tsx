import { memo } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { getSprite } from '../catalog/skin-sprites';
import { BASE_BITMAP_DIMENSIONS, getFallbackSkin } from '../parser/fallback-skin';
import type { NormalizedSkin, SkinBitmapKey, SpriteRect } from '../types';

interface SpriteProps {
  skin: NormalizedSkin;
  sheet: SkinBitmapKey;
  spriteName?: string;
  rect?: SpriteRect;
  style?: StyleProp<ViewStyle>;
}

export const Sprite = memo(({ skin, sheet, spriteName, rect: explicitRect, style }: SpriteProps) => {
  const rect = explicitRect ?? (spriteName ? getSprite(sheet, spriteName) : undefined);
  if (!rect) return null;

  // Resolve bitmap asset from active skin or fallback
  const fallback = getFallbackSkin();
  const asset = skin.bitmaps[sheet] ?? fallback.bitmaps[sheet];
  const source = asset?.source ?? (asset?.uri ? { uri: asset.uri } : fallback.bitmaps[sheet]?.source);
  if (!source) return null;

  const width = asset?.width || BASE_BITMAP_DIMENSIONS[sheet]?.width || 275;
  const height = asset?.height || BASE_BITMAP_DIMENSIONS[sheet]?.height || 116;

  return (
    <View style={[styles.viewport, { width: rect.width, height: rect.height }, style]}>
      <Image
        source={source}
        fadeDuration={0}
        resizeMode="stretch"
        style={[
          styles.image,
          {
            left: -rect.x,
            top: -rect.y,
            width,
            height,
          },
        ]}
      />
    </View>
  );
});

Sprite.displayName = 'Sprite';

const styles = StyleSheet.create({
  viewport: {
    overflow: 'hidden',
    position: 'relative',
  },
  image: {
    position: 'absolute',
  },
});
