import { expect, it } from 'vitest';
import * as THREE from 'three';
import { CabinBatch } from '../src/villaExecutiveCabinStock.js';
import { fitServiceTable } from '../src/villaG700ServiceTable.js';

it('seats the coupe on its foot and shows one continuous eating surface through both inlays', () => {
  const batch = new CabinBatch();
  fitServiceTable(batch);
  const tray = batch.build(new THREE.MeshBasicMaterial(), 'service');
  try {
    const setting = tray.geometry.userData.cabinSections.find((part: { name: string }) => part.name === 'service-setting');
    tray.geometry.setDrawRange(setting.start, setting.count);
    // Near the lateral radius, away from shared triangle edges, food,
    // cutlery and glassware. The linen is below the top probe's stop.
    const probe = (mm: number, fromBelow = false) => {
      const radius = mm / 1000;
      const from = new THREE.Vector3(radius * Math.cos(.025), fromBelow ? .0095 : .04, .045 + radius * Math.sin(.025));
      return new THREE.Raycaster(from, new THREE.Vector3(0, fromBelow ? 1 : -1, 0), 0, .021)
        .intersectObject(tray).map(hit => hit.point.y * 1000);
    };
    expect(probe(69, true)[0]).toBeCloseTo(10.2, 3);
    expect(probe(60, true)[0]).toBeCloseTo(15.2, 3);
    const heights = [60, 85, 96, 113, 120, 126, 127.5].map(radius => {
      const hits = probe(radius);
      expect(hits).toHaveLength(1);
      return hits[0];
    });
    expect(heights[0]).toBeCloseTo(22, 3);
    expect(heights[1]).toBeCloseTo(22, 3);
    for (let k = 2; k <= 5; k++) expect(heights[k]).toBeGreaterThan(heights[k - 1]);
    expect(heights[6]).toBeLessThan(heights[5]);
    expect(probe(128.1)).toHaveLength(0);
  } finally {
    tray.geometry.dispose();
    tray.material.dispose();
  }
});
