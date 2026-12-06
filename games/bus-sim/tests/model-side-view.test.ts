import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildK8Bus, measureK8Bus, type K8BusModel } from '../src/bus-model';
import { fitOrthographicFrame, ORTHOGRAPHIC_VIEWS, planOrthographicView } from '../src/model-views';

/**
 * 0.3.7: W17-4 asked for door/window/wheelbase measurements "量图对照", but the
 * 0.3.6 top/front frames cannot show the body side. These tests pin the new
 * side-view plan and prove that swinging both door leaves to 72° only moves the
 * leaves — the measured envelope is unchanged.
 */
const DOOR_SWING_RAD = 72 * Math.PI / 180;

interface Envelope {
  length: number;
  width: number;
  height: number;
}

/** Whole-model axis-aligned bounds in root space, doors included. */
function envelope(model: K8BusModel): Envelope {
  model.root.updateMatrixWorld(true);
  const inverseRoot = new THREE.Matrix4().copy(model.root.matrixWorld).invert();
  const bounds = new THREE.Box3();
  const local = new THREE.Matrix4();
  const transformed = new THREE.Box3();
  model.root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    // 0.6.2: the lamps are one InstancedMesh whose own geometry box is a unit cube at the
    // body origin; their real boxes are tiny and inside the shell, so they are not bounds.
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    local.multiplyMatrices(inverseRoot, mesh.matrixWorld);
    transformed.copy(mesh.geometry.boundingBox!).applyMatrix4(local);
    bounds.union(transformed);
  });
  // 车高自地面起算：轮胎是 InstancedMesh，不进这个包围盒；二踏结构把底架抬到离地 0.24 m 之后，
  // 包围盒下沿已经不是地面（挡泥板更低），所以量 bounds.max.y。
  return { length: bounds.max.z - bounds.min.z, width: bounds.max.x - bounds.min.x, height: bounds.max.y };
}

function doorLeaves(model: K8BusModel): THREE.Group[] {
  return [model.doors.front, model.doors.middle]
    .flatMap(door => door.userData.leaves as THREE.Group[] | undefined ?? []);
}

