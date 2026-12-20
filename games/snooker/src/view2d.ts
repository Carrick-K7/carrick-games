import {
  TABLE,
  W,
  H,
  R,
  BAULK,
  DR,
  CUSHIONS,
  POCKETS,
  SPOTS,
  COLOURS,
  SnookerGame,
  Guide,
  Vec,
  powerGuide,
  clamp,
} from './engine';
import { shaftPosition, type CuePose } from './stroke';
import { POCKET_CAPS } from './table-spec';
export type TableSize = {
  width: number;
  height: number;
  dpr: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
};
export type ViewState = {
  venue: 'masters' | 'club';
  cameraLocked: boolean;
  instantCamera: boolean;
  cameraMode: 'table' | 'smart';
  angle: number;
  power: number;
  spin: Vec;
  guideLength: number;
  placing: boolean;
  aim: boolean;
  selected: number | null;
  pose: CuePose;
  travel: number;
  lift: number;
  follow: boolean;
  now: number;
  revision: number;
  position: number;
};
export interface TableRenderer {
  render(game: SnookerGame, state: ViewState): void | boolean;
  resize(size: TableSize): void;
  point(x: number, y: number): Vec | null;
  project(p: Vec): Vec;
  freezeCamera?(): void;
  resumeCamera?(): void;
  orbit(dx: number, dy: number): void;
  zoomBy(delta: number): void;
  resetCamera(): void;
}

export class View2D implements TableRenderer {
  private background = document.createElement('canvas');
  private scale = 1;
  private ox = 0;
  private oy = 0;
  private zoom = 1;
  private pan = { x: 0, y: 0 };
  private size!: TableSize;
  private vertical = false;
  private cachedGuide: Guide | null = null;
  private guideKey = '';
  private venue: ViewState['venue'] = 'masters';
  private dirty = true;

  constructor(private readonly ctx: CanvasRenderingContext2D) {}

  resize(size: TableSize) {
    this.size = size;
    const { width, height, top, bottom, left, right } = size;
    const w = Math.max(1, width - left - right),
      h = Math.max(1, height - top - bottom);
    this.vertical = h > w;
    this.scale = Math.min(Math.max(w, h) / (W + 0.45), Math.min(w, h) / (H + 0.45)) * this.zoom;
    this.ox = left + w / 2 + this.pan.x - ((this.vertical ? H : W) * this.scale) / 2;
    this.oy = top + h / 2 + this.pan.y - ((this.vertical ? -W : H) * this.scale) / 2;
    this.dirty = true;
  }

  private prepare(ctx: CanvasRenderingContext2D) {
    const { dpr } = this.size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(this.ox, this.oy);
    if (this.vertical) ctx.rotate(-Math.PI / 2);
    ctx.scale(this.scale, this.scale);
  }

