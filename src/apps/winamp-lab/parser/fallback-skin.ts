import type { ImageSourcePropType } from 'react-native';
import type { NormalizedSkin, SkinBitmapKey, BitmapAsset } from '../types';

export const BASE_BITMAP_DIMENSIONS: Record<SkinBitmapKey, { width: number; height: number }> = {
  MAIN: { width: 275, height: 116 },
  TITLEBAR: { width: 344, height: 87 },
  CBUTTONS: { width: 136, height: 36 },
  VOLUME: { width: 68, height: 433 },
  BALANCE: { width: 68, height: 433 },
  POSBAR: { width: 307, height: 10 },
  SHUFREP: { width: 92, height: 85 },
  MONOSTER: { width: 58, height: 24 },
  PLAYPAUS: { width: 42, height: 9 },
  NUMBERS: { width: 99, height: 13 },
  TEXT: { width: 155, height: 74 },
  EQMAIN: { width: 275, height: 315 },
  EQ_EX: { width: 275, height: 82 },
  PLEDIT: { width: 280, height: 186 },
  GEN: { width: 194, height: 109 },
  GENEX: { width: 130, height: 75 },
};

const baseSources: Record<SkinBitmapKey, ImageSourcePropType> = {
  MAIN: require('../../../../assets/images/winamp-base/main.png'),
  TITLEBAR: require('../../../../assets/images/winamp-base/titlebar.png'),
  CBUTTONS: require('../../../../assets/images/winamp-base/cbuttons.png'),
  VOLUME: require('../../../../assets/images/winamp-base/volume.png'),
  BALANCE: require('../../../../assets/images/winamp-base/balance.png'),
  POSBAR: require('../../../../assets/images/winamp-base/posbar.png'),
  SHUFREP: require('../../../../assets/images/winamp-base/shufrep.png'),
  MONOSTER: require('../../../../assets/images/winamp-base/monoster.png'),
  PLAYPAUS: require('../../../../assets/images/winamp-base/playpaus.png'),
  NUMBERS: require('../../../../assets/images/winamp-base/numbers.png'),
  TEXT: require('../../../../assets/images/winamp-base/text.png'),
  EQMAIN: require('../../../../assets/images/winamp-base/eqmain.png'),
  EQ_EX: require('../../../../assets/images/winamp-base/eq_ex.png'),
  PLEDIT: require('../../../../assets/images/winamp-base/pledit.png'),
  GEN: require('../../../../assets/images/winamp-base/gen.png'),
  GENEX: require('../../../../assets/images/winamp-base/genex.png'),
};

export const BASE_VISCOLORS: string[] = [
  'rgb(0,0,0)',
  'rgb(24,24,0)',
  'rgb(40,40,0)',
  'rgb(56,56,0)',
  'rgb(72,72,0)',
  'rgb(88,88,0)',
  'rgb(104,104,0)',
  'rgb(120,120,0)',
  'rgb(136,136,0)',
  'rgb(152,152,0)',
  'rgb(168,168,0)',
  'rgb(184,184,0)',
  'rgb(200,200,0)',
  'rgb(216,216,0)',
  'rgb(232,232,0)',
  'rgb(248,248,0)',
  'rgb(0,252,248)',
  'rgb(0,224,224)',
  'rgb(0,192,192)',
  'rgb(0,160,160)',
  'rgb(0,128,128)',
  'rgb(0,96,96)',
  'rgb(0,64,64)',
  'rgb(0,32,32)',
];

export function getFallbackSkin(): NormalizedSkin {
  const bitmaps: Partial<Record<SkinBitmapKey, BitmapAsset>> = {};
  for (const key of Object.keys(baseSources) as SkinBitmapKey[]) {
    bitmaps[key] = {
      source: baseSources[key],
      width: BASE_BITMAP_DIMENSIONS[key].width,
      height: BASE_BITMAP_DIMENSIONS[key].height,
    };
  }

  return {
    id: 'base-2.91',
    name: 'Base 2.91',
    bitmaps,
    colors: BASE_VISCOLORS,
    playlistStyle: {
      normal: '#00ff00',
      current: '#ffffff',
      normalbg: '#000000',
      selectedbg: '#000080',
      font: 'Arial',
    },
    regions: {},
    isFallback: true,
    warnings: [],
  };
}
