import { describe, expect, it } from 'vitest';
import { rearAssemblyAudit } from '../src/bus-model';

describe('rear assembly clearance (0.4.22 穿模修复)', () => {
  it('keeps the tail lamp at least 4 mm clear of its housing', () => {
    // 0.4.21 had 1 mm between the lamp face and the housing rear face, which produced
    // the red/white z-fighting stripes in the captain's screenshot.
    expect(rearAssemblyAudit().lampHousingClearanceM).toBeGreaterThanOrEqual(0.004);
  });

  it('sits the roof antenna on the roof skin, not 2 cm above it', () => {
    expect(rearAssemblyAudit().antennaBaseAboveRoofM).toBeCloseTo(0, 6);
  });
});
