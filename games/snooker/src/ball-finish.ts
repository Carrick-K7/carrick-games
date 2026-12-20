// The two Canvas paths share the same sphere. Bake the lighting once per
// colour, in screen space, so the highlights stay still as the ball rolls.
export class BallFinish {
  private sprites = new Map<string, HTMLCanvasElement>();

  draw(ctx: CanvasRenderingContext2D, hex: string, x: number, y: number, radius: number) {
    let sprite = this.sprites.get(hex);
    if (!sprite) {
      sprite = this.makeSprite(hex);
      this.sprites.set(hex, sprite);
    }
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  }

  private makeSprite(hex: string) {
    const size = 192;
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = size;
    const ctx = sprite.getContext('2d')!;
    const pixels = ctx.createImageData(size, size);
    const colour = parseInt(hex.slice(1), 16);
    const red = colour >> 16,
      green = (colour >> 8) & 255,
      blue = colour & 255;
    for (let row = 0; row < size; row++) {
      const y = ((row + 0.5) * 2) / size - 1;
      for (let col = 0; col < size; col++) {
        const x = ((col + 0.5) * 2) / size - 1;
        const r2 = x * x + y * y;
        if (r2 >= 1) continue;
        const z = Math.sqrt(1 - r2);
        const key = Math.max(0, 0.74 * z - 0.61 * y - 0.28 * x);
        const body = (0.45 + 0.68 * key) * (0.73 + 0.27 * z);
        // Project two banks of three diffuser panels on the front
        // hemisphere. Keep their edges smooth even at the outer corners.
        const ry = 2 * y * z;
        const u = (x + 0.18) * 1.57,
          v = (y + 0.49) * 1.36 - 0.38 * u * u + 0.2 * u;
        const panel = Math.min(Math.abs(u), Math.abs(Math.abs(u) - 0.323));
        const lamp = Math.max(0, Math.min(1, (0.159 - panel) * 58, (0.061 - Math.abs(Math.abs(v) - 0.072)) * 46));
        const glow = Math.exp(-((u / 0.53) ** 4 + (v / 0.16) ** 2));
        const horizon = Math.exp(-(((ry - 0.23) / 0.055) ** 2));
        const gloss = Math.min(
          1,
          0.77 * lamp + 0.18 * glow + 0.054 * key ** 12 + 0.045 * horizon + 0.33 * (1 - z) ** 4,
        );
        const bounce = Math.max(0, ry - 0.2) * (1.25 - z) * 0.61;
        const shade = body * (1 - gloss);
        const i = (row * size + col) * 4;
        pixels.data[i] = red * shade + 255 * gloss + 17 * bounce;
        pixels.data[i + 1] = green * shade + 254 * gloss + 80 * bounce;
        pixels.data[i + 2] = blue * shade + 248 * gloss + 42 * bounce;
        pixels.data[i + 3] = 255 * Math.min(1, ((1 - r2) * size) / 4);
      }
    }
    ctx.putImageData(pixels, 0, 0);
    return sprite;
  }
}
