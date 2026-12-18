// Moonlit Harbor Duel — Pure HTML5 Canvas 2D renderer, layout geometry, card art, and overlays.

import { CARD_BY_ID, KEYWORDS, SUITS, hasKeyword } from './cards.js';
import {
  MAX_ENERGY,
  canPlayCard,
  getEffectiveCost,
  getValidAttackTargets,
  hasAnyPlayerAction,
  isComboDiscounted,
} from './state.js';

export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;

const FONT_DISPLAY = '"Georgia", "Palatino Linotype", "Times New Roman", serif';
const FONT_UI = '"Trebuchet MS", "Segoe UI", system-ui, -apple-system, sans-serif';

// Deterministic starfield for the moonlit sky
const STARS = (() => {
  const list = [];
  let s = 0x51a7c3d1;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 64; i++) {
    const x = 18 + rand() * (LOGICAL_W - 36);
    const y = 10 + rand() * 235;
    if (Math.hypot(x - 924, y - 104) < 58) continue;
    list.push({
      x,
      y,
      r: 0.7 + rand() * 1.55,
      phase: rand() * Math.PI * 2,
      speed: 0.8 + rand() * 1.6,
      tint: i % 5 === 0 ? '#fde68a' : i % 3 === 0 ? '#bae6fd' : '#e2e8f0',
    });
  }
  return list;
})();

// ---------------------------------------------------------------------------
// Shared Layout & Hitbox Geometry (used identically by render.js and main.js)
// ---------------------------------------------------------------------------

export function getHeroPanelRect(side) {
  return side === 'ai'
    ? { x: 16, y: 10, w: 282, h: 86, cx: 157, cy: 53, portraitX: 58, portraitY: 53 }
    : { x: 14, y: 492, w: 184, h: 216, cx: 106, cy: 540, portraitX: 56, portraitY: 536 };
}

export function getDeckRect(side) {
  return side === 'ai'
    ? { x: 1068, y: 54, w: 92, h: 36, cx: 1114, cy: 72 }
    : { x: 1090, y: 596, w: 82, h: 104, cx: 1131, cy: 648 };
}

export function getDiscardRect(side) {
  return side === 'ai'
    ? { x: 1168, y: 54, w: 96, h: 36, cx: 1216, cy: 72 }
    : { x: 1182, y: 596, w: 82, h: 104, cx: 1223, cy: 648 };
}

export function getEndTurnRect() {
  return { x: 1090, y: 504, w: 174, h: 74 };
}

export function getTopButtonRects() {
  return {
    help: { x: 978, y: 12, w: 88, h: 34 },
    mute: { x: 1074, y: 12, w: 88, h: 34 },
    restart: { x: 1170, y: 12, w: 94, h: 34 },
  };
}

export function getTitleButtonRects() {
  return {
    calm: { x: 356, y: 556, w: 266, h: 78 },
    stormy: { x: 658, y: 556, w: 266, h: 78 },
    help: { x: 1072, y: 18, w: 90, h: 36 },
    mute: { x: 1170, y: 18, w: 90, h: 36 },
  };
}

export function getEndScreenButtonRects() {
  return {
    playAgain: { x: 422, y: 506, w: 236, h: 62 },
    title: { x: 682, y: 506, w: 176, h: 62 },
  };
}

export function getHelpCloseRect() {
  const modal = { x: 204, y: 78, w: 872, h: 564 };
  return { modal, x: modal.x + modal.w - 46, y: modal.y + 16, w: 32, h: 32 };
}

export function getBoardCardRects(side, board) {
  const w = 132;
  const h = 148;
  const gap = 18;
  const totalW = board.length > 0 ? board.length * w + (board.length - 1) * gap : 0;
  const startX = Math.round(LOGICAL_W / 2 - totalW / 2);
  const y = side === 'ai' ? 110 : 322;
  return board.map((unit, index) => {
    const x = startX + index * (w + gap);
    return { unit, index, x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  });
}

export function getBoardSlotCenter(side, index, count) {
  const n = Math.max(1, count);
  const w = 132;
  const h = 148;
  const gap = 18;
  const startX = Math.round(LOGICAL_W / 2 - (n * w + (n - 1) * gap) / 2);
  const y = side === 'ai' ? 110 : 322;
  return { x: startX + index * (w + gap) + w / 2, y: y + h / 2 };
}

function handStep(count, w = 142) {
  if (count <= 1) return w;
  if (count <= 5) return w + 10;
  if (count === 6) return w + 4;
  return Math.floor((872 - w) / (count - 1));
}

export function getHandCardRects(hand, hoverLiftMap = null, pendingSpellUid = null) {
  const count = hand.length;
  const w = 142;
  const h = 204;
  const step = handStep(count, w);
  const totalW = count > 0 ? (count - 1) * step + w : 0;
  const startX = Math.round(LOGICAL_W / 2 - totalW / 2);
  const baseY = 502;
  return hand.map((card, index) => {
    const hoverAmt = hoverLiftMap ? (hoverLiftMap.get(card.uid) ?? 0) : 0;
    const lift = Math.max(hoverAmt * 26, pendingSpellUid === card.uid ? 22 : 0);
    const x = startX + index * step;
    const y = baseY - lift;
    return { card, index, x, y, baseY, w, h, lift, cx: x + w / 2, cy: y + h / 2 };
  });
}

export function getHandSlotCenter(side, index, count) {
  const n = Math.max(1, count);
  if (side === 'ai') {
    const w = 62;
    const step = n <= 5 ? 56 : Math.min(54, Math.floor(390 / Math.max(1, n - 1)));
    const startX = Math.round(LOGICAL_W / 2 - ((n - 1) * step + w) / 2);
    return { x: startX + index * step + w / 2, y: 44 };
  }
  const w = 142;
  const step = handStep(n, w);
  const startX = Math.round(LOGICAL_W / 2 - ((n - 1) * step + w) / 2);
  return { x: startX + index * step + w / 2, y: 604 };
}

export function getOpponentHandRects(count) {
  const w = 62;
  const h = 84;
  const step = count <= 5 ? 56 : Math.min(52, Math.floor(380 / Math.max(1, count - 1)));
  const startX = Math.round(LOGICAL_W / 2 - ((count - 1) * step + w) / 2);
  const mid = (count - 1) / 2;
  return Array.from({ length: count }, (_, i) => {
    const offset = i - mid;
    return { index: i, x: startX + i * step, y: 2 + Math.abs(offset) * 2.5, w, h, angle: offset * 0.032 };
  });
}

// ---------------------------------------------------------------------------
// Compact Canvas Primitives
// ---------------------------------------------------------------------------

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function box(ctx, x, y, w, h, r, fill, stroke = null, lw = 1.5) {
  roundRectPath(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function dot(ctx, x, y, r, fill, stroke = null, lw = 1.5) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function poly(ctx, pts, fill, stroke = null, lw = 2) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function vGrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function drawText(ctx, text, x, y, font, fill, align = 'center', stroke = null, lw = 4) {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function fitText(ctx, text, maxWidth, baseSize, minSize, weight = '800', family = FONT_UI) {
  let size = baseSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 0.5;
  }
  ctx.font = `${weight} ${minSize}px ${family}`;
  return minSize;
}

function wrapLines(ctx, text, maxWidth) {
  const lines = [];
  let cur = '';
  for (const w of text.split(' ')) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) cur = test;
    else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// Suit Emblems & Lantern Icon
// ---------------------------------------------------------------------------

export function drawSuitIcon(ctx, suitId, cx, cy, r) {
  const suit = SUITS[suitId] ?? SUITS.tide;
  ctx.save();
  ctx.translate(cx, cy);
  if (suitId === 'tide') {
    ctx.fillStyle = suit.color;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, r * 0.45);
    ctx.bezierCurveTo(-r * 0.78, -r * 0.65, r * 0.2, -r * 0.92, r * 0.68, -r * 0.25);
    ctx.bezierCurveTo(r * 0.28, -r * 0.38, -r * 0.08, -r * 0.08, r * 0.14, r * 0.2);
    ctx.bezierCurveTo(r * 0.42, r * 0.22, r * 0.68, r * 0.14, r * 0.86, r * 0.45);
    ctx.bezierCurveTo(r * 0.35, r * 0.78, -r * 0.35, r * 0.78, -r * 0.85, r * 0.45);
    ctx.fill();
    dot(ctx, r * 0.44, -r * 0.54, r * 0.17, suit.accent);
  } else if (suitId === 'ember') {
    ctx.fillStyle = suit.color;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.92);
    ctx.bezierCurveTo(r * 0.56, -r * 0.38, r * 0.82, r * 0.12, r * 0.52, r * 0.62);
    ctx.bezierCurveTo(r * 0.26, r * 0.92, -r * 0.26, r * 0.92, -r * 0.52, r * 0.62);
    ctx.bezierCurveTo(-r * 0.82, r * 0.12, -r * 0.42, -r * 0.28, -r * 0.16, -r * 0.45);
    ctx.bezierCurveTo(-r * 0.2, -r * 0.66, -r * 0.08, -r * 0.82, 0, -r * 0.92);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.28);
    ctx.bezierCurveTo(r * 0.3, r * 0.05, r * 0.28, r * 0.55, 0, r * 0.65);
    ctx.bezierCurveTo(-r * 0.28, r * 0.55, -r * 0.3, r * 0.05, 0, -r * 0.28);
    ctx.fill();
  } else if (suitId === 'gale') {
    ctx.lineCap = 'round';
    ctx.strokeStyle = suit.color;
    ctx.lineWidth = Math.max(2, r * 0.26);
    ctx.beginPath();
    ctx.moveTo(-r * 0.78, r * 0.12);
    ctx.bezierCurveTo(-r * 0.2, -r * 0.32, r * 0.32, -r * 0.1, r * 0.58, -r * 0.48);
    ctx.arc(r * 0.36, -r * 0.56, r * 0.22, 0.2, Math.PI * 1.35, true);
    ctx.stroke();
    ctx.strokeStyle = suit.accent;
    ctx.lineWidth = Math.max(1.8, r * 0.22);
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.56);
    ctx.bezierCurveTo(0, r * 0.18, r * 0.46, r * 0.44, r * 0.72, r * 0.16);
    ctx.stroke();
    dot(ctx, -r * 0.44, -r * 0.48, r * 0.14, '#ffffff');
  } else {
    ctx.strokeStyle = suit.color;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, r * 0.24);
    dot(ctx, 0, -r * 0.62, r * 0.22, null, suit.color, ctx.lineWidth);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.38); ctx.lineTo(0, r * 0.7);
    ctx.moveTo(-r * 0.42, -r * 0.18); ctx.lineTo(r * 0.42, -r * 0.18);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, r * 0.14, r * 0.62, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
    dot(ctx, 0, r * 0.68, r * 0.15, suit.accent);
  }
  ctx.restore();
}

