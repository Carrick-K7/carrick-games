import { barSeats, hangSuit, turningBar } from './villaGarmentRail.js';
import { foldedKnit, scarfTray, warpReeds } from './villaFittedKnit.js';
import { VillaCloseStock } from './villaCloseStock.js';
import { frontAssembly,panelAtRoomScale,pullSections,shoeGuide } from './villaArmoireFrame.js';
import * as THREE from 'three';
import { registerUpperCase } from './villaSlabCover.js';
import { PantryBuilder, brushedDoorMap, coldDoor, coldHardware, coldLiner, doorProvisions, glassLedge, stockColdShelves, wrappedParcel, type ColdColumn } from './villaPantryCold.js';
import { villaMaterial } from './villaModel.js';
import { FittingSkin, formedTube, surround, vessel, panel, type XYZ } from './villaFittingGeometry.js';
import { FittedCaseBuilder, fittedVeneer, hangingGarment, shoe } from './villaCabinetDressings.js';
import { dressingCloth } from './villaDressingCloth.js';
import { PLAYER_RADIUS, setVillaColliderNarrowPhase, type VillaCollider, type VillaPosition } from './villaWorld.js';

/** The master suite's fitted wardrobe runs along the north wall of the
 *  primary bedroom. It stands WEST of the ensuite doorway, not on top of it:
 *  the cased opening at x=[-10.6,-9.1] needs a clear approach on both sides,
 *  and the only free band of the ensuite's south wall is the 2.0 m between the
 *  WC and the towel console. Its west end stops short of the bed's own
 *  clearance zone (the bed's east edge is x=-16.15). */
export const VILLA_MASTER_WARDROBE = {
  id: 'wardrobe-master', x: -13.3, y: 3.6, z: 0.54, width: 5.2, depth: 0.78, height: 2.68,
  bays: 5, doorsPerBay: 2, handleFrontZ: 1.084,
  // The visitor stands at the fourth bay, not at the row's centre. The low
  // storage divider's north end (x=-13.92..-13.48) moved south from z=2.18 to
  // z=2.90, so it now leaves 1.97 m in front of the middle doors instead of
  // 1.25 m and a visitor can physically stand at those bays too. The hotspot
  // keeps the verified bay-four position, clear of the open leaves (which reach
  // z=1.46) and of the ensuite doorway's own approach.
  approach: { x: -12.26, y: 3.6, z: 2.05 }, anchor: { x: -12.26, y: 5, z: 1.1 },
  name: 'Wardrobe', zh: '衣柜',
} as const;
/** A side-by-side fridge-freezer: same openable-door contract as the wardrobe,
 *  so the hotspot, toggle and animation plumbing is shared rather than
 *  duplicated. The reserved footprint is unchanged; only the front is split
 *  into two full-height leaves with a real mullion between them. */
export const VILLA_FRIDGE_FREEZER = {
  id: 'fridge-freezer', x: -3.15, y: 0, z: -8.58, width: 0.78, depth: 0.74, height: 1.92,
  bays: 1, doorsPerBay: 2, handleFrontZ: 0,
  approach: { x: -3.15, y: 0, z: -7.35 }, anchor: { x: -3.15, y: 1.1, z: -7.9 },
  name: 'Fridge', zh: '冰箱', openName: 'Open the fridge', openNameZh: '打开冰箱',
  closeName: 'Close the fridge', closeNameZh: '关闭冰箱',
} as const;
/** Entries whose approach point opens a hinged front and exposes lit contents. */
export const VILLA_WARDROBES = [VILLA_MASTER_WARDROBE, VILLA_FRIDGE_FREEZER] as const;
type VillaOpenable = (typeof VILLA_WARDROBES)[number] & { openName?: string; openNameZh?: string; closeName?: string; closeNameZh?: string };
export function villaOpenableLabel(id: string, open: boolean, zh: boolean): string | null {
  const entry = (VILLA_WARDROBES as readonly VillaOpenable[]).find(w => w.id === id);
  if (!entry) return null;
  const fallback = zh ? (open ? '关闭衣柜' : '打开衣柜') : (open ? 'Close the wardrobe' : 'Open the wardrobe');
  const key = open ? (zh ? entry.closeNameZh : entry.closeName) : (zh ? entry.openNameZh : entry.openName);
  return key ?? fallback;
}
export interface VillaWardrobeState { wardrobes: Record<string, { open: boolean; progress: number }> }
export function createVillaWardrobes(): VillaWardrobeState {
  return { wardrobes: Object.fromEntries(VILLA_WARDROBES.map(w => [w.id, { open: false, progress: 0 }])) };
}
/** Pure, reversible target toggle. Unknown IDs cannot create invisible wardrobes. */
export function toggleVillaWardrobe(state: VillaWardrobeState, id: string): boolean {
  const wardrobe = state.wardrobes[id];
  if (!wardrobe || !VILLA_WARDROBES.some(w => w.id === id)) return false;
  wardrobe.open = !wardrobe.open; return true;
}
export function advanceVillaWardrobes(state: VillaWardrobeState, dt: number): boolean {
  if (!Number.isFinite(dt) || dt <= 0) return false;
  let changed = false;
  for (const { id } of VILLA_WARDROBES) {
    const w = state.wardrobes[id]; if (!w) continue;
    const next = Math.max(0, Math.min(1, w.progress + (w.open ? 1 : -1) * dt / 0.95));
    changed ||= next !== w.progress; w.progress = next;
  }
  return changed;
}
export const VILLA_WARDROBE_CONTENTS = Array.from({ length: 10 }, (_, i) => ({
  compartment: i + 1, styling: i === 9 ? 'men' : 'women',
  garments: i === 9 ? ['shirt', 'trousers'] : [i % 3 === 0 ? 'long dress' : i % 3 === 1 ? 'blouse and skirt' : 'cardigan and trousers', 'coat'],
  accessories: i === 9 ? ['cap', 'shoes'] : ['hat', i % 2 ? 'handbag' : 'folded scarf', 'shoes'],
}));

