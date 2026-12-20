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
    const size = 96;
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
        const body = (0.52 + 0.65 * key) * (0.68 + 0.32 * z);
        // Reflected direction towards a long overhead diffuser, with a
        // softer source at the far end and baize below the horizon.
        const rx = 2 * x * z,
          ry = 2 * y * z;
        const lamp = z > 0.68 ? Math.exp(-(((rx + 0.24) / 0.58) ** 4 + ((ry + 0.78) / 0.112) ** 2)) : 0;
        const fill = Math.exp(-(((x - 0.47) / 0.18) ** 2 + ((y + 0.39) / 0.09) ** 2));
        const gloss = Math.min(1, 0.93 * lamp + 0.37 * fill + 0.11 * key ** 12 + 0.17 * (1 - z) ** 3);
        const bounce = Math.max(0, ry) * (1 - z) * 0.55;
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
