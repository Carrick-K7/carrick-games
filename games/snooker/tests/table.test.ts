import { it, vi } from 'vitest';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildTable, buildVenues, updateVenue } from '../src/table-scene';
import { buildMatchLighting, setMatchVenue } from '../src/match-lighting';
import { POCKET_CAPS, shoulderAt } from '../src/table-spec';
import { cuePose, shaftPosition, shaftRadius, bridgeSeat } from '../src/stroke';
import { MechanicalRest } from '../src/rest';
import { W, H, R, rack, POCKETS, CUSHIONS, World, newBall, type Vec } from '../src/engine';

// Exercise the real Blender export without a browser texture backend.
vi.mock('../src/materials', () => {
  const texture = () => document.createElement('canvas');
  return { clothCanvas: texture, woodCanvas: texture, cueCanvas: texture, arenaCanvas: texture, venueCanvas: texture };
});

it('plants both pads on the baize without stretching the cast fork when changing bridge height', () => {
  const rest = new MechanicalRest(new THREE.Texture(), new THREE.MeshBasicMaterial());
  const pads = rest.getObjectsByProperty('name', 'rest-pad');
  assert.equal(pads.length, 2);
  const fork = rest.getObjectByName('rest-saddle')!;
  const span = new THREE.Box3().setFromObject(fork).getSize(new THREE.Vector3());
  for (const lift of [0, 6, 12, 20, 30, 45]) {
    const pose = cuePose([newBall(0, 0, { x: 1.6, y: 0.89 })], 0, { x: 0, y: 0 }, lift);
    assert.ok(pose.rest);
    rest.place(pose, 0);
    rest.updateMatrixWorld(true);
    for (const foot of pads) assert.ok(Math.abs(new THREE.Box3().setFromObject(foot).min.y) < 1e-7);
    const size = new THREE.Box3().setFromObject(fork).getSize(new THREE.Vector3());
    assert.ok(size.distanceTo(span) < 1e-7);
    assert.ok(Math.abs(fork.getWorldPosition(new THREE.Vector3()).y - bridgeSeat(pose).hub) < 1e-7);
  }
});