describe('K8 side orthographic view (0.3.7)', () => {
  it('pins the side-view plan at the W17-4 framing', () => {
    const side = ORTHOGRAPHIC_VIEWS.side;
    expect(side.view).toBe('side');
    expect(side.widthMeters).toBe(11.6);
    expect(side.heightMeters).toBe(3.8);
    // 0.4.2: the doors live on the right of the bus (-X body side), so the proof
    // frame looks from -X and the nose therefore points right on screen (+Z).
    expect(side.camera.position).toEqual([-40, 1.6, 0]);
    expect(side.camera.up).toEqual([0, 1, 0]);
    expect(side.camera.lookAt).toEqual([0, 1.6, 0]);
    expect(side.screenRightZ).toBe(1);
    expect(side.gridOrigin).toBe('ground');
    expect(side.scaleBarMeters).toBe(1);
    expect(side.defaultTitle).toBe('K8 正交侧视 · 车门侧（右） · 1 m 网格');
  });

  it('offers the far side as a flipped camera with the same body', () => {
    const far = planOrthographicView('side', { face: 'far' });
    expect(far.camera.position).toEqual([40, 1.6, 0]);
    expect(far.screenRightZ).toBe(-1);
    expect(far.defaultTitle).toBe('K8 正交侧视 · 非车门侧 · 1 m 网格');
    expect(far.widthMeters).toBe(11.6);
    expect(far.heightMeters).toBe(3.8);
    // A face option only means something on the side view; other views keep their plan.
    const front = planOrthographicView('front', { face: 'far' });
    expect(front.camera.position).toEqual([0, 1.6, 40]);
    expect(front.defaultTitle).toBe('K8 正视图 · 1 m 网格');
  });

  it('keeps the shipped top/front framing untouched', () => {
    expect(ORTHOGRAPHIC_VIEWS.top.widthMeters).toBe(11.6);
    expect(ORTHOGRAPHIC_VIEWS.top.heightMeters).toBe(3.0);
    expect(ORTHOGRAPHIC_VIEWS.top.camera.position).toEqual([0, 40, 0]);
    expect(ORTHOGRAPHIC_VIEWS.top.camera.up).toEqual([0, 0, -1]);
    expect(ORTHOGRAPHIC_VIEWS.top.gridOrigin).toBe('center');
    expect(ORTHOGRAPHIC_VIEWS.top.scaleBarMeters).toBe(5);
    expect(ORTHOGRAPHIC_VIEWS.front.widthMeters).toBe(3.0);
    expect(ORTHOGRAPHIC_VIEWS.front.heightMeters).toBe(3.8);
    expect(ORTHOGRAPHIC_VIEWS.front.camera.position).toEqual([0, 1.6, 40]);
    expect(ORTHOGRAPHIC_VIEWS.front.gridOrigin).toBe('ground');
    expect(ORTHOGRAPHIC_VIEWS.front.scaleBarMeters).toBe(1);
  });

  it('fits the side frame to the canvas aspect without shrinking below 11.6 x 3.8 m', () => {
    const wide = fitOrthographicFrame(ORTHOGRAPHIC_VIEWS.side, 1280 / 720);
    expect(wide.viewWidthMeters).toBeCloseTo(11.6, 6);
    expect(wide.viewHeightMeters).toBeCloseTo(11.6 / (1280 / 720), 6);
    // A narrow canvas must grow the width instead of cropping the 10.49 m body.
    const narrow = fitOrthographicFrame(ORTHOGRAPHIC_VIEWS.side, 1);
    expect(narrow.viewWidthMeters).toBeCloseTo(11.6, 6);
    expect(narrow.viewHeightMeters).toBeCloseTo(11.6, 6);
    const tall = fitOrthographicFrame(ORTHOGRAPHIC_VIEWS.side, 4);
    expect(tall.viewWidthMeters).toBeCloseTo(3.8 * 4, 6);
    expect(() => fitOrthographicFrame(ORTHOGRAPHIC_VIEWS.side, 0)).toThrow(/positive aspect/);
  });

  it('clamps explicit view overrides like the 0.3.6 frames did', () => {
    const custom = planOrthographicView('side', { widthMeters: 20, heightMeters: 1 });
    expect(custom.widthMeters).toBe(20);
    expect(custom.heightMeters).toBe(2);
    expect(custom.view).toBe('side');
    expect(() => planOrthographicView('nope' as never)).toThrow(/Unknown orthographic view/);
  });

  it('swinging both doors to 72° leaves the K8 envelope untouched', () => {
    const quality = 'high' as const;
    const model = buildK8Bus(quality);
    const closed = envelope(model);
    expect(closed.length).toBeCloseTo(10.49, 1);
    expect(closed.height).toBeCloseTo(3.15, 1);

    model.setDoors(1, 1);
    for (const leaf of doorLeaves(model)) expect(Math.abs(leaf.rotation.y)).toBeCloseTo(DOOR_SWING_RAD, 6);
    const open = envelope(model);
    expect(open.length).toBeCloseTo(closed.length, 6);
    expect(open.width).toBeCloseTo(closed.width, 6);
    expect(open.height).toBeCloseTo(closed.height, 6);

    // measureK8Bus audits the static pose and then restores the open leaves, so the
    // open-door frame keeps identical numbers while the render still shows the swing.
    const openAudit = measureK8Bus(model);
    const closedAudit = measureK8Bus(buildK8Bus(quality));
    expect(openAudit.dimensions).toEqual(closedAudit.dimensions);
    expect(openAudit.ratios).toEqual(closedAudit.ratios);
    expect(openAudit.doors).toEqual(closedAudit.doors);
    for (const leaf of doorLeaves(model)) expect(Math.abs(leaf.rotation.y)).toBeCloseTo(DOOR_SWING_RAD, 6);
  });

  it('exposes the door centres the side view annotates', () => {
    const audit = measureK8Bus(buildK8Bus('low'));
    expect(audit.doors.front.centerZM).toBeCloseTo(4.15, 4);
    expect(audit.doors.middle.centerZM).toBeCloseTo(-0.7, 4);
    // 0.4.2 B3: both doors are on the right side of the bus.
    expect(audit.doors.front.side).toBe('right');
    expect(audit.doors.middle.side).toBe('right');
    expect(audit.doors.front.lateralOffsetM).toBeLessThan(-1);
    expect(audit.doors.middle.lateralOffsetM).toBeLessThan(-1);
    expect(audit.doors.front.swingDeg).toBe(72);
    expect(audit.doors.middle.swingDeg).toBe(72);
    // Front door sits ahead of the middle door along the body axis.
    expect(audit.doors.front.centerZM).toBeGreaterThan(audit.doors.middle.centerZM);
  });
});
