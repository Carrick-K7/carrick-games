/** Where a driver's touch controls may be painted.
 *
 * In portrait the steering wheel fills the whole lower band of the screen: its
 * rim crosses the bottom at every width, so a control painted over that band
 * lies ON the wheel and hides it. The driving controls therefore join the
 * utility row at the top in portrait, exactly like the flight controls already
 * do on the jet's portrait deck. In landscape the wheel stands clear to the
 * right of the driver's thumb, so the controls stay under the thumb.
 *
 * The layout is published here so the game, its tests and its study scripts all
 * read the SAME numbers instead of repeating them.
 */
export interface VillaTouchSafe { top:number; right:number; bottom:number; left:number; }
export interface VillaTouchCircle { x:number; y:number; radius:number; }
export interface VillaTouchRect { x:number; y:number; w:number; h:number; }

/** The row under the compact utility badges: the map badge and the terminal. */
const VILLA_TOUCH_UTILITY_ROW = 68;

export interface VillaDrivingTouchLayout {
  /** True when the controls move to the top band, clear of the wheel. */
  readonly portrait: boolean;
  /** The resting place of the canvas stick. */
  readonly stick: { x:number; y:number };
  /** The Exit circle. */
  readonly use: VillaTouchCircle;
  /** The painted driving buttons: hand brake, reset and the door. */
  readonly buttons: readonly VillaTouchRect[];
}

/** The touch layout of the current seat: the stick, the Exit circle and the
 * three painted buttons. `driving` is true in a seat that owns a wheel. */
export function villaDrivingTouchLayout(width:number,height:number,s:number,safe:VillaTouchSafe,driving:boolean):VillaDrivingTouchLayout {
  // The shape of the screen decides, not the input: a narrow window shows the
  // same wheel in the same place, whoever is driving it.
  const portrait = driving && height > width;
  const row = safe.top + VILLA_TOUCH_UTILITY_ROW * s;
  const stick = { x: 78 * s + safe.left, y: portrait ? row + 107 * s : height - 78 * s - safe.bottom };
  const use = portrait ? { x: width - 38 * s - safe.right, y: row + 192 * s, radius: 29 * s }
    : { x: width - 38 * s - safe.right, y: height - 75 * s - safe.bottom, radius: 29 * s };
  const buttons: VillaTouchRect[] = portrait
    ? [ { x: width - safe.right - 109 * s, y: row + 52 * s, w: 44 * s, h: 44 * s },
        { x: width - safe.right - 59 * s,  y: row + 52 * s, w: 44 * s, h: 44 * s },
        { x: width - safe.right - 109 * s, y: row + 102 * s, w: 44 * s, h: 44 * s } ]
    : [ { x: width - 168 * s - safe.right, y: height - 151 * s - safe.bottom, w: 44 * s, h: 44 * s },
        { x: width - 114 * s - safe.right, y: height - 151 * s - safe.bottom, w: 44 * s, h: 44 * s },
        { x: width - 60 * s - safe.right,  y: height - 151 * s - safe.bottom, w: 44 * s, h: 44 * s } ];
  return { portrait, stick, use, buttons };
}

/** Shared drawing/hit geometry keeps the compact snooker Exit clear of Shot.
 * Display safe-area insets (notch/system bars) push the circle inward. */
export function villaUseCircle(width: number, height: number, scale: number, snooker: boolean, safe?: { right: number; bottom: number }) {
  return { x: width - 38 * scale - (safe?.right ?? 0), y: height - (snooker ? 38 : 75) * scale - (safe?.bottom ?? 0), radius: 29 * scale };
}

/** Two readable lines, preserving feedback rather than replacing it with an unrelated hint. */
export function wrapVillaTouchHint(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const lines: string[] = [];
  let remaining = text.trim();
  while (remaining && lines.length < 2) {
    if (measure(remaining) <= maxWidth) { lines.push(remaining); break; }
    const chars = Array.from(remaining);
    let count = 0;
    while (count < chars.length && measure(chars.slice(0, count + 1).join('')) <= maxWidth) count++;
    count = Math.max(1, count);
    if (lines.length === 1) {
      let last = chars.slice(0, count).join('').trimEnd();
      while (last && measure(last + '…') > maxWidth) last = Array.from(last).slice(0, -1).join('').trimEnd();
      lines.push(last + '…'); break;
    }
    const fit = chars.slice(0, count).join(''), wordBreak = fit.lastIndexOf(' ');
    if (wordBreak > fit.length / 2) count = Array.from(fit.slice(0, wordBreak)).length;
    lines.push(chars.slice(0, count).join('').trimEnd()); remaining = chars.slice(count).join('').trimStart();
  }
  return lines.length ? lines : [''];
}
