import * as THREE from 'three';
import { VILLA_SCENIC_ROAD, type VillaDrivingState } from './villaDriving.js';
import { VILLA_SCOOTER_PARKING, villaTerrainHeight } from './villaEstateLayout.js';
import { courseSurface } from './villaFloorFinish.js';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { addVillaIslandTree } from './villaEstateCraft.js';
import type { VillaCollider } from './villaWorld.js';
import { mineralAggregate, roadStations, junctionMask, driveRibbon, quietEdgePaint, shoulderStation, type DriveRun } from './villaWeatheredDrive.js';

export type RoadPoint = { x: number; z: number };
/** Negative and positive edges of a rendered road station. Neighbouring
 * forecourt paving uses the same bisector, including on the end stations. */
export function villaRoadCrossSection(points: readonly RoadPoint[], i: number, width: number): [RoadPoint, RoadPoint] {
  const p = points[i], a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz) || 1, half = width / 2;
  return [
    { x: p.x - dz / length * half, z: p.z + dx / length * half },
    { x: p.x + dz / length * half, z: p.z - dx / length * half },
  ];
}
/** The original garden oval is retained. A long flowing branch shares its east
 * and west tangents, so either short or long scenic drive is continuous. */
const VILLA_SOUTH_ROAD_KNOTS: readonly RoadPoint[] = [
  { x: 23, z: 28 }, { x: 21, z: 39 }, { x: 23, z: 51 }, { x: 30, z: 65 },
  { x: 32, z: 81 }, { x: 25, z: 100 }, { x: 32, z: 120 }, { x: 30, z: 139 },
  { x: 19, z: 150 }, { x: 4, z: 148 }, { x: -7, z: 133 }, { x: -8, z: 112 },
  { x: 0, z: 94 }, { x: 1, z: 74 }, { x: -2, z: 62 }, { x: -9, z: 51 },
  { x: -9, z: 39 }, { x: -9, z: 28 },
];
const catmull = (a: number, b: number, c: number, d: number, t: number) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
/** End knots only constrain tangent; start/end at the original oval extremes. */
function villaSouthRoadPoint(t: number): RoadPoint {
  const spans = VILLA_SOUTH_ROAD_KNOTS.length - 3, u = Math.max(0, Math.min(1, t)) * spans, i = Math.min(spans - 1, Math.floor(u)), f = u - i;
  const [a, b, c, d] = VILLA_SOUTH_ROAD_KNOTS.slice(i, i + 4);
  return { x: catmull(a.x, b.x, c.x, d.x, f), z: catmull(a.z, b.z, c.z, d.z, f) };
}
export const VILLA_SOUTH_ROAD_SAMPLES: readonly RoadPoint[] = Array.from({ length: 481 }, (_, i) => villaSouthRoadPoint(i / 480));
const VILLA_SCENIC_ROAD_SAMPLES: readonly RoadPoint[] = Array.from({ length: 145 }, (_, i) => {
  const a = i / 144 * Math.PI * 2, r = VILLA_SCENIC_ROAD;
  return { x: r.x + Math.cos(a) * r.radiusX, z: r.z + Math.sin(a) * r.radiusZ };
});
// The motor court feeds one sweeping drive, with a single short spur
// from the north edge of the garden oval to the front steps.
export const VILLA_GARAGE_APRON = { minX: 29, maxX: 62, minZ: 2, maxZ: 5, centreX: 45.5, width: 33 } as const;
export const VILLA_GARAGE_DRIVE: readonly RoadPoint[] = [
  {x:34,z:3},{x:34,z:12},{x:32,z:20},{x:30,z:24},{x:27,z:27},{x:23,z:29},{x:16,z:31}];
export const VILLA_FRONT_LINK: readonly RoadPoint[] = [{x:3.4,z:28.7},{x:3.4,z:17.4},{x:1.6,z:12.6}];
const VILLA_EAST_LINK: readonly RoadPoint[] = [
  {x:46.9,z:4},{x:45,z:10},{x:41,z:13},{x:36,z:15},{x:32,z:20}];
export const VILLA_ESTATE_ROAD_PATHS: readonly (readonly RoadPoint[])[] = [
  VILLA_SCENIC_ROAD_SAMPLES, VILLA_SOUTH_ROAD_SAMPLES,
  VILLA_GARAGE_DRIVE, VILLA_FRONT_LINK, VILLA_EAST_LINK];
export function villaDistanceToRoad(x: number, z: number): number {
  let best = Infinity;
  for (const path of VILLA_ESTATE_ROAD_PATHS) for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
  }
  return best;
}
/** Other built surfaces meet the actual loose toe, not the maximum safety envelope. */
export function villaRoadToe(path:readonly RoadPoint[], i:number, width:number):[RoadPoint,RoadPoint] {
  const {leftVerge,rightVerge}=shoulderStation(path,i,width,villaRoadCrossSection);return [leftVerge,rightVerge];
}
/** A flush stone pull-off between the entry drive and the pet lawn. Share
 * the aggregate batch so tyres and their contact shadows read the same joint
 * depths as the rendered slabs. The asphalt covers the tapered eastern edge. */
