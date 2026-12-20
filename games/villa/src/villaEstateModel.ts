import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { VILLA_ESTATE_FIELDS, VILLA_ESTATE_VIEWPOINT, VILLA_GARAGE_ALL_BAYS, VILLA_GARAGE_COLUMNS, VILLA_GARAGE_EXTENT, VILLA_GARAGE_PLAN, VILLA_NORTH_WALL, VILLA_POND, villaTerrainHeight } from './villaEstateLayout.js';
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
import type { VillaCollider } from './villaWorld.js';

/** Fixed geometry; only the pond's surface normal field advances. No base lawn,
 * old garden, garage shell or fence. Scene traversal owns every resource. */
export function createVillaEstateModel(parent: THREE.Object3D, foliage?: THREE.MeshStandardMaterial): { colliders: VillaCollider[]; updatePond: (elapsedSeconds: number, rain?: number) => void } {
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

  const workshop = new VillaModelBuilder(root, 'garage-maintenance-equipment');
  const metal = villaMaterial(0x88928e, .35, .7), charcoal = villaMaterial(0x28312f, .7), red = villaMaterial(0x97594a, .54, .15);
  // Authored as offsets from the garage's west wall, so moving the garage east
  // carries its equipment instead of leaving it standing inside the house.
  const g = VILLA_GARAGE_EXTENT;
  const gx = (x: number) => x - 12 + g.minX;
  // The north-wall props also track the wall: authored at minZ=-8 originally.
  const gz = (z: number) => z + (g.minZ + 8);
  // The enlarged garage gave the open gallery row the whole north strip, so the
  // workshop moves into the north-west corner (x 28.3..36.55) that the gallery
  // leaves clear, and each prop keeps its own offset from that corner.
  const wx = (x: number) => gx(x) - 14.6;
  const wt = (x: number) => gx(x) - 21;
  const wj = (x: number) => gx(x) - 18.6;
  const wy = (x: number) => gx(x) - 17.36;
  const wjz = (z: number) => gz(z) + 3.6;
  // The trolley and the charging pedestal hang off the north wall as well, so
  // the deeper shell leaves them against the wall instead of in the aisle.
  const wtz = (z: number) => z + (g.minZ + 10.1);
  const cz = (z: number) => z + (g.minZ + 10.5);
  // Rear workbench; the two reserved bay centres stay drive-through corridors.
  workshop.box(wx(28.8), .89, gz(-7.24), 3.6, .10, .72, timber, .025);
  for (const x of [27.25, 30.35]) for (const z of [gz(-7.48), gz(-7)]) workshop.box(wx(x), .43, z, .075, .86, .075, metal, .006);
  workshop.box(wx(28.8), 1.57, gz(-7.64), 3.55, 1.08, .045, charcoal, .006);
  for (let i = 0; i < 9; i++) {
    const x = wx(27.4 + i * .35);
    const hi = 1.76 + i % 3 * .075, face = gz(-7.58);
    // Each hung tool rests on a bent peg that returns into the slatboard.
    workshop.beam([x, hi - .07, gz(-7.64)], [x, hi - .07, face + .015], .009, metal, 6);
    if (i % 3 === 0) {
      const outline = new THREE.Shape(), contour = [[-.019,-.355], [.018,-.355], [.018,-.062], [.044,-.048], [.065,-.015], [.062,.035], [.041,.062], [.031,.015], [0,.003], [-.021,.022], [-.025,.064], [-.052,.039], [-.061,-.015], [-.039,-.048], [-.018,-.063]];
      contour.forEach(([u, v], k) => k ? outline.lineTo(u, v) : outline.moveTo(u, v)); outline.closePath();
      workshop.geometry(new THREE.ExtrudeGeometry(outline, { depth: .014, bevelEnabled: true, bevelSize: .002, bevelThickness: .002, bevelSegments: 1, steps: 1 }), metal, [x, hi, face - .007]);
      workshop.geometry(new THREE.TorusGeometry(.029, .009, 5, 12), metal, [x, hi - .372, face]);
    } else if (i % 3 === 1) {
      for (const hand of [-1, 1]) {
        workshop.beam([x + hand * .046, hi - .365, face], [x + hand * .009, hi - .16, face], .018, red, 7);
        workshop.beam([x + hand * .009, hi - .17, face], [x - hand * .024, hi - .067, face], .013, metal, 7);
        workshop.beam([x - hand * .024, hi - .067, face], [x - hand * .009, hi - .019, face], .010, metal, 6);
      }
      workshop.cylinder(x, hi - .136, face, .019, .019, .034, charcoal, [Math.PI / 2, 0, 0], 8);
    } else {
      workshop.cylinder(x, hi - .24, face, .024, .033, .168, timber, [0, 0, 0], 8);
      workshop.cylinder(x, hi - .149, face, .017, .026, .028, metal, [0, 0, 0], 9);
      workshop.beam([x, hi - .15, face], [x, hi + .057, face], .009, metal, 6);
      workshop.box(x, hi + .062, face, .021, .027, .007, metal, .002);
    }
  }
  workshop.collide(wx(28.8), 0, gz(-7.28), 3.7, 2.14, .85);
  // Tool trolley along east wall, real drawers, casters and push handle. It
  // parks north of the east window, clear of the SUV's door/exit corridor: at
  // the old z=-3.8 spot it clipped the reserved-2 exit anchor and blocked boarding.
  workshop.box(wt(33.8), .55, wtz(-8.0), .62, .72, 1.03, red, .026);
  workshop.box(wt(33.8), .93, wtz(-8.0), .68, .055, 1.09, charcoal, .014);
  for (let i = 0; i < 5; i++) {
    workshop.box(wt(33.479), .318 + i * .12, wtz(-8), .022, .113, .935, red, .006);
    workshop.box(wt(33.458), .348 + i * .12, wtz(-8), .034, .025, .69, metal, .006);
  }
  // Casters touch the slab: a wheel floating 5 cm read as clipping, not height.
  for (const x of [33.6, 34]) for (const z of [-8.4, -7.6]) {
    workshop.cylinder(wt(x), .075, wtz(z), .075, .075, .06, charcoal, [0, 0, Math.PI / 2], 12);
    for (const side of [-1, 1]) workshop.box(wt(x) + side * .041, .136, wtz(z), .015, .133, .045, metal, .006);
    workshop.cylinder(wt(x), .075, wtz(z), .021, .021, .102, metal, [0, 0, Math.PI / 2], 8);
  }
  workshop.beam([wt(33.52), .83, wtz(-8.5)], [wt(33.52), .83, wtz(-8.75)], .019, metal); workshop.beam([wt(33.52), .83, wtz(-8.75)], [wt(34.05), .83, wtz(-8.75)], .019, metal);
  workshop.collide(wt(33.8), 0, wtz(-8.1), .75, .98, 1.4);
  // Floor jack stays parked against the northern wall, not under a spawn vehicle.
  for (const side of [-1, 1]) {
    const x = wj(32.6) + side * .167;
    timberMember(workshop, [x, .11, wjz(-7.31)], [x, .11, wjz(-6.49)], .057, .115, red, .012);
    for (const z of [-7.25, -6.54]) {
      workshop.cylinder(x, .065, wjz(z), .065, .065, .067, charcoal, [0, 0, Math.PI / 2], 12);
      workshop.cylinder(x, .065, wjz(z), .022, .022, .080, metal, [0, 0, Math.PI / 2], 8);
    }
    timberMember(workshop, [x, .13, wjz(-6.78)], [wj(32.6) + side * .064, .267, wjz(-7.12)], .049, .064, metal, .008);
  }
  workshop.beam([wj(32.42), .12, wjz(-6.68)], [wj(32.78), .12, wjz(-6.68)], .026, metal);
  workshop.cylinder(wj(32.6), .275, wjz(-7.12), .104, .081, .030, charcoal);
  workshop.geometry(new THREE.TorusGeometry(.089, .012, 6, 20), charcoal, [wj(32.6), .294, wjz(-7.12)], [Math.PI/2, 0, 0]);
  workshop.beam([wj(32.6), .102, wjz(-6.7)], [wj(32.6), .97, wjz(-6.28)], .018, metal);
  workshop.beam([wj(32.6), .83, wjz(-6.348)], [wj(32.6), .97, wjz(-6.28)], .024, charcoal, 8);
  workshop.collide(wj(32.6), 0, wjz(-6.85), .58, 1.06, 1.28);
  for (let i = 0; i < 3; i++) {
    // Section of a tyre: open bead and stamped sidewall rising to a broad
    // tread with moulded grooves. Unlike a doughnut these stack on flat lips.
    const rubber = new NatureMesh();
    rubber.round([[.004,.208],[.002,.258],[.009,.326],[.022,.359],[.037,.379],[.053,.385],[.060,.377],[.068,.385],
      [.095,.386],[.102,.378],[.110,.386],[.145,.385],[.152,.377],[.160,.384],[.178,.371],[.193,.347],[.202,.305],
      [.210,.25],[.206,.208],[.186,.201],[.026,.201],[.004,.208]], 28);
    workshop.geometry(rubber.geometry(), charcoal, [wy(33.76), i * .208, gz(-5.75) + 2.85]);
  }
  workshop.collide(wy(33.76), 0, gz(-5.75) + 2.85, .82, .68, .82);
  const charger = new THREE.Group(); charger.name = 'garage-charging-pedestal'; charger.userData = { kind: 'charging-pedestal', count: 1 }; root.add(charger);
  const charge = new VillaModelBuilder(charger, 'charging-pedestal-details');
  const cx = gx(13.05);
  charge.box(cx, .60, cz(-6.3), .24, 1.2, .22, metal, .025); charge.box(cx, 1.25, cz(-6.3), .37, .43, .25, charcoal, .045);
  charge.box(cx, 1.30, cz(-6.164), .24, .11, .012, villaMaterial(0x8caea2, .3), .009);
  const cable = new NatureMesh();
  cable.stem([[cx - .082,1.055,cz(-6.19),.016],[cx - .120,.994,cz(-6.142),.015],[cx - .157,.817,cz(-6.127),.015],
    [cx - .145,.669,cz(-6.12),.015],[cx - .092,.613,cz(-6.114),.015],[cx + .016,.605,cz(-6.111),.015],
    [cx + .102,.665,cz(-6.114),.015],[cx + .145,.81,cz(-6.118),.015],[cx + .146,.997,cz(-6.123),.015]], 7);
  charge.geometry(cable.geometry(), charcoal);
  charge.beam([cx + .144,.956,cz(-6.124)], [cx + .146,1.059,cz(-6.135)], .024, metal, 8);
  charge.box(cx + .146, 1.068, cz(-6.145), .052, .112, .076, charcoal, .015);
  charge.cylinder(cx + .146, 1.101, cz(-6.166), .029, .029, .079, metal, [Math.PI / 2, 0, 0], 10);
  charge.box(cx, .032, cz(-6.30), .345, .064, .310, charcoal, .009);
  for (const dx of [-.13,.13]) for (const dz of [-.115,.115]) charge.cylinder(cx + dx, .068, cz(-6.30 + dz), .016, .016, .01, metal, [0, 0, 0], 6);
  charge.collide(cx, 0, cz(-6.27), .47, 1.5, .47); charge.finish(); workshop.finish();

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
  for (const column of VILLA_GARAGE_COLUMNS) {
    structure.box(column.x, 3.70, column.z, column.width, 7.39, column.width, stone, .012);
    structure.collide(column.x, 0, column.z, column.width, 7.39, column.width);
  }
  // The garage now reaches north past the house's north wall, so the house's
  // east wall no longer closes its west side. This return wall does, from the
  // garage's north wall to the house's north-east corner: without it the shell
  // would stand open to the lawn and a car could drive out sideways.
  const westWallX = VILLA_GARAGE_EXTENT.minX, westWallNorth = VILLA_GARAGE_EXTENT.minZ - .11;
  const westWallLength = VILLA_NORTH_WALL.inner - westWallNorth;
  structure.box(westWallX, 1.7, (westWallNorth + VILLA_NORTH_WALL.inner) / 2, .22, 3.4, westWallLength, stone, .012);
  structure.collide(westWallX, 0, (westWallNorth + VILLA_NORTH_WALL.inner) / 2, .22, 3.4, westWallLength);
  const beam=villaMaterial(0x343c3c,.33,.46),bronze=villaMaterial(0xaf9266,.28,.54);
  const villaStone=villaMaterial(0x8e8b82,.31,.12),floor=villaMaterial(0x6d716e,.33,.1),oak=villaMaterial(0x845736,.65);
  const pane=new THREE.MeshPhysicalMaterial({color:0x89b0bc,transparent:true,depthWrite:false,opacity:.27,roughness:.14,side:THREE.DoubleSide});
  const ceiling=g.roofY-.11, span=g.maxX-g.minX,mid=(g.minX+g.maxX)/2;
  // Double-height collector's gallery. Clerestory glazing wraps from the
  // drive around to the east wall; the house side remains a fire wall.
  structure.box(mid,.003,-12,span-.23,.016,27.76,floor,0);
  structure.box(mid,5.42,g.minZ,span,4.04,.21,charcoal,0);
  structure.box(g.minX,5.42,-22,.21,4.04,8,charcoal,0);
  structure.box(mid,5.43,g.maxZ,span,4.08,.047,pane,0);
  structure.box(g.maxX,5.43,-12,.047,4.08,28,pane,0);
  for(const y of [3.48,6.97,7.32]){
    structure.box(mid,y,g.maxZ,span,.18,.28,beam,0);
    structure.box(g.maxX,y,-12,.28,.18,28,beam,0);
  }
  for(let j=0;j<=14;j++)structure.box(g.maxX,5.41,-26+j*2,.16,4.06,.088,beam,0);
  for(let j=0;j<=16;j++)structure.box(g.minX+span*j/16,5.41,g.maxZ,.086,4.06,.17,beam,0);
  for(let j=0;j<93;j++)structure.box(28.54+j*.359,5.27,-25.79,.154,3.72,.147,oak,.009);
  for(let j=0;j<55;j++)structure.box(mid,ceiling-.055,1.7-j*.5,span,.104,.33,oak,.01);
  for(let j=0;j<=7;j++)structure.box(mid,7.18,1.8-3.92*j,span,.22,.151,beam,.008);
  for(const bay of VILLA_GARAGE_ALL_BAYS){
    structure.box(bay.x,.014,bay.z,4.29,.008,6.92,villaStone,0);
    for(const side of [-1,1]){
      structure.box(bay.x+side*2.15,.019,bay.z,.032,.007,6.92,bronze,0);
      structure.box(bay.x+side*1.65,7.02,bay.z,.137,.077,6.89,beam,.014);
    }
  }
  markings.finish(); structure.finish();
  // The creek-side pavilion and the perimeter tree belt: both are fixed estate
  // geometry, and both hand their trunk and bench colliders to the walker.
  const pavilion = createVillaStreamPavilion(root);
  const treeRing = createVillaEstateTreeRing(root,foliage);
  return { colliders: [...model.colliders, ...workshop.colliders, ...charge.colliders, ...structure.colliders, ...pavilion.colliders, ...treeRing.colliders], updatePond: pond.update };
}
