import { CAR_DOOR_SECONDS } from './villaActivities.js';
import { villaTerrainOrientation } from './villaEstateLayout.js';
import type { VillaRoadVehicle } from './villaFleet.js';

const frontDoors = ['driverDoor', 'passengerDoor'] as const;
const backDoors = ['rearDriverDoor', 'rearPassengerDoor'] as const;
const frontWindows = ['driverWindow', 'passengerWindow'] as const;
const backWindows = ['rearDriverWindow', 'rearPassengerWindow'] as const;
const estate = [...frontDoors, ...backDoors, ...frontWindows, ...backWindows, 'front', 'rear'] as const;
const sports = [...frontDoors, ...frontWindows, 'front', 'rear', 'roof'] as const;
const pickup = [...estate, 'roof'] as const;
export type VillaRoadPanel = typeof pickup[number];
export type VillaRoadPanels = Record<VillaRoadVehicle, Record<VillaRoadPanel, boolean>>;
export type VillaRoadDoor = typeof frontDoors[number] | typeof backDoors[number];

export function villaRoadPanelsFor(id: VillaRoadVehicle): readonly VillaRoadPanel[] {
  if (id === 'pickup') return pickup;
  return id === 'roadster' || id === 'cabriolet' ? sports : estate;
}

export function villaRoadPanelValues<T>(value: T): Record<VillaRoadPanel, T> {
  return {
    driverDoor: value, passengerDoor: value, rearDriverDoor: value, rearPassengerDoor: value,
    driverWindow: value, passengerWindow: value, rearDriverWindow: value, rearPassengerWindow: value,
    front: value, rear: value, roof: value,
  };
}

/** Every vehicle owns its switches. Preserve the previous open-air 911 on
 * a fresh visit, with both side panes in their pockets. */
export function createVillaRoadPanels(): VillaRoadPanels {
  return {
    car: villaRoadPanelValues(false), pickup: villaRoadPanelValues(false), suv: villaRoadPanelValues(false),
    roadster: villaRoadPanelValues(false),
    cabriolet: { ...villaRoadPanelValues(false), roof: true, driverWindow: true, passengerWindow: true },
  };
}

export function villaRoadPanelSeconds(id: VillaRoadVehicle, key: VillaRoadPanel): number {
  if (key === 'roof') return id === 'cabriolet' ? 3.2 : id === 'pickup' ? 1.45 : 3.95;
  if (key === 'front') return .98;
  if (key === 'rear') return id === 'pickup' ? .82 : id === 'cabriolet' ? 1 : 1.34;
  return key.endsWith('Window') ? .86 : CAR_DOOR_SECONDS;
}

/** A removable rigid roof cannot pass through a latched liftback. Reserve
 * the bay from the moment the detached roof has cleared the rear sweep until
 * the glass is resting on its pads. Retraction follows the identical path. */
export function roadsterCarrierHatch(t: number) {
  return Math.max(0, Math.min(1, (t - .36) / .15, (1 - t) / .15));
}

// Body coordinates, in metres. +Z points to the grille, +X to the driver.
// The operating envelopes and the moving steel share these hinge datums.
const doors = {
  car:       { x: .96, z: .90, edge: -.30, bottom: .245, top: 1.455, angle: 1.10 },
  pickup:    { x: 1.02, z: 1.21, edge: -.13, bottom: .43, top: 1.94, angle: 1.13 },
  suv:       { x: .99, z: 1.05, edge: -.62, bottom: .28, top: 1.70, angle: 1.13 },
  roadster:  { x: .943, z: .79, edge: -.68, bottom: .19, top: 1.24, angle: 1.02 },
  cabriolet: { x: .943, z: .79, edge: -.68, bottom: .19, top: 1.29, angle: 1.02 },
};
const backs = {
  car:    { x: .951, z: -.30, edge: -1.24, bottom: .245, top: 1.455, angle: 1.02 },
  pickup: { x: 1.045, z: -.13, edge: -.69, bottom: .43, top: 1.94, angle: 1.22 },
  suv:    { x: .97, z: -.62, edge: -1.48, bottom: .32, top: 1.67, angle: 1.04 },
};
export function villaRoadDoorHinge(id: VillaRoadVehicle, rear: boolean) {
  return rear && id !== 'roadster' && id !== 'cabriolet' ? backs[id] : doors[id];
}

interface Lid {
  y: number;
  z: number;
  angle: number;
  edgeY: number;
  edgeZ: number;
  width: number;
}
const lids: Record<VillaRoadVehicle, Record<'front' | 'rear', Lid>> = {
  car: {
    front: { y: .957, z: .90, angle: -1.16, edgeY: .69, edgeZ: 2.34, width: .68 },
    rear:  { y: 1.445, z: -.95, angle: 1.05, edgeY: .77, edgeZ: -2.34, width: .76 },
  },
  pickup: {
    front: { y: 1.31, z: 1.21, angle: -1.12, edgeY: 1.07, edgeZ: 2.78, width: .63 },
    rear:  { y: .678, z: -2.80, angle: -Math.PI / 2, edgeY: 1.245, edgeZ: -2.80, width: .73 },
  },
  suv: {
    front: { y: 1.146, z: .92, angle: -1.13, edgeY: .91, edgeZ: 2.44, width: .65 },
    rear:  { y: 1.646, z: -1.35, angle: 1.09, edgeY: 1, edgeZ: -2.44, width: .80 },
  },
  roadster: {
    front: { y: .852, z: .79, angle: -1.22, edgeY: .525, edgeZ: 2.305, width: .70 },
    rear:  { y: 1.23, z: -.75, angle: 1.09, edgeY: .72, edgeZ: -2.305, width: .77 },
  },
  cabriolet: {
    front: { y: .852, z: .79, angle: -1.21, edgeY: .598, edgeZ: 2.265, width: .70 },
    rear:  { y: .94, z: -1.22, angle: 1.12, edgeY: .72, edgeZ: -2.265, width: .79 },
  },
};
export const villaRoadLidHinge = (id: VillaRoadVehicle, key: 'front' | 'rear') => lids[id][key];

