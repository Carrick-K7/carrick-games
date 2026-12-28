import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { VILLA_ESTATE_FIELDS, VILLA_ESTATE_VIEWPOINT, VILLA_GARAGE_ALL_BAYS, VILLA_GARAGE_EXTENT, VILLA_GARAGE_PLAN, VILLA_NORTH_WALL, VILLA_POND, villaTerrainHeight } from './villaEstateLayout.js';
import { NatureMesh, fieldStone, polar, type P3 } from './villaNatureGeometry.js';
import { addRiparianPond, addRiparianLilies } from './villaRiparianPond.js';
import { addPondHabitat } from './villaRiparianBanks.js';
import { cultivatedSoil, FieldModelBuilder, plantRiparianField } from './villaRiparianFields.js';
import { RiparianTrail } from './villaRiparianTrail.js';
import { timberMember } from './villaOutdoorJoinery.js';
import { VILLA_SOUTH_ROAD_SAMPLES } from './villaDrivingCourse.js';
import { VILLA_SCENIC_ROAD } from './villaDriving.js';
import { createVillaStreamPavilion } from './villaStreamPavilion.js';
import { createVillaEstateTreeRing } from './villaEstateTreeRing.js';
import { motorGallery } from './villaMotorGallery.js';
import { motorWorkshop } from './villaMotorWorkshop.js';
import type { VillaCollider } from './villaWorld.js';

/** Fixed geometry; only the pond's surface normal field advances. No base lawn,
 * old garden, garage shell or fence. Scene traversal owns every resource. */
