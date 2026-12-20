import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { it } from 'vitest';
import { TABLE, CUSHIONS, POCKET_CAPS, POCKETS, W, H, R, shoulderSections } from '../src/table-spec';
import { newBall, SPOTS } from '../src/geometry';
import { World } from '../src/physics';
import manifest from '../assets/table-source/manifest.json';
import input from '../assets/table-source/collision-outlines.json';

it('checks the WPBSA playing area, height to rail, baulk, ball and spots separately from the pocket model', () => {
  assert.equal(W, 3.569);
  assert.equal(H, 1.778);
  assert.equal(2 * R, 0.0525);
  assert.ok(Math.abs(TABLE.railTop + TABLE.bedHeight - 0.864) < 1e-9);
  for (const [value, x, y] of [
    [2, 737, 1181],
    [3, 737, 597],
    [4, 737, 889],
    [5, 1784.5, 889],
    [6, 2676.75, 889],
    [7, 3245, 889],
  ]) {
    assert.ok(Math.hypot(SPOTS[value].x * 1000 - x, SPOTS[value].y * 1000 - y) < 1e-9);
  }
  const corner = Math.min(...TABLE.corner.jaw.map((p) => p.x - p.y)) * Math.SQRT2;
  const middle = Math.min(...TABLE.middle.jaw.map((p) => 2 * p.x));
  // Local model regression. Neither value is an official template dimension.
  assert.ok(Math.abs(corner - 0.063 * Math.SQRT2) < 1e-9);
  assert.ok(Math.abs(middle - 0.092) < 1e-9);
  for (const type of [TABLE.middle, TABLE.corner]) assert.ok(type.well * type.linerRatio > R);
});

it('links the model source, mesh and complete contact outline with the export manifest', () => {
  const digest = (path: string) =>
    createHash('sha256')
      .update(readFileSync(new URL(path, import.meta.url)))
      .digest('hex');
  assert.equal(digest('../src/table-asset.ts'), manifest.runtimeExportSha256);
  assert.equal(digest('../assets/table-source/' + manifest.source), manifest.sourceBlendSha256);
  const { hashes, ...outline } = input;
  assert.equal(createHash('sha256').update(JSON.stringify(outline)).digest('hex'), manifest.inputHashes.dimensions);
  assert.deepEqual(hashes, manifest.inputHashes);
  assert.deepEqual(
    outline,
    JSON.parse(
      JSON.stringify({
        units: 'metres',
        W,
        H,
        R,
        table: TABLE,
        pockets: POCKETS.map(({ profile, ...p }) => ({ ...p, kind: profile.kind })),
        cushions: CUSHIONS,
        caps: POCKET_CAPS,
        shoulders: shoulderSections(),
      }),
    ),
  );
});

it.each(['standard', 'fast'] as const)('checks 7,938 centred and offset pocket entries on %s cloth', (pace) => {
  for (const p of POCKETS)
    for (const speed of [0.6, 2, 5.3]) {
      const { x, y } = p.axis;
      let count = 0;
      for (let n = -220; n <= 220; n++) {
        const offset = n * 0.00025;
        const b = newBall(8, 1, { x: p.x + x * 0.27 - y * offset, y: p.y + y * 0.27 + x * offset });
        b.vx = b.rx = -x * speed;
        b.vy = b.ry = -y * speed;
        const world = new World([b], pace);
        let struckLining = false;
        world.onEvent = (e) => {
          if (e.surface === 'leather' || e.surface === 'liner') struckLining = true;
        };
        for (let i = 0; i < 960 && world.moving(); i++) {
          world.tick();
          if (b.active && b.z >= 0 && Math.hypot(b.x - p.x, b.y - p.y) > 0.19 && b.vx * x + b.vy * y > 0) break;
        }
        const msg = `${pace} #${p.index} at ${speed} m/s, offset ${n / 4} mm`;
        assert.ok(Number.isFinite(b.x + b.y + b.z), msg);
        if (b.active) {
          assert.ok(b.z >= 0 && (b.x - p.x) * x + (b.y - p.y) * y > 0, msg);
          // A fast shallow entry can return off the back iron. A slow
          // one on the same line should always drop inside this band.
          if (Math.abs(offset) <= 0.011) assert.ok(speed === 5.3 && struckLining && Math.abs(offset) > 0.005, msg);
        } else {
          assert.ok(b.z <= -R * 2 && b.pocket === p.index && world.potted.length === 1, msg);
          count++;
        }
      }
      assert.ok(count > 95 && count < 420, `unexpected acceptance window ${p.index}, ${speed}, ${count}`);
    }
}, 20000);

it.each(['standard', 'fast'] as const)('keeps oblique shots into all four corners on the %s table', (pace) => {
  for (const p of POCKETS.filter((p) => p.profile.kind === 'corner')) {
    const { x, y } = p.axis;
    // The cross-section through the two cushion noses is perpendicular
    // to the pocket axis. Vary impact point and approach independently.
    const nose = p.profile.jaw[0].x;
    const reach = (2 * p.profile.centreOffset + nose) * Math.SQRT1_2;
    for (const degrees of [-32, -24, -16, -8, 8, 16, 24, 32]) {
      const a = (degrees * Math.PI) / 180;
      const dx = x * Math.cos(a) - y * Math.sin(a);
      const dy = y * Math.cos(a) + x * Math.sin(a);
      let potted = 0;
      let returned = 0;
      for (const speed of [1, 2.5, 5.3]) {
        for (let mm = -48; mm <= 48; mm += 4) {
          const b = newBall(8, 1, {
            x: p.x + x * reach - (y * mm) / 1000 + 0.36 * dx,
            y: p.y + y * reach + (x * mm) / 1000 + 0.36 * dy,
          });
          const msg = `${pace} #${p.index} at ${speed} m/s, ${degrees}°, offset ${mm} mm`;
          assert.ok(b.x >= R && b.x <= W - R && b.y >= R && b.y <= H - R, msg);
          b.vx = b.rx = -speed * dx;
          b.vy = b.ry = -speed * dy;
          const world = new World([b], pace);
          for (let i = 0; i < 1440 && world.moving(); i++) {
            world.tick();
            if ((b.x - p.x) * x + (b.y - p.y) * y > 0.24 && b.vx * x + b.vy * y > 0) break;
          }
          assert.deepEqual(world.off, [], msg);
          if (b.active) {
            assert.ok(b.z >= 0 && Math.hypot(b.x - p.x, b.y - p.y) >= p.well, msg);
            const inward = (b.x - p.x) * x + (b.y - p.y) * y;
            assert.ok(inward > 0 && (!world.moving() || inward > 0.24), msg);
            returned++;
          } else {
            assert.ok(b.z <= -2 * R && b.pocket === p.index, msg);
            assert.deepEqual(world.potted, [8], msg);
            potted++;
          }
        }
      }
      assert.ok(potted > 0 && returned > 0, `${pace} #${p.index} at ${degrees}°`);
    }
  }
}, 20000);