interface SweepColumn { x: number; y: number; z: number; height: number; radius: number }

/** Conservative columns for a switch-time clearance test. Sample the entire
 * door swing including the inboard card, or the swept volume of a raised
 * lid. A column starts at y. No per-frame work and one terrain lookup. */
export function villaRoadPanelSweep(
  id: VillaRoadVehicle, key: VillaRoadPanel, pose: { x: number; z: number; yaw: number },
): SweepColumn[] {
  if (!villaRoadPanelsFor(id).includes(key) || key.endsWith('Window')) return [];
  const terrain = villaTerrainOrientation(pose.x, pose.z, pose.yaw);
  const cr = Math.cos(terrain.roll), sr = Math.sin(terrain.roll), cp = Math.cos(terrain.pitch), sp = Math.sin(terrain.pitch);
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw), result: SweepColumn[] = [];
  const column = (x: number, y: number, z: number, height: number, radius: number) => {
    const mid = y + height / 2, rx = cr * x - sr * mid, ry = sr * x + cr * mid, rz = sp * ry + cp * z;
    result.push({
      x: pose.x + c * rx + s * rz, z: pose.z - s * rx + c * rz,
      y: terrain.y + cp * ry - sp * z - height / 2,
      height, radius: radius + height * .5 * Math.hypot(sr, sp),
    });
  };
  if (key.endsWith('Door')) {
    const rear = key.startsWith('rear'), side = key.toLowerCase().includes('driver') ? 1 : -1;
    const { x, z, edge, bottom, top, angle } = villaRoadDoorHinge(id, rear);
    const radial = Math.ceil((z - edge) / .19);
    for (let row = 0; row <= radial; row++) {
      const r = (z - edge) * row / radial, steps = Math.ceil(r * angle / .19) || 1;
      for (let i = 0; i <= steps; i++) {
        const a = angle * i / steps, cos = Math.cos(a), sin = Math.sin(a);
        column(side * (x + r * sin - .068 * cos), bottom, z - r * cos - .068 * sin,
          top - bottom, id === 'pickup' && !rear && row <= 2 ? .27 : .205);
      }
    }
  } else if (key === 'front' || key === 'rear') {
    const l = lids[id][key], gate = key === 'rear' && id === 'pickup';
    const dy = l.edgeY - l.y, dz = l.edgeZ - l.z;
    // Triangular sector in YZ, compressed along Y for clearance against
    // pillars/walls and low ceilings. Keep the truck's horizontal step low.
    const spans = new Map<number, [number, number]>();
    for (let i = 0; i <= 16; i++) {
      const angle = l.angle * i / 16, cos = Math.cos(angle), sin = Math.sin(angle);
      for (let j = 0; j <= 18; j++) {
        const y = l.y + (dy * cos - dz * sin) * j / 18;
        const k = Math.round((dy * sin + dz * cos) * j / 18 / .16);
        const span = spans.get(k) ?? [y, y];
        spans.set(k, [Math.min(y, span[0]), Math.max(y, span[1])]);
      }
    }
    const pad = gate ? .138 : .20;
    for (const [offset, [lo, hi]] of spans) {
      for (let n = -4; n <= 4; n++) column(l.width * n / 4, lo - pad, l.z + offset * .16, hi - lo + 2 * pad, .21);
    }
    // The two struts extend from the body into the underside of a
    // raised lid. The rod does not share the leaf's planar sweep.
    if (key === 'rear') for (const sign of [-1, 1]) {
      if (gate) column(.76 * sign, .65, -2.60, .49, .21);
      else column(.545 * sign, l.y - .472, l.z - .37, .54, .22);
    }
  } else if (id === 'roadster') {
    // A detached roof travels over the hatch and is lowered through the
    // open luggage aperture. Include both the transfer and liftback.
    result.push(...villaRoadPanelSweep(id, 'rear', pose));
    for (let i = -3; i <= 3; i++) for (let j = 0; j <= 15; j++) {
      column(i * .21, .36, .085 - j * .232, 1.22, .19);
    }
  } else {
    const truck = id === 'pickup';
    for (let i = -4; i <= 4; i++) for (let j = 0; j <= 7; j++) {
      column(i * (truck ? .16 : .214), truck ? 1.86 : .318,
        truck ? .56 - j * .15 : .08 - j * .196, truck ? .18 : 1.532, .19);
    }
  }
  return result;
}
