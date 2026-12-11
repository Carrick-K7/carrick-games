import { describe, expect, it } from 'vitest';
import { FASCIA_BEVEL_M, REAR_LAMP_DEPTH_M, REAR_LAMP_Z_M, REAR_PANEL_Z_M, rearAssemblyAudit } from '../src/bus-model';

describe('rear assembly clearance (0.4.22 穿模修复)', () => {
  it('keeps the tail lamp at least 4 mm clear of its housing', () => {
    // 0.4.21 had 1 mm between the lamp face and the housing rear face, which produced
    // the red/white z-fighting stripes in the captain's screenshot.
    expect(rearAssemblyAudit().lampHousingClearanceM).toBeGreaterThanOrEqual(0.004);
  });

  it('sits the roof antenna on the roof skin, not 2 cm above it', () => {
    expect(rearAssemblyAudit().antennaBaseAboveRoofM).toBeCloseTo(0, 6);
  });

  it('keeps the rear panel behind the tail-lamp face (Phase 2-5)', () => {
    // 尾围板（干线涂装为青绿）厚 0.10 m，斜边再往外 18 mm；它的外表面必须落在尾灯外表面之后，
    // 否则尾灯上半截（腰带那一段）会和围板共面，出现红白横纹。
    const panelFace = Math.abs(REAR_PANEL_Z_M) + 0.05 + FASCIA_BEVEL_M;
    const lampFace = Math.abs(REAR_LAMP_Z_M) + REAR_LAMP_DEPTH_M / 2;
    expect(lampFace - panelFace).toBeGreaterThanOrEqual(0.003);
  });
});
