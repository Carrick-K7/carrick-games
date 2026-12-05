// SPDX-License-Identifier: GPL-3.0-or-later
// Validation tooling uses the SDK's public render entry, not a new game/renderer.
import { getCanvasPoint, setCanvasDisplaySize } from '@carrick/game-sdk/render';
import type { NativeSession } from '../src/session.js';
export type SessionSurface = Pick<NativeSession, 'input' | 'draw' | 'unlockAudio' | 'setPresentationPaused' | 'flushNativeWrites' | 'destroy'>;

/** Same logical CSS coordinate system as the SDK; NEVER canvas.width / clientWidth. */
export class NativeCanvasHost {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly observer: ResizeObserver;
  private readonly listeners = new AbortController();
  private frame = 0;
  private width = 1;
  private height = 1;
  private dpr = 0;
  private heldMouse = false;
  private session: SessionSurface | null = null;
  private closing: Promise<void> | null = null;
  constructor(readonly canvas: HTMLCanvasElement, readonly stage: HTMLElement, private readonly fail: (error: unknown) => void) {
    const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('2D canvas unavailable'); this.ctx = ctx;
    const signal = this.listeners.signal;
    const safe = (action: () => void) => { try { action(); } catch (error) { this.fail(error); } };
    const point = (event: MouseEvent) => getCanvasPoint(canvas, this.width, this.height, event.clientX, event.clientY);
    const unlock = (event: Event) => { if (event.isTrusted && this.session) void this.session.unlockAudio().catch(this.fail); };
    const key = (event: KeyboardEvent) => safe(() => {
      if (event.code === 'F11' || event.key === 'F11') return; // Always browser-owned, including keyup.
      // DOM event properties are not enumerable: pass an explicit value snapshot for held-key release.
      const nativeKey = { code: event.code, key: event.key, altKey: event.altKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey, shiftKey: event.shiftKey, repeat: event.repeat, isComposing: event.isComposing };
      if (this.session?.input.key(nativeKey, event.type === 'keydown')) {
        event.preventDefault(); if (event.type === 'keydown') unlock(event);
      }
    });
    canvas.addEventListener('keydown', key, { signal }); canvas.addEventListener('keyup', key, { signal });
    canvas.addEventListener('mousemove', event => safe(() => { const p = point(event); this.session?.input.move(p.x, p.y, event); }), { signal });
    canvas.addEventListener('mousedown', event => safe(() => {
      canvas.focus({ preventScroll: true }); const p = point(event);
      if (this.session?.input.button(event.button, true, p.x, p.y, event, event.detail)) {
        this.heldMouse = true; event.preventDefault(); unlock(event);
      }
    }), { signal });
    // Window mouseup only releases this canvas's existing drag; it never unlocks another game.
    window.addEventListener('mouseup', event => safe(() => {
      if (!this.heldMouse) return; const p = point(event);
      this.session?.input.button(event.button, false, p.x, p.y, event); if (!event.buttons) this.heldMouse = false;
    }), { signal });
    canvas.addEventListener('wheel', event => safe(() => {
      const p = point(event);
      // DOM line=40 Win32 units (three lines/notch); page=one viewport in pixels.
      const delta = -event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 40 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? this.height : 1);
      if (this.session?.input.wheel(delta, p.x, p.y, event)) { event.preventDefault(); unlock(event); }
    }), { signal, passive: false });
    canvas.addEventListener('contextmenu', event => { if (this.session) event.preventDefault(); }, { signal });
    canvas.addEventListener('blur', () => safe(() => this.release()), { signal });
    window.addEventListener('blur', () => safe(() => this.release()), { signal });
    this.observer = new ResizeObserver(() => safe(() => this.resize())); this.observer.observe(stage);
    window.addEventListener('resize', () => safe(() => this.resize()), { signal });
    window.visualViewport?.addEventListener('resize', () => safe(() => this.resize()), { signal });
    this.resize();
    const tick = () => {
      safe(() => { if (this.dpr !== window.devicePixelRatio) this.resize(); this.draw(); });
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }
  attach(session: SessionSurface | null): void { this.release(); this.session = session; this.draw(); }
  release(): void { this.heldMouse = false; this.session?.input.releaseAll(); }
  private resize(): void {
    this.width = Math.max(1, this.stage.clientWidth); this.height = Math.max(1, this.stage.clientHeight);
    this.dpr = window.devicePixelRatio || 1;
    setCanvasDisplaySize(this.canvas, this.ctx, this.width, this.height, this.width, this.dpr);
    this.draw();
  }
  private draw(): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
    // No loading artwork, replacement renderer, smoothing/filter or fabricated frame.
    this.session?.draw(this.ctx, { x: 0, y: 0, width: this.width, height: this.height });
  }
  async pause(paused: boolean): Promise<void> { this.release(); await this.session?.setPresentationPaused(paused); this.draw(); }
  async flush(): Promise<void> { await this.session?.flushNativeWrites(); }
  async stop(): Promise<void> {
    if (this.closing) return this.closing;
    const session = this.session; if (!session) return;
    let failure: unknown;
    try { this.release(); } catch (error) { failure = error; }
    const invoke = (action: () => Promise<void>) => { try { return action(); } catch (error) { return Promise.reject(error); } };
    // Request a flush first, but install the terminal CPU/init fence immediately. Waiting for
    // presentation pause here could deadlock behind a pending browser audio transition.
    // NativeSession.destroy also flushes after that fence; both promises must settle before success.
    const flushing = invoke(() => session.flushNativeWrites());
    const closing = invoke(() => session.destroy());
    this.session = null; this.canvas.dataset.gameRunning = 'false'; this.draw();
    const pending = Promise.allSettled([flushing, closing]).then(results => {
      for (const result of results) if (result.status === 'rejected') failure ??= result.reason;
      if (failure) throw failure;
    });
    this.closing = pending;
    try { await pending; } finally { if (this.closing === pending) this.closing = null; }
  }
  dispose(): void {
    try { this.release(); }
    finally { this.listeners.abort(); this.observer.disconnect(); cancelAnimationFrame(this.frame); }
  }
}