/** One continuous casting. Each end starts just inside the 13 mm panel face,
 * turns across a bevel and a recessed ring, then bends into the 28 mm grip.
 * The open bases and reverse caps seat in wood, so neither needs a hidden disc. */
function wardrobePull(fine:boolean) {
  const count=fine?48:8;
  // Millimetres from the fixing towards the centre, projection, radius, bend, patina.
  const end = fine?pullSections():[
    [0, 12.6, 26, 0, .32], [0, 19.5, 23.5, 0, 1.25], [0, 17.7, 16.5, 0, .36],
    [0, 23, 11, 0, 1.10], [0, 76, 11, 0, .86], [7, 97, 13, Math.PI / 4, 1.13],
    [26, 105, 14, Math.PI / 2, 1],
  ];
  const skin = new FittingSkin(), rgb: number[] = [], uv: number[] = [], grip: number[] = [];
  let previous: number[] | undefined;
  for (const sign of [1, -1]) {
    const fixing = sign > 0 ? -320 : 10;
    for (const [lift, depth, radius, bend, gain] of sign > 0 ? end : [...end].reverse()) {
      const ring = Array.from({ length: count }, (_, j) => {
        const a = j * 2 * Math.PI / count, x = radius * Math.cos(a), radial = radius * Math.sin(a);
        const y = fixing + sign * (lift - radial * Math.cos(bend)), z = depth + radial * Math.sin(bend);
        // Concentric tool marks on the seats, long strokes down the handle.
        uv.push((depth <= 23 ? x : y) / 210, (depth <= 23 ? radius : x + .54 * z) / 44);
        // The return toward the oak stays darker than the rubbed outside.
        // Carry the same brushing around both bends without painting a glint.
        const finish = gain * (depth <= 23 ? 1 : .78 + .32 * radial / radius);
        rgb.push(finish, finish, finish);
        return skin.point(x / 1000, y / 1000, z / 1000);
      });
      if (previous) skin.join(previous, ring);
      if (bend === Math.PI / 2) grip.push(...ring);
      previous = ring;
    }
  }
  const g = skin.geometry();
  // Area weights from the two long triangles would twist a specular stripe
  // in opposite directions at the ends of the straight handhold.
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  for (const i of grip) n.setXYZ(i, p.getX(i) / .014, 0, (p.getZ(i) - .105) / .014);
  g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function pullFinish() {
  // One 1 KiB roughness swatch for the ten leaves. Only the green channel
  // affects the reflection. The wood and fixed wardrobe hardware stay untouched.
  const bytes = new Uint8Array(8 * 64 * 2);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 8; x++) {
    const grain = .72 * Math.sin(y * 13.71) + .28 * Math.cos(x * 1.5 + y * 3.26);
    bytes[(y * 8 + x) * 2 + 1] = 185 + grain * 50;
  }
  const map = new THREE.DataTexture(bytes, 8, 64, THREE.RGFormat);
  map.name = 'wardrobe/drawn-brass'; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const metal = villaMaterial('#bb884b', .43, .76);
  metal.name = 'wardrobe/satin-pull'; metal.vertexColors = true; metal.roughnessMap = map;
  return metal;
}

const row = VILLA_MASTER_WARDROBE;
const leafCount = row.bays * row.doorsPerBay, pitch = row.width / leafCount, doorWidth = pitch - .024;
const hand = (i: number) => i % 2 ? -1 : 1;
const slides = (i: number) => i > 0 && i < leafCount - 1;
const closedPivot = (i: number) => -row.width / 2 + (i + .5) * pitch - hand(i) * doorWidth / 2;

