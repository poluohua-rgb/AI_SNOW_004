/**
 * OWNER: WP14 — 集成时重写本文件。骨架已经把模式、时钟、__replica 和各层接上。
 * 请保留 window.__replica 的五个方法（见 contracts.js 的 ReplicaApi）。
 *
 * 播放节拍用 rAF 的时间戳只决定“这一帧要跑几个 tick”。
 * 画面只依赖 world.t，不读 Date.now / performance.now / Math.random。
 */

import * as THREE from 'three';
import { CALIBRATION } from './config/calibration.js';
import { screenAxesToWorld } from './config/camera.js';
import { GAMEPLAY } from './config/gameplay.js';
import { END_TICK } from './config/units.js';
import { FixedClock } from './core/clock.js';
import { createWorld } from './sim/world.js';
import { loadTracks } from './timeline/loaders.js';
import { createRenderer } from './render/renderer.js';
import { createCameraRig } from './render/cameraRig.js';
import { createLighting } from './render/lighting.js';
import { createStage } from './render/views/stage.js';
import { createOverlay } from './ui/overlay.js';
import { createHud } from './ui/hud.js';
import { createWatermark } from './ui/watermark.js';
import { createBubbles } from './ui/bubbles.js';
import { loadFonts } from './ui/fonts.js';
import { createEndcard } from './endcard/endcard.js';
import { createKeyboard } from './input/keyboard.js';
import { axisPastDeadzone, createJoystick } from './input/joystick.js';
import { createAudioEngine } from './audio/engine.js';
import { renderAudioWav } from './audio/offline.js';
import { createDebugPanel } from './debug/panel.js';

function nextFrame() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

/**
 * @param {{ mode: string, t: number, speed: number, padQuirk: boolean, mute: boolean, debug: boolean, ref: string }} params
 */
