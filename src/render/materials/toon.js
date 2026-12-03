/**
 * 冻结 API（WP00 写出可用的基础实现，WP09 只改内部，不要改函数签名）。
 *
 * toonMaterial({ map?, color?, shadeTint?, vertexColors?, transparent?, opacity?, side? })
 *   -> THREE.Material
 *
 * 公式（架构 §3.4）：
 *   color = albedo * mix(shadeTint, 1, ramp(N·L) * shadow)
 *   ramp = smoothstep(0.0, 0.35, N·L)
 * shadeTint 缺省是偏冷的 (0.78, 0.80, 0.86)。按表面改用 palette.SHADE_TINT。
 *
 * 实现说明：基于 MeshLambertMaterial，这样能接到方向光和阴影贴图。
 * onBeforeCompile 把出射光换成上面的公式。WP09 可以换成自己的 ShaderMaterial，
 * 只要导出名字和参数不变。
 */

import * as THREE from 'three';
import { HEX, SHADE_TINT } from '../../config/palette.js';

const OUTGOING = 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;';

// Lambert 的片元着色器没有 getShadowMask（那是阴影材质才带的）。
// 方向光的阴影函数和 uniform 已经在 shadowmap_pars_fragment 里，这里补上同名函数。
const SHADOW_MASK_FN = `
float getShadowMask() {
  float shadow = 1.0;
  #ifdef USE_SHADOWMAP
  #if NUM_DIR_LIGHT_SHADOWS > 0
  DirectionalLightShadow directionalLight;
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
    directionalLight = directionalLightShadows[ i ];
    shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
  }
  #pragma unroll_loop_end
  #endif
  #endif
  return shadow;
}
`;

/**
 * @param {object} [opts]
 * @param {THREE.Texture|null} [opts.map]
 * @param {string|number} [opts.color] '#RRGGBB' 或 THREE 颜色
 * @param {readonly number[]} [opts.shadeTint] 长度 3
 * @param {boolean} [opts.vertexColors]
 * @param {boolean} [opts.transparent]
 * @param {number} [opts.opacity]
 * @param {THREE.Side} [opts.side]
 */
export function toonMaterial({
  map = null,
  color = HEX.white,
  shadeTint = SHADE_TINT.default,
  vertexColors = false,
  transparent = false,
  opacity = 1,
  side = THREE.FrontSide,
} = {}) {
  const mat = new THREE.MeshLambertMaterial({
    map,
    color,
    vertexColors,
    transparent: transparent || opacity < 1,
    opacity,
    side,
  });
  const tint = new THREE.Color().setRGB(
    shadeTint[0],
    shadeTint[1],
    shadeTint[2],
    THREE.LinearSRGBColorSpace,
  );
  mat.userData.shadeTint = shadeTint;
  mat.userData.isToon = true;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uShadeTint = { value: tint };
    if (!shader.fragmentShader.includes(OUTGOING)) return;
    shader.fragmentShader = `uniform vec3 uShadeTint;\n${shader.fragmentShader
      .replace('void main()', `${SHADOW_MASK_FN}\nvoid main()`)
      .replace(
      OUTGOING,
      `
      float toonNdL = 0.0;
      #if NUM_DIR_LIGHTS > 0
        toonNdL = dot(normalize(geometryNormal), directionalLights[0].direction);
      #endif
      float toonRamp = smoothstep(0.0, 0.35, toonNdL);
      float toonLit = clamp(toonRamp * getShadowMask(), 0.0, 1.0);
      vec3 outgoingLight = diffuseColor.rgb * mix(uShadeTint, vec3(1.0), toonLit) + totalEmissiveRadiance;
      `,
    )}`;
  };
  const key = `${shadeTint[0]},${shadeTint[1]},${shadeTint[2]}|${vertexColors ? 1 : 0}|${opacity}`;
  mat.customProgramCacheKey = () => `wp00-toon-${key}`;
  return mat;
}