/** The two inner leaves at each divider face one another as they turn.
 * Follow the 29 mm stile first, then take up the pull's projection towards
 * full opening. An early full-rate slide would pinch the meeting edges. */
function hingeTravel(angle: number) {
  return .030 * Math.sin(angle) + .076 * (1 - Math.cos(angle));
}

// A filled, pale stain on the master dressing wall. The scene still
// owns all oak colour and relief maps shared with other joinery.
function cabinetOak(color: string, tint: number) {
  const surface = fittedVeneer(color, tint);
  surface.userData.villaCabinetWax = true;
  surface.userData.villaInteriorRelief = .32;
  return surface;
}

/** Both fixed oak stains use the same swatch and grain chart. Carry their
 * linear tints in one stock batch so the sliding shoes get their own draw
 * without making the static hardware or clothes move with them. */
class WardrobeCase extends FittedCaseBuilder {
  private readonly stock = cabinetOak('#b69771', 0xffffff);
  override geometry(g: THREE.BufferGeometry, m: THREE.Material, pos?: XYZ, rot?: XYZ) {
    if (m.userData.villaInteriorFinish === 'oak') {
      const tint = new THREE.Color(m.userData.villaInteriorSwatchTint);
      const color = new THREE.Uint8BufferAttribute(new Uint8Array(3 * g.getAttribute('position').count), 3, true);
      for (let i = 0; i < color.count; i++) color.setXYZ(i, tint.r, tint.g, tint.b);
      g.setAttribute('color', color);
      this.stock.vertexColors = true;
      m = this.stock;
    }
    super.geometry(g, m, pos, rot);
  }
}

function fitHinges(b: FittedCaseBuilder, brass: THREE.Material,detail?:VillaCloseStock) {
  const moving = new FittedCaseBuilder(b.root, 'wardrobe/sliding-hinges');
  moving.root.position.set(row.x, row.y, row.z);
  // Twenty-four equal channel sections, with a separate carriage on each.
  const guide=shoeGuide(false),nearGuide=detail?shoeGuide(true):undefined;
  const direction: number[] = [];
  b.at(row.x, row.y, row.z, 0, () => {
    for (let i = 0; i < leafCount; i++) {
      const x = closedPivot(i);
      const carriage = (g: THREE.BufferGeometry, y: number, z: number) => {
        moving.geometry(g, brass, [x, y, z]);
        for (let j = 0; j < g.getAttribute('position').count; j++) direction.push(hand(i));
      };
      for (const y of [.41, 1.37, 2.34]) {
        if (slides(i)) {
          // The two channel lips clear the shoe by 2 mm above and below,
          // and the closed panel by 6 mm. The rail beds in the shared stile.
          const add=(g:THREE.BufferGeometry)=>b.geometry(g.clone(),brass,[x+hand(i)*.052,y+.026,0]);
          if(detail&&nearGuide)detail.model(()=>add(guide),()=>add(nearGuide));
          else add(guide);
          carriage(vessel([[0, 0], [.008, .002], [.008, .022], [.0065, .026], [.008, .030], [.008, .051], [0, .053]], 6), y, .425);
          carriage(new THREE.BoxGeometry(.014, .018, .046), y + .026, .401);
        } else {
          b.geometry(vessel([[0, 0], [.007, 0], [.009, .005], [.009, .023], [.006, .024], [.006, .028],
            [.009, .029], [.009, .050], [.007, .053], [0, .053]], 6), brass, [x, y, .425]);
          b.box(x, y + .012, .394, .014, .021, .061, brass, 0);
        }
      }
    }
  });
  // Only translations. Preserve the local normals and cover the entire
  // 104 mm stroke for both raycasting and frustum tests, even when reversed.
  const { geometry } = moving.finish().children[0] as THREE.Mesh;
  geometry.userData.villaRigidBatch = false;
  geometry.boundingBox!.expandByVector(new THREE.Vector3(.104, 0, 0));
  geometry.boundingSphere = geometry.boundingBox!.getBoundingSphere(new THREE.Sphere());
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
  positions.setUsage(THREE.DynamicDrawUsage);
  const start = Float32Array.from(direction, (_, i) => positions.getX(i));
  return (travel: number) => {
    for (let j = 0; j < start.length; j++) positions.setX(j, start[j] + direction[j] * travel);
    positions.needsUpdate = true;
  };
}

