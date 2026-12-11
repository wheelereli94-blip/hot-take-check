// Draws the shareable verdict card on a canvas. Text only: no logos or photos.
import { wrapLines, clampHeat, sourceSummary } from './logic.js';

export const SIZES = {
  tall: { width: 1080, height: 1350, label: 'Tall (1080x1350)' },
  square: { width: 1080, height: 1080, label: 'Square (1080x1080)' },
};

export const VERDICT_COLORS = {
  'TRUE': '#22c55e',
  'MOSTLY TRUE': '#a3e635',
  'DEBATABLE': '#facc15',
  'MOSTLY FALSE': '#fb923c',
  'FALSE': '#ef4444',
};

const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const HEAVY = '"Arial Black", "Helvetica Neue", Impact, system-ui, sans-serif';

function font(weight, size, family = SANS) {
  return `${weight} ${size}px ${family}`;
}

function drawLines(ctx, lines, x, y, lineHeight) {
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineHeight));
  return y + lines.length * lineHeight;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function statBlock(ctx, { x, y, w, label, color, stat, compact, maxH }) {
  const pad = 26;
  const statSize = compact ? 32 : 36;
  const meanSize = compact ? 25 : 27;
  const measure = (s) => ctx.measureText(s).width;
  const layouts = [[2, 3], [2, 2], [2, 1], [1, 1], [1, 0]];
  let statLines = [];
  let meanLines = [];
  let h = 0;
  for (const [sMax, mMax] of layouts) {
    ctx.font = font(800, statSize);
    statLines = wrapLines(stat?.stat || 'No solid number found', w - pad * 2, measure, sMax);
    ctx.font = font(500, meanSize);
    meanLines = stat?.meaning && mMax ? wrapLines(stat.meaning, w - pad * 2, measure, mMax) : [];
    h = pad + 28 + 12 + statLines.length * (statSize + 8) + (meanLines.length ? 6 + meanLines.length * (meanSize + 8) : 0) + pad - 8;
    if (h <= maxH) break;
  }

  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillRect(x, y + 18, 8, h - 36);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = color;
  ctx.font = font(900, 24);
  ctx.fillText(label, x + pad, y + pad);
  let cy = y + pad + 28 + 12;
  ctx.fillStyle = '#ffffff';
  ctx.font = font(800, statSize);
  cy = drawLines(ctx, statLines, x + pad, cy, statSize + 8);
  if (meanLines.length) {
    ctx.fillStyle = '#b8bfcc';
    ctx.font = font(500, meanSize);
    drawLines(ctx, meanLines, x + pad, cy + 6, meanSize + 8);
  }
  return y + h;
}

