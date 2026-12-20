export const textFont = (size: number) =>
  `700 ${size}px "Fortune Text", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`;
export const displayFont = (size: number) =>
  `700 ${size}px "Fortune Display", "Songti SC", "Noto Serif CJK SC", Georgia, serif`;

// Mirror the DOM's two optical sizes. Solid strokes stay readable on reel
// cards and short viewports, with no layout shift when the cut changes.
export const currencyFont = (size: number) =>
  `700 ${size}px "${size >= 34 ? 'Fortune Currency' : 'Fortune Currency Text'}", "Fortune Text", serif`;

export function goldInk(ctx: CanvasRenderingContext2D, y: number, size: number) {
  if (size < 34) return '#ffe4ad';
  const ink = ctx.createLinearGradient(0, y - size * .4, 0, y + size * .42);
  ink.addColorStop(0, '#efbe70');
  ink.addColorStop(.34, '#fff7d8');
  ink.addColorStop(.56, '#f4c578');
  ink.addColorStop(.81, '#ffe6a9');
  ink.addColorStop(1, '#cc904b');
  return ink;
}
