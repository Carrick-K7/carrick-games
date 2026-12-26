import * as THREE from 'three';
import { villaDriveInfo } from './villaDrivetrain.js';
import { VILLA_ROAD_SPECS, type VillaRoadVehicle } from './villaFleet.js';
import type { VillaDrivingState } from './villaDriving.js';
import type { P3 } from './villaVehicleSections.js';
import { VILLA_DIALS } from './villaCollectionDials.js';

type Pose = Pick<VillaDrivingState, 'speed' | 'yaw' | 'steering' | 'handbrake' | 'braking'>;
const rpmStops = 10, pedalStops = 8;
const sat = (x: number) => Math.max(0, Math.min(1, x));
const face = (x: number, y: number, z: number, rake = 0, turn = 0) =>
  (u: number, v: number): P3 => [x - u, y + v, z + rake * v - turn * u];

/** Bond two small scales to the existing LCD. Coordinates are relative to
 * the driver's right and follow each casting's actual rake and toe angle. */
export function villaPowerScale(parent: string) {
  const xyz: number[] = [], colors: number[] = [];
  const ink = new THREE.Color();
  function mark(f: ReturnType<typeof face>, x: number, y: number, width: number, height: number,
                angle = 0, tint = 0x33474a) {
    const c = Math.cos(angle), s = Math.sin(angle);
    ink.setHex(tint);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const u = (k === 0 || k === 3 ? -.5 : .5) * width, v = (k < 2 ? -.5 : .5) * height;
      xyz.push(...f(x + u * c + v * s, y + v * c - u * s));
      colors.push(ink.r, ink.g, ink.b);
    }
  }
  const row = (f: ReturnType<typeof face>, count: number, x: number, y: number, w: number, h: number, rise = 0) => {
    for (let i = 0; i < count; i++) {
      const d = rise * i / (count - 1);
      mark(f, x + (i + .5) * w / count, y + d / 2, w / count * .77, h + d);
    }
  };
  if (parent === 'vehicle-driver-instruments' || parent === 'suv-cabin') {
    const suv = parent === 'suv-cabin';
    const f = suv ? face(.508, 1.236, .5862, .19, .015) : face(.43, 1.046, .6312, .16);
    // The printed KM/H legend remains between the two scales.
    const w = suv ? .078 : .060;
    row(f, rpmStops, .078, suv ? .020 : .017, w, .008, suv ? .013 : .009);
    row(f, pedalStops, .078, suv ? -.026 : -.022, w, suv ? .012 : .009);
  } else if (parent === 'pickup-cabin') {
    const f = face(.520, 1.427, .9132, .13);
    // Narrow truck LCD between the enamel dials. Stay clear of all three
    // speed figures and the angled leg of the reverse range.
    row(f, rpmStops, -.068, .0354, .136, .0042);
    row(f, pedalStops, -.068, -.0354, .136, .0042);
  } else if (parent === 'villa-roadster') {
    const f = face(0, .691, .516);
    for (let i = 0; i < rpmStops; i++) {
      const a = (i / (rpmStops - 1) - .5) * 2.47;
      mark(f, .111 * Math.sin(a), .036 + .111 * Math.cos(a), .022, .016 + .0012 * i, a);
    }
    row(f, pedalStops, -.112, -.094, .224, .020, .012);
  } else if (parent === 'villa-cabriolet') {
    const f = face(0, .691, .516);
    row(f, rpmStops, -.135, .052, .27, .010, .009);
    row(f, pedalStops, -.135, -.051, .27, .011);
    // Scale marks behind the five moving needles. The bearing ring covers
    // a full circle, the other faces have stops at ±126 degrees.
    for (const { k, x, y, face: depth } of VILLA_DIALS) {
      const dial = face(x, y, depth - .002);
      for (let j = 0; j <= (k === -1 ? 7 : 8); j++) {
        const a = k === -1 ? j * Math.PI / 4 : (j - 4) * Math.PI * .175;
        const tone = k === 0 && j >= 7 ? 0xf26b48 : k === -1 && !j ? 0xffc17e : 0xb9c7c5;
        mark(dial, .038 * Math.sin(a), .038 * Math.cos(a), .0026, j % 2 ? .005 : .009, a, tone);
      }
    }
  } else return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

/** Rotate the actual cast pointers, including their normals, within the
 * existing cabin batch. No changes to the lamp or its exterior lenses. */
