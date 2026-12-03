import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { CARD, CENTER2_REST, cardBoxes, centerOffset, slot } from '../../src/endcard/carousel.js';
import { endcardFlakes } from '../../src/endcard/snow.js';
import { GLOVE, handPosition } from '../../src/endcard/hand.js';
import { BADGE_CANVAS, BADGE_TEXT } from '../../src/endcard/art/badges.js';
import { BUTTON_CANVAS, BUTTON_TEXT } from '../../src/endcard/art/button.js';
import { DISCLAIMER_TEXT } from '../../src/endcard/art/disclaimer.js';
import { GLOVE_CANVAS } from '../../src/endcard/art/glove.js';
import { CARD_ART } from '../../src/endcard/art/iceFrame.js';
import { LOGO_CANVAS, LOGO_TEXT, visibleLetterCount } from '../../src/endcard/art/logo.js';
import { UI_BOX } from '../../src/config/units.js';
import { backgroundState } from '../../src/endcard/background.js';
import { CTA_BOX, DISCLAIMER, LOGO_BOX, endcardPose } from '../../src/endcard/pose.js';
import { BUBBLE_SIZE, HUD_DIGIT_BOX, HUD_LAYOUT, WATERMARK_SIZE, WATERMARK_SPOTS } from '../../src/textures/ui/paint.js';
import { BUBBLE_DONE_FRAMES } from '../../src/ui/bubbles.js';
import { FAMILIES } from '../../src/ui/fonts.js';
import { watermarkAlphas } from '../../src/ui/watermark.js';

function near(actual, expect, tol, label) {
  assert.ok(Math.abs(actual - expect) <= tol, `${label}: ${actual} vs ${expect}`);
}

test('HUD, watermark, and bubbles use the measured boxes', () => {
  assert.deepEqual(HUD_LAYOUT.bounds, { x: 28, y: 68, w: 162, h: 58 });
  assert.deepEqual(HUD_LAYOUT.capsule, { x: 76, y: 75, w: 112, h: 45 });
  assert.deepEqual(HUD_LAYOUT.icon, { x: 29, y: 72, w: 76, h: 45 });
  assert.deepEqual(HUD_DIGIT_BOX, { x: 104, y: 80, w: 82, h: 36 });
  assert.deepEqual(WATERMARK_SPOTS.left, { x: 44, y: 1152 });
  assert.deepEqual(WATERMARK_SPOTS.right, { x: 506, y: 1152 });
  assert.deepEqual(WATERMARK_SPOTS.leftLate, { x: 47, y: 1152 });
  assert.deepEqual(WATERMARK_SIZE, { w: 174, h: 56 });
  assert.equal(BUBBLE_SIZE.w, 88);
  assert.equal(BUBBLE_SIZE.h, 100);
  assert.equal(BUBBLE_DONE_FRAMES[0].scale, 1.09);
  assert.equal(BUBBLE_DONE_FRAMES.length, 4);
  const early = watermarkAlphas(2, 'left');
  assert.ok(early.left > 0.99 && early.right < 0.01);
  const mid = watermarkAlphas(25, 'right');
  assert.ok(mid.right > 0.99 && mid.left < 0.01);
  const late = watermarkAlphas(50, 'left');
  assert.ok(late.leftLate > 0.99 && late.right < 0.01);
  assert.equal(watermarkAlphas(73, 'none').left, 0);
});