export function createVillaEstateModel(parent: THREE.Object3D, foliage?: THREE.MeshStandardMaterial): { colliders: VillaCollider[]; pondSurface: THREE.Mesh; updatePond: (elapsedSeconds: number, rain?: number) => void } {
  const root = new THREE.Group(); root.name = 'villa-estate-additions'; root.userData = { static: true, terrainSampled: true }; parent.add(root);
  const model = new FieldModelBuilder(root, 'estate-landscape'), soil = cultivatedSoil();
  const timber = villaMaterial(0x907451, .87), leaf = villaMaterial(0x637c46, .97), cabbage = villaMaterial(0x87a16e, .96);
  const lavender = villaMaterial(0x87748f, .98), corn = villaMaterial(0xc0b36a, .98), stone = villaMaterial(0x9d9b8c, .93);
  for (const plant of [leaf, cabbage, lavender, corn]) { plant.side = THREE.DoubleSide; plant.vertexColors = true; }
  const castIron = villaMaterial(0x555950, .78, .32);
  // A few flush roadside catch basins: actual slats span the recessed sill, not
  // markings on the road or raised obstacles. Follow the real southern ribbon
  // frame and sample ground under both sides of every small grate on the hills.
  for (const [i, side] of [[77, 1], [185, -1], [298, 1]]) {
    const p = VILLA_SOUTH_ROAD_SAMPLES[i], q = VILLA_SOUTH_ROAD_SAMPLES[i + 1];
    const run = Math.hypot(q.x - p.x, q.z - p.z), fx = (q.x - p.x) / run, fz = (q.z - p.z) / run, offset = side * (VILLA_SCENIC_ROAD.width / 2 + .76);
    const at = (u: number, v: number, h: number): P3 => {
      const x = p.x + fz * (offset + u) + fx * v, z = p.z - fx * (offset + u) + fz * v;
      return [x, villaTerrainHeight(x, z) + h, z];
    };
    const bed = new NatureMesh(), a = bed.point(at(-.19,-.47,.008)), d = bed.point(at(.19,.47,.008));
    const b = bed.point(at(.19,-.47,.008)), c = bed.point(at(-.19,.47,.008)); bed.tri(a,c,b); bed.tri(b,c,d); model.geometry(bed.geometry(), castIron);
    for (const u of [-.212, .212]) timberMember(model, at(u,-.54,.030), at(u,.54,.030), .074,.058,stone,.009);
    for (const v of [-.50,.50]) timberMember(model, at(-.175,v,.030), at(.175,v,.030), .078,.058,stone,.009);
    for (let j = 0; j < 10; j++) {
      const v = -.425 + j * .094; timberMember(model, at(-.194,v,.048), at(.194,v,.048), .041,.016,castIron,.003);
    }
  }
  // Walkable low beds, distinct crop morphology and neat but imperfect rows.
  // Foliage is soft scenery, not invisible solid blocks spanning the farmland.
  for (const field of VILLA_ESTATE_FIELDS) {
    const marker = new THREE.Object3D(); marker.name = `estate-field-${field.crop}`; marker.userData = { ...field, cultivated: true }; root.add(marker);
    plantRiparianField(model, field, soil, timber, leaf, cabbage, lavender, corn);
    // Low cast-iron standpipe at the head of each irrigation line. The three
    // spokes span a genuinely open handwheel; its axle enters the riser.
    const ix = field.minX + .22, iz = field.minZ + .32, iy = villaTerrainHeight(ix, iz);
    model.at(ix, iy, iz, 0, () => {
      model.cylinder(0,.072,0,.026,.033,.105,castIron,[0,0,0],8);
      model.beam([0,.104,0],[.076,.104,0],.020,castIron,7);
      model.beam([.071,.109,0],[.083,.059,.008],.015,castIron,7);
      model.cylinder(0,.134,0,.010,.011,.048,castIron,[0,0,0],7);
      model.geometry(new THREE.TorusGeometry(.048,.007,5,13),castIron,[0,.158,0],[Math.PI/2,0,0]);
      for (let spoke=0;spoke<3;spoke++) model.beam([0,.158,0],polar(spoke*Math.PI*2/3,.048,.158),.004,castIron,5);
    });
    // Timber edges are ankle-low finishes, not full-field support colliders.
    for (const x of [field.minX, field.maxX]) for (let z = field.minZ; z < field.maxZ; z += 1) {
      const next = Math.min(field.maxZ, z + 1);
      timberMember(model, [x, villaTerrainHeight(x, z) + .049, z], [x, villaTerrainHeight(x, next) + .049, next], .079, .089, timber, .008);
      if (Math.round(z - field.minZ) % 3 === 0) model.cylinder(x, villaTerrainHeight(x, z) + .056, z, .054, .052, .113, timber, [0, 0, 0], 7);
    }
  }
  const trail = new RiparianTrail('estate-walking-gravel', 45671, 5.5);
  trail.path([{ x: -13.5, z: 24 }, { x: -13.6, z: 31 }, { x: -13.7, z: 50 }, { x: -12, z: 63 }], 1.6);
  const pondWalk = Array.from({ length: 97 }, (_, i) => { const a = i / 96 * Math.PI * 2; return { x: VILLA_POND.x + Math.cos(a) * 9.3, z: VILLA_POND.z + Math.sin(a) * 13 }; });
  trail.path(pondWalk, p => 1.34 + .18 * Math.sin(p.x * .52 + p.z * .34) + .09 * Math.cos(p.z * 1.01));
  trail.path([{ x: -5, z: 88 }, { x: 7, z: 100 }, { x: 13, z: 114 }, { x: 14, z: 127 }], 1.7, false, VILLA_ESTATE_VIEWPOINT);
  // Level natural pond: shape follows an irregular shoreline inside the exact
  // unsafe ellipse. A sloping bank fills the ground cutout without covering water.
  const pondRoot = new THREE.Group(); pondRoot.name = 'estate-natural-pond'; root.add(pondRoot);
  pondRoot.userData = { waterY: VILLA_POND.waterY, unsupported: true };
  const pond = addRiparianPond(pondRoot);
  addPondHabitat(model, pond.height); addRiparianLilies(model, pond.height, leaf, cabbage);
  const v = VILLA_ESTATE_VIEWPOINT; trail.landing(v, v.radius); trail.finish(model);
  const view = new THREE.Object3D(); view.name = 'estate-hill-viewpoint'; view.position.set(v.x, villaTerrainHeight(v.x, v.z), v.z); view.userData = { northViewToHouse: true }; root.add(view);
  for (const [x, z, scale] of [[18, 130, .8], [16.8, 131, .6], [17.7, 131.6, .5]]) {
    const y = villaTerrainHeight(x, z); model.geometry(fieldStone(x + z, scale, scale * .56, scale * .68), stone, [x, y + scale * .25, z], [0, x * .41, 0]); model.collide(x, y, z, scale * 1.5, scale * .8, scale);
  }
  model.finish();

  const charcoal = villaMaterial(0x28312f, .7);
  const workshop = motorWorkshop(root, timber, charcoal);

  // Floor markings and structure. Every bay is painted, the pedestrian band is
  // marked in a different colour so it never reads as another bay, and the
  // columns stand in the gaps between the bays rather than in their mouths.
  const markings = new VillaModelBuilder(root, 'garage-floor-markings');
  const structure = new VillaModelBuilder(root, 'garage-structure');
  const bayPaint = villaMaterial(0xcbb469, .97), walkPaint = villaMaterial(0xd9d3bd, .97);
  const plan = VILLA_GARAGE_PLAN;
  const stripe = (x: number, z: number, w: number, d: number, material: THREE.Material) => markings.box(x, .022, z, w, .012, d, material, 0);
  for (const bay of VILLA_GARAGE_ALL_BAYS) {
    const front = bay.row === 'south' ? plan.innerMaxZ : plan.northRowFrontZ;
    const back = bay.row === 'south' ? plan.southRowBackZ : plan.northRowBackZ;
    const width = bay.doorMaxX - bay.doorMinX;
    stripe(bay.doorMinX + .04, (front + back) / 2, .08, Math.abs(front - back), bayPaint);
    stripe(bay.doorMaxX - .04, (front + back) / 2, .08, Math.abs(front - back), bayPaint);
    stripe((bay.doorMinX + bay.doorMaxX) / 2, back + .04, width, .08, bayPaint);
  }
  const walk = plan.walk;
  stripe((walk.legEastX + walk.eastX) / 2, walk.bandNorthZ + .04, walk.eastX - walk.legEastX, .08, walkPaint);
  stripe((walk.legEastX + walk.eastX) / 2, walk.bandSouthZ - .04, walk.eastX - walk.legEastX, .08, walkPaint);
  stripe(walk.legWestX + .04, (walk.legSouthZ + walk.legNorthZ) / 2, .08, walk.legSouthZ - walk.legNorthZ, walkPaint);
  stripe(walk.legEastX - .04, (walk.legSouthZ + walk.legNorthZ) / 2, .08, walk.legSouthZ - walk.legNorthZ, walkPaint);
  for (let x = walk.legEastX + .7; x < walk.eastX - .4; x += 1.4) stripe(x, (walk.bandNorthZ + walk.bandSouthZ) / 2, .06, walk.width - .28, walkPaint);
  motorGallery(structure, charcoal);
  // The garage now reaches north past the house's north wall, so the house's
  // east wall no longer closes its west side. This return wall does, from the
  // garage's north wall to the house's north-east corner: without it the shell
  // would stand open to the lawn and a car could drive out sideways.
  const westWallX = VILLA_GARAGE_EXTENT.minX, westWallNorth = VILLA_GARAGE_EXTENT.minZ - .11;
  const westWallLength = VILLA_NORTH_WALL.inner - westWallNorth;
  structure.box(westWallX, 1.7, (westWallNorth + VILLA_NORTH_WALL.inner) / 2, .22, 3.4, westWallLength, stone, .012);
  structure.collide(westWallX, 0, (westWallNorth + VILLA_NORTH_WALL.inner) / 2, .22, 3.4, westWallLength);
  markings.finish(); structure.finish();
  // The creek-side pavilion and the perimeter tree belt: both are fixed estate
  // geometry, and both hand their trunk and bench colliders to the walker.
  const pavilion = createVillaStreamPavilion(root);
  const treeRing = createVillaEstateTreeRing(root,foliage);
  return { colliders: [...model.colliders, ...workshop, ...structure.colliders, ...pavilion.colliders, ...treeRing.colliders], pondSurface: pond.surface, updatePond: pond.update };
}
