/**
 * 0.5.1 M2 main-thread budget instrument.
 *
 * Before moving construction into a Worker, the release needs the real numbers: how
 * long each chunk build blocks the main thread, and what the long-task / blocking
 * distribution looks like during a cold start. This module only measures — it never
 * changes what runs on which thread.
 *
 * Two browsers signals are collected:
 * - `longtask` entries (≥50 ms tasks) give the classic distribution;
 * - `long-animation-frame` (LoAF) entries attribute blocking to scripts, which is what
 *   decides whether a chunk build is actually the spike.
 */

export interface TaskStats {
  count: number;
  p50: number;
  p95: number;
  max: number;
}

/** Samples for one producer; bounded so a 30 km audit run cannot grow without limit. */
export interface SampleSet {
  count: number;
  recent: number[];
}

export interface LongTaskSample {
  /** performance.now() at task start. */
  start: number;
  duration: number;
  name: string;
}

export interface LoafSample {
  start: number;
  duration: number;
  blockingDuration: number;
  /** The longest script inside the frame, by attribution. */
  script: string;
  scriptDuration: number;
}

export interface RenderFrame {
  /** performance.now() of the frame start. */
  at: number;
  prepare: number;
  draw: number;
  present: number;
  total: number;
  geometries: number;
  textures: number;
  drawCalls: number;
}

export interface MainThreadAudit {
  longTasks: LongTaskSample[];
  longTaskStats: TaskStats;
  loaf: LoafSample[];
  loafBlockingStats: TaskStats;
  /** Chunk mesh build wall time per build, ms (same order as the builds). */
  meshBuilds: TaskStats;
  /** Per-frame wall time, p50/p95/max (includes software rasterisation). */
  frames: TaskStats;
  /** Worker-path assembly split: buffer wrap vs texture-bearing extras. */
  buildDetail: { wrap: TaskStats; extras: TaskStats; stops: TaskStats; facade: TaskStats; furniture: TaskStats };
  /** The slowest frames with their prepare/draw/present split. */
  slowFrames: RenderFrame[];
  /** Per-segment distribution over every sampled frame (ms). */
  frameSegments: { prepare: TaskStats; draw: TaskStats; present: TaskStats };
}

const MAX_SAMPLES = 4000;

const emptyStats = (): TaskStats => ({ count: 0, p50: 0, p95: 0, max: 0 });

export function taskStats(values: number[]): TaskStats {
  if (!values.length) return emptyStats();
  const sorted = [...values].sort((a, b) => a - b);
  const at = (fraction: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * fraction)))];
  return {
    count: sorted.length,
    p50: Math.round(at(0.5) * 1000) / 1000,
    p95: Math.round(at(0.95) * 1000) / 1000,
    max: Math.round(sorted[sorted.length - 1] * 1000) / 1000,
  };
}

const SLOW_FRAMES = 20;
const slowFrames: RenderFrame[] = [];
const frameTotals: number[] = [];
const prepareSamples: number[] = [];
const wrapSamples: number[] = [];
const extrasSamples: number[] = [];
const stopSamples: number[] = [];
const facadeSamples: number[] = [];
const furnitureSamples: number[] = [];
const drawSamples: number[] = [];
const presentSamples: number[] = [];
const longTasks: LongTaskSample[] = [];
const loaf: LoafSample[] = [];
const meshBuilds: number[] = [];
let started = false;

function scriptLabel(entry: PerformanceEntry): { script: string; duration: number } {
  const scripts = (entry as unknown as { scripts?: Array<{ invoker?: string; sourceURL?: string; sourceFunctionName?: string; duration?: number }> }).scripts ?? [];
  let best = { script: 'unknown', duration: 0 };
  for (const script of scripts) {
    const duration = Number(script.duration ?? 0);
    if (duration <= best.duration) continue;
    const source = (script.sourceURL ?? '').split('/').pop() ?? '';
    best = { script: `${script.invoker ?? 'script'}${source ? `@${source}` : ''}`, duration };
  }
  return best;
}

