import { clamp, distance, R, type Vec, type SnookerGame } from './engine';
import { steerAim } from './aim-control';
import type { TableRenderer } from './view2d';

export interface Stroke {
  angle: number;
  power: number;
  spin: Vec;
}

export class CueControls {
  private pointers = new Map<number, Vec>();
  private lastMouse?: Vec;
  private orbit = false;
  private pulling?: { origin: Vec; direction: Vec; distance: number; power: number; peak: number };
  private readonly lifetime = new AbortController();
  get power() {
    return this.pulling?.power;
  }
  get active() {
    return this.pointers.size > 0;
  }

  constructor(
    private canvas: HTMLCanvasElement,
    private game: SnookerGame,
    private shot: Stroke,
    private state: {
      point(x: number, y: number): Vec;
      view(): TableRenderer;
      enabled(): boolean;
      aiming(): boolean;
      placing(): boolean;
      unlock(): void;
      strike(power: number, manual?: boolean): void;
      releaseWhite(point: Vec): void;
      place(point: Vec, pick: boolean): void;
      changed(updateHud?: boolean): void;
    },
  ) {
    const { signal } = this.lifetime;
    canvas.addEventListener('pointerdown', this.down, { signal });
    canvas.addEventListener('pointermove', this.move, { signal });
    canvas.addEventListener('pointerup', this.up, { signal });
    canvas.addEventListener('pointercancel', this.cancel, { signal });
    canvas.addEventListener(
      'lostpointercapture',
      (e) => {
        if (this.pointers.has(e.pointerId)) this.cancel();
      },
      { signal },
    );
    canvas.addEventListener(
      'pointerleave',
      () => {
        this.lastMouse = undefined;
      },
      { signal },
    );
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    canvas.addEventListener('auxclick', (e) => e.preventDefault(), { signal });
    window.addEventListener('blur', this.cancel, { signal });
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!state.enabled() || this.active) return;
        e.preventDefault();
        state.view().zoomBy(e.deltaY * (e.deltaMode === 1 ? 16 : 1));
        state.changed(false);
      },
      { signal, passive: false },
    );
  }

  private down = (e: PointerEvent) => {
    if (e.button > 2 || !this.state.enabled() || this.pointers.size >= 2) return;
    e.preventDefault();
    this.state.unlock();
    this.canvas.focus({ preventScroll: true });
    this.canvas.setPointerCapture(e.pointerId);
    const view = this.state.view(),
      origin = this.state.point(e.clientX, e.clientY);
    view.freezeCamera?.();
    this.pointers.set(e.pointerId, origin);
    this.orbit = this.pointers.size > 1 || e.button !== 0 || e.altKey;
    if (this.orbit) {
      this.pulling = undefined;
      this.state.changed();
      return;
    }
    const point = view.point(origin.x, origin.y);
    if (this.state.placing()) {
      if (point) this.state.place(point, true);
      return;
    }
    if (!this.state.aiming()) return;
    // A mouse press must retain keyboard or Shift precision. Touch can aim
    // and pull in one motion, or grab the shaft without rotating the cue.
    const cue = this.game.cue;
    if (e.pointerType !== 'mouse') {
      if (!point) return;
      const { angle } = this.shot,
        dx = point.x - cue.x,
        dy = point.y - cue.y;
      const along = dx * Math.cos(angle) + dy * Math.sin(angle);
      const across = Math.abs(dx * Math.sin(angle) - dy * Math.cos(angle));
      const shaft = along < 0 && along > -1.9 && across < R * 2.5;
      if (!shaft && distance(point, cue) > R * 2) this.shot.angle = Math.atan2(dy, dx);
    }
    const a = view.project(cue),
      b = view.project({
        x: cue.x + Math.cos(this.shot.angle) * 0.15,
        y: cue.y + Math.sin(this.shot.angle) * 0.15,
      });
    const d = Math.max(0.001, distance(a, b));
    this.pulling = { origin, direction: { x: (b.x - a.x) / d, y: (b.y - a.y) / d }, distance: 0, power: 0, peak: 0 };
    this.state.changed();
  };

  private move = (e: PointerEvent) => {
    if (!this.state.enabled()) return;
    const last = this.pointers.get(e.pointerId);
    if (!last && (this.active || e.pointerType !== 'mouse')) return;
    const p = this.state.point(e.clientX, e.clientY);
    const previous = last ?? this.lastMouse;
    this.lastMouse = p;
    if (previous && p.x === previous.x && p.y === previous.y) return;
    const view = this.state.view();
    if (last) {
      this.pointers.set(e.pointerId, p);
      if (this.orbit) {
        const other = [...this.pointers.values()].find((o) => o !== p);
        if (other) view.zoomBy((distance(last, other) - distance(p, other)) * 5);
        view.orbit((p.x - last.x) / (other ? 2 : 1), (p.y - last.y) / (other ? 2 : 1));
      } else if (this.pulling) {
        this.pull(p);
        // Return to the origin to cancel or deliberately pass through
        // the cue ball. Consume the pointer before dispatching impact.
        if (this.pulling.peak >= 12 && this.pulling.distance <= -14 && this.state.aiming()) {
          const power = this.pulling.peak;
          this.pulling = undefined;
          this.pointers.delete(e.pointerId);
          if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
          this.state.strike(power, true);
        }
      } else if (this.state.placing()) {
        const point = view.point(p.x, p.y);
        if (point) this.state.place(point, false);
      }
    } else if (this.state.aiming()) {
      view.freezeCamera?.();
      if (e.shiftKey) {
        if (previous)
          this.shot.angle = steerAim(
            this.game.balls,
            this.shot.angle,
            { x: p.x - previous.x, y: p.y - previous.y },
            (q) => view.project(q),
            true,
          );
      } else {
        const point = view.point(p.x, p.y);
        const cue = this.game.cue;
        if (point && distance(point, cue) > R) this.shot.angle = Math.atan2(point.y - cue.y, point.x - cue.x);
      }
    } else return;
    this.state.changed(!!this.pulling);
  };

  private pull(p: Vec) {
    const drag = this.pulling!;
    const { origin, direction } = drag;
    drag.distance = (origin.x - p.x) * direction.x + (origin.y - p.y) * direction.y;
    const range = clamp(this.canvas.clientWidth * 0.15, 92, 190);
    drag.power = drag.distance > 3 ? clamp(((drag.distance - 3) * 100) / range, 1, 100) : 0;
    drag.peak = Math.max(drag.peak, drag.power);
  }

  private up = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    if (this.pulling) this.pull(this.state.point(e.clientX, e.clientY));
    const stroke = this.pulling;
    this.pulling = undefined;
    this.pointers.delete(e.pointerId);
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
    if (!this.orbit && this.state.placing() && this.state.enabled()) {
      const p = this.state.point(e.clientX, e.clientY);
      const point = this.state.view().point(p.x, p.y);
      if (point) this.state.releaseWhite(point);
    }
    if (stroke && stroke.distance > 8 && this.state.aiming() && this.state.enabled()) this.state.strike(stroke.power);
    this.state.changed();
  };

  cancel = () => {
    this.pulling = undefined;
    this.lastMouse = undefined;
    const ids = [...this.pointers.keys()];
    this.pointers.clear();
    for (const id of ids) if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
    this.state.changed();
  };

  dispose() {
    this.lifetime.abort();
    this.cancel();
  }
}
