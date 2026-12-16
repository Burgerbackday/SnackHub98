import { memo, useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { CHAR_HEIGHT, CHAR_WIDTH, getCharSprite } from '../catalog/skin-sprites';
import type { NormalizedSkin } from '../types';
import { Sprite } from './sprite';

interface BitmapTextProps {
  skin: NormalizedSkin;
  text: string;
  maxChars?: number;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const BitmapText = memo(({ skin, text, maxChars = 30, scroll = true, style }: BitmapTextProps) => {
  const [scrollOffset, setScrollOffset] = useState(0);

  const cleanText = text.trim() || ' ';
  const needsScroll = scroll && cleanText.length > maxChars;

  useEffect(() => {
    if (!needsScroll) {
      setScrollOffset(0);
      return;
    }

    const timer = setInterval(() => {
      setScrollOffset((prev) => (prev + 1) % (cleanText.length + 6));
    }, 220);

    return () => clearInterval(timer);
  }, [cleanText, needsScroll]);

  // Generate displayed string with marquee rotation
  let displayedText = cleanText;
  if (needsScroll) {
    const padded = `${cleanText}      ${cleanText}`;
    displayedText = padded.slice(scrollOffset, scrollOffset + maxChars);
  } else {
    displayedText = cleanText.padEnd(maxChars, ' ').slice(0, maxChars);
  }

  const chars = displayedText.split('');

  return (
    <View style={[styles.textContainer, style]}>
      {chars.map((char, index) => {
        const spriteRect = getCharSprite(char);
        if (!spriteRect) {
          return <View key={index} style={{ width: CHAR_WIDTH, height: CHAR_HEIGHT }} />;
        }
        return (
          <Sprite
            key={`${index}-${char}`}
            skin={skin}
            sheet="TEXT"
            rect={spriteRect}
            style={styles.charSprite}
          />
        );
      })}
    </View>
  );
});
BitmapText.displayName = 'BitmapText';

const styles = StyleSheet.create({
  textContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  charSprite: {
    marginRight: 0,
  },
});