/** Registers the two observers once; safe to call on every mount. */
export function startTaskAudit() {
  if (started || typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') return;
  started = true;
  const pushLongTask = (entries: PerformanceEntryList) => {
    for (const entry of entries) {
      if (longTasks.length >= MAX_SAMPLES) return;
      longTasks.push({ start: entry.startTime, duration: entry.duration, name: entry.name });
    }
  };
  try { new PerformanceObserver(list => pushLongTask(list.getEntries())).observe({ entryTypes: ['longtask'] }); } catch { /* unsupported */ }
  try {
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (loaf.length >= MAX_SAMPLES) return;
        const attribution = scriptLabel(entry);
        loaf.push({
          start: entry.startTime,
          duration: entry.duration,
          blockingDuration: Number((entry as unknown as { blockingDuration?: number }).blockingDuration ?? 0),
          script: attribution.script,
          scriptDuration: Math.round(attribution.duration * 1000) / 1000,
        });
      }
    }).observe({ type: 'long-animation-frame' } as PerformanceObserverInit);
  } catch { /* unsupported: longtask still covers the budget */ }
}

/** 0.5.1: split the Worker path's main-thread assembly into wrap vs extras. */
/** Textured extras sub-phases: stop bodies, near-facade bands, street furniture. */
export function recordExtrasDetail(stopsMs: number, facadeMs: number, furnitureMs: number) {
  if (stopSamples.length < MAX_SAMPLES) stopSamples.push(Math.round(stopsMs * 1000) / 1000);
  if (facadeSamples.length < MAX_SAMPLES) facadeSamples.push(Math.round(facadeMs * 1000) / 1000);
  if (furnitureSamples.length < MAX_SAMPLES) furnitureSamples.push(Math.round(furnitureMs * 1000) / 1000);
}

export function recordBuildDetail(wrapMs: number, extrasMs: number) {
  if (wrapSamples.length < MAX_SAMPLES) wrapSamples.push(Math.round(wrapMs * 1000) / 1000);
  if (extrasMs > 0 && extrasSamples.length < MAX_SAMPLES) extrasSamples.push(Math.round(extrasMs * 1000) / 1000);
}

/** Per-chunk construction wall time (main thread today). */
export function recordMeshBuildSample(ms: number) {
  if (meshBuilds.length >= MAX_SAMPLES) return;
  meshBuilds.push(Math.round(ms * 1000) / 1000);
}

function round(value: number) { return Math.round(value * 1000) / 1000; }

/** Per-frame render breakdown; only the slowest frames keep their segment detail. */
export function recordRenderFrame(frame: Omit<RenderFrame, 'at' | 'total' | 'prepare' | 'draw' | 'present'> & { start: number; prepare: number; draw: number; present: number }) {
  const total = frame.prepare + frame.draw + frame.present;
  if (frameTotals.length < MAX_SAMPLES) {
    frameTotals.push(round(total));
    prepareSamples.push(round(frame.prepare));
    drawSamples.push(round(frame.draw));
    presentSamples.push(round(frame.present));
  }
  const entry: RenderFrame = {
    at: round(frame.start), prepare: round(frame.prepare), draw: round(frame.draw), present: round(frame.present),
    total: round(total), geometries: frame.geometries, textures: frame.textures, drawCalls: frame.drawCalls,
  };
  if (slowFrames.length < SLOW_FRAMES) { slowFrames.push(entry); slowFrames.sort((a, b) => b.total - a.total); return; }
  if (entry.total <= slowFrames[slowFrames.length - 1].total) return;
  slowFrames[slowFrames.length - 1] = entry;
  slowFrames.sort((a, b) => b.total - a.total);
}

export function taskAudit(): MainThreadAudit {
  return {
    longTasks: longTasks.slice(),
    longTaskStats: taskStats(longTasks.map(sample => sample.duration)),
    loaf: loaf.slice(),
    loafBlockingStats: taskStats(loaf.map(sample => sample.blockingDuration)),
    meshBuilds: taskStats(meshBuilds),
    frames: taskStats(frameTotals),
    slowFrames: slowFrames.map(frame => ({ ...frame })),
    frameSegments: {
      prepare: taskStats(prepareSamples),
      draw: taskStats(drawSamples),
      present: taskStats(presentSamples),
    },
    buildDetail: {
      wrap: taskStats(wrapSamples),
      extras: taskStats(extrasSamples),
      stops: taskStats(stopSamples),
      facade: taskStats(facadeSamples),
      furniture: taskStats(furnitureSamples),
    },
  };
}

export function resetTaskAudit() {
  longTasks.length = 0;
  loaf.length = 0;
  meshBuilds.length = 0;
  frameTotals.length = 0;
  slowFrames.length = 0;
  prepareSamples.length = 0;
  wrapSamples.length = 0;
  extrasSamples.length = 0;
  stopSamples.length = 0;
  facadeSamples.length = 0;
  furnitureSamples.length = 0;
  drawSamples.length = 0;
  presentSamples.length = 0;
}
