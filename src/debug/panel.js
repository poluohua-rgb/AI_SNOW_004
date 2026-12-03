/**
 * OWNER: WP00。调试面板：时间拖动、参考帧洋葱皮、状态。
 * 用 ?debug=1 打开。参考帧用 ?ref=<目录 URL>，按当前时间找 tNN.NNs.png。
 * 面板是 HTML，不画进 WebGL 画布，截图只截 canvas 时不会被拍进去。
 */

import { DURATION, frameFileName } from '../config/units.js';

/**
 * @param {object} opts
 * @param {() => object} opts.snapshot
 * @param {(t: number) => Promise<void>} opts.seek
 * @param {string} [opts.ref]
 */
export function createDebugPanel({ snapshot, seek, ref = '' }) {
  const root = document.createElement('div');
  root.id = 'debug-panel';
  root.innerHTML = `
    <style>
      #debug-panel { position: fixed; left: 8px; right: 8px; top: 8px; z-index: 20;
        background: rgba(0,0,0,.72); color: #fff; font: 12px/1.4 ui-monospace, monospace;
        padding: 8px; border-radius: 8px; }
      #debug-panel input[type="range"] { width: 100%; }
      #debug-panel .row { display: flex; gap: 8px; align-items: center; }
      #ref-onion { position: fixed; inset: 0; margin: auto; pointer-events: none; z-index: 4;
        object-fit: contain; }
    </style>
    <div class="row"><span id="debug-readout"></span></div>
    <input id="debug-time" type="range" min="0" max="${DURATION}" step="0.0167" value="0" />
    <div class="row">
      <label>洋葱 <input id="debug-opacity" type="range" min="0" max="1" step="0.05" value="0.45" /></label>
    </div>
  `;
  document.body.append(root);
  const onion = document.createElement('img');
  onion.id = 'ref-onion';
  onion.alt = '';
  onion.hidden = true;
  document.body.append(onion);
  const slider = root.querySelector('#debug-time');
  const readout = root.querySelector('#debug-readout');
  const opacity = root.querySelector('#debug-opacity');
  let dragging = false;
  slider.addEventListener('pointerdown', () => {
    dragging = true;
  });
  slider.addEventListener('input', () => {
    seek(Number(slider.value));
  });
  slider.addEventListener('pointerup', () => {
    dragging = false;
  });
  opacity.addEventListener('input', () => {
    onion.style.opacity = opacity.value;
  });
  onion.style.opacity = opacity.value;

  return {
    update() {
      const state = snapshot();
      if (!dragging) slider.value = String(state.t);
      readout.textContent = `t=${state.t.toFixed(3)} tick=${state.tick} hud=${state.hud} hash=${state.hash} tool=${state.hero?.tool ?? '-'} ${state.fallbackTracks ? 'fallback-track' : 'video-track'}`;
      if (!ref) {
        onion.hidden = true;
        return;
      }
      const name = frameFileName(Math.round(state.t * 2) / 2);
      const url = `${ref.replace(/\/$/, '')}/${name}`;
      if (onion.dataset.src !== url) {
        onion.dataset.src = url;
        onion.src = url;
      }
      onion.hidden = false;
    },
  };
}
