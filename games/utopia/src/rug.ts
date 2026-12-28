// Shared datum of the walk-in and section models. A paw has a finite
// footprint, so grade each thickness change across the width of the pad.
export const boards = 0.2315
export const rugBack = 2.565
export const rugWidth = (span: number) => Math.min(1.6, span * 0.53)
function coverage(inset: number) {
  const x = Math.min(1, Math.max(0, 0.5 + inset / 0.044))
  return x * x * (3 - 2 * x)
}
export function pile(span: number, x: number, back: number) {
  const a = rugWidth(span) * 0.5 - Math.abs(x)
  const b = 0.72 - Math.abs(back - rugBack)
  return boards + 0.0215 * coverage(Math.min(a, b)) + 0.007 * coverage(Math.min(a - 0.054, b - 0.06))
}
