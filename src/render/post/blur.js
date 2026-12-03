/**
 * OWNER: WP09
 * 结算页两遍可分离高斯。传入的半径现在就是高斯 σ（像素）；σ≈0 时只做居中放大（zoom）。
 * 采样在线性空间，写回 sRGB 目标时带 colorspace_fragment，和主拷贝一致。
 */

import * as THREE from 'three';

const MAX_TAPS = 33;

function gauss(sigma, x) {
  const s2 = sigma * sigma || 1;
  return Math.exp(-(x * x) / (2 * s2));
}

/**
 * @param {THREE.WebGLRenderer} renderer
 */
export function createBlur(renderer) {
  const scratch = new THREE.WebGLRenderTarget(4, 4, {
    samples: 0,
    depthBuffer: false,
    colorSpace: THREE.SRGBColorSpace,
  });
  scratch.texture.colorSpace = THREE.SRGBColorSpace;

  const weights = new Float32Array(MAX_TAPS);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uDir: { value: new THREE.Vector2(1, 0) },
      uTexel: { value: new THREE.Vector2(1 / 720, 1 / 1280) },
      uWeights: { value: weights },
      uTaps: { value: 1 },
      uZoom: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform vec2 uDir;
      uniform vec2 uTexel;
      uniform float uWeights[${MAX_TAPS}];
      uniform int uTaps;
      uniform float uZoom;
      varying vec2 vUv;
      void main() {
        vec2 uv = (vUv - 0.5) / max(uZoom, 1.0) + 0.5;
        vec4 color = texture2D(tDiffuse, uv) * uWeights[0];
        vec2 step = uDir * uTexel;
        for (int i = 1; i < ${MAX_TAPS}; i++) {
          if (i >= uTaps) break;
          color += texture2D(tDiffuse, uv + step * float(i)) * uWeights[i];
          color += texture2D(tDiffuse, uv - step * float(i)) * uWeights[i];
        }
        gl_FragColor = color;
      }
    `,
  });

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

  function kernel(sigmaPx) {
    const sigma = Math.max(0, sigmaPx);
    if (sigma < 0.35) {
      weights[0] = 1;
      for (let i = 1; i < MAX_TAPS; i += 1) weights[i] = 0;
      material.uniforms.uTaps.value = 1;
      material.uniforms.uTexel.value.set(1 / scratch.width, 1 / scratch.height);
      return 1;
    }
    // 3σ 支撑，抽头不够时拉开间距，避免旧的 7 抽头把 σ=11 截成半糊。
    const radius = Math.min(MAX_TAPS - 1, Math.max(1, Math.ceil(sigma * 3)));
    const spacing = Math.max(1, (sigma * 3) / radius);
    let sum = gauss(sigma, 0);
    weights[0] = sum;
    for (let i = 1; i <= radius; i += 1) {
      const w = gauss(sigma, i * spacing);
      weights[i] = w;
      sum += w * 2;
    }
    for (let i = 0; i <= radius; i += 1) weights[i] /= sum;
    for (let i = radius + 1; i < MAX_TAPS; i += 1) weights[i] = 0;
    material.uniforms.uTaps.value = radius + 1;
    material.uniforms.uTexel.value.set(spacing / scratch.width, spacing / scratch.height);
    return spacing;
  }

  return {
    resize(w, h) {
      if (scratch.width !== w || scratch.height !== h) scratch.setSize(w, h);
    },
    /**
     * 把 src 模糊并放大后画进 dst。zoom 只在第一遍采样时生效。
     * @param {THREE.Texture} src
     * @param {THREE.WebGLRenderTarget} dst
     * @param {number} sigmaPx 高斯 σ，像素
     * @param {number} zoom
     */
    apply(src, dst, sigmaPx, zoom) {
      this.resize(dst.width, dst.height);
      kernel(sigmaPx);
      const previous = renderer.getRenderTarget();
      const prevAuto = renderer.autoClear;
      renderer.autoClear = true;
      material.uniforms.tDiffuse.value = src;
      material.uniforms.uZoom.value = zoom > 0 ? zoom : 1;
      material.uniforms.uDir.value.set(1, 0);
      renderer.setRenderTarget(scratch);
      renderer.render(scene, camera);
      material.uniforms.tDiffuse.value = scratch.texture;
      material.uniforms.uZoom.value = 1;
      material.uniforms.uDir.value.set(0, 1);
      renderer.setRenderTarget(dst);
      renderer.render(scene, camera);
      renderer.setRenderTarget(previous);
      renderer.autoClear = prevAuto;
    },
  };
}