test('endcard boxes stay within 2 px of the t73.50, t74.50, and t76.50 frames', () => {
  const rest = slot(0);
  near(rest.x, 236, 0.1, 'center x');
  near(rest.y, 302, 0.1, 'center y');
  near(rest.x + rest.w, 483, 0.1, 'center right');
  near(rest.y + rest.h, 736, 0.1, 'center bottom');
  near(slot(1).scale, 0.92, 0.001, 'next scale');
  near(slot(2).scale, 0.84, 0.001, 'outer scale');
  const right = slot(1);
  near(right.x + right.w, 611, 2, 'next right edge');
  const left = slot(-1);
  near(left.x, 111, 2, 'next left edge');
  const farRight = slot(2);
  near(farRight.x + farRight.w, 689, 2, 'outer right edge');
  const farLeft = slot(-2);
  near(farLeft.x, 33, 2, 'outer left edge');

  for (const [t, index] of [[73.5, 0], [74.5, 1]]) {
    const pose = endcardPose(t);
    near(pose.center, index, 0.001, `center ${t}`);
    const focus = pose.cards.find((card) => card.index === index);
    near(focus.x, CARD.x, 0.2, `card x ${t}`);
    near(focus.y, CARD.y, 0.2, `card y ${t}`);
    near(focus.w, CARD.w, 0.2, `card w ${t}`);
    near(focus.h, CARD.h, 0.2, `card h ${t}`);
  }
  const last = 2329 / 30;
  const endCenter = centerOffset(last);
  const prevCenter = centerOffset(2328 / 30);
  near(endCenter, 2 + 134 / 137, 0.002, 'swipe 3 has not settled at f2329');
  near(endCenter - prevCenter, 6 / 137, 0.004, 'swipe 3 speed at the last frame');
  assert.ok(centerOffset(77.5) < 2.5, `card 2 still in front at 77.50, center=${centerOffset(77.5)}`);
  assert.ok(centerOffset(2326 / 30) > 2.5, `card 3 in front at f2326, center=${centerOffset(2326 / 30)}`);
  const endPose = endcardPose(last);
  const card3 = endPose.cards.find((card) => card.index === 3);
  assert.ok(card3.x > CARD.x + 2, `card 3 still short of rest, x=${card3.x}`);
  assert.ok(centerOffset(77.667) < 2.99, 'the pose stays unfinished after the last frame');
  const rest2 = endcardPose(76.5);
  near(rest2.center, 2, 0.001, 'center 76.5');
  const card2 = rest2.cards.find((card) => card.index === 2);
  near(card2.x, 236 + 4 - 247 * 0.015, 0.3, 'card 2 x at 76.5');
  near(card2.w, 247 * CENTER2_REST.scale, 0.1, 'card 2 w at 76.5');
  near(card2.y + card2.h, 736 + 434 * 0.015 - 1, 0.3, 'card 2 bottom at 76.5');

  const full = endcardPose(73.5);
  near(full.logo.x, 148, 0.1, 'logo x');
  near(full.logo.y, 121, 0.1, 'logo y');
  near(full.logo.w, LOGO_BOX.w, 0.1, 'logo w');
  assert.ok(full.logo.alpha > 0.99);
  assert.ok(full.badges.left.alpha > 0.99);
  assert.ok(full.badges.right.alpha > 0.99);
  near(full.badges.left.x, 88, 0.1, 'badge left');
  near(full.badges.right.x, 400, 0.1, 'badge right');
  near(full.cta.x, CTA_BOX.x, 0.1, 'cta x');
  near(full.cta.y, 984, 0.1, 'cta y');
  near(full.cta.x + full.cta.w, 547, 0.1, 'cta right');
  assert.equal(full.cta.sweep, undefined);
  assert.equal(full.hand, null);
  assert.equal(DISCLAIMER, 'Not actual gameplay. Images for promotion purposes only.');

  const swipe1 = handPosition(74.5);
  const swipe2 = handPosition(76.5);
  assert.ok(swipe1 && swipe2);
  near(swipe1.x, swipe2.x, 0.1, 'glove x matches after each swipe');
  near(swipe1.x + 2.5, 153, 0.1, 'glove outline x');
  near(swipe1.y + 2.5, 676, 0.1, 'glove outline y');
  assert.equal(swipe1.pressed, false);
  assert.equal(handPosition(74.2).pressed, true);
  assert.equal(handPosition(76.1).pressed, true);
  assert.equal(handPosition(76.3).pressed, false);
  assert.ok(centerOffset(74.067) < 0.001, 'cards still on card 0 at f2222');
  assert.ok(centerOffset(74.2) > 0.15 && centerOffset(74.2) < 0.7);
  assert.ok(Math.abs(centerOffset(75.933) - 1) < 0.05, 'swipe 2 starts at f2278');
  assert.equal(cardBoxes(73.5).length, 5);
  const fanEdge = cardBoxes(2172 / 30).filter((card) => card.alpha > 0);
  const fanRight = Math.max(...fanEdge.map((card) => card.x + card.w));
  near(fanRight, 38, 3, 'f2172 fan right edge');

  const letterCounts = {
    2180: 1, 2181: 2, 2182: 3, 2183: 4, 2184: 5, 2185: 8, 2186: 9,
    2187: 12, 2188: 14, 2189: 15, 2190: 16, 2200: 16,
  };
  for (const [frame, count] of Object.entries(letterCounts)) {
    assert.equal(visibleLetterCount(Number(frame)), count, `letters at f${frame}`);
  }

  const entering = endcardPose(72.5);
  const enteringFocus = entering.cards.find((card) => card.index === 0);
  assert.ok(enteringFocus.x < CARD.x - 40, `cards fan in from the left, x=${enteringFocus.x}`);
  assert.ok(enteringFocus.x + enteringFocus.w > 80, 'the center card is already on screen at 72.50');
  near(backgroundState(2162 / 30).blurPx, 0, 0.001, 'sharp frame before blur');
  assert.equal(backgroundState(73.5).zoom, 1);
  near(backgroundState(72.1).blurPx, 0.6, 0.05, 'blur onset sigma');
  near(backgroundState(73.5).blurPx, 13.2, 0.05, 'steady blur sigma');
  assert.ok(endcardPose(72.8).logo.burst, 'logo snowflake burst at 72.8');
  assert.ok(endcardPose(73.5).cta.flash, 'button starburst at 73.5');
  const behind = endcardFlakes(74.8).filter((flake) => flake.layer === 'back');
  assert.ok(behind.length >= 10, 'large flakes sit behind the cards');
  assert.ok(endcardFlakes(74.8).filter((flake) => flake.layer === 'front').every((flake) => flake.alpha <= 0.25));

  const flakes = endcardFlakes(74.8);
  assert.equal(flakes.length, 14);
  const sizes = flakes.map((flake) => flake.size).sort((a, b) => a - b);
  near(sizes[0], 18, 0.1, 'smallest flake');
  near(sizes[6], 42, 0.1, 'median flake');
  near(sizes[13], 80, 0.1, 'largest flake');
  const later = endcardFlakes(75.0);
  let dy = 0;
  let dx = 0;
  let n = 0;
  for (let i = 0; i < flakes.length; i += 1) {
    const y = later[i].y - flakes[i].y;
    const x = later[i].x - flakes[i].x;
    if (y > 0 && y < 30 && Math.abs(x) < 20) {
      dy += y;
      dx += x;
      n += 1;
    }
  }
  assert.ok(n >= 10, `tracked flakes ${n}`);
  const vy = dy / n / 0.2;
  const vx = dx / n / 0.2;
  assert.ok(vy > 30 && vy < 100, `fall speed ${vy}`);
  assert.ok(vx > -5 && vx < 25, `drift ${vx}`);
  const pass = endcardFlakes(74.2).find((flake) => flake.variant === 3);
  assert.ok(pass && pass.size > 240, 'button flake uses the soft glow');
});

