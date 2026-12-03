/**
 * Cold-start QA opt-in (M2 first slice).
 *
 * The identity render probe (`readRenderTargetPixels`) and the reveal PNG
 * (`canvas.toDataURL`) exist for the localhost loading audit; they are not part of the
 * player path. Only `?audit=1` opts into them; production reveals the opaque mask as
 * soon as the chunk under the bus is meshed at full detail.
 */
export function isAuditMode(search: string): boolean {
  return new URLSearchParams(search).get('audit') === '1'
}
