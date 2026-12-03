/**
 * OWNER: WP11 — 整文件替换。
 * renderAudioWav() -> Promise<ArrayBuffer>，48 kHz 立体声 16-bit，时长默认 77.78s。
 * 骨架写出静音 WAV，只为把 __replica.renderAudioWav 的返回类型定下来。
 * 不要在截图路径里调用，缓冲大约 15 MB。
 */

import { AUDIO_DURATION } from '../config/units.js';

function writeString(view, offset, text) {
  for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
}

/**
 * @param {{ duration?: number, sampleRate?: number }} [opts]
 * @returns {Promise<ArrayBuffer>}
 */
export async function renderAudioWav({ duration = AUDIO_DURATION, sampleRate = 48000 } = {}) {
  const channels = 2;
  const samples = Math.max(1, Math.floor(duration * sampleRate));
  const dataBytes = samples * channels * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataBytes, true);
  return buffer;
}