function drawLanternIcon(ctx, cx, cy, r, lit = true, glowColor = '#fbbf24') {
  ctx.save();
  ctx.translate(cx, cy);
  if (lit) {
    const aura = ctx.createRadialGradient(0, r * 0.05, r * 0.1, 0, r * 0.05, r * 1.45);
    aura.addColorStop(0, 'rgba(254, 240, 138, 0.75)');
    aura.addColorStop(0.55, 'rgba(251, 191, 36, 0.24)');
    aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
    dot(ctx, 0, r * 0.05, r * 1.45, aura);
  }
  ctx.strokeStyle = lit ? '#f59e0b' : '#64748b';
  ctx.lineWidth = Math.max(1.4, r * 0.16);
  ctx.beginPath();
  ctx.arc(0, -r * 0.72, r * 0.22, Math.PI, Math.PI * 2);
  ctx.stroke();

  poly(ctx, [[-r * 0.54, -r * 0.34], [r * 0.54, -r * 0.34], [r * 0.34, -r * 0.62], [-r * 0.34, -r * 0.62]], lit ? '#b45309' : '#334155');
  poly(
    ctx,
    [[-r * 0.44, -r * 0.34], [r * 0.44, -r * 0.34], [r * 0.34, r * 0.52], [-r * 0.34, r * 0.52]],
    lit ? glowColor : 'rgba(30, 41, 59, 0.75)',
    lit ? '#fde68a' : '#475569',
    Math.max(1.2, r * 0.14),
  );
  if (lit) {
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.08, r * 0.19, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = lit ? '#92400e' : '#334155';
  ctx.fillRect(-r * 0.44, r * 0.52, r * 0.88, r * 0.24);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Custom Canvas Card Illustrations (all 18 card art keys)
// ---------------------------------------------------------------------------

function drawCardArt(ctx, artId, suitId, x, y, w, h) {
  const suit = SUITS[suitId] ?? SUITS.tide;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 7);
  ctx.clip();

  ctx.fillStyle = vGrad(ctx, y, y + h, [[0, '#071124'], [0.62, suit.tint], [1, suit.deep]]);
  ctx.fillRect(x, y, w, h);

  const glow = ctx.createRadialGradient(x + w * 0.52, y + h * 0.42, 4, x + w * 0.52, y + h * 0.42, w * 0.52);
  glow.addColorStop(0, suit.glow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);

  ctx.translate(x + w / 2, y + h / 2);
  const s = Math.min(w, h) / 64;
  ctx.scale(s, s);

  switch (artId) {
    case 'crab': {
      ctx.fillStyle = 'rgba(15, 76, 92, 0.7)';
      ctx.fillRect(-62, 16, 124, 22);
      ctx.strokeStyle = '#14b8a6';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (const d of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(d * 16, 4 + i * 5);
          ctx.lineTo(d * (28 + i * 3), 10 + i * 5);
          ctx.lineTo(d * (34 + i * 2), 20 + i * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        ctx.arc(d * 26, -12, 10, d > 0 ? 0.3 : Math.PI - 0.3, d > 0 ? Math.PI * 1.85 : -0.15, d < 0);
        ctx.lineTo(d * 24, -10);
        ctx.fill();
      }
      ctx.fillStyle = '#0d9488';
      ctx.strokeStyle = '#99f6e4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 6, 22, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      dot(ctx, -8, -10, 3.2, '#fef08a');
      dot(ctx, 8, -10, 3.2, '#fef08a');
      break;
    }
    case 'sprite': {
      ctx.strokeStyle = 'rgba(153, 246, 228, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 22, 34, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = vGrad(ctx, -24, 18, [[0, '#ccfbf1'], [0.5, '#2dd4bf'], [1, '#0f766e']]);
      ctx.beginPath();
      ctx.moveTo(0, -25);
      ctx.bezierCurveTo(18, -5, 22, 16, 0, 18);
      ctx.bezierCurveTo(-22, 16, -18, -5, 0, -25);
      ctx.fill();
      dot(ctx, -5, 2, 2.5, '#083344');
      dot(ctx, 5, 2, 2.5, '#083344');
      for (const [px, py, pr] of [[-24, -12, 2.4], [25, -8, 2.8], [18, 12, 2]]) dot(ctx, px, py, pr, '#ffffff');
      break;
    }
    case 'vial': {
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-6, -27, 12, 7);
      ctx.strokeStyle = '#99f6e4';
      ctx.lineWidth = 2.4;
      ctx.fillStyle = 'rgba(13, 148, 136, 0.35)';
      ctx.beginPath();
      ctx.moveTo(-7, -20); ctx.lineTo(-7, -10);
      ctx.bezierCurveTo(-24, -4, -24, 24, 0, 24);
      ctx.bezierCurveTo(24, 24, 24, -4, 7, -10);
      ctx.lineTo(7, -20); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2dd4bf';
      ctx.beginPath();
      ctx.arc(0, 8, 15, 0.05, Math.PI - 0.05);
      ctx.fill();
      dot(ctx, -6, 5, 3, '#f0fdfa');
      dot(ctx, 5, 11, 2.2, '#f0fdfa');
      break;
    }
    case 'wave': {
      const wg = ctx.createLinearGradient(-44, 24, 34, -22);
      wg.addColorStop(0, '#0f4c5c'); wg.addColorStop(0.55, '#14b8a6'); wg.addColorStop(1, '#ccfbf1');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.moveTo(-58, 28);
      ctx.bezierCurveTo(-36, -24, 8, -32, 34, -10);
      ctx.bezierCurveTo(10, -14, 0, 0, 14, 10);
      ctx.bezierCurveTo(30, 14, 46, 8, 58, 28);
      ctx.fill();
      for (const [px, py, pr] of [[24, -18, 3], [36, -12, 2.4], [44, -2, 2], [12, -22, 2.2], [-8, -14, 2]]) dot(ctx, px, py, pr, '#f0fdfa');
      break;
    }
    case 'warden': {
      poly(ctx, [[-30, 28], [-24, -8], [-10, -18], [10, -18], [24, -8], [30, 28]], '#115e59');
      ctx.fillStyle = '#2dd4bf';
      ctx.beginPath(); ctx.ellipse(-22, -4, 11, 8, -0.35, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(22, -4, 11, 8, 0.35, 0, Math.PI * 2); ctx.fill();
      dot(ctx, 0, -14, 12, '#0f766e');
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-7, -16, 5, 3); ctx.fillRect(2, -16, 5, 3);
      poly(ctx, [[0, -2], [-7, 10], [0, 20], [7, 10]], null, '#99f6e4', 2.4);
      break;
    }
    case 'gull': {
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-48, 12); ctx.quadraticCurveTo(-18, 4, 2, -2); ctx.stroke();
      ctx.fillStyle = '#fed7aa';
      ctx.beginPath();
      ctx.moveTo(-34, -14); ctx.quadraticCurveTo(-8, -22, 4, -2);
      ctx.quadraticCurveTo(18, -24, 40, -12); ctx.quadraticCurveTo(18, 4, 6, 8);
      ctx.quadraticCurveTo(-12, 4, -34, -14); ctx.fill();
      dot(ctx, -28, -12, 6, '#f97316'); dot(ctx, 34, -11, 6, '#f97316');
      poly(ctx, [[6, -1], [18, 4], [5, 6]], '#fbbf24');
      break;
    }
    case 'hound': {
      poly(ctx, [[-26, 26], [-18, -4], [-14, -22], [-4, -12], [8, -14], [26, -6], [24, 4], [8, 8], [14, 26]], '#9a3412');
      poly(ctx, [[-20, 6], [-34, -6], [-22, -10], [-30, -20], [-12, -16]], '#fb923c');
      dot(ctx, 10, -7, 3.2, '#fef08a');
      drawLanternIcon(ctx, 2, 14, 9, true, '#fb923c');
      break;
    }
    case 'flare': {
      const fg = ctx.createLinearGradient(-44, 22, 28, -18);
      fg.addColorStop(0, 'rgba(251, 146, 60, 0)'); fg.addColorStop(0.55, '#f97316'); fg.addColorStop(1, '#fef08a');
      ctx.strokeStyle = fg; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-42, 20); ctx.lineTo(22, -14); ctx.stroke();
      dot(ctx, 24, -15, 11, '#fffbeb');
      ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(24 + Math.cos(a) * 10, -15 + Math.sin(a) * 10);
        ctx.lineTo(24 + Math.cos(a) * 20, -15 + Math.sin(a) * 20);
        ctx.stroke();
      }
      break;
    }
    case 'corsair': {
      poly(ctx, [[-26, 28], [-14, -8], [10, -8], [20, 28]], '#431407');
      ctx.fillStyle = '#1c1917';
      ctx.beginPath(); ctx.moveTo(-20, -12); ctx.quadraticCurveTo(0, -26, 18, -12); ctx.fill();
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(-6, -11, 4, 2.5); ctx.fillRect(2, -11, 4, 2.5);
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(10, 10); ctx.quadraticCurveTo(32, -2, 34, -22); ctx.stroke();
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2; ctx.stroke();
      break;
    }
    case 'volley': {
      ctx.lineCap = 'round';
      for (const [fx, fy, fr] of [[-24, -12, 9], [4, 2, 11], [28, -14, 8]]) {
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.65)'; ctx.lineWidth = fr * 0.7;
        ctx.beginPath(); ctx.moveTo(fx - 22, fy - 18); ctx.lineTo(fx, fy); ctx.stroke();
        dot(ctx, fx, fy, fr, '#f97316');
        dot(ctx, fx, fy, fr * 0.52, '#fef08a');
      }
      break;
    }
    case 'tern': {
      ctx.strokeStyle = 'rgba(233, 213, 255, 0.45)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 4, 26, Math.PI * 0.85, Math.PI * 1.9); ctx.stroke();
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.moveTo(-36, -6); ctx.quadraticCurveTo(-8, -24, 6, -2);
      ctx.quadraticCurveTo(22, -22, 38, -16); ctx.quadraticCurveTo(18, 4, 4, 8);
      ctx.lineTo(-10, 20); ctx.lineTo(-8, 6); ctx.fill();
      ctx.fillStyle = '#f3e8ff';
      ctx.beginPath(); ctx.ellipse(2, 1, 9, 4, -0.25, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'breeze': {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-46, 12); ctx.bezierCurveTo(-20, -20, 14, 18, 42, -12); ctx.stroke();
      ctx.strokeStyle = '#e9d5ff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-36, -12); ctx.bezierCurveTo(-8, 12, 22, -22, 46, 6); ctx.stroke();
      for (const [sx, sy, sr] of [[-18, -14, 6], [14, 12, 7], [28, -16, 5], [-26, 14, 4.5]]) {
        const t = sr * 0.3;
        poly(ctx, [[sx, sy - sr], [sx + t, sy - t], [sx + sr, sy], [sx + t, sy + t], [sx, sy + sr], [sx - t, sy + t], [sx - sr, sy], [sx - t, sy - t]], '#fffbeb');
      }
      break;
    }
    case 'charm': {
      ctx.strokeStyle = '#a855f7'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-8, 8); ctx.quadraticCurveTo(-26, 18, -38, 26);
      ctx.moveTo(8, 8); ctx.quadraticCurveTo(26, 18, 38, 24);
      ctx.stroke();
      poly(ctx, [[0, -22], [18, -2], [0, 18], [-18, -2]], '#7e22ce', '#e9d5ff', 2.5);
      dot(ctx, 0, -2, 6, '#fef08a');
      break;
    }
    case 'lookout': {
      ctx.fillStyle = '#581c87'; ctx.fillRect(-5, 6, 10, 24);
      ctx.fillStyle = '#7e22ce'; ctx.fillRect(-20, 4, 40, 10);
      dot(ctx, -2, -10, 11, '#c084fc');
      dot(ctx, 1, -10, 7, '#1e1b4b');
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(4, -10); ctx.lineTo(26, -16); ctx.stroke();
      poly(ctx, [[26, -16], [54, -28], [54, -2]], 'rgba(233, 213, 255, 0.25)');
      break;
    }
    case 'bollard': {
      ctx.fillStyle = '#451a03'; ctx.fillRect(-34, 18, 68, 12);
      box(ctx, -16, -14, 32, 34, 6, '#92400e', '#fbbf24', 2);
      box(ctx, -22, -22, 44, 11, 5, '#b45309', '#fbbf24', 2);
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 4;
      for (const ry of [0, 8, 15]) { ctx.beginPath(); ctx.moveTo(-18, ry); ctx.lineTo(18, ry - 3); ctx.stroke(); }
      break;
    }
    case 'ward': {
      poly(ctx, [[0, -24], [22, -12], [18, 12], [0, 25], [-18, 12], [-22, -12]], '#78350f', '#fbbf24', 3);
      drawSuitIcon(ctx, 'stone', 0, 0, 12);
      break;
    }
    case 'golem': {
      poly(ctx, [[-30, 26], [-26, -8], [-12, -20], [12, -20], [26, -8], [30, 26]], '#78350f', '#f59e0b', 2);
      dot(ctx, 0, 4, 8, '#fef08a');
      ctx.fillStyle = '#fef08a'; ctx.fillRect(-10, -13, 20, 4);
      break;
    }
    case 'titan': {
      poly(ctx, [[0, -16], [-56, -28], [-56, -4]], 'rgba(254, 240, 138, 0.28)');
      poly(ctx, [[0, -16], [56, -28], [56, -4]], 'rgba(254, 240, 138, 0.28)');
      poly(ctx, [[-24, 28], [-16, -12], [16, -12], [24, 28]], '#92400e', '#fbbf24', 2.2);
      dot(ctx, 0, -16, 10, '#fffbeb');
      poly(ctx, [[-12, -23], [0, -31], [12, -23]], '#b45309');
      break;
    }
    default:
      drawSuitIcon(ctx, suitId, 0, 0, 20);
  }
  ctx.restore();
  box(ctx, x, y, w, h, 7, null, 'rgba(255, 248, 220, 0.22)', 1.2);
}

