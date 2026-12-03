/**
 * Cold-start loading audit for the M288 release (0.3.5).
 *
 * The page starts this sampler as soon as the game module boots, so the gate covers
 * the window before the 3D scene exists as well: those samples are `masked`, which is
 * one of the two accepted states. Once the scene exists it answers through an identity
 * render probe (the same owner-colour technique as the road coverage audit); a sample
 * is only accepted when it is masked or the pixel under the bus belongs to road/paint.
 *
 * The sampler is diagnostic only. It does not gate gameplay by itself; the scene ends
 * the masked state when the identity probe first sees a carriageway under the bus.
 */

import { recordMeshBuildSample } from './long-tasks'

export type LoadingCategory = string | null

export interface LoadingSample {
  /** performance.now() at sample time (ms since navigation start). */
  t: number
  masked: boolean
  /** Pixel owner under the bus from the identity render, when unmasked. */
  category: LoadingCategory
  /** Route distance in metres at sample time. */
  distanceMeters: number | null
}

export interface LoadingMetrics {
  startedAt: number
  firstRoadFrameAt: number | null
  drivableAt: number | null
  allChunksAt: number | null
  chunksTotal: number
  chunksDataLoaded: number
  chunksMeshed: number
  requests: number
  bytes: number
  /** Pack bytes already downloaded when the player could first drive (M2 metric). */
  drivableBytes: number
  /** Pack requests already issued when the player could first drive (M2 metric). */
  drivableRequests: number
  fetchMs: number
  parseMs: number
  meshBuildMs: number
  maxFrameGapMs: number
  blockedMs: number
  tiers: { full: number; medium: number; none: number }
}

export interface LoadingProbe {
  masked: boolean
  category: LoadingCategory
  distanceMeters: number | null
}

const freshMetrics = (): LoadingMetrics => ({
  startedAt: 0, firstRoadFrameAt: null, drivableAt: null, allChunksAt: null,
  chunksTotal: 0, chunksDataLoaded: 0, chunksMeshed: 0,
  requests: 0, bytes: 0, drivableBytes: 0, drivableRequests: 0, fetchMs: 0, parseMs: 0, meshBuildMs: 0,
  maxFrameGapMs: 0, blockedMs: 0, tiers: { full: 0, medium: 0, none: 0 },
})

let metrics: LoadingMetrics = freshMetrics()
let samples: LoadingSample[] = []
let probe: (() => LoadingProbe) | null = null
let timer: number | null = null
let frameHandle: number | null = null
let lastSampleAt = 0
let tickerHandle: number | null = null
let lastProbeError: string | null = null

function expose() {
  if (typeof window === 'undefined') return
  ;(window as unknown as { __CARRICK_BUS_SIM_LOADING__?: unknown }).__CARRICK_BUS_SIM_LOADING__ = {
    samples: samples.slice(), metrics: { ...metrics, tiers: { ...metrics.tiers } },
    probeRegistered: probe !== null, lastProbeError,
  }
}

export function startLoadingAudit() {
  if (typeof window === 'undefined' || timer !== null) return
  metrics = freshMetrics()
  metrics.startedAt = performance.now()
  // Sample every rendered frame; a 100 ms timer covers idle/hidden windows. Frame-based
  // sampling is stricter than the 100 ms contract because a blocked main thread renders
  // no new frame at all, so the last masked frame stays on screen.
  const sample = () => {
    if (samples.length >= 4000) return
    const t = performance.now()
    let result: LoadingProbe
    try { result = probe ? probe() : { masked: true, category: null, distanceMeters: null } }
    catch (error) { lastProbeError = error instanceof Error ? error.message : String(error); result = { masked: true, category: null, distanceMeters: null } }
    samples.push({ t, masked: result.masked, category: result.category, distanceMeters: result.distanceMeters })
    lastSampleAt = t
    expose()
    if (timer !== null) frameHandle = window.requestAnimationFrame(sample)
  }
  tickerHandle = window.setInterval(() => {
    if (performance.now() - lastSampleAt >= 90) sample()
  }, 100)
  timer = window.requestAnimationFrame(sample)
  expose()
}

export function stopLoadingAudit() {
  if (tickerHandle !== null) { window.clearInterval(tickerHandle); tickerHandle = null }
  if (timer !== null) { window.cancelAnimationFrame(frameHandle ?? timer); timer = null; frameHandle = null }
  probe = null
}

export function registerLoadingProbe(fn: (() => LoadingProbe) | null) {
  probe = fn
}

export function markFirstRoadFrame() {
  if (metrics.firstRoadFrameAt === null) metrics.firstRoadFrameAt = performance.now()
  expose()
}

export function markDrivable() {
  if (metrics.drivableAt === null) {
    metrics.drivableAt = performance.now()
    // Freeze the download state at the moment play becomes possible: later preload
    // traffic must not count as "cost to first drive" (M2 metric).
    metrics.drivableBytes = metrics.bytes
    metrics.drivableRequests = metrics.requests
  }
  stopLoadingAudit()
  expose()
}

export function markAllChunks(at = performance.now()) {
  if (metrics.allChunksAt === null) metrics.allChunksAt = at
  expose()
}

export function setChunkCounts(total: number, dataLoaded: number, meshed: number) {
  metrics.chunksTotal = total
  metrics.chunksDataLoaded = dataLoaded
  metrics.chunksMeshed = meshed
  expose()
}

export function setTierCounts(tiers: { full: number; medium: number; none: number }) {
  metrics.tiers = tiers
  expose()
}

export function recordFetch(networkMs: number, parseMs: number, bytes: number) {
  metrics.requests += 1
  metrics.bytes += bytes
  metrics.fetchMs += networkMs
  metrics.parseMs += parseMs
}

export function recordMeshBuild(buildMs: number) {
  metrics.meshBuildMs += buildMs
  recordMeshBuildSample(buildMs)
}

/** Only loading-window frame gaps count towards the "main thread blocked" figure. */
export function recordFrameGap(gapMs: number) {
  if (metrics.drivableAt !== null) return
  metrics.maxFrameGapMs = Math.max(metrics.maxFrameGapMs, gapMs)
  metrics.blockedMs += Math.max(0, gapMs - 16.7)
}

export function loadingAudit(): { samples: LoadingSample[]; metrics: LoadingMetrics } {
  return { samples: samples.slice(), metrics: { ...metrics, tiers: { ...metrics.tiers } } }
}