/** Hollow fitted joinery plus three instance batches for ten physically separate hinged doors. */
export function createVillaWardrobe(parent: THREE.Object3D,stock?:VillaCloseStock) {
  const w=VILLA_MASTER_WARDROBE;
  const site=new THREE.Box3(new THREE.Vector3(w.x-w.width/2,w.y,w.z-w.depth/2),
    new THREE.Vector3(w.x+w.width/2,w.y+w.height,w.z+.98));
  const detail=stock?new VillaCloseStock([site],.0038):undefined;
  const b = new WardrobeCase(parent, 'Bedroom/openable-wardrobe',detail);
  const oak = cabinetOak('#b69771', 0xfff2db), back = fittedVeneer('#8c7156', 0xa79079);
  const brass = villaMaterial('#ae824e', .285, .76);
  const fabrics = [dressingCloth('#e4ddca', 'oxford'), dressingCloth('#98a18a', 'herringbone'),
    dressingCloth('#b99184', 'houndstooth'), dressingCloth('#8498a2', 'pinstripe')];
  const leather = villaMaterial('#554b3f', 0.71);
  const glow = villaMaterial('#eedec0', 0.8); glow.emissive.set('#eac789'); glow.emissiveIntensity = 0.22;
  const bayWidth = w.width / w.bays, compartmentWidth = bayWidth / 2;
  const marker = new THREE.Object3D(); marker.name = 'Bedroom/wardrobe-row'; marker.position.set(w.x, w.y, w.z);
  marker.userData = { id: w.id, bays: 5, doors: 10, wall: 'north', womenCompartments: 9, menCompartments: 1, approach: w.approach }; b.root.add(marker);
  const tailor=(fn:(fine:boolean)=>void)=>{
    if(detail)detail.model(()=>fn(false),()=>fn(true));
    else fn(false);
  };
  const slideHinges = fitHinges(b, brass,detail);
  const wovenSides=detail?warpReeds():undefined;
  b.at(w.x, w.y, w.z, 0, () => {
    const solid = (x: number, y: number, z: number, width: number, height: number, depth: number, material: THREE.Material) => {
      tailor(fine=>b.box(x,y,z,width,height,depth,material,fine?.0024:0)); b.collide(x, y - height / 2, z, width, height, depth);
    };
    solid(0, 0.07, -0.035, w.width - 0.12, 0.14, w.depth - 0.1, back);
    solid(0, 1.36, -0.355, w.width, 2.56, 0.07, back);
    for (const x of [-w.width / 2 + 0.035, w.width / 2 - 0.035]) solid(x, 1.37, 0, 0.07, 2.56, w.depth, oak);
    solid(0, 0.165, 0, w.width, 0.07, w.depth, oak);
    solid(0, 2.635, 0, w.width, 0.09, w.depth, oak);
    for (let bay = 0; bay < w.bays; bay++) {
      const center = -w.width / 2 + (bay + 0.5) * bayWidth;
      const node = new THREE.Object3D(); node.name = `Bedroom/wardrobe-bay-${bay + 1}`; node.position.set(w.x + center, w.y, w.z); node.userData = { doors: 2, handles: 2 }; b.root.add(node);
      if (bay) solid(center - bayWidth / 2, 1.37, 0.02, 0.035, 2.4, 0.69, oak);
      solid(center, 1.37, 0.01, 0.026, 2.4, 0.68, oak);
    }
    for (let i = 0; i < 10; i++) {
      const x = -w.width / 2 + (i + 0.5) * compartmentWidth;
      const data = VILLA_WARDROBE_CONTENTS[i], fabric = fabrics[i % fabrics.length];
      const node = new THREE.Object3D(); node.name = `wardrobe/compartment-${i + 1}`; node.position.set(w.x + x, w.y + 1.3, w.z + 0.2); node.userData = data; b.root.add(node);
      solid(x, 2.12, 0, compartmentWidth - 0.04, 0.035, 0.68, oak);
      solid(x, 0.43, 0, compartmentWidth - 0.04, 0.035, 0.68, oak);
      // The shallow accessory tray bears on side runners, not a floating lip.
      for (const side of [-1,1]) {
        b.box(x + side*(compartmentWidth/2-.027), .416, 0, .014, .027, .64, brass, 0);
        b.box(x + side*(compartmentWidth/2-.041), .469, .005, .018, .047, .64, oak, 0);
      }
      b.box(x,.458,.323,compartmentWidth-.080,.024,.014,oak,0);
      tailor(fine=>b.box(x,2.075,-.24,compartmentWidth-.1,.013,.027,glow,fine?.002:0));
      // Two staggered rods sit in real sockets. Each hanger hooks over its rod,
      // rather than floating ahead of or behind a single decorative crossbar.
      for (const side of [-1, 1]) {
        const gx = x + side * .043, z = side < 0 ? .157 : -.136, yaw = side * (.54 + (i % 3) * .075);
        const seats = barSeats(i,compartmentWidth);
        tailor(fine=>b.geometry(turningBar(seats.right-seats.left, fine),brass,[x+seats.left,1.98,z]));
        const style = side === 1 && i !== 9 ? 'coat' : i === 9 ? (side < 0 ? 'shirt' : 'trousers') : i % 3 === 0 ? 'dress' : i % 3 === 1 ? 'blouse' : 'cardigan';
        // Adult shoulders are 32–39cm wide. Hang front-to-back and turn the hangers
        // slightly, instead of squeezing two front-facing outfits into 52cm.
        b.at(gx, 0, z, yaw, () => {
          // Every jacket is cut on the same 316 mm shoulder. Smaller
          // hangers left the sleeve caps floating off the tips.
          tailor(fine=>hangSuit(b,oak,brass,fine,yaw));
          tailor(fine=>hangingGarment(b, 0, 1.905, 0, style, side < 0 ? fabric : fabrics[(i + 1) % 4],
            fabrics[(i + 2) % 4], brass, .32 + i * .61, 1, 1.82, fine));
        });
      }
      // Hat on top shelf; bag/scarf and closed shoes below the hanging rail.
      // Folded heavier knitwear, interspersed with hat forms; not a row of ten identical cloches.
      const stacked = i % 3 === 1;
      if (stacked) {
        tailor(fine=>{
          for(let fold=0;fold<2;fold++){
            const h=fold?.0775:.073;
            b.geometry(foldedKnit(.36-fold*.018,.31,h,.34+i*.277+fold*2.37,fine),fabrics[(i+fold)%4],
              [x-.009*fold,2.1375+.073*fold,.01+.012*fold],[0,.065*fold,0]);
          }
        });
      }
      const hat = i === 9 ? leather : fabric, hatY = stacked ? 2.288 : 2.138;
      if (i===9) {
        // Peaked cap: the stitched visor projects only in front of the crown.
        b.geometry(vessel([[.086,.014,.076],[.091,.025,.079],[.085,.067,.069],[.061,.095,.052],
          [.030,.105,.030],[0,.108]],14),fabric,[x,hatY,.068]);
        b.geometry(vessel([[0,.006],[.085,.004,.063,0,.038],[.090,.012,.067,0,.039],
          [.085,.017,.064,0,.038],[0,.019]],14),leather,[x,hatY,.089]);
      } else {
      b.geometry(vessel([[0, .001], [.083, 0, .074], [.125, .003, .111], [.130, .008, .116], [.127, .012, .113],
        [.084, .017, .076], [.082, .024, .074], [.073, .082, .068], [.067, .091, .062], [.039, .087, .053], [0, .082]], 12), hat, [x, hatY, .08]);
      b.geometry(vessel([[.082, 0, .074], [.083, .002, .075], [.080, .012, .072], [.078, .013, .070]], 12), leather, [x, hatY + .024, .08]);
      }
      if (i % 2 && i !== 9) {
        b.geometry(vessel([[0, 0], [.091, .002, .049], [.104, .018, .055], [.106, .096, .051], [.089, .177, .041],
          [.083, .192, .028], [.078, .193, .023], [.079, .170, .023]], 16, .57), leather, [x, .449, .1]);
        for (const z of [.077, .123]) b.geometry(formedTube([[-.054, 0, 0, .005], [-.054, .039, 0, .005],
          [-.042, .073, 0, .006], [-.022, .087, 0, .006], [.022, .087, 0, .006], [.042, .073, 0, .006],
          [.054, .039, 0, .005], [.054, 0, 0, .005]], 7), leather, [x, .627, z]);
        b.box(x, .607, .145, .03, .016, .007, brass, 0);
      } else b.at(x,.4475,.1,0,()=>tailor(fine=>{
        scarfTray(b,leather,back,fabrics[(i+3)%4],fine,wovenSides);
        for(let fold=0;fold<3;fold++){
          b.geometry(foldedKnit(.235-fold*.010,.184-fold*.006,.032,.31*i+fold*2.71,fine),
            fold===1?fabrics[(i+1)%4]:fabric,[.004*fold,.009+fold*.032,0],[0,fold*.037,0]);
        }
      }));
      for (const side of [-1, 1]) shoe(b, x + side * .064, .20, .12, leather, back);

    }
  });
  b.finish(); b.root.userData = { id: w.id, hollow: true, compartments: VILLA_WARDROBE_CONTENTS, womenFraction: 0.9, movingDoors: 10 };

  // One door template; all frame/panel/handle surfaces have positive separation.
  const metal = pullFinish();
  function leaf(fine:boolean) {
    const door = new FittedCaseBuilder(new THREE.Group(), 'wardrobe-door-template');
    if(fine)frontAssembly(door,doorWidth,oak,true);
    else {
      // Below the mitre's projected width, sweep one continuous moulding
      // through the very same four corners. Keep the field separate.
      const casing=surround(doorWidth,2.34,.010,[[0,-.024],[0,.024],[.005,.029],[.030,.029],
        [.041,.022],[.049,.014],[.049,.0106],[.0435,.0106],
        [.0435,-.0106],[.049,-.0106],[.049,-.014],[.041,-.019],
        [.032,-.029],[.005,-.029],[0,-.024]],1);
      casing.userData.railAndStile=true;
      door.geometry(casing,oak);
      const field=panelAtRoomScale(doorWidth);
      door.geometry(field,oak);
    }
    // A narrow valet strap hangs over a flush keeper inside each door. The whole
    // assembly stays inside the retaining bead and follows the moving leaf.
    const keeper = (g: THREE.BufferGeometry, y = 0) => {
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * g.getAttribute('position').count).fill(.84), 3));
      door.geometry(g, metal, [0, y, 0]);
    };
    keeper(formedTube([[-.143,.255,-.013,.003],[-.143,.255,-.023,.003],[-.138,.255,-.024,.003],
      [-.063,.255,-.024,.003],[-.058,.255,-.023,.003],[-.058,.255,-.013,.003]],fine?20:4,0,[0,1,0]));
    door.geometry(formedTube([[.002,.129,-.019,.0008,.016],[.001,.246,-.020,.0008,.017],
      [0,.255,-.020,.0008,.017],[0,.259,-.023,.0008,.017],[0,.257,-.027,.0008,.017],
      [0,.250,-.0277,.0008,.017],[-.001,.211,-.026,.0008,.019],[-.006,-.084,-.019,.0009,.021],
      [-.007,-.115,-.019,.0009,.016],[-.004,-.145,-.020,.0008,.0018]],fine?20:4,0,[1,0,0]),fabrics[0],[-.10,0,0]);
    for (const y of [-.32, .01])
      keeper(vessel([[.012, .0126], [.011, .020], [0, .023]], fine?32:6).rotateX(-Math.PI / 2), y);
    door.geometry(wardrobePull(fine), metal);
    door.finish();
    return door.root.children.filter((n): n is THREE.Mesh => n instanceof THREE.Mesh);
  }
  const close=detail?leaf(true):[];
  const batches = leaf(false).map(part => {
    const batch = new THREE.InstancedMesh(part.geometry, part.material, 10); batch.name = 'wardrobe/hinged-doors';
    if(detail){
      const match=close.find(other=>other.material===part.material);
      if(!match)throw Error('Wardrobe assembly missing a finish');
      detail.variant(batch,match.geometry);
    }
    if(part.material===oak)for(let i=0;i<10;i++){
      const v=.978+.019*Math.cos(i*3.89+1.8);
      batch.setColorAt(i,new THREE.Color(.986*v,v,1.017*v));
    }
    if(part.material===fabrics[0]) for(let i=0;i<10;i++) batch.setColorAt(i,new THREE.Color([0x768389,0xb28368,0x83896c,0xaca18b][i%4]));
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage); batch.frustumCulled = false; batch.castShadow = batch.receiveShadow = true; b.root.add(batch); return batch;
  });
  if(detail)stock!.include(detail);
  const transforms: { x: number; z: number; yaw: number }[] = [];
  const panels: VillaCollider[] = [], markers: THREE.Object3D[] = [];
  for (let i = 0; i < 10; i++) {
    const c = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, minY: w.y + 0.205, maxY: w.y + 2.545 };
    panels.push(c); b.colliders.push(c); transforms.push({ x: 0, z: 0, yaw: 0 });
    const marker = new THREE.Object3D(); marker.name = `wardrobe/door-${i + 1}`; marker.userData = { wardrobeId: w.id, compartment: i + 1, hinge: i % 2 ? 'right' : 'left', collider: c }; b.root.add(marker); markers.push(marker);
    const axis = new THREE.Object3D(); axis.name = `wardrobe/pivot-${i + 1}`;
    axis.position.x = -hand(i) * doorWidth / 2; marker.add(axis);
    setVillaColliderNarrowPhase(c, (p: VillaPosition) => {
      const t = transforms[i], dx = p.x - t.x, dz = p.z - t.z;
      const x = dx * Math.cos(t.yaw) - dz * Math.sin(t.yaw), z = dx * Math.sin(t.yaw) + dz * Math.cos(t.yaw);
      return Math.hypot(Math.max(0, Math.abs(x) - doorWidth / 2), Math.max(0, Math.abs(z - .045) - .074)) < PLAYER_RADIUS;
    });
  }
  const dummy = new THREE.Object3D(), bounds = new THREE.Box3(), matrix = new THREE.Matrix4();
  const localBounds = new THREE.Box3(new THREE.Vector3(-doorWidth / 2, -1.17, -0.029), new THREE.Vector3(doorWidth / 2, 1.17, 0.119));
  let lastProgress = -1;
  function update(state?: VillaWardrobeState, lightOn = true): boolean {
    glow.emissiveIntensity = lightOn ? 0.22 : 0;
    const progress = Math.max(0, Math.min(1, state?.wardrobes[w.id]?.progress ?? 0));
    if (progress === lastProgress) return false;
    const eased = progress * progress * (3 - 2 * progress), angle = eased * Math.PI * 0.49;
    const travel = hingeTravel(angle);
    slideHinges(travel);
    for (let i = 0; i < 10; i++) {
      const sign = hand(i), yaw = -sign * angle;
      const pivotX = w.x + closedPivot(i) + (slides(i) ? sign * travel : 0);
      // Closed door BACK is 6mm beyond the carcass front: no shared/z-fighting frame plane.
      const cx = pivotX + Math.cos(yaw) * sign * doorWidth / 2, cz = w.z + 0.425 - Math.sin(yaw) * sign * doorWidth / 2;
      dummy.position.set(cx, w.y + 1.375, cz); dummy.rotation.set(0, yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      batches.forEach(batch => batch.setMatrixAt(i, dummy.matrix));
      markers[i].position.copy(dummy.position); markers[i].rotation.copy(dummy.rotation); markers[i].userData.openFraction = progress;
      transforms[i] = { x: cx, z: cz, yaw };
      // Collider uses the symmetric panel extents plus the handle protrusion, updated IN PLACE.
      matrix.compose(dummy.position, dummy.quaternion, new THREE.Vector3(1, 1, 1)); bounds.copy(localBounds).applyMatrix4(matrix);
      Object.assign(panels[i], { minX: bounds.min.x, maxX: bounds.max.x, minZ: bounds.min.z, maxZ: bounds.max.z, minY: bounds.min.y, maxY: bounds.max.y });
    }
    batches.forEach(batch => {
      batch.instanceMatrix.needsUpdate = true;
      // Raycaster uses the *batch* broad phase even with frustumCulled=false.
      // A closed-pose handle sphere would mask the outermost open leaf.
      batch.boundingSphere = null; batch.boundingBox = null;
    }); lastProgress = progress; return true;
  }
  update();
  // Include the arc of the turned edge and backplate outside the closed carcass.
  registerUpperCase(b.root, site.clone().expandByVector(new THREE.Vector3(localBounds.max.z, 0, 0)));
  return { root: b.root, colliders: b.colliders, doorColliders: panels, update };
}

