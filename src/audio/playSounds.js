const clips = {
  snip: { files: ['wheat-cut-a', 'wheat-cut-b'], gain: 0.50, gap: 0.14 },
  glassRoll: { files: ['glass-roll'], gain: 0.42, gap: 0.90 },
  glassCarry: { files: ['glass-pickup'], gain: 0.34, gap: 0.07 },
  baleCarry: { files: ['bale-pickup'], gain: 0.38, gap: 0.09 },
  balePlace: { files: ['bale-place'], gain: 0.42, gap: 0.08 },
  cashPickup: { files: ['cash-pickup'], gain: 0.22, gap: 0.075 },
  cashPayment: { files: ['cash-payment'], gain: 0.23, gap: 0.075 },
  register: { files: ['register'], gain: 0.56, gap: 0.40 },
};

export const MOWER_SAMPLE = 'mower-cut';
export const MOWER_LOOP_START = 0.68;
export const PLAY_SAMPLES = [...Object.values(clips).flatMap(({ files }) => files), MOWER_SAMPLE];
export const HELPER_GAIN = 0.56;

export function sampleFor(cue) {
  return clips[cue.voice];
}

export function spatialGain(listener, source, actorId) {
  const tier = actorId === 'helper1' || actorId === 'helper2' ? HELPER_GAIN : 1;
  if (!listener || !source) return tier;
  const distance = Math.hypot(listener[0] - source[0], listener[1] - source[1]);
  const falloff = Math.max(0, distance - 0.85) / 2.1;
  return tier / (1 + falloff * falloff);
}
