import assert from 'node:assert/strict';
import { it } from 'vitest';
import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { H, W, R, SPOTS, POCKETS, type Vec } from '../src/engine';
import { TABLE } from '../src/table-spec';
import { frameFullTable } from '../src/table-camera';
import { broadcast } from './reference-sources.json';

it('frames the six pockets from the black end and preserves the 1997 broadcast perspective', () => {
  const camera = new PerspectiveCamera(35, 1, 0.015, 50);
  const { stationMetres, stationYPx, C } = broadcast.projection;
  const centre = (p: Vec) => new Vector3(p.x - W / 2, R, p.y - H / 2).project(camera);
  for (const [width, height, top, bottom, left, right] of [
    [1920, 1080, 64, 96, 10, 10],
    [1280, 720, 112, 96, 10, 10],
    [390, 844, 164, 110, 10, 10],
    [844, 390, 112, 76, 54, 10],
    [320, 568, 116, 76, 10, 10],
  ]) {
    frameFullTable(camera, { width, height, top, bottom, left, right, dpr: 2 });
    const mid = (left - right) / width;
    assert.ok(centre(SPOTS[2]).x < mid && centre(SPOTS[3]).x > mid);
    for (const value of [4, 5, 6, 7]) assert.ok(Math.abs(centre(SPOTS[value]).x - mid) < 1e-6);
    assert.ok(centre(SPOTS[7]).y < centre(SPOTS[5]).y && centre(SPOTS[5]).y < centre(SPOTS[4]).y);

    // Compare relative positions, independent of the score and replay bars.
    const rows = stationMetres.map((x) => centre({ x, y: H / 2 }).y);
    for (const i of [1, 2]) {
      const reference = (stationYPx[i] - stationYPx[0]) / (stationYPx[3] - stationYPx[0]);
      assert.ok(Math.abs((rows[i] - rows[0]) / (rows[3] - rows[0]) - reference) < 0.003);
    }
    const span = (x: number) => centre({ x, y: 0 }).x - centre({ x, y: H }).x;
    assert.ok(Math.abs(span(W) / span(0) - 1 / (1 - C * W)) < 0.002);

    for (const sign of [-1, 1]) {
      for (const side of [-1, 1]) {
        for (const y of [0, TABLE.railTop]) {
          const p = new Vector3(sign * (W / 2 + TABLE.railWidth), y, side * (H / 2 + TABLE.railWidth)).project(camera);
          const xPx = (p.x + 1) * width / 2;
          const yPx = (1 - p.y) * height / 2;
          assert.ok(xPx >= left - 0.01 && xPx <= width - right + 0.01);
          assert.ok(yPx >= top - 0.01 && yPx <= height - bottom + 0.01);
        }
      }
    }
    const ray = new Raycaster();
    for (const p of [...POCKETS, ...Object.values(SPOTS)]) {
      const projected = centre(p);
      ray.setFromCamera(new Vector2(projected.x, projected.y), camera);
      const hit = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -R), new Vector3());
      assert.ok(hit && Math.hypot(hit.x + W / 2 - p.x, hit.z + H / 2 - p.y) < 1e-8);
    }
  }
});
