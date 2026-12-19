// Original card lettering. Each outline is measured from the cap line to a
// 100-unit baseline. Counters stay open at small sizes. Ten has its own pair
// of narrower figures, so a corner always scales uniformly in both axes.
const indices: Record<number, [width: number, path: string]> = {
  2: [62, 'M1 30C1 11 14 -1 32 -1C51 -1 61 10 61 27C61 43 53 53 36 69L19 85H50L54 74H62L60 100H1V88L27 59C39 46 43 38 43 26C43 15 38 10 30 10C21 10 15 19 15 30Z'],
  3: [61, 'M2 24C4 8 15 -1 32 -1C49 -1 59 9 59 24C59 36 52 44 42 48C54 51 61 59 61 72C61 90 48 101 30 101C12 101 2 92 0 75L14 72C16 84 21 90 30 90C38 90 43 83 43 72C43 60 37 54 25 54H19V43H25C36 43 42 37 42 25C42 16 38 10 30 10C23 10 18 16 16 27Z'],
  4: [68, 'M39 0H56V64H68V77H56V90L65 92V100H28V92L39 90V77H0V65ZM39 24L15 64H39Z'],
  5: [61, 'M7 0H59L56 15H19L17 39C21 36 27 34 34 34C51 34 61 46 61 65C61 88 48 101 29 101C13 101 3 92 0 76L14 73C17 85 22 90 30 90C39 90 43 80 43 67C43 53 38 46 29 46C24 46 18 49 13 55L3 52Z'],
  6: [63, 'M55 0V10C33 15 21 27 18 46C23 40 30 37 37 37C53 37 63 49 63 67C63 87 50 101 32 101C12 101 0 86 0 60C0 27 19 3 55 0ZM17 60C17 80 22 91 32 91C40 91 46 83 46 69C46 55 41 49 33 49C26 49 21 53 17 60Z'],
  7: [63, 'M2 0H63V12C45 44 37 68 34 100H14C19 69 30 45 48 15H14L9 29H0Z'],
  8: [64, 'M15 49C6 43 2 36 2 26C2 10 15 -1 32 -1C49 -1 61 9 61 24C61 34 56 42 47 48C59 55 64 63 64 74C64 90 51 101 32 101C12 101 0 90 0 75C0 64 5 56 15 49ZM36 42C43 36 46 31 46 24C46 15 41 10 32 10C24 10 18 15 18 23C18 31 23 36 36 42ZM26 55C19 61 16 67 16 74C16 84 22 90 32 90C41 90 47 84 47 76C47 67 42 62 26 55Z'],
  10: [89, 'M0 14L20 0H27V89L35 92V100H0V92L11 89V20L0 25ZM37 50C37 16 46 -1 63 -1C80 -1 89 16 89 50C89 84 80 101 63 101C46 101 37 84 37 50ZM52 50C52 79 55 90 63 90C71 90 74 79 74 50C74 21 71 10 63 10C55 10 52 21 52 50Z'],
  11: [60, 'M17 0H60V9L49 11V69C49 90 39 101 21 101C8 101 1 94 0 81L12 76C14 86 17 90 22 90C29 90 31 84 31 70V11L17 9Z'],
  12: [76, 'M36 -1C58 -1 71 16 71 49C71 70 65 85 54 93Q61 100 76 100L73 110Q51 111 39 99H36C13 99 0 81 0 49C0 16 13 -1 36 -1ZM18 47C18 76 24 88 36 88C47 88 53 76 53 47C53 23 48 10 36 10C24 10 18 23 18 47Z'],
  13: [78, 'M0 0H36V9L27 11V47L54 11L46 9V0H77V9L69 11L44 43L70 89L78 92V100H42V92L50 90L33 57L27 65V89L36 92V100H0V92L9 89V11L0 9Z'],
  14: [80, 'M34 0H47L73 89L80 92V100H45V92L53 90L49 74H23L19 90L28 92V100H0V92L7 89ZM36 27L26 63H46Z'],
};

export class CardIndices {
  private readonly paths = new Map<number, Path2D>();

  draw(ctx: CanvasRenderingContext2D, rank: number, cx: number, cy: number, height: number) {
    // A six and its inverted nine have identical stroke weight.
    const key = rank === 9 ? 6 : rank;
    const [width, outline] = indices[key];
    let path = this.paths.get(key);
    if (!path) {
      path = new Path2D(outline);
      this.paths.set(key, path);
    }
    ctx.save();
    ctx.translate(cx, cy);
    const scale = height / 100 * (rank === 9 ? -1 : 1);
    ctx.scale(scale, scale);
    ctx.translate(-width / 2, -50);
    ctx.fill(path, 'evenodd');
    ctx.restore();
  }
}
