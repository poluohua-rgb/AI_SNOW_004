/**
 * OWNER: WP11。原创乐谱。
 * 120 BPM，4/4，G 大调，8 小节，和弦 G–D–Em–C 各两小节。
 * 拍点比片头晚 0.183 秒，对齐原片低音每 0.5 秒一次的网格（12.683 秒落在第 25 拍）。
 * 旋律是写给这个循环的，不是原片曲调，也没有采样。
 */

export const BPM = 120;
/** 第一拍相对 t=0 的偏移，秒。 */
export const PHASE = 0.183;
export const BARS = 8;
export const BEATS_PER_BAR = 4;

const A4 = 440;
const SEMI = { C: -9, D: -7, E: -5, F: -4, 'F#': -3, G: -2, A: 0, B: 2 };

/** @param {string} name 如 'F#4' */
export function noteFreq(name) {
  const m = /^([A-G]#?)(\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  const semis = SEMI[m[1]] + (Number(m[2]) - 4) * 12;
  return A4 * 2 ** (semis / 12);
}

/** 扫弦用的和弦音，低到高。 */
export const CHORDS = Object.freeze({
  G: Object.freeze(['G3', 'B3', 'D4', 'G4']),
  D: Object.freeze(['D3', 'F#3', 'A3', 'D4']),
  Em: Object.freeze(['E3', 'G3', 'B3', 'E4']),
  C: Object.freeze(['C3', 'E3', 'G3', 'C4']),
});

/**
 * 每小节根音、五音，落在第 1、3 拍。
 * 音高留在和弦里。低音偏轻时加的是音量，不是再往上搬一个四度：
 * 搬高之后 40–220 Hz 的重心会冲到 130 Hz，原片这段是 108 Hz。
 */
export const BASS = Object.freeze({
  G: Object.freeze(['G2', 'D3']),
  D: Object.freeze(['D2', 'A2']),
  Em: Object.freeze(['E2', 'B2']),
  C: Object.freeze(['C2', 'G2']),
});

export const PROGRESSION = Object.freeze(['G', 'D', 'Em', 'C']);

/**
 * 8 小节 × 8 个八分音符。null 是休止。
 * 走向是自己起的：五音跳进，落到主音，不跟着任何现成曲子。
 */
export const MELODY = Object.freeze([
  'D5', 'E5', null, 'B4', 'D5', null, 'A4', 'G4',
  'B4', null, 'D5', 'B4', 'A4', null, 'G4', null,
  'A4', 'B4', null, 'F#4', 'A4', null, 'E4', 'D4',
  'F#4', null, 'A4', null, 'F#4', 'E4', 'D4', null,
  'B4', 'D5', 'E5', null, 'D5', 'B4', 'G4', null,
  'E4', 'G4', 'B4', null, 'D5', null, 'B4', 'G4',
  'E5', 'D5', 'C5', null, 'E5', 'G5', 'E5', null,
  'D5', 'B4', 'G4', 'A4', 'B4', null, 'G4', null,
]);

/** 第 bar 小节（0 起）的和弦名。两小节换一次。 */
export function chordAtBar(bar) {
  const slot = Math.floor((((bar % BARS) + BARS) % BARS) / 2);
  return PROGRESSION[slot];
}
