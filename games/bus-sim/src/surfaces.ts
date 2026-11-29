import * as THREE from 'three';

/**
 * One ordered stack for every horizontal surface in the scene. Height alone is not
 * how "which one is on top" is decided: the ground is a background layer that never
 * participates in the depth test, and the road/paint layers are ordinary depth-tested
 * geometry separated by the heights below. A 38 km ground quad cannot occlude the
 * carriageway no matter how a rasteriser interpolates its depth.
 *
 * Layer order (drawn first to last):
 *   sky (-100, no depth) -> ground (-50, no depth) -> road/paint (0) -> overlays
 */
export interface SurfaceLayer {
  /** Height of the layer's own geometry in world metres. */
  readonly y: number;
  /** Opaque draw order: earlier layers are drawn before later ones. */
  readonly renderOrder: number;
  readonly depthTest: boolean;
  readonly depthWrite: boolean;
}

/** The ground is the scene background: drawn before every solid object and depth-inert. */
export const GROUND_LAYER: SurfaceLayer = Object.freeze({
  y: -0.1, renderOrder: -50, depthTest: false, depthWrite: false,
});

/** Carriageway base height; each highway rank is nudged up by RANK_STEP metres. */
export const ROAD_BASE_Y = 0.004;
export const ROAD_RANK_STEP = 0.0015;
/** Highest rank a road can have (motorway/trunk). */
export const ROAD_MAX_RANK = 5;
/** Painted lines: physically above the highest carriageway and biased towards the camera. */
export const PAINT_Y = 0.02;
/** Minimum physical clearance between the highest asphalt and any painted line. */
export const PAINT_CLEARANCE_M = 0.005;

/** Height of the drawn carriageway for a highway type. Paint must stay above the max rank. */
export function roadSurfaceY(rank: number) {
  return ROAD_BASE_Y + Math.max(0, Math.min(ROAD_MAX_RANK, rank)) * ROAD_RANK_STEP;
}

/** The structural contract the scene obeys; unit tests and the browser audit read this. */
export function surfaceContract() {
  return {
    ground: { ...GROUND_LAYER },
    road: { baseY: ROAD_BASE_Y, rankStep: ROAD_RANK_STEP, maxRank: ROAD_MAX_RANK, maxY: roadSurfaceY(ROAD_MAX_RANK) },
    paint: { y: PAINT_Y, clearanceM: Number((PAINT_Y - roadSurfaceY(ROAD_MAX_RANK)).toFixed(4)) },
    order: { ground: GROUND_LAYER.renderOrder, road: 0, paint: 0 },
    minimumClearanceM: PAINT_CLEARANCE_M,
  };
}

/** Apply the background-layer policy to the ground mesh and its material. */
export function applyGroundLayer(mesh: THREE.Mesh, material: THREE.Material) {
  mesh.renderOrder = GROUND_LAYER.renderOrder;
  (material as THREE.MeshLambertMaterial).depthTest = GROUND_LAYER.depthTest;
  (material as THREE.MeshLambertMaterial).depthWrite = GROUND_LAYER.depthWrite;
  // The old depth hack pushed this plane away from the camera; the layer policy
  // replaces it, so no polygon offset may remain on the ground.
  (material as THREE.MeshLambertMaterial).polygonOffset = false;
  material.needsUpdate = true;
}
