/**
 * OWNER: WP09
 * 工具显示：视频里镰刀 / 割草器只在麦田里拿出来（t02.50、t20.50、t48.50），
 * 田外双手空着（t13.00、t58.50）。sim 目前只要有工具就 toolDeployed = true、移动就报 harvest，
 * 这里按演员或刀盘是否在麦田里决定显示工具与否，并把姿态改回 run / idle。
 * 只读 world，不写回。
 */

import { actorInField } from '../../sim/wheat.js';
import { toolHeadOffset } from '../../models/characters/tools.js';

const MOVING = 0.15;

/**
 * @returns {{ tool: 'none'|'scythe3'|'mower4', mode: string }}
 */
export function toolView(world, actor) {
  const kind = actor.tool;
  const mode = actor.anim?.mode ?? 'idle';
  const moving = (actor.anim?.speed ?? 0) > MOVING;
  const hasTool = actor.toolDeployed && (kind === 'scythe3' || kind === 'mower4');
  if (!hasTool) return { tool: 'none', mode: mode === 'harvest' ? (moving ? 'run' : 'idle') : mode };
  const [reach] = toolHeadOffset(kind, actor.body);
  const head = { pos: [actor.pos[0] + Math.sin(actor.facing) * reach, actor.pos[1] + Math.cos(actor.facing) * reach] };
  const inField = actorInField(world, actor) || actorInField(world, head);
  if (!inField) return { tool: 'none', mode: mode === 'harvest' ? (moving ? 'run' : 'idle') : mode };
  if (mode === 'run' || mode === 'harvest') return { tool: kind, mode: 'harvest' };
  return { tool: 'none', mode };
}
