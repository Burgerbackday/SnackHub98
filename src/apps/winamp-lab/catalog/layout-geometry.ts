export const MAIN_CANVAS_WIDTH = 275;
export const MAIN_CANVAS_HEIGHT = 116;
export const SHADE_CANVAS_HEIGHT = 14;

export const LAYOUT = {
  titleBar: { position: 'absolute', left: 0, top: 0, width: 275, height: 14 },
  buttons: {
    options: { left: 6, top: 3, width: 9, height: 9 },
    minimize: { left: 244, top: 3, width: 9, height: 9 },
    shade: { left: 254, top: 3, width: 9, height: 9 },
    close: { left: 264, top: 3, width: 9, height: 9 },
  },
  clutterBar: {
    container: { position: 'absolute', left: 10, top: 22, width: 8, height: 43 },
    buttonO: { left: 0, top: 3, width: 8, height: 8 },
    buttonA: { left: 0, top: 11, width: 8, height: 7 },
    buttonI: { left: 0, top: 18, width: 8, height: 7 },
    buttonD: { left: 0, top: 25, width: 8, height: 8 },
    buttonV: { left: 0, top: 33, width: 8, height: 7 },
  },
  statusIndicator: { left: 26, top: 28, width: 9, height: 9 },
  time: {
    container: { left: 39, top: 26, width: 59, height: 13 },
    minusSign: { left: 32, top: 32, width: 5, height: 1 },
    minute1: { left: 48, top: 26, width: 9, height: 13 },
    minute2: { left: 60, top: 26, width: 9, height: 13 },
    second1: { left: 78, top: 26, width: 9, height: 13 },
    second2: { left: 90, top: 26, width: 9, height: 13 },
  },
  marquee: { position: 'absolute', left: 111, top: 27, width: 154, height: 6 },
  info: {
    kbps: { position: 'absolute', left: 111, top: 43, width: 15, height: 6 },
    khz: { position: 'absolute', left: 156, top: 43, width: 10, height: 6 },
    monoStereo: { position: 'absolute', left: 212, top: 41, width: 56, height: 12 },
    mono: { position: 'absolute', left: 0, top: 0, width: 27, height: 12 },
    stereo: { position: 'absolute', left: 27, top: 0, width: 29, height: 12 },
  },
  volume: {
    container: { left: 107, top: 57, width: 68, height: 13 },
    thumbWidth: 14,
    thumbHeight: 11,
    travelWidth: 50, // 68 - 14 - padding
  },
  balance: {
    container: { left: 177, top: 57, width: 38, height: 13 },
    thumbWidth: 14,
    thumbHeight: 11,
    travelWidth: 24, // 38 - 14
  },
  position: {
    container: { left: 16, top: 72, width: 248, height: 10 },
    thumbWidth: 29,
    thumbHeight: 10,
    travelWidth: 219, // 248 - 29
  },
  windows: {
    eq: { left: 219, top: 58, width: 23, height: 12 },
    playlist: { left: 242, top: 58, width: 23, height: 12 },
  },
  actions: {
    previous: { left: 16, top: 88, width: 23, height: 18 },
    play: { left: 39, top: 88, width: 23, height: 18 },
    pause: { left: 62, top: 88, width: 23, height: 18 },
    stop: { left: 85, top: 88, width: 23, height: 18 },
    next: { left: 108, top: 88, width: 22, height: 18 },
    eject: { left: 136, top: 89, width: 22, height: 16 },
  },
  shuffleRepeat: {
    shuffle: { left: 164, top: 89, width: 47, height: 15 },
    repeat: { left: 210, top: 89, width: 28, height: 15 },
  },
  shade: {
    previous: { left: 169, top: 2, width: 7, height: 10 },
    play: { left: 176, top: 2, width: 10, height: 10 },
    pause: { left: 186, top: 2, width: 9, height: 10 },
    stop: { left: 195, top: 2, width: 9, height: 10 },
    next: { left: 204, top: 2, width: 10, height: 10 },
    eject: { left: 215, top: 2, width: 10, height: 10 },
    position: { left: 226, top: 4, width: 17, height: 7 },
  },
} as const;
