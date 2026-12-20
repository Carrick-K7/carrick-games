import type { Vec } from './engine';

export function limitSpin(spin: Vec): Vec {
  const length = Math.max(1, Math.hypot(spin.x, spin.y));
  return { x: spin.x / length, y: spin.y / length };
}

export function spinFromKey(spin: Vec, key: string, step = 0.1): Vec | null {
  const moves: Record<string, Vec> = {
    w: { x: 0, y: step },
    s: { x: 0, y: -step },
    a: { x: -step, y: 0 },
    d: { x: step, y: 0 },
    ArrowUp: { x: 0, y: step },
    ArrowDown: { x: 0, y: -step },
    ArrowLeft: { x: -step, y: 0 },
    ArrowRight: { x: step, y: 0 },
  };
  if (key.toLowerCase() === 'x') return { x: 0, y: 0 };
  const move = moves[key] ?? moves[key.toLowerCase()];
  return move ? limitSpin({ x: spin.x + move.x, y: spin.y + move.y }) : null;
}

export function spinName({ x, y }: Vec, zh = true) {
  if (Math.hypot(x, y) < 0.08) return zh ? '中杆' : 'Centre';
  const high = y > 0.05,
    low = y < -0.05;
  const right = x > 0.05,
    left = x < -0.05;
  if (zh) return (high ? '高杆' : low ? '低杆' : '') + (right ? '右塞' : left ? '左塞' : '');
  const side = right ? 'right' : left ? 'left' : '';
  if (!high && !low) return right ? 'Right side' : 'Left side';
  return [high ? 'High' : 'Low', side].filter(Boolean).join(' ');
}
