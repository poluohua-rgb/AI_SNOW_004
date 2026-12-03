/**
 * OWNER: WP09 会重写渲染管线。WP00 初版已经走完整路径：
 *   主场景 -> MSAA RT -> 叠加层（不清颜色、清深度）-> 画到画布。
 * 截图读的是这块画布，所以 HUD 必须画在叠加层里，不要用 HTML 盖在上面。
 *
 * createRenderer(canvas) -> { render(scene, camera, overlay), setPixelRatio, dom }
 * 回放和 capture 用 pixelRatio 1，画布缓冲就是 720×1280。
 * play 模式可以提到 devicePixelRatio，但不超过 2。布局仍是 720×1280 逻辑像素。
 */

import * as THREE from 'three';
import { HEX } from '../config/palette.js';
import { VIEW } from '../config/units.js';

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

  // MSAA 的颜色缓冲在第二次 render 时会被 resolve 丢掉，叠加层必须画到一张
  // 普通 RT 上：场景先进 msaa，再拷到 color，叠 HUD，最后把 color 画到画布。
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
  msaa.texture.colorSpace = THREE.SRGBColorSpace;
  color.texture.colorSpace = THREE.SRGBColorSpace;

  const blitCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const copyScene = new THREE.Scene();
  const copyMaterial = new THREE.MeshBasicMaterial({ map: msaa.texture, toneMapped: false, depthTest: false, depthWrite: false });
  copyScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMaterial));
  const blitScene = new THREE.Scene();
  const blitMaterial = new THREE.MeshBasicMaterial({ map: color.texture, toneMapped: false, depthTest: false, depthWrite: false });
  blitScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blitMaterial));

  let pixelRatio = 1;

  function resizeTarget() {
    const w = Math.round(VIEW.width * pixelRatio);
    const h = Math.round(VIEW.height * pixelRatio);
    if (msaa.width !== w || msaa.height !== h) {
      msaa.setSize(w, h);
      color.setSize(w, h);
    }
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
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
     * @param {{ scene: THREE.Scene, camera: THREE.Camera }} overlay
     */
    render(scene, camera, overlay) {
      renderer.setRenderTarget(msaa);
      renderer.setClearColor(HEX.snowShade, 1);
      renderer.autoClear = true;
      renderer.render(scene, camera);
      renderer.setRenderTarget(color);
      renderer.render(copyScene, blitCamera);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(overlay.scene, overlay.camera);
      renderer.autoClear = true;
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x000000, 1);
      renderer.render(blitScene, blitCamera);
    },
  };
}
