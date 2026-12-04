import { describe, expect, it } from 'vitest';
import { QUALITY } from '../src/quality';
import { setSurfaceLook, surfaceParams } from '../src/road-details';

/**
 * 0.6.1 材质参数：站台/家具/信号按画质给 roughness / metalness / envMapIntensity；
 * 低档走 Lambert，不读这些值（纯色、零额外成本）。
 */
describe('0.6.1 surface material parameters', () => {
  it('metals are shinier than buildings on every standard tier', () => {
    for (const quality of ['high', 'ultra'] as const) {
      const metal = surfaceParams('metal', quality), building = surfaceParams('building-a', quality);
      expect(metal.metalness).toBeGreaterThan(building.metalness);
      expect(metal.roughness).toBeLessThan(building.roughness);
    }
  });

  it('glass is smooth and reflective; the tier supplies envMapIntensity', () => {
    const glass = surfaceParams('glass', 'ultra');
    expect(glass.roughness).toBeLessThan(0.2);
    expect(glass.metalness).toBeGreaterThan(0.3);
    expect(glass.envMapIntensity).toBe(QUALITY.ultra.environmentIntensity);
    expect(surfaceParams('glass', 'high').envMapIntensity).toBe(QUALITY.high.environmentIntensity);
  });

  it('low is flat and medium reports its tier intensity (Lambert path ignores it)', () => {
    expect(surfaceParams('metal', 'low').envMapIntensity).toBe(0);
    expect(surfaceParams('metal', 'medium').envMapIntensity).toBe(QUALITY.medium.environmentIntensity);
    expect(QUALITY.low.materialTier).toBe('lambert');
    expect(QUALITY.medium.materialTier).toBe('lambert');
  });

  it('shelter reads as painted metal rather than mirror metal', () => {
    const shelter = surfaceParams('shelter', 'high');
    expect(shelter.roughness).toBeGreaterThan(0.6);
    expect(shelter.metalness).toBeLessThan(0.2);
  });

  it('?look=flat rolls the whole table back to 0.5.5', () => {
    setSurfaceLook('flat');
    try {
      expect(surfaceParams('metal', 'high')).toMatchObject({ roughness: 0.42, metalness: 0.45 });
      expect(surfaceParams('shelter', 'high')).toMatchObject({ roughness: 0.42, metalness: 0.45 });
      expect(surfaceParams('asphalt', 'high').roughness).toBe(0.94);
      expect(surfaceParams('sidewalk', 'high')).toMatchObject({ roughness: 0.68, metalness: 0.04 });
      expect(surfaceParams('glass', 'ultra')).toMatchObject({ roughness: 0.16, metalness: 0.35 });
      expect(surfaceParams('glass', 'high')).toMatchObject({ roughness: 0.2, metalness: 0.3 });
    } finally {
      setSurfaceLook('rich');
    }
    expect(surfaceParams('metal', 'high').roughness).toBe(0.34);
  });
});