/** Side-by-side fridge-freezer: a stainless carcass split into two columns —
 *  a freezer on the left and a chilled cabinet on the right — behind two
 *  full-height doors that swing on their own outer hinges. */
export function createVillaFridge(parent: THREE.Object3D) {
  const b = new PantryBuilder(parent, 'Kitchen/fridge-freezer'), f = VILLA_FRIDGE_FREEZER;
  const steel = villaMaterial('#fbfaf8', .35, .55), shell = villaMaterial('#a1a49b', .54, .32);
  const inner = villaMaterial('#ecebe0', .59), glassShelf = villaMaterial('#bcd2ca', .23, .06);
  glassShelf.transparent = true; glassShelf.opacity = .27; glassShelf.depthWrite = false;
  const food = villaMaterial('#ffffff', .66), seal = villaMaterial('#494b44', .82);
  steel.map = brushedDoorMap(); steel.vertexColors = true;
  food.vertexColors = inner.vertexColors = true; food.name = 'pantry/cold-provisions';
  const glow = villaMaterial('#eef4f6', 0.6); glow.emissive.set('#dff0f6'); glow.emissiveIntensity = 0;
  // Two columns and two doors: the freezer on the left, the chilled cabinet on
  // the right, separated by a real mullion instead of a painted seam.
  const divider = .024, columnWidth = (f.width - .06 - divider) / 2;
  const freeze: ColdColumn = { x: -(divider / 2 + columnWidth / 2), width: columnWidth };
  const chill: ColdColumn = { x: +(divider / 2 + columnWidth / 2), width: columnWidth };
  const leafWidth = f.width / 2 - .009, hingeX = f.width / 2 - .003, leafHeight = f.height - .05;
  const leaves: { group: THREE.Group; side: number }[] = [];
  const panels: VillaCollider[] = [];
  b.at(f.x, f.y, f.z, 0, () => {
    // Carcass: back, two sides, top and bottom.
    b.box(0, .96, -f.depth / 2 + .02, f.width, f.height, .04, shell, .004);
    for (const x of [-f.width / 2 + .015, f.width / 2 - .015]) b.box(x, .96, 0, .03, f.height, f.depth, shell, .004);
    b.box(0, f.height - .015, 0, f.width, .03, f.depth, shell, .004);
    b.box(0, .015, 0, f.width, .03, f.depth, shell, .004);
    b.collide(0, 0, 0, f.width, f.height, f.depth);
    // The centre mullion is a real partition; the two doors never share a plane.
    b.box(0, .96, 0, divider, f.height - .06, f.depth - .07, inner, .004);
    b.box(0, .96, .318, divider + .006, f.height - .12, .055, shell, .004);
    // The toe kick and its vent slots sit below both doors.
    b.box(0, .071, .336, f.width - .03, .136, .043, seal, .004);
    for (let i = 0; i < 4; i++) b.box(0, .032 + i * .022, .362, f.width - .11, .008, .006, shell, 0);
    for (const col of [freeze, chill]) {
      coldLiner(b, inner, seal, col, f.height);
      b.box(col.x, f.height - .045, 0, col.width - .02, .014, f.depth - .09, inner, 0);
      b.box(col.x, .034, 0, col.width - .02, .014, f.depth - .09, inner, 0);
      b.box(col.x, f.height - .072, -.252, col.width * .60, .016, .028, glow, .004);
    }
    // The chilled column: a crisper, five glass shelves and the daily stock.
    for (const y of [.42, .78, 1.1565, 1.38, 1.64]) glassLedge(b, chill, y, glassShelf, inner);
    b.box(chill.x, .100, -.055, chill.width - .04, .120, .40, glassShelf, .004);
    stockColdShelves(b, food, chill);
    // The freezer column: three shelves of wrapped parcels.
    for (const y of [.52, 1.02, 1.50]) glassLedge(b, freeze, y, glassShelf, inner);
    for (const [i, y] of [.52, 1.02, 1.50].entries())
      wrappedParcel(b, food, freeze.x + (i % 2 ? .03 : -.03), y + .006, -.10, i * 2 + 1);
    // Two hinged leaves, each with its own liner, bins and a vertical pull.
    for (const [side, isChill] of [[1, true], [-1, false]] as const) {
      const door = new PantryBuilder(b.root, `Kitchen/fridge-door-${isChill ? 'chill' : 'freeze'}`);
      const group = door.root, mid = -side * leafWidth / 2;
      group.position.set(f.x + side * hingeX, f.y + f.height / 2, f.z + f.depth / 2 + .012);
      door.geometry(coldDoor(panel(leafWidth, leafHeight, .024, .049, .005), leafWidth, leafHeight, side), steel, [mid, 0, 0]);
      // The compression gasket and the formed inner panel travel with the leaf.
      door.geometry(surround(leafWidth - .030, leafHeight - .030, .028,
        [[.021, -.024], [.019, -.032], [.014, -.032], [.010, -.029], [.007, -.033], [.003, -.033], [0, -.028], [0, -.022]], 4), seal, [mid, 0, 0]);
      door.geometry(panel(leafWidth - .062, leafHeight - .062, .033, .012, .003), inner, [mid, 0, -.029]);
      // A full-height pull next to the meeting seam, mirrored on both leaves.
      const pull = -side * (leafWidth / 2 - .052);
      coldHardware(door, steel, inner, mid + pull, side);
      // Three bins per door; the contents ride on their own floors.
      const floors = [-.62, -.02, .58];
      for (const y of floors) {
        door.box(mid, y, -.093, leafWidth - .075, .014, .137, inner, 0);
        for (const x of [mid - leafWidth / 2 + .035, mid + leafWidth / 2 - .035]) door.box(x, y + .042, -.096, .015, .089, .135, inner, 0);
        door.beam([mid - leafWidth / 2 + .04, y + .067, -.157], [mid + leafWidth / 2 - .04, y + .067, -.157], .0055, steel, 8);
        door.box(mid, y + .022, -.158, leafWidth - .115, .047, .01, inner, .002);
      }
      doorProvisions(door, inner, mid, isChill, leafWidth, floors.map(y => y + .007));
      door.finish(); leaves.push({ group, side });
      const pivot = f.x + side * hingeX;
      panels.push({ minX: side > 0 ? pivot - leafWidth : pivot, maxX: side > 0 ? pivot : pivot + leafWidth,
        minZ: f.z + f.depth / 2 - .01, maxZ: f.z + f.depth / 2 + .06,
        minY: f.y + .025, maxY: f.y + f.height - .025 });
    }
  });
  b.finish();
  let lastProgress = -1;
  function update(state?: VillaWardrobeState, lightOn = true): boolean {
    glow.emissiveIntensity = lightOn ? 0.55 : 0;
    const progress = Math.max(0, Math.min(1, state?.wardrobes[f.id]?.progress ?? 0));
    if (progress === lastProgress) return false;
    lastProgress = progress;
    const angle = progress * progress * (3 - 2 * progress) * Math.PI * 0.62;
    leaves.forEach((leaf, index) => {
      leaf.group.rotation.y = leaf.side * angle;
      // The open leaf sweeps into the room; close the collider gap it leaves behind.
      const span = Math.max(Math.cos(angle), Math.sin(angle)) * leafWidth, swing = Math.sin(angle) * leafWidth;
      const pivot = f.x + leaf.side * hingeX;
      Object.assign(panels[index], {
        minX: leaf.side > 0 ? pivot - span : pivot, maxX: leaf.side > 0 ? pivot : pivot + span,
        minZ: f.z + f.depth / 2 - .01, maxZ: f.z + f.depth / 2 + .06 + Math.abs(swing),
      });
    });
    return true;
  }
  update();
  return { root: b.root, colliders: b.colliders, doorColliders: panels, update };
}
