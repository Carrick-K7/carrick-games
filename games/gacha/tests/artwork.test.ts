import { expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { lobbyArt } from '../src/fortuneLobbyArt';
import { GACHA_POOL, GACHA_TIERS } from '../src/gachaData';
import { drawTierLight } from '../src/fortuneLight';
import { drawGem } from '../src/fortuneGem';

test('every jewel uses locally drawn, finite facets on both reel and result', () => {
  for (const file of ['gacha.ts','gachaModeCsgo.ts']) {
    const source = readFileSync('games/gacha/src/' + file,'utf8');
    expect(source).toContain('drawGem(');
    expect(source).toContain('drawTierFrame(');
    expect(source).toContain('drawTierLight(');
    expect(source).not.toMatch(/gachaWeaponIcons|drawWeapon|preloadWeapon|weapons\//);
  }
  const facets: number[][] = [];
  const context = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    lineTo: (x:number,y:number) => facets.push([x,y]),
  } as Record<string,unknown>, { get: (obj, k:string) => obj[k] ?? (()=>{}) });
  for (const item of Object.values(GACHA_POOL).flat()) {
    facets.length = 0;
    drawGem(context as unknown as CanvasRenderingContext2D, item, 50, 50, 100, 100);
    expect(facets.length).toBeGreaterThan(30);
    expect(facets.flat().every(Number.isFinite)).toBe(true);
  }
});

test('lobby illustrations contain no remote resources or conflicting paint references', () => {
  const ids = new Set<string>();
  for (const mode of ['case','scratch','dice'] as const) {
    const svg = lobbyArt(mode);
    expect(svg).toContain('<svg');
    expect(svg).not.toMatch(/<image|<script|https:/);
    for (const [,id] of svg.matchAll(/\bid="([^"]+)"/g)) {
      expect(ids.has(id)).toBe(false);
      ids.add(id);
    }
    for (const [,id] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids.has(id)).toBe(true);
  }
});

test('five distinct lighting patterns follow the game clock and never sample the draw RNG', () => {
  const pattern = (tier: typeof GACHA_TIERS[number], seconds: number) => {
    const operations: string[] = [];
    const context = new Proxy({} as Record<string,unknown>, {
      get(obj, key: string) {
        return obj[key] ?? ((...args: unknown[]) => {
          operations.push(key + JSON.stringify(args));
          return { addColorStop() {} };
        });
      },
    });
    drawTierLight(context as unknown as CanvasRenderingContext2D, tier, 144, 170, 24, 90, seconds);
    return operations;
  };
  const rng = vi.spyOn(Math, 'random');
  try {
    const patterns = GACHA_TIERS.map(tier => {
      const still = pattern(tier, 1.1);
      expect(pattern(tier, 1.1)).toEqual(still);
      expect(pattern(tier, 1.4)).not.toEqual(still);
      return still.map(op => op.split('[')[0]).join(',');
    });
    expect(new Set(patterns).size).toBe(5);
    expect(rng).not.toHaveBeenCalled();
  } finally {
    rng.mockRestore();
  }
});
