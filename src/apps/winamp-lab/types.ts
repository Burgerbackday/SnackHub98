import type { ImageSourcePropType } from 'react-native';

export type SkinBitmapKey =
  | 'MAIN'
  | 'TITLEBAR'
  | 'CBUTTONS'
  | 'VOLUME'
  | 'BALANCE'
  | 'POSBAR'
  | 'SHUFREP'
  | 'MONOSTER'
  | 'PLAYPAUS'
  | 'NUMBERS'
  | 'TEXT'
  | 'EQMAIN'
  | 'EQ_EX'
  | 'PLEDIT'
  | 'GEN'
  | 'GENEX';

export interface SpriteRect {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BitmapAsset {
  uri?: string;
  source?: ImageSourcePropType;
  width: number;
  height: number;
}

export interface PlaylistStyle {
  normal?: string;
  current?: string;
  normalbg?: string;
  selectedbg?: string;
  font?: string;
}

export interface NormalizedSkin {
  id: string;
  name: string;
  bitmaps: Partial<Record<SkinBitmapKey, BitmapAsset>>;
  colors: string[];
  playlistStyle: PlaylistStyle;
  regions: Record<string, string[]>;
  isFallback: boolean;
  warnings: string[];
}

export interface SimulatedPlaybackState {
  status: 'playing' | 'paused' | 'stopped';
  timeElapsed: number; // in seconds
  duration: number;    // in seconds
  kbps: number;
  khz: number;
  isStereo: boolean;
  trackTitle: string;
  volume: number;      // 0 - 100
  balance: number;     // -100 to 100 (0 = center)
  shuffle: boolean;
  repeat: boolean;
  eqOpen: boolean;
  playlistOpen: boolean;
  windowShade: boolean;
}

// ─── Forward-compatible interfaces for EQ and Playlist ───────────────────────

export interface EqualizerRendererProps {
  skin: NormalizedSkin;
  enabled: boolean;
  preamp: number;      // -12 to 12 dB
  bands: number[];     // 10 bands, -12 to 12 dB each
  onBandChange?: (bandIndex: number, value: number) => void;
  onPreampChange?: (value: number) => void;
  onToggleEnabled?: () => void;
  onClose?: () => void;
  scale?: number;
}

export interface PlaylistRendererProps {
  skin: NormalizedSkin;
  tracks: { id: string; title: string; duration: number }[];
  currentTrackIndex: number;
  onSelectTrack?: (index: number) => void;
  onClose?: () => void;
  width?: number;
  height?: number;
  scale?: number;
}
