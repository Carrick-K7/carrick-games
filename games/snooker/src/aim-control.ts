import { R, clamp, type Ball, type Vec } from './engine';

// Relative screen-space steering: move the contact line by pixels at the
// target's depth, regardless of camera zoom, orientation or hidden cursor.
export function steerAim(balls: Ball[], angle: number, delta: Vec, project: (p: Vec) => Vec, fine = false) {
  const cue = balls[0];
  if (!cue?.active) return angle;
  const dx = Math.cos(angle),
    dy = Math.sin(angle);
  let depth = 1.2,
    best = Infinity;
  for (const b of balls) {
    if (!b.active || b.id === cue.id) continue;
    const x = b.x - cue.x,
      y = b.y - cue.y,
      along = x * dx + y * dy,
      across = Math.abs(x * dy - y * dx);
    if (along < R * 3 || across / along > 0.45) continue;
    const score = across / along + along * 0.012;
    if (score < best) {
      best = score;
      depth = clamp(along, 0.25, 3.6);
    }
  }
  const epsilon = 0.001;
  const a = project({ x: cue.x + Math.cos(angle - epsilon) * depth, y: cue.y + Math.sin(angle - epsilon) * depth });
  const b = project({ x: cue.x + Math.cos(angle + epsilon) * depth, y: cue.y + Math.sin(angle + epsilon) * depth });
  const jx = (b.x - a.x) / (2 * epsilon),
    jy = (b.y - a.y) / (2 * epsilon),
    magnitude = Math.hypot(jx, jy);
  if (!Number.isFinite(magnitude) || magnitude < 1) return angle;
  // Bound ill-conditioned, nearly end-on views; no attraction or snapping to balls.
  const sensitivity = (fine ? 0.12 : 0.72) / Math.max(320, magnitude);
  return (
    angle +
    clamp(((delta.x * jx + delta.y * jy) / magnitude) * sensitivity, fine ? -0.012 : -0.065, fine ? 0.012 : 0.065)
  );
}