// ---------------------------------------------------------------------------
// Moonlit Harbor Backdrop
// ---------------------------------------------------------------------------

function drawHangingLantern(ctx, anchorX, anchorY, time, phase) {
  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.rotate(Math.sin(time * 1.35 + phase) * 0.065);
  ctx.strokeStyle = '#475569'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 18); ctx.stroke();
  const r = 96 * (0.92 + Math.sin(time * 2.6 + phase) * 0.08);
  const halo = ctx.createRadialGradient(0, 34, 4, 0, 34, r);
  halo.addColorStop(0, 'rgba(255, 209, 102, 0.42)');
  halo.addColorStop(0.45, 'rgba(245, 158, 11, 0.14)');
  halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
  dot(ctx, 0, 34, r, halo);
  drawLanternIcon(ctx, 0, 34, 15, true, '#fbbf24');
  ctx.restore();
}

function drawMooredBoat(ctx, x, y, scale, flip, time, phase) {
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 1.2 + phase) * 2.3);
  ctx.scale(flip ? -scale : scale, scale);
  ctx.rotate(Math.sin(time * 0.95 + phase + 0.8) * 0.024);

  ctx.strokeStyle = 'rgba(22, 34, 58, 0.92)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(2, -52); ctx.lineTo(2, 2); ctx.stroke();

  ctx.fillStyle = 'rgba(148, 178, 212, 0.22)';
  ctx.beginPath(); ctx.moveTo(4, -48); ctx.quadraticCurveTo(22, -26, 26, -6); ctx.lineTo(4, -6); ctx.fill();

  ctx.strokeStyle = 'rgba(148, 178, 212, 0.25)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(2, -48); ctx.lineTo(-28, 2); ctx.moveTo(2, -48); ctx.lineTo(32, 0); ctx.stroke();

  ctx.fillStyle = '#0c182e'; ctx.fillRect(-16, -12, 20, 12);
  dot(ctx, -6, -6, 3, '#fbbf24');
  poly(ctx, [[-36, -2], [38, -4], [28, 12], [-26, 12]], '#091224', 'rgba(148, 197, 235, 0.22)', 1.2);

  ctx.strokeStyle = 'rgba(148, 197, 235, 0.22)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-42, 13); ctx.quadraticCurveTo(0, 16, 42, 13); ctx.stroke();
  ctx.restore();
}

function drawHarborBackdrop(ctx, time, isTableMode = true) {
  const horizonY = 286;

  // Sky gradient
  ctx.fillStyle = vGrad(ctx, 0, horizonY, [[0, '#040a18'], [0.45, '#0b1c38'], [0.82, '#133052'], [1, '#1c4468']]);
  ctx.fillRect(0, 0, LOGICAL_W, horizonY + 2);

  // Twinkling stars
  for (const st of STARS) {
    ctx.globalAlpha = 0.45 + 0.5 * (0.5 + 0.5 * Math.sin(time * st.speed + st.phase));
    dot(ctx, st.x, st.y, st.r, st.tint);
  }
  ctx.globalAlpha = 1;

  // Full moon + halo
  const moonX = 924;
  const moonY = 104;
  const moonR = 38;
  const halo = ctx.createRadialGradient(moonX, moonY, 15, moonX, moonY, 170);
  halo.addColorStop(0, 'rgba(241, 245, 255, 0.42)');
  halo.addColorStop(0.35, 'rgba(147, 197, 253, 0.16)');
  halo.addColorStop(1, 'rgba(147, 197, 253, 0)');
  dot(ctx, moonX, moonY, 170, halo);

  const mg = ctx.createRadialGradient(moonX - 10, moonY - 10, 6, moonX, moonY, moonR);
  mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.68, '#f1f5f9'); mg.addColorStop(1, '#cbd5e1');
  dot(ctx, moonX, moonY, moonR, mg);
  for (const [dx, dy, cr] of [[-11, -6, 8], [10, 8, 11], [6, -14, 5]]) {
    dot(ctx, moonX + dx, moonY + dy, cr, 'rgba(148, 163, 184, 0.22)');
  }

  // Distant headlands & lighthouse
  ctx.fillStyle = '#091529';
  ctx.beginPath();
  ctx.moveTo(0, horizonY); ctx.lineTo(0, 238);
  ctx.quadraticCurveTo(110, 214, 240, 246); ctx.quadraticCurveTo(340, 268, 430, horizonY);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(LOGICAL_W, horizonY); ctx.lineTo(LOGICAL_W, 224);
  ctx.quadraticCurveTo(1140, 206, 1020, 244); ctx.quadraticCurveTo(920, 270, 830, horizonY);
  ctx.fill();

  const lhX = 148; const lhY = 224;
  poly(ctx, [[lhX - 6, lhY + 14], [lhX - 4, lhY - 14], [lhX + 4, lhY - 14], [lhX + 6, lhY + 14]], '#152540');
  poly(ctx, [[lhX, lhY - 12], [lhX + 160, lhY - 40], [lhX + 160, lhY + 6]], `rgba(254, 240, 138, ${0.12 + 0.06 * Math.sin(time * 0.9)})`);
  dot(ctx, lhX, lhY - 12, 3, '#fef08a');
  for (const [tx, ty] of [[1076, 246], [1096, 250], [1124, 242], [1152, 248], [1188, 238], [1222, 244]]) {
    dot(ctx, tx, ty, 1.7, 'rgba(251, 191, 36, 0.72)');
  }

  // Water & mist
  ctx.fillStyle = vGrad(ctx, horizonY, LOGICAL_H, [[0, '#102d4a'], [0.32, '#0b2038'], [0.7, '#071528'], [1, '#040c18']]);
  ctx.fillRect(0, horizonY, LOGICAL_W, LOGICAL_H - horizonY);
  ctx.fillStyle = vGrad(ctx, horizonY - 14, horizonY + 16, [[0, 'rgba(148,197,235,0)'], [0.5, 'rgba(148,197,235,0.16)'], [1, 'rgba(148,197,235,0)']]);
  ctx.fillRect(0, horizonY - 14, LOGICAL_W, 30);

  // Shimmering moonlight & lantern reflections on water
  for (let i = 0; i < 18; i++) {
    const t = i / 18;
    const wave = Math.sin(time * 1.45 + i * 0.85) * (6 + t * 12);
    const rw = (36 + t * 68) * (0.72 + 0.28 * Math.sin(time * 1.1 + i * 1.3));
    box(ctx, moonX - rw / 2 + wave, horizonY + 8 + t * 188, rw, 2.5 + t * 2, 2, `rgba(226, 240, 255, ${(0.28 - t * 0.18).toFixed(3)})`);
  }
  for (const lx of [92, 1188]) {
    for (let i = 0; i < 10; i++) {
      const t = i / 10;
      const dx = Math.sin(time * 1.7 + i * 0.9 + lx) * (4 + t * 8);
      const rw = 20 + t * 34;
      box(ctx, lx - rw / 2 + dx, horizonY + 18 + t * 165, rw, 2.2 + t * 1.5, 2, `rgba(251, 191, 36, ${(0.22 - t * 0.15).toFixed(3)})`);
    }
  }

  // Moored boats
  drawMooredBoat(ctx, 112, 336, 1.05, false, time, 0.3);
  drawMooredBoat(ctx, 1164, 326, 1.0, true, time, 2.1);

  // Foreground wooden pier pilings & brackets + hanging lanterns
  for (const [px, dir] of [[0, 1], [LOGICAL_W - 34, -1]]) {
    ctx.fillStyle = '#0c1322';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(px, 148, 34, 344);
    ctx.strokeRect(px, 148, 34, 344);
    const bx = dir > 0 ? 30 : LOGICAL_W - 30;
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bx, 174); ctx.lineTo(bx + dir * 64, 174);
    ctx.moveTo(bx, 206); ctx.quadraticCurveTo(bx + dir * 22, 176, bx + dir * 44, 174);
    ctx.stroke();
  }
  drawHangingLantern(ctx, 92, 174, time, 0.2);
  drawHangingLantern(ctx, LOGICAL_W - 92, 174, time, 2.5);

  // Bottom weathered pier deck
  const pierY = 486;
  ctx.fillStyle = vGrad(ctx, pierY, LOGICAL_H, [[0, '#132036'], [0.14, '#0d1729'], [1, '#070e1b']]);
  ctx.fillRect(0, pierY, LOGICAL_W, LOGICAL_H - pierY);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.24)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, pierY + 1); ctx.lineTo(LOGICAL_W, pierY + 1); ctx.stroke();
  ctx.strokeStyle = 'rgba(148, 197, 235, 0.06)'; ctx.lineWidth = 1;
  for (let py = pierY + 34; py < LOGICAL_H; py += 38) {
    ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(LOGICAL_W, py); ctx.stroke();
  }

  // Subtle translucent duel table mat
  if (isTableMode) {
    box(ctx, 224, 102, 832, 378, 18, 'rgba(6, 15, 31, 0.36)', 'rgba(251, 191, 36, 0.16)', 1.5);
    dot(ctx, LOGICAL_W / 2, 290, 74, null, 'rgba(148, 197, 235, 0.08)', 1.2);
    dot(ctx, LOGICAL_W / 2, 290, 52, null, 'rgba(148, 197, 235, 0.08)', 1.2);
  }
}

// ---------------------------------------------------------------------------
// Hero Portraits & HUD Panels
// ---------------------------------------------------------------------------