/** Draws the card onto `canvas` and returns it. */
export function drawCard(canvas, { take, result, seasonLabel = '', size = 'tall', sources = [], searched = true }) {
  const { width: W, height: H } = SIZES[size] || SIZES.tall;
  const compact = size === 'square';
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const color = VERDICT_COLORS[result.verdict] || VERDICT_COLORS.DEBATABLE;
  const M = 64; // margin
  const measure = (s) => ctx.measureText(s).width;

  // Background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0b0d12');
  bg.addColorStop(1, '#191c26');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // Court-line accent (simple arcs, no marks or logos)
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(W, H, W * 0.55, Math.PI, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W, H, W * 0.3, Math.PI, Math.PI * 1.5);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, 14);

  // Header
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = font(900, 34, HEAVY);
  ctx.fillText('HOT TAKE CHECK', M, 52);
  if (seasonLabel) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#8a93a6';
    ctx.font = font(700, 26);
    ctx.fillText(seasonLabel.toUpperCase(), W - M, 58);
  }

  // The take, quoted
  ctx.textAlign = 'left';
  let y = 124;
  const maxTakeLines = compact ? 3 : 4;
  let takeSize = compact ? 46 : 52;
  ctx.font = font(800, takeSize);
  let takeLines = wrapLines(`“${take}”`, W - M * 2, measure, maxTakeLines);
  while (takeLines.length >= maxTakeLines - 1 && takeSize > (compact ? 34 : 38)) {
    takeSize -= 4;
    ctx.font = font(800, takeSize);
    takeLines = wrapLines(`“${take}”`, W - M * 2, measure, maxTakeLines);
    if (takeLines.length < maxTakeLines - 1) break;
  }
  ctx.fillStyle = '#e8ebf2';
  y = drawLines(ctx, takeLines, M, y, takeSize + 12) + (compact ? 20 : 34);

  // Verdict stamp
  const stampH = compact ? 150 : 180;
  ctx.save();
  ctx.translate(W / 2, y + stampH / 2);
  ctx.rotate(-0.045);
  let stampSize = compact ? 104 : 124;
  ctx.font = font(900, stampSize, HEAVY);
  while (ctx.measureText(result.verdict).width > W - M * 2 - 90 && stampSize > 50) {
    stampSize -= 4;
    ctx.font = font(900, stampSize, HEAVY);
  }
  const tw = ctx.measureText(result.verdict).width;
  const sw = tw + 90;
  ctx.strokeStyle = color;
  ctx.lineWidth = 12;
  roundRect(ctx, -sw / 2, -stampH / 2, sw, stampH, 18);
  ctx.stroke();
  ctx.lineWidth = 3;
  roundRect(ctx, -sw / 2 + 16, -stampH / 2 + 16, sw - 32, stampH - 32, 10);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(result.verdict, 0, 6);
  ctx.restore();
  y += stampH + (compact ? 26 : 38);

  // Heat meter
  const heat = clampHeat(result.heat);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = font(900, 30);
  ctx.fillText(`HEAT ${heat}`, M, y);
  const barX = M + 190;
  const barW = W - M - barX;
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  roundRect(ctx, barX, y + 4, barW, 24, 12);
  ctx.fill();
  const heatGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  heatGrad.addColorStop(0, '#38bdf8');
  heatGrad.addColorStop(0.5, '#facc15');
  heatGrad.addColorStop(1, '#ef4444');
  ctx.fillStyle = heatGrad;
  roundRect(ctx, barX, y + 4, Math.max(24, (barW * heat) / 100), 24, 12);
  ctx.fill();
  y += compact ? 54 : 64;

  // Ruling
  if (result.ruling) {
    const rulingSize = compact ? 32 : 36;
    ctx.font = font(600, rulingSize);
    ctx.fillStyle = '#d6dbe5';
    const rl = wrapLines(result.ruling, W - M * 2, measure, compact ? 1 : 2);
    y = drawLines(ctx, rl, M, y, rulingSize + 10) + (compact ? 20 : 30);
  }

  // Top stat for / against
  const footerTop = H - 120;
  const gap = 18;
  const maxH = Math.max(110, (footerTop - y - gap) / 2);
  y = statBlock(ctx, { x: M, y, w: W - M * 2, label: 'FOR', color: '#22c55e', stat: result.statsFor?.[0], compact, maxH }) + gap;
  statBlock(ctx, { x: M, y, w: W - M * 2, label: 'AGAINST', color: '#ef4444', stat: result.statsAgainst?.[0], compact, maxH });

  // Footer: where the numbers came from (keeps the card honest), then the app name.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#b8bfcc';
  ctx.font = font(600, 24);
  const srcLine = wrapLines(sourceSummary(sources, { searched }), W - M * 2, measure, 1)[0] || '';
  ctx.fillText(srcLine, W / 2, H - 74);
  ctx.fillStyle = '#8a93a6';
  ctx.font = font(700, 26);
  ctx.fillText('Checked free at Hot Take Check', W / 2, H - 36);
  // Small, quiet maker mark in the corner.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.font = font(600, 18);
  ctx.fillText('by5.app', W - 24, H - 12);
  return canvas;
}

export function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the image.'))), 'image/png');
  });
}