export async function startApp(params) {
  const canvas = document.querySelector('#view');
  const errorBox = document.querySelector('#boot-error');
  let resolveReady;
  let rejectReady;
  const ready = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  try {
    const mode = params.mode === 'play' || params.mode === 'capture' ? params.mode : 'replay';
    const world = createWorld({ mode, padQuirk: params.padQuirk });
    world.tracks = await loadTracks(world.script);
    world.mode = mode;
    world.seek(Number.isFinite(params.t) ? params.t : 0);

    const view = createRenderer(canvas);
    if (mode === 'play') view.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new THREE.Scene();
    const rig = createCameraRig(CALIBRATION);
    const lighting = createLighting(scene, CALIBRATION);
    const stage = createStage(scene, world.layout);
    const overlay = createOverlay();
    overlay.setProjector((worldPos) => rig.project(worldPos));
    createHud(overlay);
    createWatermark(overlay);
    createBubbles(overlay);
    createEndcard(overlay);

    const keyboard = createKeyboard();
    const joystick = createJoystick(document.body, { enabled: mode !== 'capture' });
    const audio = createAudioEngine({
      muted: params.mute || mode === 'capture',
      scheduled: mode !== 'play',
    });
    audio.attach(world.bus);
    audio.seek(world.t);
    if (!audio.muted) {
      const bed = [...world.bus.log].reverse().find((entry) => entry.name === 'audio:bgm');
      if (bed) audio.onEvent(bed.name, bed.payload);
    }
    const unlockAudio = () => audio.unlock();
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    const clock = new FixedClock(world.hz);
    clock.mirror(world.tick);

    let playing = mode === 'replay';
    let takenOver = false;
    const endbar = document.querySelector('#endbar');

    function showEnd(on) {
      if (endbar) endbar.hidden = !on;
    }

    function readScreenAxis() {
      const joy = joystick.sample();
      if (joy.active && axisPastDeadzone(joy.axis)) return joy.axis;
      return keyboard.screenAxis();
    }

    function applyInput() {
      const screen = readScreenAxis();
      const mag = Math.hypot(screen[0], screen[1]);
      if (mode === 'replay' && playing && !takenOver && mag > 0.4) {
        takenOver = true;
        playing = false;
        world.mode = 'play';
        const hero = world.actor('hero');
        if (hero) hero.controller = 'input';
        showEnd(false);
      }
      if (world.mode === 'play') {
        world.command.axis = screenAxesToWorld(
          screen[0],
          screen[1],
          GAMEPLAY.moveSpeed,
          CALIBRATION.pitchDeg,
          CALIBRATION.yawDeg,
        );
      } else {
        world.command.axis = [0, 0];
      }
    }

    function draw() {
      if (world.mode !== 'play') rig.snap(world);
      lighting.update({ x: rig.target.x, z: rig.target.z });
      stage.sync(world);
      if (params.static) {
        scene.traverse((obj) => {
          const n = obj.name || '';
          if (n.startsWith('actor:') || n === 'items' || n.startsWith('wheat:') || n.startsWith('vfx')) obj.visible = false;
        });
      }
      if (params.only) {
        const names = new Set(params.only.split(','));
        const keep = new Set([scene]);
        scene.traverse((obj) => {
          if (obj.isLight || names.has(obj.name)) {
            let p = obj;
            while (p) { keep.add(p); p = p.parent; }
            obj.traverse((child) => keep.add(child));
          }
        });
        scene.traverse((obj) => {
          if (!keep.has(obj)) obj.visible = false;
          const n = obj.name || '';
          if (n.startsWith('cow-') || n.startsWith('chicken-')) obj.visible = false;
        });
      }
      overlay.update(world.t, world, rig.camera);
      view.render(scene, rig.camera, params.static ? null : overlay);
    }

    async function seek(time) {
      const hear = !audio.muted;
      audio.setMuted(true);
      world.seek(time);
      audio.setMuted(!hear);
      if (hear) {
        unlockAudio();
        const bed = [...world.bus.log].reverse().find((entry) => entry.name === 'audio:bgm');
        if (bed) audio.onEvent(bed.name, bed.payload);
      }
      clock.mirror(world.tick);
      audio.seek(world.t);
      draw();
      await nextFrame();
      await nextFrame();
    }

    async function stepFrames(n) {
      const frames = Math.max(0, n | 0);
      for (let i = 0; i < frames; i += 1) {
        for (let k = 0; k < 2 && world.tick < END_TICK; k += 1) world.step();
        clock.mirror(world.tick);
        draw();
        await nextFrame();
      }
    }

    const api = {
      ready: () => ready,
      seek,
      stepFrames,
      state: () => ({
        ...world.snapshot(),
        playing,
        takenOver,
      }),
      renderAudioWav: () => renderAudioWav({ duration: world.meta.audioDuration }),
    };
    window.__replica = api;

    const panel = params.debug
      ? createDebugPanel({ snapshot: () => api.state(), seek, ref: params.ref })
      : null;

    document.querySelector('#btn-replay')?.addEventListener('click', () => {
      takenOver = false;
      playing = true;
      world.mode = 'replay';
      const hero = world.actor('hero');
      if (hero) hero.controller = 'scripted';
      showEnd(false);
      seek(0);
    });
    document.querySelector('#btn-play')?.addEventListener('click', () => {
      takenOver = true;
      playing = false;
      world.mode = 'play';
      const hero = world.actor('hero');
      if (hero) hero.controller = 'input';
      showEnd(false);
      view.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    });

    await loadFonts();
    audio.setMuted(params.mute || mode === 'capture');
    draw();
    await nextFrame();
    resolveReady();

    let last = null;
    const speed = params.speed > 0 ? params.speed : 1;
    rig.snap(world);
    const loop = (now) => {
      const simulating = mode !== 'capture' && (playing || world.mode === 'play');
      if (simulating) {
        unlockAudio();
        if (last == null) last = now;
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        const steps = clock.consume(dt, playing ? speed : 1);
        for (let i = 0; i < steps; i += 1) {
          if (playing && world.mode !== 'play' && world.tick >= END_TICK) break;
          applyInput();
          world.step();
          if (world.mode === 'play') rig.followTick(world);
        }
        clock.mirror(world.tick);
        audio.setScheduled(world.mode !== 'play');
        audio.sync(world.t);
        if (playing && world.mode !== 'play' && world.tick >= END_TICK) {
          playing = false;
          showEnd(true);
        }
      }
      draw();
      panel?.update();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  } catch (error) {
    if (errorBox) {
      errorBox.hidden = false;
      errorBox.textContent = error?.stack || String(error);
    }
    rejectReady(error);
    throw error;
  }
}
