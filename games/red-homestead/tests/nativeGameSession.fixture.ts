// Synthetic public NativeSession double, resolved ONLY by the DOM test's in-memory bundler.
import { NativeInputBridge, fitGuestFrame, type NativeSessionOptions, type ViewRect } from '@carrick/ra2-native';
export const sessions: NativeSession[] = [];
export let holdClose = false;
let rejectStart = false;
export function failNextStart() { rejectStart = true; }
export function setHoldClose(value: boolean) { holdClose = value; }
export class NativeSession {
  readonly input = new NativeInputBridge();
  readonly messages: number[][] = [];
  readonly keyChanges: Array<{ key: number; down: boolean }> = [];
  readonly keys: Record<number, boolean> = {};
  cursor = { x: 0, y: 0 };
  starts = 0; closes = 0; draws = 0; unlocks = 0; startHadUserActivation = false; paused = false; dead = false;
  area: ViewRect | null = null; private end: (() => void) | null = null;
  constructor(readonly options: NativeSessionOptions) {
    sessions.push(this); this.input.bind({ setKeyState: (key, down) => { this.keys[key] = down; this.keyChanges.push({ key, down }); }, postMessage: (...args: number[]) => { this.messages.push(args); },
      setCursorPosition: (x, y) => { this.cursor = { x, y }; } });
  }
  start() { this.starts++; this.startHadUserActivation = navigator.userActivation.isActive;
    if (rejectStart) { rejectStart = false; return Promise.reject(new Error('synthetic startup failure')); }
    this.options.onStatus?.({ phase: 'running', detail: 'SYNTHETIC GUEST — no VM' }); return Promise.resolve(); }
  setPresentationPaused(paused: boolean) { this.paused = paused; this.input.setEnabled(!paused); return Promise.resolve(); }
  unlockAudio() { this.unlocks++; return Promise.resolve(!this.dead && !this.paused); }
  draw(ctx: CanvasRenderingContext2D, content: ViewRect) {
    if (this.dead) throw new Error('Draw after fake close'); this.draws++;
    const area = fitGuestFrame(640, 480, content); this.area = area;
    ctx.fillStyle = '#255a80'; ctx.fillRect(area.x, area.y, area.width, area.height);
    ctx.fillStyle = '#ffaa22'; ctx.fillRect(area.x, area.y, 5, area.height); ctx.fillStyle = '#88ff88'; ctx.fillRect(area.x + area.width - 5, area.y, 5, area.height);
    ctx.fillStyle = '#ffffff'; ctx.fillText('SYNTHETIC GUEST FRAME — NOT RA2', area.x + 8, area.y + 20);
    this.input.setArea(area, 640, 480); this.input.setEnabled(!this.paused); return area;
  }
  destroy() { this.closes++; this.dead = true; this.input.destroy(); return holdClose ? new Promise<void>(resolve => { this.end = resolve; }) : Promise.resolve(); }
  finishClose() { this.end?.(); this.end = null; }
}