  private drawTable() {
    const { width, height, dpr } = this.size;
    this.background.width = Math.round(width * dpr);
    this.background.height = Math.round(height * dpr);
    const c = this.background.getContext('2d')!;
    const w = this.background.width,
      h = this.background.height;
    const carpet = c.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.58);
    carpet.addColorStop(0, this.venue === 'masters' ? '#395456' : '#624638');
    carpet.addColorStop(1, this.venue === 'masters' ? '#101d23' : '#211b1b');
    c.fillStyle = carpet;
    c.fillRect(0, 0, w, h);
    this.prepare(c);
    c.save();
    c.shadowColor = '#000b';
    c.shadowBlur = this.scale * 0.2;
    c.shadowOffsetY = this.scale * 0.09;
    c.fillStyle = '#211b16';
    c.beginPath();
    const rim = TABLE.railWidth;
    c.roundRect(-rim, -rim, W + 2 * rim, H + 2 * rim, 0.04);
    c.fill();
    c.restore();
    const wood = c.createLinearGradient(0, -0.18, 0, H + 0.18);
    wood.addColorStop(0, '#66373b');
    wood.addColorStop(0.15, '#341d22');
    wood.addColorStop(0.65, '#442429');
    wood.addColorStop(1, '#68383a');
    c.fillStyle = wood;
    c.beginPath();
    c.roundRect(-rim, -rim, W + 2 * rim, H + 2 * rim, 0.04);
    c.fill();
    c.lineWidth = 0.002;
    c.strokeStyle = '#9b805b44';
    c.beginPath();
    c.roundRect(-0.151, -0.151, W + 0.302, H + 0.302, 0.071);
    c.stroke();
    const cloth = c.createRadialGradient(W * 0.45, H * 0.38, 0.01, W * 0.5, H * 0.5, W * 0.68);
    cloth.addColorStop(0, '#31833b');
    cloth.addColorStop(0.55, '#30813a');
    cloth.addColorStop(1, '#2e7e38');
    c.fillStyle = cloth;
    const edge = TABLE.rubberDepth;
    c.fillRect(-edge, -edge, W + 2 * edge, H + 2 * edge);
    // Fine, directional baize texture at a constant physical scale.
    c.globalAlpha = 0.045;
    c.lineWidth = 0.00065;
    c.strokeStyle = '#d0e3bb';
    c.beginPath();
    for (let y = -0.1; y < H + 0.1; y += 0.0032) {
      c.moveTo(-0.1, y);
      c.lineTo(W + 0.1, y);
    }
    c.stroke();
    c.globalAlpha = 1;
    POCKETS.forEach((p, index) => {
      const cap = POCKET_CAPS[index];
      const leather = c.createLinearGradient(0, p.y - 0.1, 0, p.y + 0.1);
      leather.addColorStop(0, '#593037');
      leather.addColorStop(1, '#46252c');
      c.beginPath();
      cap.forEach((point, i) => (i ? c.lineTo(point.x, point.y) : c.moveTo(point.x, point.y)));
      c.closePath();
      c.fillStyle = leather;
      c.fill();
      c.strokeStyle = '#8d555b20';
      c.lineWidth = 0.001;
      c.stroke();
      // A recessed well beneath the leather and rounded cushion jaws, without a raised ring.
      const well = c.createRadialGradient(p.x, p.y + 0.012, 0.012, p.x, p.y, p.well);
      well.addColorStop(0, '#030503');
      well.addColorStop(0.72, '#070b07');
      well.addColorStop(1, '#29271b');
      c.beginPath();
      c.arc(p.x, p.y, p.well, 0, Math.PI * 2);
      c.fillStyle = well;
      c.fill();
    });
    for (const [index, poly] of CUSHIONS.entries()) {
      c.save();
      c.shadowColor = '#0004';
      c.shadowBlur = this.scale * 0.007;
      c.shadowOffsetY = this.scale * 0.003;
      c.beginPath();
      poly.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.closePath();
      const surface =
        index < 4
          ? c.createLinearGradient(0, index < 2 ? 0 : H, 0, index < 2 ? -TABLE.rubberDepth : H + TABLE.rubberDepth)
          : c.createLinearGradient(index === 4 ? 0 : W, 0, index === 4 ? -TABLE.rubberDepth : W + TABLE.rubberDepth, 0);
      surface.addColorStop(0, '#286a30');
      surface.addColorStop(0.18, '#317c38');
      surface.addColorStop(0.75, '#34813b');
      surface.addColorStop(1, '#2b7133');
      c.fillStyle = surface;
      c.fill();
      c.restore();
      c.strokeStyle = '#91ae8038';
      c.lineWidth = 0.001;
      c.stroke();
    }
    c.lineWidth = 0.0015;
    c.strokeStyle = '#d2dfbc88';
    c.beginPath();
    c.moveTo(BAULK, 0);
    c.lineTo(BAULK, H);
    c.moveTo(BAULK, H / 2 + DR);
    c.arc(BAULK, H / 2, DR, Math.PI / 2, Math.PI * 1.5);
    c.stroke();
    for (const p of Object.values(SPOTS)) {
      c.fillStyle = '#d5deb2aa';
      c.beginPath();
      c.arc(p.x, p.y, 0.003, 0, Math.PI * 2);
      c.fill();
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '.025px Georgia';
    c.fillStyle = '#c6b28c';
    c.fillText('C A R R I C K', W / 2 + 0.28, H + 0.146);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  render(game: SnookerGame, state: ViewState) {
    if (this.dirty || this.venue !== state.venue) {
      this.venue = state.venue;
      this.drawTable();
      this.dirty = false;
    }
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.background, 0, 0);
    this.prepare(c);
    if (game.hand && state.placing) {
      c.fillStyle = '#dce9b919';
      c.beginPath();
      c.moveTo(BAULK, H / 2 + DR);
      c.arc(BAULK, H / 2, DR, Math.PI / 2, Math.PI * 1.5);
      c.closePath();
      c.fill();
    }
    if (state.aim && !state.placing && game.status !== 'moving') {
      const key = [
        state.angle,
        state.guideLength,
        state.power,
        state.spin.x,
        state.spin.y,
        state.lift,
        state.position,
        game.world.pace,
      ].join('|');
      if (key !== this.guideKey) {
        this.guideKey = key;
        this.cachedGuide = powerGuide(
          game.balls, state.angle, state.power, state.spin, state.guideLength, state.lift, game.world.pace,
        );
      }
      this.drawGuide(this.cachedGuide!);
    }
    for (const b of game.balls) {
      let scale = 1 + clamp(b.z, -0.04, 0.2) * 0.5,
        alpha = 1,
        x = b.x,
        y = b.y;
      if (!b.active) {
        const t = clamp((game.world.time - b.sunkAt) / 0.25, 0, 1);
        if (t >= 1 || b.pocket < 0) continue;
        const p = POCKETS[b.pocket];
        x += (p.x - x) * t;
        y += (p.y - y) * t;
        scale = 1 - t * 0.65;
        alpha = 1 - t;
      }
      c.save();
      c.globalAlpha = alpha;
      const rr = R * scale;
      c.shadowColor = '#021507b0';
      c.shadowBlur = 0.016 * this.scale;
      c.shadowOffsetY = 0.01 * this.scale;
      c.shadowOffsetX = 0.003 * this.scale;
      c.beginPath();
      c.arc(x, y, rr, 0, Math.PI * 2);
      c.fillStyle = COLOURS[b.value];
      c.fill();
      c.shadowColor = 'transparent';
      const shade = c.createRadialGradient(
        x - rr * 0.32,
        y - rr * 0.4,
        rr * 0.08,
        x + rr * 0.2,
        y + rr * 0.25,
        rr * 1.2,
      );
      shade.addColorStop(0, '#ffffff85');
      shade.addColorStop(0.2, '#ffffff18');
      shade.addColorStop(0.5, '#ffffff00');
      shade.addColorStop(1, '#00000090');
      c.fillStyle = shade;
      c.fill();
      c.fillStyle = '#fff9';
      c.beginPath();
      c.ellipse(x - rr * 0.27, y - rr * 0.45, rr * 0.24, rr * 0.105, -0.3, 0, Math.PI * 2);
      c.fill();
      if (b.id === state.selected) {
        c.strokeStyle = '#e4edc3';
        c.lineWidth = 0.002;
        c.setLineDash([0.009, 0.007]);
        c.beginPath();
        c.arc(b.x, b.y, R + 0.012, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    }
    if ((state.aim || state.follow) && !state.placing && game.cue.active) this.drawCue(state);
  }
  private drawGuide(g: Guide) {
    const c = this.ctx;
    c.save();
    c.lineWidth = Math.max(0.0014, 1 / this.scale);
    c.lineCap = 'round';
    for (const s of g.segments) {
      c.strokeStyle = s.kind === 'object' ? '#d9e6adac' : s.kind === 'tangent' ? '#bdd6d680' : '#e7efdb90';
      c.setLineDash(s.kind === 'object' ? [0.018, 0.015] : s.kind === 'tangent' ? [0.01, 0.014] : [0.035, 0.02]);
      c.beginPath();
      c.moveTo(s.a.x, s.a.y);
      c.lineTo(s.b.x, s.b.y);
      c.stroke();
    }
    if (g.outcome) {
      const p = g.outcome.point,
        pot = g.outcome.kind === 'pot';
      c.setLineDash([]);
      c.beginPath();
      c.arc(p.x, p.y, pot ? 0.007 : R, 0, Math.PI * 2);
      if (pot) {
        c.fillStyle = '#d9e6adcc';
        c.fill();
      } else {
        c.strokeStyle = '#c0c8bc73';
        c.stroke();
      }
    }
    if (g.ghost) {
      c.setLineDash([]);
      c.strokeStyle = '#e7efdbac';
      c.beginPath();
      c.arc(g.ghost.x, g.ghost.y, R, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }
  private drawCue(s: ViewState) {
    const c = this.ctx,
      p = shaftPosition(s.pose, s.travel),
      gap = 0.004 - 0.005;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(s.angle);
    c.scale(Math.cos(s.pose.elevation), 1);
    if (s.pose.extension) {
      c.fillStyle = '#221e1a';
      c.fillRect(-1.94, -0.013, 0.47, 0.026);
    }
    c.shadowColor = '#0008';
    c.shadowBlur = 0.008 * this.scale;
    c.shadowOffsetY = 0.009 * this.scale;
    const grad = c.createLinearGradient(0, -0.014, 0, 0.014);
    grad.addColorStop(0, '#b08e56');
    grad.addColorStop(0.4, '#e0ce96');
    grad.addColorStop(1, '#7b552e');
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(-gap, -0.00475);
    c.lineTo(-gap - 1.475, -0.0147);
    c.lineTo(-gap - 1.475, 0.0147);
    c.lineTo(-gap, 0.00475);
    c.closePath();
    c.fill();
    c.shadowColor = 'transparent';
    c.save();
    c.clip();
    c.strokeStyle = '#684a294a';
    c.lineWidth = 0.0005;
    for (let n = -3; n < 4; n++) {
      c.beginPath();
      for (let x = 0; x < 1.48; x += 0.015) {
        const y = n * 0.002 + Math.sin(x * 15 + n) * 0.0012;
        if (x) c.lineTo(-gap - x, y);
        else c.moveTo(-gap, y);
      }
      c.stroke();
    }
    for (const sign of [-1, 1]) {
      c.fillStyle = '#151712';
      c.strokeStyle = '#d6c493';
      c.lineWidth = 0.0006;
      c.beginPath();
      c.moveTo(-gap - 0.81, sign * 0.007);
      c.quadraticCurveTo(-gap - 0.99, 0, -gap - 1.1, 0);
      c.lineTo(-gap - 1.475, 0);
      c.lineTo(-gap - 1.475, sign * 0.016);
      c.lineTo(-gap - 1.09, sign * 0.012);
      c.closePath();
      c.fill();
      c.stroke();
    }
    c.fillStyle = '#837144';
    c.beginPath();
    c.moveTo(-gap - 1.17, 0);
    c.lineTo(-gap - 1.46, -0.008);
    c.lineTo(-gap - 1.46, 0.008);
    c.closePath();
    c.fill();
    c.restore();
    c.fillStyle = '#b7a46b';
    c.fillRect(-gap - 0.012, -0.0048, 0.011, 0.0096);
    c.fillStyle = '#607c87';
    c.fillRect(-gap, -0.00475, 0.004, 0.0095);
    c.restore();
  }
  point(x: number, y: number) {
    const u = (x - this.ox) / this.scale,
      v = (y - this.oy) / this.scale;
    return this.vertical ? { x: -v, y: u } : { x: u, y: v };
  }
  project(p: Vec) {
    return {
      x: this.ox + (this.vertical ? p.y : p.x) * this.scale,
      y: this.oy + (this.vertical ? -p.x : p.y) * this.scale,
    };
  }
  orbit(dx: number, dy: number) {
    const { width, height } = this.size;
    this.pan.x = clamp(this.pan.x + dx, -width * 0.55, width * 0.55);
    this.pan.y = clamp(this.pan.y + dy, -height * 0.55, height * 0.55);
    this.resize(this.size);
  }
  zoomBy(delta: number) {
    this.zoom = clamp(this.zoom * Math.exp(-delta * 0.001), 0.8, 3);
    this.resize(this.size);
  }
  resetCamera() {
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.resize(this.size);
  }
  release() {
    this.background.width = this.background.height = 0;
    this.dirty = true;
  }
}
