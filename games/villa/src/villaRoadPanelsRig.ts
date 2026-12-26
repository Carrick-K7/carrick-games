import * as THREE from 'three';
import type { VillaRoadVehicle } from './villaFleet.js';
import type { coachCanopy } from './villaCoachwork.js';
import type { VillaRoadPanel } from './villaRoadPanels.js';

export interface RoadPanelSolid {
  root: THREE.Group;
  bounds: THREE.Box3;
  /** Shallow strips follow the rise of the glass and the fall of the deck. */
  strips?: THREE.Box3[];
}

type Canopy = ReturnType<typeof coachCanopy>;
type Action = (open: number) => void;

/** Measure in closed hinge space, once, before scene geometry indexing. Build
 * a few local OBBs for curved hatches. A single full-height hatch box would
 * leave an invisible wall below a raised liftback. */
function panelSolid(root: THREE.Group, lid: boolean): RoadPanelSolid {
  const bounds = new THREE.Box3(), point = new THREE.Vector3();
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert(), matrix = new THREE.Matrix4();
  const strips: THREE.Box3[] = [];
  const byY = Math.abs(root.userData.openAngle + Math.PI / 2) < .001;
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    matrix.multiplyMatrices(inverse, node.matrixWorld);
    const positions = node.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(matrix);
      bounds.expandByPoint(point);
      if (lid) {
        const at = Math.floor(Math.abs(byY ? point.y : point.z) / .18);
        (strips[at] ??= new THREE.Box3()).expandByPoint(point);
      }
    }
  });
  // The aperture jamb or the folded edge falls just outside some stations.
  // Adjacent strips slightly overlap at the sampling cuts.
  return { root, bounds, strips: lid ? strips.filter(Boolean).map(b => b.expandByScalar(.035)) : undefined };
}

/** Bind one motor to one physical pane under its own door hinge. Lower along
 * the tapered guide at a constant distance from the original upper edge.
 * Clipping at the waist prevents glass showing through the bottom of the
 * leaf, including on the short triangular end of a side window. */
function windowMotor(hinge: THREE.Group, pane: THREE.Mesh, canopy: Canopy, side: number): Action {
  const geometry = pane.geometry as THREE.BufferGeometry;
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute, uv = geometry.getAttribute('uv');
  const rest = new Float32Array(pos.array), origin = new Float32Array(pos.count * 3);
  let travel = 0;
  for (let i = 0; i < pos.count; i++) {
    const j = 3 * i, belt = canopy.window(side, rest[j + 2] + hinge.position.z, 0);
    const height = uv.getY(i) > .01 ? (rest[j + 1] - belt[1]) / uv.getY(i) : 0;
    origin[j] = belt[0] - hinge.position.x;
    origin[j + 1] = belt[1];
    origin[j + 2] = Math.max(height, .0001);
    travel = Math.max(travel, height);
  }
  pos.setUsage(THREE.DynamicDrawUsage);
  geometry.userData.animated = true;
  delete geometry.userData.villaRigidBatch;
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return open => {
    pane.visible = open < 1;
    // Three's raycaster also visits invisible children.
    geometry.setDrawRange(0, open === 1 ? 0 : Infinity);
    if (open === 1) return;
    if (open === 0) pos.array.set(rest);
    else {
      for (let j = 0; j < rest.length; j += 3) {
        const shown = Math.max(0, 1 - travel * open / origin[j + 2]);
        pos.array[j] = origin[j] + (rest[j] - origin[j]) * shown;
        pos.array[j + 1] = origin[j + 1] + (rest[j + 1] - origin[j + 1]) * shown;
      }
    }
    pos.needsUpdate = true;
  };
}

export class VillaRoadParts {
  readonly solids: RoadPanelSolid[] = [];
  readonly sliding: THREE.Group[] = [];
  readonly actions: Partial<Record<VillaRoadPanel, Action>> = {};

  constructor(readonly id: VillaRoadVehicle) {}

  door(hinge: THREE.Group, glass: THREE.Material, canopy: Canopy, side: number, rear = false) {
    const driver = side > 0;
    const key = rear ? driver ? 'rearDriverDoor' : 'rearPassengerDoor' : driver ? 'driverDoor' : 'passengerDoor';
    const window = rear ? driver ? 'rearDriverWindow' : 'rearPassengerWindow' : driver ? 'driverWindow' : 'passengerWindow';
    hinge.userData.panel = key;
    hinge.traverse(node => {
      if (!(node instanceof THREE.Mesh) || node.material !== glass) return;
      node.userData.panel = window;
      this.actions[window] = windowMotor(hinge, node, canopy, side);
    });
    if (rear) {
      const angle: number = hinge.userData.openAngle;
      this.actions[key] = open => { hinge.rotation.y = angle * open; };
      this.solids.push(panelSolid(hinge, false));
    }
  }

  /** Unlike a folding bow, a detached roof travels beyond the vehicle's
   * normal footprint. Keep its moving contact shape active in the yard. */
  carrier(hinge: THREE.Group) {
    this.solids.push(panelSolid(hinge, false));
  }

  lid(key: 'front' | 'rear', hinge: THREE.Group, angle: number) {
    Object.assign(hinge.userData, { animated: true, panel: key, openAngle: angle });
    this.actions[key] = open => { hinge.rotation.x = angle * open; };
    this.solids.push(panelSolid(hinge, true));
  }
}