it('keeps the six wells clear, cloth noses aligned and both rooms lit', () => {
  vi.stubGlobal('document', {
    createElement: () => ({ width: 1, height: 1, getContext: () => ({ fillRect() {}, fillText() {} }) }),
  });
  try {
    const scene = new THREE.Scene();
    buildTable(scene);
    scene.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes.push(o);
    });
    const ray = new THREE.Raycaster();
    for (const [index, p] of POCKETS.entries())
      for (const fraction of [0, 0.4, 0.8, 0.97])
        for (let n = 0; n < 48; n++) {
          const angle = (n * Math.PI) / 24;
          ray.set(
            new THREE.Vector3(
              p.x - W / 2 + Math.cos(angle) * p.well * fraction,
              1,
              p.y - H / 2 + Math.sin(angle) * p.well * fraction,
            ),
            new THREE.Vector3(0, -1, 0),
          );
          const hit = ray.intersectObjects(meshes, false)[0];
          assert.ok(hit, `Pocket ${index} needs a visible liner or bottom`);
          assert.ok(
            hit.point.y < -0.001,
            `Pocket ${index} is occluded by ${hit.object.name || hit.object.type} at ${hit.point.y}`,
          );
          assert.match(hit.object.name, /^pocket-(bottom|liner)-/);
        }
    const cushions = meshes.filter((o) => o.name === 'cushion');
    for (const [x, z, dx, dz] of [
      [W * 0.25 - W / 2, -H / 2 + 0.15, 0, -1],
      [W * 0.25 - W / 2, H / 2 - 0.15, 0, 1],
      [-W / 2 + 0.15, 0.12, -1, 0],
      [W / 2 - 0.15, 0.12, 1, 0],
    ]) {
      ray.set(new THREE.Vector3(x, R, z), new THREE.Vector3(dx, 0, dz));
      const hit = ray.intersectObjects(cushions, false)[0];
      assert.ok(hit);
      assert.ok(
        Math.abs(hit.distance - 0.15) < 0.0001,
        'The rounded nose preserves the physics contact plane at ball-centre height',
      );
    }

    // Cast at every edge midpoint on every rail and return. Start just
    // outside the face, accounting for winding changes under reflection.
    for (const poly of CUSHIONS) {
      const area = poly.reduce((a, u, i) => {
        const v = poly[(i + 1) % poly.length];
        return a + u.x * v.y - v.x * u.y;
      }, 0);
      for (const [i, u] of poly.entries()) {
        const v = poly[(i + 1) % poly.length];
        const n = new THREE.Vector3(v.y - u.y, 0, u.x - v.x).normalize().multiplyScalar(Math.sign(area));
        for (const height of [0.005, R]) {
          const start = new THREE.Vector3((u.x + v.x - W) / 2, height, (u.y + v.y - H) / 2).addScaledVector(n, 0.002);
          ray.set(start, n.clone().negate());
          const hit = ray.intersectObjects(cushions, false)[0];
          assert.ok(
            hit && Math.abs(hit.distance - 0.002) < 0.0001,
            `Export drift at ${u.x}, ${u.y} height ${height}, distance ${hit?.distance}`,
          );
        }
      }
    }

    // The former globally clamped Blender bevel was almost vertical for
    // the first 10 mm above contact. Check all six full-height straight
    // sections against an independent 17 mm section at three elevations.
    for (const poly of CUSHIONS) {
      const [a, b] = poly,
        x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2;
      assert.equal(shoulderAt(x, y), 0.017);
      const inward = new THREE.Vector3(x === 0 ? 1 : x === W ? -1 : 0, 0, y === 0 ? 1 : y === H ? -1 : 0);
      for (const angle of [Math.PI / 8, Math.PI / 4, (3 * Math.PI) / 8]) {
        const start = new THREE.Vector3(x - W / 2, R + 0.017 * Math.sin(angle), y - H / 2).addScaledVector(
          inward,
          0.05,
        );
        ray.set(start, inward.clone().negate());
        const hit = ray.intersectObjects(cushions, false)[0];
        assert.ok(hit && Math.abs(hit.distance - 0.05 - 0.017 * (1 - Math.cos(angle))) < 0.00005);
      }
    }

    function inside(p: Vec, poly: Vec[]) {
      let result = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i],
          b = poly[j];
        if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) result = !result;
      }
      return result;
    }
    for (let i = 0; i < POCKETS.length; i++) {
      const p = POCKETS[i];
      for (let x = p.x - 0.16; x < p.x + 0.16; x += 0.0031)
        for (let y = p.y - 0.16; y < p.y + 0.16; y += 0.0031) {
          if (inside({ x, y }, POCKET_CAPS[i]))
            assert.ok(
              !CUSHIONS.some((poly) => inside({ x, y }, poly)),
              `Leather ${i} intersects a cushion at ${x}, ${y}`,
            );
        }
    }

    const throat = (W / 2 - Math.max(...CUSHIONS[0].map((p) => p.x))) * 2;
    assert.ok(throat / (R * 2) > 1.7 && throat / (R * 2) < 1.8);
    for (const side of [-1, 1])
      for (const offset of [-0.017, 0, 0.017])
        for (const speed of [0.6, 2, 5.3]) {
          const b = newBall(0, 0, { x: W / 2 + offset, y: side < 0 ? 0.2 : H - 0.2 }),
            world = new World([b]);
          b.vy = b.ry = side * speed;
          for (let i = 0; i < 600; i++) world.tick();
          assert.deepEqual(
            world.potted,
            [0],
            `Middle pocket should accept a clear shot with ${offset} m offset at ${speed} m/s`,
          );
        }
    for (const index of [0, 2, 3, 5])
      for (const offset of [-0.012, 0, 0.012])
        for (const speed of [0.6, 2, 5.3]) {
          const p = POCKETS[index],
            sx = p.x < W / 2 ? 1 : -1,
            sy = p.y < H / 2 ? 1 : -1;
          const b = newBall(0, 0, {
            x: (sx > 0 ? 0.2 : W - 0.2) + (sx * offset) / Math.SQRT2,
            y: (sy > 0 ? 0.2 : H - 0.2) - (sy * offset) / Math.SQRT2,
          });
          const world = new World([b]);
          b.vx = b.rx = (-sx * speed) / Math.SQRT2;
          b.vy = b.ry = (-sy * speed) / Math.SQRT2;
          for (let i = 0; i < 600; i++) world.tick();
          assert.deepEqual(
            world.potted,
            [0],
            `Corner ${index} should accept ${offset} m diagonal offset at ${speed} m/s`,
          );
          assert.equal(b.pocket, index);
        }
    for (const side of [-1, 1]) {
      const b = newBall(0, 0, { x: W / 2 + 0.022, y: side < 0 ? 0.2 : H - 0.2 }),
        world = new World([b]);
      b.vy = b.ry = side * 5.3;
      let rebounds = 0;
      world.onEvent = (e) => {
        if (e.type === 'cushion') rebounds++;
      };
      for (let i = 0; i < 110; i++) world.tick();
      assert.ok(rebounds > 0, 'A marginal 22 mm offset must contact a jaw rather than tunnel through');
    }
    const collectors = scene.children.filter((o) => o.name.startsWith('pocket-collector-'));
    assert.equal(collectors.length, 6);
    for (const c of collectors) {
      const bounds = new THREE.Box3().setFromObject(c);
      assert.ok(bounds.max.y < -0.24);
      assert.ok(bounds.getSize(new THREE.Vector3()).x > 0.8);
    }
    const bounds = (n: string) => meshes.filter((m) => m.name === n).map((m) => new THREE.Box3().setFromObject(m));
    const feet = bounds('table-foot'),
      legs = bounds('table-leg'),
      capitals = bounds('table-capital');
    for (const parts of [feet, legs, capitals]) assert.equal(parts.length, 8);
    for (let i = 0; i < 8; i++) {
      assert.ok(Math.abs(feet[i].min.y + 0.82) < 1e-6);
      assert.ok(Math.abs(feet[i].max.y - legs[i].min.y) < 1e-6);
      assert.ok(Math.abs(legs[i].max.y - capitals[i].min.y) < 1e-6);
      assert.ok(Math.abs(capitals[i].max.y - bounds('table-slate')[0].min.y) < 1e-6);
    }
    // Measure against the exported cushion and top rail, not just the solver's rectangle.
    for (const spin of [
      { x: 0, y: 0 },
      { x: 0, y: -1 },
      { x: 0.8, y: 0.6 },
    ]) {
      const pose = cuePose(rack(), -0.02, spin);
      assert.ok(!pose.blocked);
      for (const travel of [-pose.follow, 0.007, 0.1008, 0.24]) {
        for (let shaft = 0.28; shaft < 0.97; shaft += 0.003) {
          const p = shaftPosition(pose, travel + shaft);
          ray.set(new THREE.Vector3(p.x - W / 2, 1, p.y - H / 2), new THREE.Vector3(0, -1, 0));
          const hit = ray.intersectObjects(meshes, false)[0];
          if (!hit) continue;
          assert.ok(
            p.height - shaftRadius(shaft) > hit.point.y,
            'Cue penetrates ' + hit.object.name + ' by ' + (hit.point.y + shaftRadius(shaft) - p.height) + ' m',
          );
        }
      }
    }
    const venues = buildVenues(scene);
    const seating = venues.masters.getObjectsByProperty('name', 'spectator-seat');
    assert.equal(seating.length, 220);
    assert.equal(venues.masters.getObjectsByProperty('name', 'player-rest-area').length, 2);
    assert.ok(venues.masters.getObjectByName('player-tunnel'));
    assert.ok(venues.masters.getObjectByName('stand-tier'));
    assert.ok(venues.club.getObjectByName('lounge-bay'));
    assert.ok(venues.masters.getObjectByName('broadcast-camera'));
    assert.equal(venues.masters.getObjectByName('audience'), undefined);
    // Cast from the space a seated person would occupy, down onto the
    // actual upholstery. Empty seats must be unobstructed on all four stands.
    const chairMeshes: THREE.Mesh[] = [];
    venues.masters.traverse((o) => {
      if (o instanceof THREE.Mesh) chairMeshes.push(o);
    });
    scene.updateMatrixWorld(true);
    const rails = meshes.filter((m) => /^rail-(long|end)-/.test(m.name));
    assert.equal(rails.length, 6);
    for (const root of [venues.masters, venues.club]) {
      const floors = root.getObjectsByProperty('name', 'venue-floor');
      if (root === venues.club) floors.push(root.getObjectByName('venue-rug')!);
      assert.ok(floors.length);
      for (const floor of floors) {
        const top = new THREE.Box3().setFromObject(floor).max.y;
        assert.ok(Math.abs(top - feet[0].min.y) < 1e-6);
        for (const rail of rails) assert.ok(Math.abs(new THREE.Box3().setFromObject(rail).max.y - top - 0.864) < 1e-6);
      }
    }
    for (const seat of seating) {
      const anchor = seat.getWorldPosition(new THREE.Vector3());
      ray.set(anchor.clone().add(new THREE.Vector3(0, 0.83, 0)), new THREE.Vector3(0, -1, 0));
      const cushion = ray.intersectObjects(chairMeshes, false)[0];
      assert.ok(cushion && Math.abs(cushion.point.y - anchor.y - 0.049) < 0.001, 'Each cushion is empty');
    }
    assert.equal(venues.screens.length, 3);
    scene.updateMatrixWorld(true);
    const furnishings = venues.masters.children.filter((o) => ['player-rest-area', 'scoring-machine'].includes(o.name));
    const barriers = venues.masters.children.filter((o) => o.name === 'arena-barrier');
    for (const item of furnishings) {
      const bounds = new THREE.Box3().setFromObject(item);
      assert.ok(
        bounds.min.x > -4.27 && bounds.max.x < 4.27 && bounds.min.z > -3.66 && bounds.max.z < 3.66,
        'Furnishings stay inside boards',
      );
      assert.ok(bounds.max.z < -H / 2 - 1.5, 'Player areas leave a full cueing corridor');
      for (const board of barriers)
        assert.ok(!bounds.intersectsBox(new THREE.Box3().setFromObject(board)), 'No board/furniture intersection');
    }
    for (let i = 0; i < furnishings.length; i++)
      for (let j = i + 1; j < furnishings.length; j++)
        assert.ok(
          !new THREE.Box3().setFromObject(furnishings[i]).intersectsBox(new THREE.Box3().setFromObject(furnishings[j])),
          'Separate player stations and scoreboards',
        );
    for (const name of [
      'room-rear-wall',
      'room-left-wall',
      'room-right-wall',
      'room-door-wall',
      'room-ceiling',
      'room-door',
      'display-cabinet',
    ])
      assert.ok(venues.club.getObjectByName(name), name);
    scene.updateMatrixWorld(true);
    const sofaBounds = new THREE.Box3().setFromObject(venues.club.getObjectByName('room-sofa')!);
    assert.ok(-H / 2 - 0.19 - sofaBounds.max.z > 1.3, 'Sofa must leave a useful cueing gap');
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 0.8, 0);
    updateVenue(venues, camera, { scores: [12, 7], break: 8, turn: 0, frame: 1 }, 'club');
    assert.ok(venues.club.getObjectByName('room-ceiling')!.visible);
    camera.position.set(7, 8, 7);
    updateVenue(venues, camera, { scores: [12, 7], break: 8, turn: 0, frame: 1 }, 'club');
    assert.equal(venues.club.getObjectByName('room-ceiling')!.visible, false);
    assert.equal(venues.club.getObjectByName('room-door-wall')!.visible, false);
    assert.ok(venues.club.getObjectByName('room-rear-wall')!.visible);
    assert.ok(venues.screens.every((o) => o.userData.scoreKey === 'You/CPU/12/7/Frame 1//Break 8/0'));
    const lighting = buildMatchLighting(scene, false);
    for (const venue of ['masters', 'club'])
      for (const y of [0.7, 8]) {
        camera.position.set(0, y, 3);
        updateVenue(venues, camera, { scores: [0, 0], break: 0, turn: 0, frame: 1 }, venue);
        setMatchVenue(lighting, venue);
        scene.updateMatrixWorld(true);
        const blockers: THREE.Mesh[] = [];
        scene.traverse((o) => {
          let visible = true;
          for (let parent: THREE.Object3D | null = o; parent; parent = parent.parent)
            if (!parent.visible) visible = false;
          if (o instanceof THREE.Mesh && o.castShadow && visible) blockers.push(o);
        });
        for (let ix = 0; ix < 9; ix++)
          for (let iz = 0; iz < 5; iz++) {
            const x = -W / 2 + 0.06 + (ix * (W - 0.12)) / 8,
              z = -H / 2 + 0.06 + (iz * (H - 0.12)) / 4;
            ray.set(new THREE.Vector3(x, 0.045, z), new THREE.Vector3(0, 1, 0));
            ray.far = lighting.key.position.y - 0.045;
            assert.equal(
              ray.intersectObjects(blockers, false).length,
              0,
              `${venue} canopy must never shadow table at ${x},${z} with camera height ${y}`,
            );
          }
        assert.equal(lighting.key.intensity, 0.92);
        assert.equal(lighting.areas.length, 3);
      }
  } finally {
    vi.unstubAllGlobals();
  }
}, 15000);
