/**
 * OWNER: WP07 — paintCard(i, ctx, w, h, t)，i = 0..4。
 * t 留给卡内动画。骨架不画动画，只按 i 分发。
 */
import { paint as card0 } from './card0.js';
import { paint as card1 } from './card1.js';
import { paint as card2 } from './card2.js';
import { paint as card3 } from './card3.js';
import { paint as card4 } from './card4.js';

const CARDS = [card0, card1, card2, card3, card4];

export function paintCard(i, ctx, w, h, t) {
  const paint = CARDS[Math.max(0, Math.min(CARDS.length - 1, i | 0))];
  paint(ctx, w, h, t);
}