function drawHeroPortrait(ctx, side, cx, cy, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  if (side === 'ai') {
    const bg = ctx.createRadialGradient(cx, cy - 8, 4, cx, cy, r);
    bg.addColorStop(0, '#312e81'); bg.addColorStop(0.7, '#1e1b4b'); bg.addColorStop(1, '#090d1f');
    ctx.fillStyle = bg; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    poly(ctx, [[cx - 28, cy + 34], [cx - 18, cy + 8], [cx, cy + 16], [cx + 18, cy + 8], [cx + 28, cy + 34]], '#0f172a');
    ctx.fillStyle = '#7c2d12'; ctx.fillRect(cx - 11, cy + 8, 22, 10);
    ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.ellipse(cx, cy - 1, 13, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0c1324'; ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy - 8); ctx.quadraticCurveTo(cx, cy - 30, cx + 26, cy - 8);
    ctx.quadraticCurveTo(cx, cy - 13, cx - 26, cy - 8); ctx.fill(); ctx.stroke();
    dot(ctx, cx - 5, cy - 2, 2.3, '#fbbf24'); dot(ctx, cx + 5, cy - 2, 2.3, '#fbbf24');
  } else {
    const bg = ctx.createRadialGradient(cx + 10, cy + 6, 4, cx, cy, r);
    bg.addColorStop(0, '#92400e'); bg.addColorStop(0.55, '#1e3a5f'); bg.addColorStop(1, '#091528');
    ctx.fillStyle = bg; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = '#0f4c5c';
    ctx.beginPath(); ctx.arc(cx - 3, cy + 4, 22, Math.PI, Math.PI * 2);
    ctx.lineTo(cx + 22, cy + 32); ctx.lineTo(cx - 26, cy + 32); ctx.fill();
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.ellipse(cx - 2, cy - 2, 11, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2dd4bf'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(cx - 2, cy - 1, 14, Math.PI * 0.92, Math.PI * 2.08); ctx.stroke();
    dot(ctx, cx - 5, cy - 3, 2, '#0f172a'); dot(ctx, cx + 2, cy - 3, 2, '#0f172a');
    drawLanternIcon(ctx, cx + 15, cy + 12, 8.5, true, '#fbbf24');
  }
  ctx.restore();
  dot(ctx, cx, cy, r, null, side === 'ai' ? '#c084fc' : '#fbbf24', 2.6);
}

function drawLifeCrest(ctx, cx, cy, life, armour, side, isTargetable) {
  ctx.save();
  const r = 30;
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, r + 12);
  glow.addColorStop(0, isTargetable ? 'rgba(248, 113, 113, 0.55)' : 'rgba(239, 68, 68, 0.3)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  dot(ctx, cx, cy, r + 12, glow);

  ctx.fillStyle = vGrad(ctx, cy - r, cy + r, side === 'ai' ? [[0, '#be123c'], [1, '#581c3a']] : [[0, '#dc2626'], [1, '#7f1d1d']]);
  ctx.strokeStyle = isTargetable ? '#fef08a' : '#fda4af';
  ctx.lineWidth = isTargetable ? 3 : 2.2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.bezierCurveTo(cx + r * 1.05, cy - r * 0.8, cx + r * 1.02, cy + r * 0.45, cx, cy + r);
  ctx.bezierCurveTo(cx - r * 1.02, cy + r * 0.45, cx - r * 1.05, cy - r * 0.8, cx, cy - r);
  ctx.fill(); ctx.stroke();

  drawText(ctx, String(life), cx, cy + 1, `900 36px ${FONT_UI}`, life <= 6 ? '#fecaca' : '#fffbeb', 'center', 'rgba(15,6,12,0.85)', 5);

  if (armour > 0) {
    const ax = cx + 24; const ay = cy + 18;
    poly(ctx, [[ax, ay - 14], [ax + 13, ay - 7], [ax + 10, ay + 8], [ax, ay + 15], [ax - 10, ay + 8], [ax - 13, ay - 7]], '#b45309', '#fde68a', 2);
    drawText(ctx, String(armour), ax, ay + 1, `800 15px ${FONT_UI}`, '#fffbeb');
  }
  ctx.restore();
}

function drawOpponentPanel(ctx, state, ui, time, canTargetHero) {
  const rect = getHeroPanelRect('ai');
  const hovered = ui.hoveredHeroSide === 'ai';
  ctx.save();
  if (canTargetHero) {
    ctx.shadowColor = '#f87171';
    ctx.shadowBlur = hovered ? 22 : 14 * (0.65 + 0.35 * Math.sin(time * 7));
  }
  box(
    ctx, rect.x, rect.y, rect.w, rect.h, 14,
    vGrad(ctx, rect.y, rect.y + rect.h, [[0, 'rgba(20,26,54,0.92)'], [1, 'rgba(10,14,32,0.92)']]),
    canTargetHero ? (hovered ? '#fef08a' : '#f87171') : 'rgba(192,132,252,0.45)',
    canTargetHero ? (hovered ? 3.5 : 2.8) : 1.6,
  );
  ctx.shadowBlur = 0;

  drawHeroPortrait(ctx, 'ai', rect.portraitX, rect.portraitY, 31);
  drawText(ctx, 'Capt. Vesper', rect.x + 98, rect.y + 25, `800 17px ${FONT_UI}`, '#f8fafc', 'left');
  drawText(ctx, state.difficulty === 'stormy' ? 'STORMY GALE' : 'CALM TIDE', rect.x + 98, rect.y + 45, `700 11px ${FONT_UI}`, state.difficulty === 'stormy' ? '#c084fc' : '#5eead4', 'left');
  drawLanternIcon(ctx, rect.x + 106, rect.y + 66, 7.5, state.ai.energy > 0, '#fbbf24');
  drawText(ctx, `${state.ai.energy}/${state.ai.maxEnergy}`, rect.x + 120, rect.y + 67, `800 14px ${FONT_UI}`, '#fde68a', 'left');
  drawLifeCrest(ctx, rect.x + rect.w - 40, rect.y + 44, state.ai.life, state.ai.armour, 'ai', canTargetHero);

  if (canTargetHero) {
    box(ctx, rect.x + 76, rect.y + rect.h - 10, 130, 20, 8, 'rgba(185, 28, 28, 0.94)', '#fef08a', 1.2);
    drawText(ctx, 'CLICK TO TARGET', rect.x + 141, rect.y + rect.h, `800 12px ${FONT_UI}`, '#fffbeb');
  }
  ctx.restore();
}

function drawPlayerPanel(ctx, state, time) {
  const rect = getHeroPanelRect('player');
  const p = state.player;
  ctx.save();
  box(
    ctx, rect.x, rect.y, rect.w, rect.h, 14,
    vGrad(ctx, rect.y, rect.y + rect.h, [[0, 'rgba(17,30,54,0.94)'], [1, 'rgba(9,17,33,0.96)']]),
    'rgba(251, 191, 36, 0.42)', 1.8,
  );
  drawHeroPortrait(ctx, 'player', rect.portraitX, rect.portraitY, 30);
  drawText(ctx, 'YOU', rect.x + 136, rect.y + 18, `800 12px ${FONT_UI}`, '#99f6e4');
  drawLifeCrest(ctx, rect.x + 136, rect.y + 54, p.life, p.armour, 'player', false);

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(rect.x + 12, rect.y + 92); ctx.lineTo(rect.x + rect.w - 12, rect.y + 92); ctx.stroke();

  drawLanternIcon(ctx, rect.x + 28, rect.y + 112, 10, p.energy > 0, '#fbbf24');
  drawText(ctx, `${p.energy}/${p.maxEnergy}`, rect.x + 44, rect.y + 112, `900 24px ${FONT_UI}`, '#fef08a', 'left');
  drawText(ctx, 'LANTERNS', rect.x + rect.w - 14, rect.y + 113, `800 10.5px ${FONT_UI}`, '#94a3b8', 'right');

  for (let i = 0; i < MAX_ENERGY; i++) {
    const px = rect.x + 32 + (i % 4) * 40;
    const py = rect.y + 142 + Math.floor(i / 4) * 28;
    if (i < p.maxEnergy) drawLanternIcon(ctx, px, py, 9.5, i < p.energy, '#fbbf24');
    else dot(ctx, px, py, 6, null, 'rgba(100, 116, 139, 0.35)', 1.4);
  }

  const comboY = rect.y + 184;
  if (state.activeSide === 'player' && state.lastSuitPlayed) {
    const suit = SUITS[state.lastSuitPlayed];
    box(ctx, rect.x + 10, comboY, rect.w - 20, 24, 8, suit.tint, suit.color, 1.6 * (0.78 + 0.22 * Math.sin(time * 5)));
    drawSuitIcon(ctx, suit.id, rect.x + 26, comboY + 12, 7.5);
    drawText(ctx, `COMBO: ${suit.name.toUpperCase()} -1`, rect.x + 40, comboY + 12.5, `800 12.5px ${FONT_UI}`, suit.accent, 'left');
  } else {
    box(ctx, rect.x + 10, comboY, rect.w - 20, 24, 8, 'rgba(15, 23, 42, 0.75)', 'rgba(148, 163, 184, 0.2)', 1);
    drawText(ctx, 'Same suit next → -1', rect.x + rect.w / 2, comboY + 12.5, `700 11.5px ${FONT_UI}`, '#94a3b8');
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Card Backs, Board Units, and Large Hand Cards
// ---------------------------------------------------------------------------

export function drawCardBack(ctx, x, y, w, h, angle = 0) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(angle);
  const rx = -w / 2; const ry = -h / 2;
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  const bg = ctx.createLinearGradient(rx, ry, rx + w, ry + h);
  bg.addColorStop(0, '#1e294f'); bg.addColorStop(0.5, '#111936'); bg.addColorStop(1, '#1e1b4b');
  box(ctx, rx, ry, w, h, 8, bg, '#d4a64a', 2);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  box(ctx, rx + 5, ry + 5, w - 10, h - 10, 5, null, 'rgba(251, 191, 36, 0.45)', 1);
  const r = Math.min(w, h) * 0.22;
  dot(ctx, 0, 0, r, '#fde68a');
  dot(ctx, r * 0.42, -r * 0.16, r * 0.82, '#141e3d');
  dot(ctx, r * 0.55, -r * 0.25, r * 0.18, '#99f6e4');
  ctx.restore();
}

const KW_STYLE = {
  Guard: ['#78350f', '#fef08a', '#fbbf24'],
  Swift: ['#3b0764', '#e9d5ff', '#c084fc'],
  Mend: ['#064e3b', '#a7f3d0', '#34d399'],
  Draw: ['#1e3a8a', '#bfdbfe', '#60a5fa'],
  Blast: ['#7c2d12', '#fed7aa', '#fb923c'],
};

function drawKeywordPills(ctx, card, cx, y, maxW, compact = false) {
  const items = (card.keywords || []).map((kw) => {
    let label = kw.toUpperCase();
    if (kw === 'Mend' && card.mend) label = `MEND ${card.mend}`;
    if (kw === 'Draw' && card.draw) label = `DRAW ${card.draw}`;
    if (kw === 'Blast' && card.blast) label = `BLAST ${card.blast}`;
    const [bg, fg, border] = KW_STYLE[kw] ?? ['#334155', '#f8fafc', '#94a3b8'];
    return { label, bg, fg, border };
  });
  if (items.length === 0) return;

  const fs = compact ? 10.5 : 12;
  const pillH = compact ? 18 : 21;
  ctx.font = `800 ${fs}px ${FONT_UI}`;
  const padX = compact ? 7 : 9;
  const widths = items.map((it) => Math.ceil(ctx.measureText(it.label).width + padX * 2));
  const totalW = widths.reduce((a, b) => a + b, 0) + 5 * (items.length - 1);

  if (totalW <= maxW) {
    let curX = cx - totalW / 2;
    items.forEach((it, i) => {
      box(ctx, curX, y, widths[i], pillH, 6, it.bg, it.border, 1.2);
      drawText(ctx, it.label, curX + widths[i] / 2, y + pillH / 2 + 0.5, `800 ${fs}px ${FONT_UI}`, it.fg);
      curX += widths[i] + 5;
    });
  } else {
    const sh = compact ? 16 : 18;
    items.forEach((it, i) => {
      const pw = Math.min(maxW, widths[i]);
      const py = y - 6 + i * (sh + 3);
      box(ctx, cx - pw / 2, py, pw, sh, 5, it.bg, it.border, 1.1);
      drawText(ctx, it.label, cx, py + sh / 2 + 0.5, `800 ${fs}px ${FONT_UI}`, it.fg);
    });
  }
}

function drawStatOrb(ctx, cx, cy, r, value, kind, tintMode = 'normal') {
  ctx.save();
  if (kind === 'atk') {
    const g = vGrad(ctx, cy - r, cy + r, [[0, '#ea580c'], [1, '#7c2d12']]);
    poly(
      ctx,
      [[cx, cy - r], [cx + r * 0.96, cy - r * 0.2], [cx + r * 0.78, cy + r * 0.88], [cx, cy + r], [cx - r * 0.78, cy + r * 0.88], [cx - r * 0.96, cy - r * 0.2]],
      g, tintMode === 'buffed' ? '#fef08a' : '#fdba74', 2.2,
    );
  } else {
    const stops = tintMode === 'damaged' ? [[0, '#b91c1c'], [1, '#450a0a']] : [[0, '#059669'], [1, '#064e3b']];
    const stroke = tintMode === 'damaged' ? '#fca5a5' : tintMode === 'buffed' ? '#fef08a' : '#6ee7b7';
    dot(ctx, cx, cy, r * 0.96, vGrad(ctx, cy - r, cy + r, stops), stroke, 2.2);
  }
  const fill = tintMode === 'buffed' ? '#fef08a' : tintMode === 'damaged' ? '#fecaca' : '#ffffff';
  drawText(ctx, String(value), cx, cy + 1, `900 ${Math.round(r * 1.24)}px ${FONT_UI}`, fill, 'center', 'rgba(10,6,10,0.85)', 4);
  ctx.restore();
}

export function drawHandCard(ctx, card, rect, state, time, opts = {}) {
  const { playable = false, combo = false, effectiveCost = card.cost, hovered = false, selected = false, hotkey = null, scale = 1, alpha = 1 } = opts;
  const suit = SUITS[card.suit] ?? SUITS.tide;

  ctx.save();
  ctx.globalAlpha = alpha;
  const finalScale = scale * (hovered ? 1.055 : selected ? 1.04 : 1);
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.scale(finalScale, finalScale);
  const x = -rect.w / 2; const y = -rect.h / 2; const w = rect.w; const h = rect.h;

  if (selected) {
    ctx.shadowColor = '#fef08a'; ctx.shadowBlur = 24;
  } else if (playable) {
    ctx.shadowColor = combo ? '#34d399' : suit.color;
    ctx.shadowBlur = (hovered ? 24 : 15) * (0.75 + 0.25 * Math.sin(time * 4.2 + rect.index));
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
  }

  const border = selected ? '#fef08a' : playable ? (combo ? '#6ee7b7' : suit.accent) : 'rgba(148,163,184,0.36)';
  box(ctx, x, y, w, h, 12, vGrad(ctx, y, y + h, [[0, suit.tint], [0.55, '#0f1a30'], [1, '#081020']]), border, selected ? 3.2 : playable ? 2.6 : 1.6);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  box(ctx, x + 4, y + 4, w - 8, h - 8, 9, null, playable ? suit.glow : 'rgba(148,163,184,0.14)', 1);

  if (combo) {
    box(ctx, x + 42, y + 7, 60, 21, 7, '#065f46', '#6ee7b7', 1.5);
    drawText(ctx, 'COMBO -1', x + 72, y + 18, `900 11.5px ${FONT_UI}`, '#fef08a');
  } else {
    ctx.globalAlpha = alpha * 0.85;
    drawText(ctx, suit.name.toUpperCase(), x + w / 2 + 2, y + 18, `800 10.5px ${FONT_UI}`, suit.accent);
    ctx.globalAlpha = alpha;
  }

  // Cost medallion + miniature lantern icon
  const costCx = x + 22; const costCy = y + 21;
  const cg = ctx.createRadialGradient(costCx - 4, costCy - 5, 2, costCx, costCy, 20);
  cg.addColorStop(0, combo ? '#059669' : '#b45309');
  cg.addColorStop(1, combo ? '#064e3b' : '#451a03');
  dot(ctx, costCx, costCy, 19, cg, combo ? '#6ee7b7' : '#fde68a', 2.2);
  drawLanternIcon(ctx, costCx - 11, costCy - 11, 6.2, true, combo ? '#6ee7b7' : '#fbbf24');
  drawText(ctx, String(effectiveCost), costCx, costCy + 1.5, `900 24px ${FONT_UI}`, combo ? '#a7f3d0' : '#fffbeb', 'center', 'rgba(10,6,8,0.85)', 4);

  // Suit emblem
  dot(ctx, x + w - 20, y + 20, 14.5, 'rgba(7,13,28,0.88)', suit.color, 1.8);
  drawSuitIcon(ctx, card.suit, x + w - 20, y + 20, 9.5);

  // Art & Name
  drawCardArt(ctx, card.art, card.suit, x + 9, y + 36, w - 18, 66);
  box(ctx, x + 7, y + 105, w - 14, 24, 5, 'rgba(6,12,24,0.86)', suit.color, 1);
  const nameSize = fitText(ctx, card.name, w - 22, 15, 11.5);
  drawText(ctx, card.name, x + w / 2, y + 117.5, `800 ${nameSize}px ${FONT_UI}`, '#f8fafc');

  if (card.type === 'creature') {
    drawKeywordPills(ctx, card, x + w / 2, y + 137, w - 18, false);
    drawStatOrb(ctx, x + 23, y + h - 22, 18.5, card.atk, 'atk', card.atk > card.baseAtk ? 'buffed' : 'normal');
    drawStatOrb(ctx, x + w - 23, y + h - 22, 18.5, card.hp, 'hp', card.hp > card.baseHp ? 'buffed' : 'normal');
    drawText(ctx, 'CREATURE', x + w / 2, y + h - 18, `700 9.5px ${FONT_UI}`, 'rgba(203,213,225,0.55)');
  } else {
    box(ctx, x + 9, y + 133, w - 18, 40, 6, 'rgba(15,23,42,0.72)', 'rgba(148,163,184,0.2)', 1);
    ctx.font = `700 13px ${FONT_UI}`;
    const lines = wrapLines(ctx, card.text, w - 28).slice(0, 2);
    const startY = y + 153 - ((lines.length - 1) * 16) / 2;
    lines.forEach((ln, idx) => drawText(ctx, ln, x + w / 2, startY + idx * 16, `700 13px ${FONT_UI}`, '#f1f5f9'));
    box(ctx, x + w / 2 - 42, y + h - 26, 84, 19, 8, suit.deep, suit.color, 1.3);
    drawText(ctx, '✦ SPELL ✦', x + w / 2, y + h - 16, `800 10.5px ${FONT_UI}`, suit.accent);
  }

  if (!playable && state && state.phase === 'playing') {
    box(ctx, x, y, w, h, 12, 'rgba(4, 10, 22, 0.28)');
  }
  if (hotkey !== null && !hovered) {
    box(ctx, x + w / 2 - 11, y + h - 7, 22, 14, 4, 'rgba(15,23,42,0.92)', 'rgba(251,191,36,0.45)', 1);
    drawText(ctx, String(hotkey), x + w / 2, y + h + 0.5, `800 10px ${FONT_UI}`, '#fde68a');
  }
  ctx.restore();
}

function drawBoardUnit(ctx, unit, rect, side, state, effects, time, flags) {
  const { ready, selected, targetable, hovered } = flags;
  const suit = SUITS[unit.suit] ?? SUITS.tide;
  const isGuard = hasKeyword(unit, 'Guard');
  const lunge = effects ? effects.getLungeOffset(unit.uid) : { x: 0, y: 0 };
  const x = rect.x + lunge.x;
  const y = rect.y + lunge.y + (selected ? -10 : hovered && (ready || targetable) ? -4 : 0);
  const w = rect.w; const h = rect.h;

  ctx.save();
  if (selected) {
    ctx.shadowColor = '#fef08a'; ctx.shadowBlur = 24;
  } else if (targetable) {
    ctx.shadowColor = side === 'ai' ? '#ef4444' : '#34d399';
    ctx.shadowBlur = (hovered ? 24 : 15) * (0.65 + 0.35 * Math.sin(time * 7));
  } else if (ready) {
    ctx.shadowColor = '#34d399'; ctx.shadowBlur = 16 * (0.72 + 0.28 * Math.sin(time * 4.5));
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
  }

  if (isGuard) box(ctx, x - 4, y - 4, w + 8, h + 8, 13, 'rgba(251,191,36,0.2)', '#fbbf24', 2.6);

  const border = selected ? '#fef08a' : targetable ? (side === 'ai' ? '#f87171' : '#6ee7b7') : ready ? '#34d399' : isGuard ? '#fbbf24' : suit.color;
  box(ctx, x, y, w, h, 10, vGrad(ctx, y, y + h, [[0, suit.tint], [1, '#091122']]), border, selected || targetable ? 3 : ready ? 2.5 : 1.8);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;

  drawCardArt(ctx, unit.art, unit.suit, x + 7, y + 7, w - 14, 62);
  dot(ctx, x + w - 16, y + 17, 11.5, 'rgba(6,12,24,0.86)', suit.color, 1.5);
  drawSuitIcon(ctx, unit.suit, x + w - 16, y + 17, 7.5);

  if (isGuard) {
    box(ctx, x + 6, y + 6, 52, 17, 5, '#78350f', '#fbbf24', 1.3);
    drawText(ctx, 'GUARD', x + 32, y + 15, `900 10px ${FONT_UI}`, '#fef08a');
  }

  box(ctx, x + 6, y + 72, w - 12, 21, 5, 'rgba(6,12,24,0.88)');
  const ns = fitText(ctx, unit.name, w - 18, 13.5, 10.5);
  drawText(ctx, unit.name, x + w / 2, y + 83, `800 ${ns}px ${FONT_UI}`, '#f8fafc');
  drawKeywordPills(ctx, unit, x + w / 2, y + 97, w - 14, true);

  drawStatOrb(ctx, x + 20, y + h - 18, 16.5, unit.atk, 'atk', unit.atk > unit.baseAtk ? 'buffed' : 'normal');
  drawStatOrb(ctx, x + w - 20, y + h - 18, 16.5, unit.hp, 'hp', unit.hp < unit.maxHp ? 'damaged' : unit.maxHp > unit.baseHp ? 'buffed' : 'normal');

  if (ready) drawText(ctx, 'READY', x + w / 2, y + h - 16, `800 10px ${FONT_UI}`, '#6ee7b7');
  else if (side === 'player' && state.activeSide === 'player') {
    drawText(ctx, unit.attackedThisTurn ? 'ACTED' : 'WAIT', x + w / 2, y + h - 16, `800 10px ${FONT_UI}`, 'rgba(148,163,184,0.65)');
  }

  if (targetable) {
    ctx.strokeStyle = hovered ? '#fef08a' : side === 'ai' ? '#fca5a5' : '#6ee7b7';
    ctx.lineWidth = 3;
    const m = 12;
    ctx.beginPath();
    ctx.moveTo(x - 5, y + m); ctx.lineTo(x - 5, y - 5); ctx.lineTo(x + m, y - 5);
    ctx.moveTo(x + w - m, y - 5); ctx.lineTo(x + w + 5, y - 5); ctx.lineTo(x + w + 5, y + m);
    ctx.moveTo(x - 5, y + h - m); ctx.lineTo(x - 5, y + h + 5); ctx.lineTo(x + m, y + h + 5);
    ctx.moveTo(x + w - m, y + h + 5); ctx.lineTo(x + w + 5, y + h + 5); ctx.lineTo(x + w + 5, y + h - m);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Center Turn Banner, Buttons, and Deck/Discard Widgets
// ---------------------------------------------------------------------------

function drawTurnBanner(ctx, state, effects) {
  const isPlayer = state.activeSide === 'player';
  const y = 270; const h = 40; const w = 310; const x = LOGICAL_W / 2 - w / 2;

  ctx.save();
  const rail = ctx.createLinearGradient(224, 0, 1056, 0);
  rail.addColorStop(0, 'rgba(251,191,36,0)');
  rail.addColorStop(0.25, 'rgba(251,191,36,0.34)');
  rail.addColorStop(0.75, 'rgba(251,191,36,0.34)');
  rail.addColorStop(1, 'rgba(251,191,36,0)');
  ctx.strokeStyle = rail; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(224, y + h / 2); ctx.lineTo(1056, y + h / 2); ctx.stroke();

  const flash = effects ? effects.data.turnBannerFlash : 0;
  ctx.shadowColor = isPlayer ? 'rgba(251,191,36,0.55)' : 'rgba(192,132,252,0.5)';
  ctx.shadowBlur = 12 + flash * 20;
  const g = ctx.createLinearGradient(x, y, x + w, y);
  g.addColorStop(0, isPlayer ? '#132544' : '#1f163b');
  g.addColorStop(0.5, isPlayer ? '#1e3a5f' : '#31205e');
  g.addColorStop(1, isPlayer ? '#132544' : '#1f163b');
  box(ctx, x, y, w, h, 20, g, isPlayer ? '#fbbf24' : '#c084fc', 2.2);
  ctx.shadowBlur = 0;

  drawText(ctx, isPlayer ? 'Your turn' : "Vesper's turn", x + 114, y + h / 2 + 1, `800 21px ${FONT_DISPLAY}`, isPlayer ? '#fef08a' : '#e9d5ff');
  box(ctx, x + w - 82, y + 8, 68, 24, 12, 'rgba(6,12,26,0.72)');
  drawText(ctx, `TURN ${state.turn}`, x + w - 48, y + 20.5, `800 12px ${FONT_UI}`, isPlayer ? '#fde68a' : '#d8b4fe');

  let hint = state.logText;
  let hintColor = '#cbd5e1';
  if (state.pendingSpellUid) {
    const card = state.player.hand.find((c) => c.uid === state.pendingSpellUid);
    hint = card ? `Pick target for ${card.name} (Esc cancels)` : 'Pick a spell target (Esc cancels)';
    hintColor = '#fef08a';
  } else if (state.selectedAttackerUid) {
    hint = getValidAttackTargets(state, 'player').mustHitGuard
      ? 'Select a GUARD enemy to attack (Esc cancels)'
      : 'Select enemy unit or Vesper (Esc cancels)';
    hintColor = '#fef08a';
  }
  if (hint) {
    ctx.font = `700 12.5px ${FONT_UI}`;
    let shown = hint;
    while (ctx.measureText(shown).width > 415 && shown.length > 8) shown = `${shown.slice(0, -2)}…`;
    drawText(ctx, shown, 44, y + h / 2 + 1, `700 12.5px ${FONT_UI}`, hintColor, 'left');
  }
  ctx.restore();
}

function drawPillButton(ctx, rect, label, opts = {}) {
  const { hovered = false, active = false, sublabel = '', accent = '#fbbf24', disabled = false } = opts;
  ctx.save();
  if (!disabled && hovered) { ctx.shadowColor = accent; ctx.shadowBlur = 18; }
  const stops = disabled
    ? [[0, 'rgba(30,41,59,0.8)'], [1, 'rgba(15,23,42,0.85)']]
    : active || hovered
      ? [[0, '#334e75'], [1, '#172947']]
      : [[0, 'rgba(22,38,66,0.94)'], [1, 'rgba(11,20,38,0.96)']];
  box(ctx, rect.x, rect.y, rect.w, rect.h, Math.min(14, rect.h / 2), vGrad(ctx, rect.y, rect.y + rect.h, stops), disabled ? 'rgba(100,116,139,0.4)' : hovered || active ? '#fef08a' : accent, hovered || active ? 2.4 : 1.7);
  ctx.shadowBlur = 0;
  drawText(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 - (sublabel ? 9 : 0), `800 ${sublabel ? 18 : 13.5}px ${FONT_UI}`, disabled ? '#94a3b8' : '#fffbeb');
  if (sublabel) drawText(ctx, sublabel, rect.x + rect.w / 2, rect.y + rect.h / 2 + 13, `700 12px ${FONT_UI}`, disabled ? '#64748b' : '#fde68a');
  ctx.restore();
}

function drawEndTurnAndDecks(ctx, state, ui, time) {
  const isPlayer = state.activeSide === 'player' && state.phase === 'playing';
  const noActions = isPlayer && !hasAnyPlayerAction(state);
  const endRect = getEndTurnRect();
  ctx.save();
  if (isPlayer) {
    ctx.shadowColor = noActions ? '#fbbf24' : 'rgba(251,191,36,0.5)';
    ctx.shadowBlur = ui.hoveredButton === 'endTurn' ? 22 : noActions ? 18 * (0.6 + 0.4 * Math.sin(time * 5.2)) : 10;
  }
  const stops = !isPlayer ? [[0, '#1e293b'], [1, '#0f172a']] : ui.hoveredButton === 'endTurn' || noActions ? [[0, '#d97706'], [1, '#92400e']] : [[0, '#b45309'], [1, '#78350f']];
  box(ctx, endRect.x, endRect.y, endRect.w, endRect.h, 16, vGrad(ctx, endRect.y, endRect.y + endRect.h, stops), isPlayer ? '#fef08a' : '#475569', isPlayer ? 2.6 : 1.6);
  ctx.shadowBlur = 0;
  drawText(ctx, isPlayer ? 'END TURN' : "VESPER'S TURN", endRect.x + endRect.w / 2, endRect.y + 28, `900 21px ${FONT_UI}`, isPlayer ? '#fffbeb' : '#94a3b8');
  drawText(ctx, isPlayer ? '[Space]' : 'Wait…', endRect.x + endRect.w / 2, endRect.y + 52, `700 12.5px ${FONT_UI}`, isPlayer ? '#fde68a' : '#64748b');
  ctx.restore();

  for (const [rect, lbl, count, acc, isDeck] of [
    [getDeckRect('player'), 'DECK', state.player.deck.length, '#2dd4bf', true],
    [getDiscardRect('player'), 'DISCARD', state.player.discard.length, '#94a3b8', false],
  ]) {
    box(ctx, rect.x, rect.y, rect.w, rect.h, 12, 'rgba(11,20,38,0.92)', 'rgba(148,163,184,0.28)', 1.5);
    const mx = rect.x + rect.w / 2 - 14; const my = rect.y + 12;
    if (isDeck && count > 0) {
      drawCardBack(ctx, mx - 2, my + 2, 28, 38, 0);
      drawCardBack(ctx, mx + 1, my, 28, 38, 0);
    } else {
      ctx.save();
      if (count === 0) ctx.setLineDash([3, 3]);
      box(ctx, mx, my, 28, 38, 4, 'rgba(30,41,59,0.7)', count > 0 ? acc : 'rgba(100,116,139,0.4)', 1.4);
      ctx.restore();
    }
    drawText(ctx, String(count), rect.x + rect.w / 2, rect.y + 68, `900 22px ${FONT_UI}`, count === 0 && isDeck ? '#fca5a5' : '#f8fafc');
    drawText(ctx, lbl, rect.x + rect.w / 2, rect.y + 90, `800 10.5px ${FONT_UI}`, acc);
  }

  const btns = getTopButtonRects();
  drawPillButton(ctx, btns.help, 'Help (H)', { hovered: ui.hoveredButton === 'help', active: state.helpOpen, accent: '#60a5fa' });
  drawPillButton(ctx, btns.mute, ui.muted ? 'Muted (M)' : 'Sound (M)', { hovered: ui.hoveredButton === 'mute', active: ui.muted, accent: '#2dd4bf' });
  drawPillButton(ctx, btns.restart, 'Restart', { hovered: ui.hoveredButton === 'restart', accent: '#fb923c' });

  for (const [rect, lbl, count, acc] of [
    [getDeckRect('ai'), 'Deck:', state.ai.deck.length, '#c084fc'],
    [getDiscardRect('ai'), 'Discard:', state.ai.discard.length, '#94a3b8'],
  ]) {
    box(ctx, rect.x, rect.y, rect.w, rect.h, 10, 'rgba(12,20,40,0.88)', 'rgba(148,163,184,0.25)', 1.2);
    drawText(ctx, lbl, rect.x + rect.w / 2 - 11, rect.y + rect.h / 2 + 0.5, `800 12.5px ${FONT_UI}`, acc);
    drawText(ctx, String(count), rect.x + rect.w / 2 + 24, rect.y + rect.h / 2 + 0.5, `800 12.5px ${FONT_UI}`, '#f8fafc');
  }
}

// ---------------------------------------------------------------------------
// Visual Effects Layer (Aiming arrow, flights, projectiles, particles, numbers)
// ---------------------------------------------------------------------------

function drawTargetingLine(ctx, state, ui, time) {
  let fromX = null; let fromY = null; let color = '#fef08a';
  if (state.selectedAttackerUid) {
    const hit = getBoardCardRects('player', state.player.board).find((r) => r.unit.uid === state.selectedAttackerUid);
    if (hit) { fromX = hit.cx; fromY = hit.y + 18; color = '#f87171'; }
  } else if (state.pendingSpellUid) {
    const hit = getHandCardRects(state.player.hand, null, state.pendingSpellUid).find((r) => r.card.uid === state.pendingSpellUid);
    if (hit) { fromX = hit.cx; fromY = hit.y + 12; color = SUITS[hit.card.suit]?.accent ?? '#fef08a'; }
  }
  if (fromX === null) return;

  const midX = (fromX + ui.mouseX) / 2;
  const midY = Math.min(fromY, ui.mouseY) - 46;
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.setLineDash([12, 9]); ctx.lineDashOffset = -time * 42;
  ctx.shadowColor = color; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.quadraticCurveTo(midX, midY, ui.mouseX, ui.mouseY); ctx.stroke();
  ctx.setLineDash([]);
  ctx.translate(ui.mouseX, ui.mouseY);
  ctx.rotate(Math.atan2(ui.mouseY - midY, ui.mouseX - midX));
  poly(ctx, [[4, 0], [-14, -9], [-10, 0], [-14, 9]], color);
  ctx.restore();
}

function drawEffectsLayer(ctx, effects, state, time) {
  if (!effects) return;
  const d = effects.data;

  for (const f of d.flashes) {
    ctx.save();
    ctx.globalAlpha = (1 - Math.min(1, f.age / f.duration)) * 0.55;
    box(ctx, f.x, f.y, f.w, f.h, 12, f.color);
    ctx.restore();
  }

  for (const pr of d.projectiles) {
    const p = Math.min(1, pr.age / pr.duration);
    const px = pr.fromX + (pr.toX - pr.fromX) * p;
    const py = pr.fromY + (pr.toY - pr.fromY) * p - Math.sin(p * Math.PI) * 34;
    ctx.save();
    ctx.shadowColor = pr.color; ctx.shadowBlur = 18;
    dot(ctx, px, py, 10 * (1 - p * 0.25), pr.color);
    dot(ctx, px, py, 5, '#fffbeb');
    ctx.restore();
  }

  for (const fl of d.cardFlights) {
    const p = Math.min(1, fl.age / fl.duration);
    const ease = 1 - Math.pow(1 - p, 3);
    const cx = fl.fromX + (fl.toX - fl.fromX) * ease;
    const cy = fl.fromY + (fl.toY - fl.fromY) * ease - Math.sin(p * Math.PI) * 38;
    const sx = fl.flip ? Math.abs(Math.cos(p * Math.PI)) : 1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(Math.max(0.06, sx) * 0.78, 0.78);
    if (fl.faceDown || (fl.flip && p < 0.5)) {
      drawCardBack(ctx, -71, -102, 142, 204, 0);
    } else if (fl.card) {
      drawHandCard(ctx, fl.card, { x: -71, y: -102, w: 142, h: 204, index: 0 }, state, time, {
        playable: true, effectiveCost: fl.card.cost, alpha: fl.isSpell ? 1 - p * 0.45 : 1,
      });
    }
    ctx.restore();
  }

  for (const pt of d.particles) {
    const p = Math.min(1, pt.age / pt.life);
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.shadowColor = pt.color; ctx.shadowBlur = 8;
    dot(ctx, pt.x, pt.y, pt.size * (1 - p * 0.5), pt.color);
    ctx.restore();
  }

  for (const ft of d.floatingTexts) {
    const p = ft.pinned ? 0.15 : Math.min(1, ft.age / ft.life);
    const alpha = ft.pinned ? 1 : p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;
    const sc = p < 0.16 ? 0.72 + (p / 0.16) * 0.42 : 1.06 - p * 0.08;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(ft.x, ft.y);
    ctx.scale(sc, sc);
    ctx.shadowColor = ft.color; ctx.shadowBlur = 14;
    drawText(ctx, ft.text, 0, 0, `900 ${ft.size}px ${FONT_UI}`, ft.color, 'center', ft.stroke, 7);
    ctx.restore();
  }

  if (d.toastTimer > 0 && d.toastText) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, d.toastTimer / 0.35);
    ctx.font = `800 15px ${FONT_UI}`;
    const tw = Math.min(540, ctx.measureText(d.toastText).width + 44);
    box(ctx, LOGICAL_W / 2 - tw / 2, 224, tw, 36, 18, 'rgba(15,23,42,0.94)', '#fbbf24', 2);
    drawText(ctx, d.toastText, LOGICAL_W / 2, 242.5, `800 15px ${FONT_UI}`, '#fef08a');
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Title Screen, Help Overlay, Victory Screen, Defeat Screen
// ---------------------------------------------------------------------------

function drawTitleScreen(ctx, state, ui, time) {
  drawHarborBackdrop(ctx, time, false);

  const showcase = [
    ['kelp_warden', 64, 468, -0.14],
    ['lantern_hound', 162, 492, 0.05],
    ['squall_tern', 974, 492, -0.05],
    ['beacon_titan', 1074, 468, 0.14],
  ];
  showcase.forEach(([id, sx, sy, rot], idx) => {
    const def = CARD_BY_ID[id];
    if (!def) return;
    const card = { ...def, baseAtk: def.atk ?? 0, baseHp: def.hp ?? 0, maxHp: def.hp ?? 0 };
    ctx.save();
    ctx.translate(sx + 71, sy + 102);
    ctx.rotate(rot);
    drawHandCard(ctx, card, { x: -71, y: -102, w: 142, h: 204, index: idx }, null, time, {
      playable: true, combo: idx === 1, effectiveCost: idx === 1 ? Math.max(0, card.cost - 1) : card.cost, scale: 0.88,
    });
    ctx.restore();
  });

  const btns = getTitleButtonRects();
  drawPillButton(ctx, btns.help, 'Help (H)', { hovered: ui.hoveredButton === 'help', active: state.helpOpen, accent: '#60a5fa' });
  drawPillButton(ctx, btns.mute, ui.muted ? 'Muted (M)' : 'Sound (M)', { hovered: ui.hoveredButton === 'mute', active: ui.muted, accent: '#2dd4bf' });

  ctx.save();
  drawLanternIcon(ctx, LOGICAL_W / 2, 74, 24, true, '#fbbf24');
  ctx.shadowColor = 'rgba(251,191,36,0.45)'; ctx.shadowBlur = 24;
  drawText(ctx, 'MOONLIT HARBOR DUEL', LOGICAL_W / 2, 146, `900 56px ${FONT_DISPLAY}`, vGrad(ctx, 114, 174, [[0, '#fffbeb'], [0.55, '#fde68a'], [1, '#f59e0b']]), 'center', 'rgba(5,10,22,0.92)', 8);
  ctx.shadowBlur = 0;
  drawText(ctx, 'A 4-Suit Lantern Card Duel on the Pier against Captain Vesper', LOGICAL_W / 2, 190, `700 18px ${FONT_UI}`, '#bae6fd');

  ['tide', 'ember', 'gale', 'stone'].forEach((sid, i) => {
    const sx = LOGICAL_W / 2 - 225 + i * 150;
    const suit = SUITS[sid];
    box(ctx, sx - 62, 212, 124, 32, 16, 'rgba(9,17,34,0.84)', suit.color, 1.5);
    drawSuitIcon(ctx, sid, sx - 42, 228, 9);
    drawText(ctx, suit.name.toUpperCase(), sx - 26, 229, `800 13px ${FONT_UI}`, suit.accent, 'left');
  });

  box(ctx, 290, 264, 700, 264, 18, 'rgba(8,17,34,0.88)', 'rgba(251,191,36,0.36)', 2);
  drawText(ctx, 'HOW TO PLAY', LOGICAL_W / 2, 292, `800 18px ${FONT_DISPLAY}`, '#fde68a');

  const tips = [
    ['1. Spend Lanterns', 'Click cards (or keys 1–7) to summon harbor allies & cast spells. Energy grows +1 each turn (max 8).', '#fbbf24'],
    ['2. Same-Suit Combo (-1)', 'Play two cards of the same suit in one turn to discount the next card by -1 lantern!', '#34d399'],
    ['3. Strike & Guard', 'Click a glowing ready ally, then click an enemy unit or Vesper. Clear GUARD units before striking face!', '#fb923c'],
    ['4. Claim the Pier', 'Reduce Capt. Vesper to 0 life to win. Press Space to end turn, H for keywords, M to mute.', '#c084fc'],
  ];
  tips.forEach(([head, body, acc], idx) => {
    const ty = 326 + idx * 48;
    drawText(ctx, head, 318, ty, `800 15px ${FONT_UI}`, acc, 'left');
    drawText(ctx, body, 318, ty + 20, `600 13.5px ${FONT_UI}`, '#e2e8f0', 'left');
  });

  for (const [key, r, title, sub, acc] of [
    ['calm', btns.calm, 'CALM TIDE', '24 Life · Tactical Duel · [Enter]', '#2dd4bf'],
    ['stormy', btns.stormy, 'STORMY GALE', '28 Life · Fierce Combo AI', '#c084fc'],
  ]) {
    const hov = ui.hoveredButton === key;
    const foc = ui.titleDifficulty === key;
    ctx.save();
    if (hov || foc) { ctx.shadowColor = acc; ctx.shadowBlur = hov ? 24 : 16; }
    const stops = hov ? [[0, '#1e3a5f'], [1, '#0f2340']] : [[0, 'rgba(17,32,58,0.96)'], [1, 'rgba(9,17,34,0.96)']];
    box(ctx, r.x, r.y, r.w, r.h, 16, vGrad(ctx, r.y, r.y + r.h, stops), hov ? '#fef08a' : foc ? acc : 'rgba(148,163,184,0.45)', hov || foc ? 3 : 1.8);
    ctx.shadowBlur = 0;
    drawText(ctx, title, r.x + r.w / 2, r.y + 28, `900 22px ${FONT_DISPLAY}`, '#fffbeb');
    drawText(ctx, sub, r.x + r.w / 2, r.y + 54, `700 13px ${FONT_UI}`, acc);
    ctx.restore();
  }
  drawText(ctx, 'Click a difficulty to begin, or press Enter to start immediately · ← / → to switch', LOGICAL_W / 2, 660, `700 13px ${FONT_UI}`, '#94a3b8');
  ctx.restore();
}

function drawHelpOverlay(ctx, ui) {
  const closeRect = getHelpCloseRect();
  const m = closeRect.modal;
  ctx.save();
  ctx.fillStyle = 'rgba(3, 8, 18, 0.78)';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  box(ctx, m.x, m.y, m.w, m.h, 20, vGrad(ctx, m.y, m.y + m.h, [[0, '#0f1f3a'], [1, '#081224']]), '#fbbf24', 2.4);

  box(ctx, closeRect.x, closeRect.y, closeRect.w, closeRect.h, 8, ui.hoveredButton === 'helpClose' ? '#b91c1c' : 'rgba(30,41,59,0.9)', '#fde68a', 1.5);
  drawText(ctx, '×', closeRect.x + closeRect.w / 2, closeRect.y + closeRect.h / 2 + 1, `900 18px ${FONT_UI}`, '#fffbeb');
  drawText(ctx, 'HARBOR DUEL GUIDE', LOGICAL_W / 2, m.y + 40, `900 30px ${FONT_DISPLAY}`, '#fde68a');

  const lx = m.x + 34;
  drawText(ctx, 'FOUR SUITS & COMBO (-1)', lx, m.y + 84, `800 16px ${FONT_UI}`, '#99f6e4', 'left');
  [
    ['tide', 'Tide — Healing, Guard units, and tidal board sweep.'],
    ['ember', 'Ember — Swift attackers, Blast damage, and burn spells.'],
    ['gale', 'Gale — Swift tempo, card draw, and +2/+2 creature buffs.'],
    ['stone', 'Stone — High-health Guards, Hero Armour, and titans.'],
  ].forEach(([sid, desc], i) => {
    const sy = m.y + 116 + i * 38;
    drawSuitIcon(ctx, sid, lx + 12, sy, 10);
    drawText(ctx, desc, lx + 32, sy + 1, `700 13.5px ${FONT_UI}`, '#e2e8f0', 'left');
  });

  box(ctx, lx, m.y + 266, 386, 66, 10, 'rgba(6,78,59,0.45)', '#34d399', 1.4);
  drawText(ctx, 'Same-Suit Combo Discount', lx + 14, m.y + 286, `800 14px ${FONT_UI}`, '#6ee7b7', 'left');
  drawText(ctx, 'Playing a card makes your next card of the same', lx + 14, m.y + 306, `600 13px ${FONT_UI}`, '#e2e8f0', 'left');
  drawText(ctx, 'suit this turn cost 1 fewer lantern (down to 0).', lx + 14, m.y + 322, `600 13px ${FONT_UI}`, '#e2e8f0', 'left');

  drawText(ctx, 'CONTROLS', lx, m.y + 364, `800 16px ${FONT_UI}`, '#fde68a', 'left');
  [
    'Click cards, units & portraits to play, target, and attack',
    'Keys 1–7: Play or select card from hand',
    'Space: End Turn   ·   Esc: Cancel target / close help',
    'Enter: Start / Play Again   ·   R: Restart   ·   H: Help   ·   M: Mute',
  ].forEach((ln, i) => drawText(ctx, ln, lx, m.y + 390 + i * 24, `600 13px ${FONT_UI}`, '#cbd5e1', 'left'));

  const rx = m.x + 454;
  drawText(ctx, 'KEYWORDS & RULES', rx, m.y + 84, `800 16px ${FONT_UI}`, '#fdba74', 'left');
  Object.entries(KEYWORDS).forEach(([kw, desc], i) => {
    const ky = m.y + 116 + i * 54;
    drawText(ctx, kw, rx, ky, `800 14.5px ${FONT_UI}`, '#fef08a', 'left');
    ctx.font = `600 13px ${FONT_UI}`;
    wrapLines(ctx, desc, 384).forEach((ln, li) => drawText(ctx, ln, rx, ky + 19 + li * 16, `600 13px ${FONT_UI}`, '#e2e8f0', 'left'));
  });

  box(ctx, rx, m.y + 394, 384, 86, 10, 'rgba(15,23,42,0.72)', 'rgba(148,163,184,0.35)', 1.2);
  drawText(ctx, 'Harbor Rules', rx + 14, m.y + 414, `800 13.5px ${FONT_UI}`, '#bae6fd', 'left');
  [
    '• Max 5 creatures per board, max 7 cards in hand.',
    '• Armour absorbs damage before your life drops.',
    '• Drawing from an empty deck deals 2 Mist Fatigue.',
  ].forEach((ln, i) => drawText(ctx, ln, rx + 14, m.y + 436 + i * 18, `600 12.5px ${FONT_UI}`, '#cbd5e1', 'left'));

  drawText(ctx, 'Press H or Esc or click outside to return to the table', LOGICAL_W / 2, m.y + m.h - 24, `700 13px ${FONT_UI}`, '#94a3b8');
  ctx.restore();
}

function drawEndOverlay(ctx, state, ui, time) {
  const isVictory = state.phase === 'victory';
  const btns = getEndScreenButtonRects();
  ctx.save();
  const scrim = ctx.createRadialGradient(LOGICAL_W / 2, LOGICAL_H / 2, 80, LOGICAL_W / 2, LOGICAL_H / 2, 740);
  scrim.addColorStop(0, isVictory ? 'rgba(20,30,56,0.76)' : 'rgba(14,12,34,0.80)');
  scrim.addColorStop(1, isVictory ? 'rgba(4,10,22,0.88)' : 'rgba(3,6,16,0.92)');
  ctx.fillStyle = scrim; ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  if (isVictory) {
    ctx.save();
    ctx.translate(LOGICAL_W / 2, 230);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6 + time * 0.08;
      poly(ctx, [[0, 0], [Math.cos(a - 0.09) * 520, Math.sin(a - 0.09) * 520], [Math.cos(a + 0.09) * 520, Math.sin(a + 0.09) * 520]], 'rgba(251,191,36,0.055)');
    }
    ctx.restore();
  }

  const mx = 310; const my = 122; const mw = 660; const mh = 476;
  const stops = isVictory ? [[0, 'rgba(18,36,66,0.96)'], [1, 'rgba(10,20,38,0.98)']] : [[0, 'rgba(28,18,42,0.96)'], [1, 'rgba(10,12,26,0.98)']];
  box(ctx, mx, my, mw, mh, 22, vGrad(ctx, my, my + mh, stops), isVictory ? '#fbbf24' : '#f87171', 3);

  drawLanternIcon(ctx, LOGICAL_W / 2, my + 56, 26, isVictory, isVictory ? '#fbbf24' : '#94a3b8');
  ctx.shadowColor = isVictory ? 'rgba(251,191,36,0.55)' : 'rgba(248,113,113,0.45)'; ctx.shadowBlur = 20;
  drawText(ctx, isVictory ? 'VICTORY!' : 'DEFEAT', LOGICAL_W / 2, my + 128, `900 50px ${FONT_DISPLAY}`, isVictory ? '#fef08a' : '#fecaca');
  ctx.shadowBlur = 0;
  drawText(ctx, isVictory ? 'Captain Vesper retreats into the moonlit harbor fog!' : 'Your harbor lantern fades beneath the tide.', LOGICAL_W / 2, my + 170, `700 18px ${FONT_UI}`, isVictory ? '#bae6fd' : '#cbd5e1');

  const stats = [
    ['Difficulty', state.difficulty === 'stormy' ? 'Stormy Gale' : 'Calm Tide', state.difficulty === 'stormy' ? '#c084fc' : '#2dd4bf'],
    ['Turns', String(state.turn), '#fde68a'],
    ['Your Life', `${state.player.life} / ${state.player.maxLife}`, isVictory ? '#6ee7b7' : '#fca5a5'],
    ['Vesper Life', `${state.ai.life} / ${state.ai.maxLife}`, isVictory ? '#6ee7b7' : '#fb923c'],
  ];
  const boxW = 142;
  const gap = 14;
  const startX = LOGICAL_W / 2 - (stats.length * boxW + (stats.length - 1) * gap) / 2;
  stats.forEach(([lbl, val, col], idx) => {
    const bx = startX + idx * (boxW + gap);
    const cx = bx + boxW / 2;
    box(ctx, bx, my + 218, boxW, 84, 12, 'rgba(7,13,28,0.85)', 'rgba(148,163,184,0.28)', 1.4);
    drawText(ctx, lbl.toUpperCase(), cx, my + 242, `700 12px ${FONT_UI}`, '#94a3b8');
    const valSize = fitText(ctx, val, boxW - 22, 22, 13, '900');
    drawText(ctx, val, cx, my + 274, `900 ${valSize}px ${FONT_UI}`, col);
  });

  drawText(ctx, `Cards played: You ${state.player.cardsPlayed}  ·  Capt. Vesper ${state.ai.cardsPlayed}`, LOGICAL_W / 2, my + 334, `700 14px ${FONT_UI}`, '#94a3b8');
  drawPillButton(ctx, btns.playAgain, isVictory ? 'Play Again' : 'Try Again', { hovered: ui.hoveredButton === 'playAgain', sublabel: '[Enter / R]', accent: isVictory ? '#fbbf24' : '#f87171' });
  drawPillButton(ctx, btns.title, 'Title Screen', { hovered: ui.hoveredButton === 'title', sublabel: 'Change Difficulty', accent: '#60a5fa' });
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Top-Level Frame Renderer
// ---------------------------------------------------------------------------

export function renderFrame(ctx, state, effects, ui, time) {
  ctx.save();
  const shake = effects && state.phase === 'playing' ? effects.getShakeOffset(time) : { x: 0, y: 0 };
  ctx.translate(shake.x, shake.y);

  if (state.phase === 'title') {
    drawTitleScreen(ctx, state, ui, time);
    if (state.helpOpen) drawHelpOverlay(ctx, ui);
    ctx.restore();
    return;
  }

  drawHarborBackdrop(ctx, time, true);

  let canTargetAiHero = false;
  const targetAi = new Set();
  const targetPlayer = new Set();
  if (state.phase === 'playing' && state.activeSide === 'player') {
    if (state.selectedAttackerUid) {
      const valid = getValidAttackTargets(state, 'player');
      canTargetAiHero = valid.heroAllowed;
      for (const uid of valid.unitUids) targetAi.add(uid);
    } else if (state.pendingSpellUid) {
      const sp = state.player.hand.find((c) => c.uid === state.pendingSpellUid);
      if (sp && sp.target === 'enemy') {
        canTargetAiHero = true;
        for (const u of state.ai.board) targetAi.add(u.uid);
      } else if (sp && sp.target === 'ally_creature') {
        for (const u of state.player.board) targetPlayer.add(u.uid);
      }
    }
  }

  for (const r of getOpponentHandRects(state.ai.hand.length)) drawCardBack(ctx, r.x, r.y, r.w, r.h, r.angle);
  drawOpponentPanel(ctx, state, ui, time, canTargetAiHero);
  drawPlayerPanel(ctx, state, time);
  drawEndTurnAndDecks(ctx, state, ui, time);
  drawTurnBanner(ctx, state, effects);

  for (const r of getBoardCardRects('ai', state.ai.board)) {
    drawBoardUnit(ctx, r.unit, r, 'ai', state, effects, time, {
      ready: false, selected: false, targetable: targetAi.has(r.unit.uid), hovered: ui.hoveredBoardUid === r.unit.uid,
    });
  }
  for (const r of getBoardCardRects('player', state.player.board)) {
    const ready = state.phase === 'playing' && state.activeSide === 'player' && r.unit.canAttack && !r.unit.attackedThisTurn && r.unit.atk > 0 && !state.pendingSpellUid;
    drawBoardUnit(ctx, r.unit, r, 'player', state, effects, time, {
      ready, selected: state.selectedAttackerUid === r.unit.uid, targetable: targetPlayer.has(r.unit.uid), hovered: ui.hoveredBoardUid === r.unit.uid,
    });
  }

  const handRects = getHandCardRects(state.player.hand, effects ? effects.data.hoverLift : null, state.pendingSpellUid);
  let hoveredEntry = null;
  for (const r of handRects) {
    if (r.card.uid === ui.hoveredHandUid && state.phase === 'playing') { hoveredEntry = r; continue; }
    drawHandCard(ctx, r.card, r, state, time, {
      playable: canPlayCard(state, 'player', r.card).ok,
      combo: isComboDiscounted(state, r.card, 'player'),
      effectiveCost: getEffectiveCost(state, r.card, 'player'),
      hovered: false,
      selected: state.pendingSpellUid === r.card.uid,
      hotkey: state.phase === 'playing' ? r.index + 1 : null,
    });
  }
  if (hoveredEntry) {
    drawHandCard(ctx, hoveredEntry.card, hoveredEntry, state, time, {
      playable: canPlayCard(state, 'player', hoveredEntry.card).ok,
      combo: isComboDiscounted(state, hoveredEntry.card, 'player'),
      effectiveCost: getEffectiveCost(state, hoveredEntry.card, 'player'),
      hovered: true,
      selected: state.pendingSpellUid === hoveredEntry.card.uid,
      hotkey: state.phase === 'playing' ? hoveredEntry.index + 1 : null,
    });
  }

  if (state.phase === 'playing' && state.activeSide === 'player') drawTargetingLine(ctx, state, ui, time);
  drawEffectsLayer(ctx, effects, state, time);
  if (state.phase === 'victory' || state.phase === 'defeat') drawEndOverlay(ctx, state, ui, time);
  if (state.helpOpen) drawHelpOverlay(ctx, ui);
  ctx.restore();
}
