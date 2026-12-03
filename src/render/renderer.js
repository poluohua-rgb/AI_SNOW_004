/**
 * OWNER: WP09
 * 主场景 -> MSAA RT -> 叠加层 -> 画布。
 * 结算页：第一次进入时抓住当时的整帧（含 HUD 和水印，不含结算层），
 * 之后只把这张冻结帧做可分离高斯并居中放大，再把结算层锐利地画上去。
 * 回放连续播过结算点时，冻结的就是那个时刻的画面。
 * 直接 seek 到结算之后会用当前姿态抓一张；若之后又经过结算起点，会换成那一帧。
 *
 * createRenderer(canvas) -> { render(scene, camera, overlay), setPixelRatio, dom }
 * scene.userData.fx = { freeze, t0, blurPx, zoom } 由 stage 写入。没有 fx 时走实时路径。
 */

import * as THREE from 'three';
import { HEX } from '../config/palette.js';
import { VIEW } from '../config/units.js';
import { createBlur } from './post/blur.js';
import { attachSnow } from './vfx/snow.js';

/**
 * @param {HTMLCanvasElement} canvas
 */
export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(HEX.snowShade, 1);
  renderer.setPixelRatio(1);
  renderer.setSize(VIEW.width, VIEW.height, false);
  renderer.info.autoReset = false;

  const msaa = new THREE.WebGLRenderTarget(VIEW.width, VIEW.height, {
    samples: 4,
    colorSpace: THREE.SRGBColorSpace,
    depthBuffer: true,
  });
  const color = new THREE.WebGLRenderTarget(VIEW.width, VIEW.height, {
    samples: 0,
    colorSpace: THREE.SRGBColorSpace,
    depthBuffer: true,
  });
  const plate = new THREE.WebGLRenderTarget(VIEW.width, VIEW.height, {
    samples: 0,
    colorSpace: THREE.SRGBColorSpace,
    depthBuffer: false,
  });
  msaa.texture.colorSpace = THREE.SRGBColorSpace;
  color.texture.colorSpace = THREE.SRGBColorSpace;
  plate.texture.colorSpace = THREE.SRGBColorSpace;

  const blitCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const copyScene = new THREE.Scene();
  const copyMaterial = new THREE.MeshBasicMaterial({ map: msaa.texture, toneMapped: false, depthTest: false, depthWrite: false });
  copyScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMaterial));
  const blitScene = new THREE.Scene();
  const blitMaterial = new THREE.MeshBasicMaterial({ map: color.texture, toneMapped: false, depthTest: false, depthWrite: false });
  blitScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blitMaterial));
  const plateBlit = new THREE.MeshBasicMaterial({ map: plate.texture, toneMapped: false, depthTest: false, depthWrite: false });

  const blur = createBlur(renderer);
  let pixelRatio = 1;
  let snowReady = false;
  /** @type {{ t0: number, faithful: boolean } | null} */
  let held = null;

  function resizeTarget() {
    const w = Math.round(VIEW.width * pixelRatio);
    const h = Math.round(VIEW.height * pixelRatio);
    if (msaa.width !== w || msaa.height !== h) {
      msaa.setSize(w, h);
      color.setSize(w, h);
      plate.setSize(w, h);
      blur.resize(w, h);
      held = null;
    }
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
  }

  function present() {
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 1);
    renderer.autoClear = true;
    renderer.render(blitScene, blitCamera);
  }

  function renderLive(scene, camera, overlay) {
    renderer.setRenderTarget(msaa);
    renderer.setClearColor(HEX.snowShade, 1);
    renderer.autoClear = true;
    renderer.render(scene, camera);
    renderer.setRenderTarget(color);
    renderer.render(copyScene, blitCamera);
    renderer.autoClear = false;
    renderer.clearDepth();
    if (overlay?.scene && overlay?.camera) renderer.render(overlay.scene, overlay.camera);
    renderer.autoClear = true;
    present();
  }

  function endcardObject(overlay) {
    return overlay?.scene?.getObjectByName?.('endcard') ?? null;
  }

  function capturePlate(scene, camera, overlay) {
    const card = endcardObject(overlay);
    const cardWas = card ? card.visible : true;
    if (card) card.visible = false;
    renderer.setRenderTarget(msaa);
    renderer.setClearColor(HEX.snowShade, 1);
    renderer.autoClear = true;
    renderer.render(scene, camera);
    copyMaterial.map = msaa.texture;
    renderer.setRenderTarget(plate);
    renderer.render(copyScene, blitCamera);
    renderer.autoClear = false;
    renderer.clearDepth();
    if (overlay?.scene && overlay?.camera) renderer.render(overlay.scene, overlay.camera);
    if (card) card.visible = cardWas;
    copyMaterial.map = msaa.texture;
  }

  function renderFrozen(scene, camera, overlay, fx) {
    const near = Number.isFinite(fx.t0) && Math.abs((fx.now ?? fx.t0) - fx.t0) <= 1 / 30;
    if (!held || held.t0 !== fx.t0 || (near && !held.faithful)) {
      capturePlate(scene, camera, overlay);
      held = { t0: fx.t0, faithful: near };
    }
    blur.apply(plate.texture, color, fx.blurPx ?? 0, fx.zoom ?? 1);
    const card = endcardObject(overlay);
    if (card && overlay.camera) {
      const hidden = [];
      for (const child of overlay.scene.children) {
        if (child !== card && child.visible) {
          child.visible = false;
          hidden.push(child);
        }
      }
      card.visible = true;
      renderer.setRenderTarget(color);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(overlay.scene, overlay.camera);
      for (const child of hidden) child.visible = true;
    }
    renderer.autoClear = true;
    present();
  }

  function publishStats() {
    if (typeof window === 'undefined') return;
    window.__renderStats = {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    };
  }

  return {
    renderer,
    dom: canvas,
    /** 逻辑像素 720×1280。capture / replay 必须保持 1。 */
    setPixelRatio(next) {
      pixelRatio = Math.max(1, Math.min(2, next || 1));
      resizeTarget();
    },
    /**
     * @param {THREE.Scene} scene
     * @param {THREE.Camera} camera
     * @param {{ scene: THREE.Scene, camera: THREE.Camera, addLayer?: Function }} overlay
     */
    render(scene, camera, overlay) {
      renderer.info.reset();
      if (!snowReady && overlay && typeof overlay.addLayer === 'function') {
        attachSnow(overlay);
        snowReady = true;
      }
      const fx = scene?.userData?.fx;
      if (fx?.freeze) renderFrozen(scene, camera, overlay, fx);
      else {
        held = null;
        renderLive(scene, camera, overlay);
      }
      publishStats();
    },
  };
}
