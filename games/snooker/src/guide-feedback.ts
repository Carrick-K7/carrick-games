import { POCKETS, R, clamp, distance, nearest, type Ball, type Guide, type GuideOutcome } from './engine';
import type { TableRenderer, TableSize } from './view2d';

const mint = '#86ffdc';
const amber = '#ffcd77';
const ink = '#0a201f';

function nearMiss(result: GuideOutcome) {
  return result.kind === 'stop' && (result.nearPocket !== undefined || !!result.rebound);
}

export function objectLine(guide: Guide) {
  if (guide.outcome?.kind === 'pot') return mint;
  return guide.outcome && nearMiss(guide.outcome) ? amber : '#d9e6ad';
}

function feedback(result: GuideOutcome, zh: boolean) {
  if (result.kind === 'pot') return { point: POCKETS[result.pocket] };
  if (result.kind === 'off') return { point: result.point };
  if (result.nearPocket !== undefined) return { point: result.point, text: zh ? '停在袋口' : 'Stops at jaws' };
  if (result.rebound) return { point: result.rebound, text: zh ? '袋角弹出' : 'Bounces out' };
  return { point: result.point };
}

// Keep the mark readable at the far end of the table, even from cue height.
// The projection follows the camera, while the text stays upright at any DPR.
export function drawGuideFeedback(
  ctx: CanvasRenderingContext2D,
  size: TableSize,
  view: TableRenderer,
  guide: Guide,
  balls: Ball[],
  zh: boolean,
) {
  if (!guide.outcome) return;
  const { point, text } = feedback(guide.outcome, zh);
  const pot = guide.outcome.kind === 'pot';
  const colour = objectLine(guide);
  const p = view.project(point);
  if (!Number.isFinite(p.x + p.y)) return;
  const radius = clamp(
    Math.max(
      distance(p, view.project({ ...point, x: point.x + R })),
      distance(p, view.project({ ...point, y: point.y + R })),
    ),
    6,
    18,
  );
  ctx.save();
  ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.setLineDash([]);
  if (!text) {
    const r = pot ? Math.max(9, radius) : radius;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = colour;
    ctx.lineWidth = pot ? 1.5 : 1;
    if (pot) {
      ctx.fillStyle = '#0a2424ed';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.5, p.y);
      ctx.lineTo(p.x - r * 0.12, p.y + r * 0.34);
      ctx.lineTo(p.x + r * 0.5, p.y - r * 0.36);
      ctx.lineWidth = Math.max(2, r * 0.18);
    } else ctx.globalAlpha = 0.53;
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const w = Math.ceil(ctx.measureText(text).width) + 16;
  const h = 22;
  const left = size.left + w / 2,
    right = size.width - size.right - w / 2;
  const top = size.top + h / 2,
    bottom = size.height - size.bottom - h / 2;
  const centres = balls.filter((b) => b.active).map((b) => view.project(b));
  const tracks = guide.segments.map(({ a, b }) => ({ a: view.project(a), b: view.project(b) }));
  // Try either side of the line before moving the label on top of a ball.
  const gap = radius + 10;
  let best = Infinity,
    x = 0,
    y = 0;
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, -1],
    [0, 1],
    [1, -1],
    [-1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const cx = p.x + dx * (gap + w / 2),
      cy = p.y + dy * (gap + h / 2);
    const u = clamp(cx, left, right),
      v = clamp(cy, top, bottom);
    let cost = Math.hypot(cx - u, cy - v) + (dx && dy ? 4 : 0);
    const covers = (b: { x: number; y: number }, margin: number) =>
      Math.abs(b.x - u) < w / 2 + margin && Math.abs(b.y - v) < h / 2 + margin;
    if (covers(p, radius)) cost += 200;
    if (tracks.some(({ a, b }) => covers(nearest({ x: u, y: v }, a, b), 4))) cost += 50;
    for (const b of centres) if (covers(b, radius)) cost += 80;
    if (cost < best) {
      best = cost;
      x = u;
      y = v;
    }
  }
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  if (distance(p, { x, y }) < w + gap + h) {
    const angle = Math.atan2(y - p.y, x - p.x);
    ctx.moveTo(p.x + radius * Math.cos(angle), p.y + radius * Math.sin(angle));
    ctx.lineTo(x, y);
  }
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = colour;
  ctx.stroke();
  ctx.translate(Math.round(x - w / 2), Math.round(y - h / 2));
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 6);
  ctx.fillStyle = '#0a201fef';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.fillText(text, 8, h / 2);
  ctx.restore();
}