function needleBank(root: THREE.Object3D, light: THREE.MeshStandardMaterial) {
  const cabin = root.getObjectByName('cabriolet-cabin');
  const mesh = cabin?.children.find(m => m instanceof THREE.Mesh && m.material === light) as THREE.Mesh | undefined;
  if (!mesh) return;
  const g = mesh.geometry as THREE.BufferGeometry;
  g.userData.animated = true;
  delete g.userData.villaRigidBatch;
  const p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute;
  p.setUsage(THREE.DynamicDrawUsage);
  n.setUsage(THREE.DynamicDrawUsage);
  const points = p.clone(), normals = n.clone();
  const base = Math.atan2(.021, .029), arc = Math.PI * .70;
  const pointers = VILLA_DIALS.map(({ x, y, face }) => {
    const vertices = [];
    for (let i = 0; i < points.count; i++) {
      const dx = points.getX(i) - x, dy = points.getY(i) - y;
      if (dx * dx + dy * dy <= .039 ** 2 && Math.abs(points.getZ(i) - (face - .004)) < .0021) vertices.push(i);
    }
    return { vertices, x, y, last: NaN };
  });
  const angles = new Float64Array(5);
  return (speed: number, rpm: number, load: number, yaw: number, steering: number) => {
    angles[0] = arc * steering;
    angles[1] = Math.PI - yaw;
    angles[2] = arc * (2 * rpm - 1);
    angles[3] = arc * (2 * speed - 1);
    angles[4] = arc * (2 * load - 1);
    // A quarter-degree resolution is smaller than the tip at the dial rim.
    let changed = false;
    for (let k = 0; k < pointers.length; k++) {
      const pointer = pointers[k], q = Math.round(angles[k] * 720 / Math.PI);
      if (q === pointer.last) continue;
      pointer.last = q;
      const { x, y, vertices } = pointer;
      const a = q * Math.PI / 720 + base, c = Math.cos(a), s = Math.sin(a);
      for (const i of vertices) {
        const dx = points.getX(i) - x, dy = points.getY(i) - y;
        p.setXY(i, x + dx * c - dy * s, y + dy * c + dx * s);
        n.setXY(i, normals.getX(i) * c - normals.getY(i) * s, normals.getY(i) * c + normals.getX(i) * s);
      }
      changed = true;
    }
    if (changed) p.needsUpdate = n.needsUpdate = true;
  };
}

export function prepareVillaInstruments(root: THREE.Object3D, id: VillaRoadVehicle, light?: THREE.MeshStandardMaterial) {
  let mesh: THREE.Mesh | undefined;
  root.traverse(node => {
    if (node instanceof THREE.Mesh && node.userData.roadReadouts) mesh = node;
  });
  const power = mesh?.userData.roadReadouts?.power;
  if (!mesh || !power) return;
  const first = mesh.geometry.index!.getX(power.start);
  const rgb = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
  const turn = id === 'cabriolet' && light ? needleBank(root, light) : undefined;
  const limits = VILLA_ROAD_SPECS[id].limits;
  const rest = new THREE.Color(0x33474a), high = new THREE.Color(0xff6046), amber = new THREE.Color(0xffc177);
  const motor = new THREE.Color(0x91e1ed), pedal = new THREE.Color(0xabf4c9);
  let previous = -1, lastSpeed = NaN, lastYaw = NaN, lastSteer = NaN, lastPedal = NaN, lastBrake = false;
  return (pose: Pose | undefined, throttle: number, active: boolean) => {
    const speed = pose?.speed ?? 0, yaw = pose?.yaw ?? 0, steering = pose?.steering ?? 0;
    const brake = !!(pose?.braking || pose?.handbrake) && Math.abs(speed) > .05;
    const input = !active ? -1 : brake ? 0 : Math.abs(throttle);
    if (speed === lastSpeed && yaw === lastYaw && steering === lastSteer && input === lastPedal && brake === lastBrake) return;
    lastSpeed = speed; lastYaw = yaw; lastSteer = steering; lastPedal = input; lastBrake = brake;
    const info = villaDriveInfo(id, speed, Math.max(0, input));
    const rpm = active || speed ? info.rpm / info.redline : 0;
    turn?.(sat(Math.abs(speed) / limits.maxSpeed), rpm, info.load, yaw, steering / limits.maxSteer);
    const revs = Math.round(rpm * rpmStops), demand = brake ? pedalStops : Math.round(info.load * pedalStops);
    const key = (revs * (pedalStops + 1) + demand) * 2 + Number(brake);
    if (key === previous) return;
    previous = key;
    for (let i = 0; i < rpmStops + pedalStops; i++) {
      let tone = rest;
      if (i < revs) tone = i >= rpmStops - 2 ? high : info.electric ? motor : amber;
      if (i >= rpmStops && i < rpmStops + demand) tone = brake ? high : pedal;
      for (let j = 0; j < 6; j++) rgb.setXYZ(first + 6 * i + j, tone.r, tone.g, tone.b);
    }
    rgb.clearUpdateRanges();
    rgb.addUpdateRange(first * 3, (rpmStops + pedalStops) * 18);
    rgb.needsUpdate = true;
  };
}
