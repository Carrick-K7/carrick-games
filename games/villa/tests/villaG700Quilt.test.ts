import { expect, it } from 'vitest';
import * as THREE from 'three';
import { CabinBatch } from '../src/villaExecutiveCabinStock.js';
import { fitServiceLinen } from '../src/villaG700ServiceLinen.js';

it('keeps the pin tucks darker than each crown after the corner turns back', () => {
  const soft = new CabinBatch();
  fitServiceLinen({ soft, satin: new CabinBatch(), light: new CabinBatch() });
  const cloth = soft.build(new THREE.MeshBasicMaterial(), 'linen');
  try {
    const geometry = cloth.geometry, color = geometry.getAttribute('color');
    const sections: { name: string; start: number }[] = geometry.userData.cabinSections;
    for (const name of ['turn-made', 'turn-open']) {
      const start = sections.find(part => part.name === name)!.start;
      // The duvet field opens each batch, running from head fold to foot.
      const first = geometry.index!.getX(start);
      const tone = (u: number, v: number) => color.getX(first + v * 21 + u);
      for (let row = 0; row < 24; row += 4) {
        for (let col = 0; col < 20; col += 4) {
          const corners = [tone(col, row), tone(col + 4, row), tone(col, row + 4), tone(col + 4, row + 4)];
          expect(Math.min(...corners)).toBeGreaterThan(0);
          expect(tone(col + 2, row + 2)).toBeGreaterThan(Math.max(...corners) * 1.1);
        }
      }
    }
  } finally {
    cloth.geometry.dispose();
    cloth.material.dispose();
  }
});
