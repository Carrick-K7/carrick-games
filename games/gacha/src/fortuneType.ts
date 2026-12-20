// Canvas uses the same two embedded families as the page. The text face has
// tabular lining figures and a dollar sign fitted to the height of zero.
export const textFont = (size: number) =>
  `700 ${size}px "Fortune Text", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`;
export const displayFont = (size: number) =>
  `700 ${size}px "Fortune Display", "Songti SC", "Noto Serif CJK SC", Georgia, serif`;
