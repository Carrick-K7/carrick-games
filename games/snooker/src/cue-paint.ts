import { cueCanvas } from './materials';
import type { Vec } from './geometry';

// Canvas paths use the same ash, ebony and veneer layout as the 3D shaft.
// Draw along +X from the tip, clipped to the projected taper.
export class CuePaint {
  private wood?: HTMLCanvasElement;
  draw(c: CanvasRenderingContext2D, len: number, tip: number, butt: number, start = 0, end = 1) {
    this.wood ??= cueCanvas();
    c.save();
    c.beginPath();
    c.moveTo(0, -tip);
    c.lineTo(len, -butt);
    c.lineTo(len, butt);
    c.lineTo(0, tip);
    c.closePath();
    c.fillStyle = '#ab8050';
    c.fill();
    c.shadowColor = 'transparent';
    c.save();
    c.clip();
    c.save();
    c.rotate(-Math.PI / 2);
    c.drawImage(this.wood, 0, 2048 * start, 128, 2048 * (end - start), -butt, 0, butt * 2, len);
    c.restore();
    // Align the reflected strip and shadow with the edges of the taper.
    const gradient = (stops: string[]) => {
      const g = c.createLinearGradient(0, -butt, 0, butt);
      stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
      return g;
    };
    c.fillStyle = gradient(['#36200a75', '#fffad937', '#fffde418', '#341c1233', '#1b120ab5']);
    c.fillRect(0, -butt, len, butt * 2);
    c.fillStyle = '#fff9d540';
    c.beginPath();
    c.moveTo(0, -tip * 0.51);
    c.lineTo(len, -butt * 0.51);
    c.lineTo(len, -butt * 0.36);
    c.lineTo(0, -tip * 0.36);
    c.fill();
    c.restore();
    if (start === 0) {
      const metal = c.createLinearGradient(0, -tip, 0, tip);
      ['#735027', '#f9e2a9', '#b38d45', '#5d421f', '#bd9758'].forEach((s, i) => metal.addColorStop(i / 4, s));
      c.fillStyle = metal;
      c.fillRect(-0.15 * tip, -tip, tip * 2.5, tip * 2);
      c.fillStyle = '#49362a';
      c.fillRect(-0.68 * tip, -tip, 0.55 * tip, tip * 2);
      c.fillStyle = '#7697ac';
      c.beginPath();
      c.ellipse(-0.63 * tip, 0, tip * 0.4, tip, 0, Math.PI / 2, Math.PI * 1.5);
      c.fill();
    }
    c.restore();
  }
}

export function paintRest(
  c: CanvasRenderingContext2D,
  project: (x: number, y: number, z: number) => Vec,
  hub: number,
  spread: number,
  skew: number,
  scale: number,
) {
  const point = project(0, hub, 0);
  c.save();
  c.lineCap = 'round';
  function stroke(a: Vec, b: Vec, w: number, color: string) {
    c.strokeStyle = color;
    c.lineWidth = w * scale;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  }
  const end = project(-1.51, hub + 0.07, 1.51 * skew);
  stroke(point, end, 0.016, '#63411f');
  stroke(point, end, 0.009, '#b8874c');
  stroke(point, end, 0.002, '#dfc288');
  stroke(point, project(-0.037, hub, 0.037 * skew), 0.014, '#c39b54');
  for (const sign of [-1, 1]) {
    const foot = project(0, 0.003, sign * spread);
    const joint = project(
      0,
      hub > 0.033 ? hub - 0.013 : hub * 0.58 + 0.002,
      sign * spread * (hub > 0.033 ? 0.85 : 0.5),
    );
    const ear = project(0, hub + 0.016, sign * 0.014);
    for (const [a, b] of [
      [foot, joint],
      [joint, point],
      [point, ear],
    ]) {
      stroke(a, b, 0.007, '#78501e');
      stroke(a, b, 0.004, '#dfb96a');
      stroke(a, b, 0.001, '#fff2b6');
    }
    stroke(foot, foot, 0.008, '#302b24');
    stroke(ear, ear, 0.006, '#393127');
  }
  c.restore();
}
