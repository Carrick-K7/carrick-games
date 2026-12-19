export const TAU = Math.PI * 2,
  pi = Math.PI,
  sin = Math.sin,
  cos = Math.cos
export const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n)),
  mod = (x: number, n: number) => ((x % n) + n) % n
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t))
export const rand = (seed: number) => () =>
  (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
export const pick = <T>(a: T[], r: () => number) => a[Math.floor(r() * a.length)]
export type Point = { x: number; z: number }
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const clock = (t: number) =>
  [Math.floor(t / 60) % 24, Math.floor(t % 60)].map((n) => String(n).padStart(2, '0')).join(':')
export const clockRate = 0.65
