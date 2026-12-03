/**
 * 冻结 API（WP00 写出可用的基础实现，WP09 只改内部，不要改函数签名）。
 *
 * toonMaterial({ map?, color?, shadeTint?, vertexColors?, transparent?, opacity?, side? })
 *   -> THREE.Material
 *
 * 公式（架构 §3.4，色彩空间在 WP09 理顺）：
 *   color = albedo * mix(shadeTint, 1, ramp(N·L) * shadow)
 * shadeTint 是 sRGB 字节比（palette.SHADE_TINT、亮面/暗面两个 hex 的比值）。
 * 混合在 sRGB 里做，再转回线性交给 colorspace_fragment，
 * 这样暗面输出的字节比就是传入的比值，不会在线性空间里被乘暗一档。
 *
 * 色阶比架构里的 smoothstep(0, 0.35) 更宽（-0.05..0.62），
 * 盒子和岩石的相邻面是柔和的明暗过渡，而不是一条硬切。
 * 两端仍饱和：顶面（N·L ≈ 0.75）全亮，背光面全暗。
 *
 * 实现说明：基于 MeshLambertMaterial，这样能接到方向光和阴影贴图。
 * onBeforeCompile 把出射光换成上面的公式。导出名字和参数不变。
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
  const tint = new THREE.Vector3(shadeTint[0], shadeTint[1], shadeTint[2]);
  mat.userData.shadeTint = shadeTint;
  mat.userData.shadeSpace = 'srgb';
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
      float toonRamp = smoothstep(-0.05, 0.62, toonNdL);
      float toonLit = clamp(toonRamp * getShadowMask(), 0.0, 1.0);
      vec3 toonSrgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(0.45454545));
      toonSrgb *= mix(uShadeTint, vec3(1.0), toonLit);
      vec3 outgoingLight = pow(max(toonSrgb, vec3(0.0)), vec3(2.2)) + totalEmissiveRadiance;
      `,
    )}`;
  };
  const key = `${shadeTint[0]},${shadeTint[1]},${shadeTint[2]}|${vertexColors ? 1 : 0}|${opacity}`;
  mat.customProgramCacheKey = () => `wp09-toon-srgb-${key}`;
  return mat;
}