function entryParking(model: VillaModelBuilder, shoulder: THREE.Material) {
  const {x,z}=VILLA_SCOOTER_PARKING, width=2.56, length=3;
  const add=(g: THREE.BufferGeometry, tint: number)=>{
    const rgb=new THREE.Color(tint), p=g.getAttribute('position');
    const color=new Float32Array(3*p.count);
    for(let i=0;i<p.count;i++) rgb.toArray(color,3*i);
    g.setAttribute('color',new THREE.BufferAttribute(color,3));
    model.geometry(g,shoulder);
  };
  add(new THREE.BoxGeometry(width,.04,length).translate(x+.25,-.027,z),0x817665);
  // Centre a course under the stand and keep both bearings off the bevels.
  add(courseSurface(x+.25,0,.30,width,length,1.08,.6,.009,.006).translate(0,0,z-.30),0xd0c1ac);
}
/** Every road vertex samples authoritative terrain, including cross-road slope.
 * Broad ribbons are subdivided across width to avoid bridging the gentle hills. */
export function createVillaDrivingCourse(parent: THREE.Object3D): { canopy: THREE.Mesh; colliders: VillaCollider[]; update(state: VillaDrivingState): void } {
  const root = new THREE.Group(); root.name = 'villa-driving-course'; parent.add(root);
  root.userData = { kind: 'scenic-loop', roadWidth: VILLA_SCENIC_ROAD.width, drivewayWidth: VILLA_SCENIC_ROAD.drivewayWidth, examination: false, southExtent: 150, terrainSampled: true };
  const model = new VillaModelBuilder(root, 'garden-road');
  const asphalt = villaMaterial(0xffffff, .96), shoulder = villaMaterial(0xffffff, .99);
  const paint = villaMaterial(0xffffff, .97), bark = villaMaterial(0x7c634a, .94), leaf = villaMaterial(0x526d49, .97);
  asphalt.name = 'estate-road-asphalt'; shoulder.name = 'estate-road-shoulder'; paint.name='estate-road-edge-paint';
  asphalt.map = shoulder.map = paint.map = mineralAggregate(); asphalt.vertexColors=shoulder.vertexColors=paint.vertexColors=true;
  // Join the approach and entry in one ribbon so their corner shares a
  // cross-section. The internal guidance lines stay under the paved court.
  const runs: DriveRun[] = [
    { points: VILLA_SCENIC_ROAD_SAMPLES, width: VILLA_SCENIC_ROAD.width, y: .038, verge: true },
    { points: VILLA_SOUTH_ROAD_SAMPLES, width: VILLA_SCENIC_ROAD.width, y: .040, verge: true },
    { points: [{x:33,z:14}, ...VILLA_GARAGE_DRIVE.slice(2)], width: VILLA_SCENIC_ROAD.drivewayWidth, y: .042, verge: true },
    { points: VILLA_FRONT_LINK, width: VILLA_SCENIC_ROAD.width, y: .044, verge: true },
    { points: [{x:45.5,z:2},{x:45.5,z:3.5},{x:45.5,z:5}], width: VILLA_GARAGE_APRON.width, y: .048, verge: false },
  ];
  const mask=junctionMask(runs);
  for(const run of runs){
    const stations=roadStations(run,villaRoadCrossSection);
    model.geometry(driveRibbon(stations,run,'asphalt',mask),asphalt);
    if(run.verge) for(const side of ['left','right'] as const) model.geometry(driveRibbon(stations,run,side,mask),shoulder);
    if(run.points===VILLA_SCENIC_ROAD_SAMPLES) model.geometry(quietEdgePaint(stations,run,mask),paint);
  }
  entryParking(model,shoulder);
  // Preserve the three familiar island trees and their collider identities/API.
  for (const [x, z, height] of [[1, 39, 3.8], [6, 40, 4.2], [10, 38, 3.4]]) {
    const y = villaTerrainHeight(x, z);
    addVillaIslandTree(model,x,y,z,height,bark,leaf);
    model.collide(x, y, z, .3, height, .3);
  }
  model.finish();
  // The garden island first appears through a narrow gap past the
  // salon lamp. Its alpha-tested leaves need a separate colour program.
  const canopy = model.root.children.find(o=>o instanceof THREE.Mesh&&o.material===leaf);
  if (!(canopy instanceof THREE.Mesh)) throw Error('Missing hornbeam foliage');
  return { canopy, colliders: model.colliders, update(state) { root.userData.contact = state.contact; root.userData.distance = state.distance; } };
}
