/**
 * OWNER: WP06。架构 §4.6 的 UI 绘制入口，WP09 / WP10 从这里引。实现分在同目录各文件里。
 *
 * paintPadFace(ctx, { icon, value, progress, occupied, done })   pad.js，贴图铺 PAD_DECAL.world 见方
 * paintZoneDecal(ctx, { kind, active, shape })                   zone.js，贴图尺寸用 zoneDecalSize(zone)
 * paintBubble(ctx, { state: 'want'|'done', progress, count })    bubble.js，贴图对应 BUBBLE_SIZE
 * paintHudIcon(ctx)                                               hud.js，贴到 HUD_LAYOUT.icon
 * paintHudCapsule(ctx)                                            hud.js，贴到 HUD_LAYOUT.capsule
 * paintWatermark(ctx)                                             watermark.js，贴到 WATERMARK_SPOTS
 * paintDigits(ctx, text, style)                                   HUD 数字，贴到 style.box ?? HUD_DIGIT_BOX
 *
 * 贴图画布多大都行：每个函数按画布尺寸把图形缩放到它对应的屏幕盒 / 地面尺寸。
 */

export { paintPadFace, PAD_DECAL, PAD_COLORS, PAD_VALUES, PAD_SCALE } from './pad.js';
export { paintZoneDecal, zoneDecalSize, perspectiveFactor, ZONE_DECAL, ZONE_COLORS } from './zone.js';
export { paintBubble, BUBBLE_SIZE } from './bubble.js';
export { paintHudIcon, paintHudCapsule, paintHud, HUD_LAYOUT, HUD_DIGIT_BOX } from './hud.js';
export { paintWatermark, WATERMARK_SIZE, WATERMARK_SPOTS } from './watermark.js';
export { drawDigits, digitsWidth } from './glyphs.js';

import { paintHudDigits } from './hud.js';

export function paintDigits(ctx, text, style = {}) {
  paintHudDigits(ctx, text, style);
}