test('endcard art keeps the filmed text and covers each element box', () => {
  assert.equal(LOGO_TEXT, 'WHITEOUT SURVIVAL');
  assert.equal(BADGE_TEXT.no1, 'NO.1 WINTER THEME GAME');
  assert.equal(BADGE_TEXT['300m'], "300M PLAYER'S CHOICE");
  assert.equal(BUTTON_TEXT, 'PLAY NOW');
  assert.equal(DISCLAIMER_TEXT, DISCLAIMER);
  const inside = (outer, inner, label) => {
    assert.ok(outer.x <= inner.x && outer.y <= inner.y, `${label} top-left`);
    assert.ok(outer.x + outer.w >= inner.x + inner.w && outer.y + outer.h >= inner.y + inner.h, `${label} bottom-right`);
  };
  inside(LOGO_CANVAS, LOGO_BOX, 'logo');
  inside(BUTTON_CANVAS, CTA_BOX, 'button');
  inside(BADGE_CANVAS.no1, UI_BOX.badgeLeft, 'badge no1');
  inside(BADGE_CANVAS['300m'], UI_BOX.badgeRight, 'badge 300m');
  near(BUTTON_CANVAS.x + BUTTON_CANVAS.w / 2, CTA_BOX.x + CTA_BOX.w / 2, 0.01, 'button center x');
  near(BUTTON_CANVAS.y + BUTTON_CANVAS.h / 2, CTA_BOX.y + CTA_BOX.h / 2, 0.01, 'button center y');
  assert.ok(CARD_ART.x < 0 && CARD_ART.y < 0 && CARD_ART.x + CARD_ART.w > 248 && CARD_ART.y + CARD_ART.h > 434);
  assert.equal(GLOVE.w, GLOVE_CANVAS.w);
  assert.equal(GLOVE.h, GLOVE_CANVAS.h);
});

test('OFL fonts are packaged', () => {
  assert.equal(FAMILIES.display, 'Lilita One');
  assert.equal(FAMILIES.ui, 'Montserrat');
  for (const file of [
    'assets/fonts/LilitaOne-Regular.woff2',
    'assets/fonts/Montserrat-700.woff2',
    'assets/fonts/Montserrat-900.woff2',
    'LICENSES/LilitaOne-OFL.txt',
    'LICENSES/Montserrat-OFL.txt',
  ]) {
    const bytes = readFileSync(file);
    assert.ok(bytes.length > 400, file);
  }
  assert.match(readFileSync('LICENSES/LilitaOne-OFL.txt', 'utf8'), /SIL Open Font License/);
  assert.match(readFileSync('LICENSES/Montserrat-OFL.txt', 'utf8'), /SIL Open Font License/);
});
