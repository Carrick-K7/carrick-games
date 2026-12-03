import { describe, expect, it } from 'vitest';
import { pickQualityByRenderer } from '../src/quality';

describe('默认画质按设备能力（0.4.26）', () => {
  it('gives a discrete GPU the high preset, not low', () => {
    expect(pickQualityByRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('high');
    expect(pickQualityByRenderer('ANGLE (AMD, AMD Radeon RX 7900 XTX Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('high');
    expect(pickQualityByRenderer('ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics, D3D11)')).toBe('high');
  });

  it('drops software rendering to low', () => {
    expect(pickQualityByRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))')).toBe('low');
    expect(pickQualityByRenderer('Mesa llvmpipe (LLVM 15.0.7, 256 bits)')).toBe('low');
  });

  it('keeps integrated GPUs on medium and unknown renderers on high', () => {
    expect(pickQualityByRenderer('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('medium');
    expect(pickQualityByRenderer('ANGLE (Apple, Apple M2, OpenGL 4.1)')).toBe('medium');
    expect(pickQualityByRenderer('')).toBe('high');
  });
});
