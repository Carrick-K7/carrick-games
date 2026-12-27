import * as THREE from 'three';
import { VillaModelBuilder } from './villaModel.js';
import { bent, casting, loft, rail, rectRing, sheet, stock, turn, type FurnitureKit, type Point } from './villaFurnitureForms.js';
import { pillowForm } from './villaFurnitureTextiles.js';

// Ends of a socketed bar are entirely inside a rail or a bracket.
// Only the round outside is needed on the repeated steel stock.
function strut(k: FurnitureKit, a: Point, b: Point, radius: number, steel: THREE.Material, sides = 8) {
  const u = new THREE.Vector3(...a), v = new THREE.Vector3(...b), d = v.clone().sub(u);
  const g = new THREE.CylinderGeometry(radius, radius, d.length(), sides, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), d.normalize()));
  k.put(g, steel, ...u.lerp(v,.5).toArray());
}

function dialMarks(count: number, radius: number, major: number) {
  const xyz: number[] = [], ix: number[] = [];
  for (let j = 0; j <= count; j++) {
    const a = (j/count-.5)*4.62, x = Math.sin(a), y = Math.cos(a);
    const w = j%3===0 ? .0021 : .0013, start = radius-(j%3===0 ? major : major*.56);
    const q = xyz.length/3;
    for (const [u,v] of [[-w,start],[w,start],[w,radius],[-w,radius]]) xyz.push(x*v+y*u, y*v-x*u, 0);
    ix.push(q,q+1,q+2,q,q+2,q+3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(xyz.length/3*2),2));
  g.setIndex(ix);g.computeVertexNormals();
  return g;
}

function gasValve(k: FurnitureKit, x: number) {
  const {m,put} = k;
  put(turn([[.063,-.029],[.071,.009],[.069,.016],[.037,.016]],18),m.steel,x,.786,.396,Math.PI/2);
  put(dialMarks(12,.066,.01),m.black,x,.786,.413);
  // Scalloped Bakelite rim with a recessed index on the polished cap.
  const flutes = (z: number): Point[] => Array.from({length:32},(_,i) => {
    const a = i*Math.PI/16, r = i%2 ? .044 : .048;
    return [r*Math.cos(a),r*Math.sin(a),z];
  });
  put(loft([flutes(.411),flutes(.444)],false,false),m.black,x,.786,0);
  put(turn([[.049,0],[.041,.005],[0,.005]],18),m.steel,x,.786,.444,Math.PI/2);
  k.box(x,.806,.449,.006,.032,.003,m.black,0);
}

export function grillCart(k: FurnitureKit) {
  const { m, put } = k;
  // Two trolley wheels and a pair of fixed ferruled feet. The side shelves
  // hinge on steel brackets, so both the front and back of the cart read.
  for (const x of [-.650, .650]) {
    for (const z of [-.277, .277]) {
      bent(k, m.black, [[x, x < 0 ? .108 : .016, z * 1.14, .028], [x, .176, z * 1.09, .029], [x * .92, .505, z, .031], [x * .91, .723, z, .029]], 8);
      if (x < 0) {
        put(turn([[0, -.034], [.066, -.034], [.093, -.027], [.101, -.012], [.101, .013], [.094, .028], [.067, .033], [.048, .022], [.021, .022], [0, .028]], 14), m.dark, x, .102, z * 1.14, 0, 0, Math.PI / 2);
        put(turn([[0, 0], [.026, 0], [.023, .008], [0, .009]], 8), m.steel, x - .033, .102, z * 1.14, 0, 0, Math.PI / 2);
      }
      k.box(x*1.466,.826,z,.532,.022,.029,m.steel,0);
      strut(k, [x*.93,.615,z], [x*1.84,.828,z], .015, m.steel);
    }
    for(const u of [.859,1.196]) k.box(Math.sign(x)*u,.829,0,.031,.027,.653,m.steel,0);
    for (let i = 0; i < 4; i++) {
      const slat = loft([rectRing(.485,.162,.019,-.021,0,0,1),rectRing(.485,.162,.019,.016,0,0,1),
        rectRing(.476,.153,.017,.021,0,0,1)]);
      put(slat, m.oak, Math.sign(x)*1.056,.861,-.274+i*.183);
    }
  }
  for (const z of [-.289,.289]) strut(k, [-.641,.223,z], [.641,.223,z], .021, m.black);
  for (let i = 0; i < 6; i++) strut(k, [-.617+i*.247,.224,-.29], [-.617+i*.247,.224,.29], .014, m.steel);
  // Drawn firebox turns back below the grates. The porcelain floor and tented
  // burner covers are visible between bars when the independent lid is raised.
  put(loft([rectRing(.89, .333, .111, .458), rectRing(1.06, .453, .141, .471), rectRing(1.31, .658, .126, .568),
    rectRing(1.48, .787, .075, .752), rectRing(1.497, .803, .069, .864), rectRing(1.547, .844, .070, .876), rectRing(1.55, .847, .072, .902),
    rectRing(1.456, .746, .055, .905), rectRing(1.432, .722, .052, .875), rectRing(1.402, .695, .065, .766),
    rectRing(1.239, .553, .091, .614), rectRing(.974, .341, .117, .526)]), m.black, 0, 0, 0);
  for (let i = 0; i < 4; i++) {
    const cover = casting([[-.070, .004], [0, .067], [.070, .004], [.067, 0], [0, .056], [-.067, 0]], .513);
    const x=-.498+i*.332;
    put(cover,m.dark,x,.655,0);
    for(const side of [-1,1]){
      const jet=x+side*.064;
      strut(k,[jet,.65,-.223],[jet,.65,.223],.013,m.steel,7);
    }
  }
  for (const z of [-.223,.223]) k.box(0,.646,z,1.3,.024,.036,m.dark,0);
  for (const z of [-.36,.36]) strut(k, [-.747,.9,z], [.747,.9,z], .014, m.steel);
  for (let i = 0; i < 13; i++) strut(k, [-.66+i*.11,.909,-.36], [-.66+i*.11,.909,.36], .009, m.steel, 7);
  for (const x of [-.401,0,.401]) gasValve(k,x);
  for (const x of [-.48, .48]) rail(k, [x - .064, .923, -.410], [x + .064, .923, -.410], .024, m.steel);
  k.hit(0, 0, 0, 2.62, 1.27, .93);
}
export function grillHood(builder: VillaModelBuilder, k: FurnitureKit) {
  const { m } = k;
  // Stamp one hollow crown. Start on the interior roof, curl out around the
  // mouth and finish on the exterior roof; no plate seals its open underside.
  const rings = [rectRing(1.18, .127, .056, .195, 0, .347), rectRing(1.334, .387, .095, .162, 0, .370),
    rectRing(1.446, .659, .069, .084, 0, .40), rectRing(1.481, .764, .052, .022, 0, .41),
    rectRing(1.486, .770, .052, .002, 0, .412), rectRing(1.55, .822, .062, -.003, 0, .416),
    rectRing(1.558, .828, .068, .018, 0, .416), rectRing(1.504, .747, .087, .076, 0, .396),
    rectRing(1.438, .593, .106, .144, 0, .380), rectRing(1.314, .346, .101, .201, 0, .35), rectRing(1.167, .124, .058, .219, 0, .342)];
  builder.geometry(loft(rings), m.steel);
  // Heat shield, stand-offs and a bowed grip. The heater side is hollow.
  builder.geometry(stock([[-.32,.074,.731,.017],[-.32,.118,.793,.02],[-.295,.123,.806,.018],
    [.295,.123,.806,.018],[.32,.118,.793,.02],[.32,.074,.731,.017]],12),m.steel);
  for(const side of [-1,1]){
    builder.geometry(turn([[.031,0],[.036,.009],[.023,.017],[.016,.024]],16),m.black,
      [side*.32,.073,.754],[.941,0,0]);
  }
  builder.geometry(stock([[-.274,.123,.806,.02],[-.253,.126,.81,.024],[-.18,.128,.813,.025],
    [0,.133,.818,.024],[.18,.128,.813,.025],[.253,.126,.81,.024],[.274,.123,.806,.02]],14),m.black);
  for(const x of [-.252,-.233,.233,.252])
    builder.geometry(turn([[.022,-.004],[.025,-.003],[.025,.003],[.022,.004]],14),m.steel,[x,.127,.811],[0,0,Math.PI/2]);
  // The gauge foot sits between the skins, normal to the slope of the lid.
  const slope=.356, centre=(v:number):Point=>[0,.16+Math.cos(slope)*v,.589+Math.sin(slope)*v];
  builder.geometry(turn([[.055,0],[.065,.017],[.065,.031],[.063,.036],[.055,.036],[.054,.029]],32),
    m.steel,centre(0),[slope,0,0]);
  builder.geometry(turn([[.055,.027],[.055,.03],[0,.03]],28),m.black,centre(0),[slope,0,0]);
  builder.geometry(dialMarks(24,.05,.011),m.steel,centre(.0305),[slope-Math.PI/2,0,0]);
  builder.geometry(turn([[.008,.03],[.008,.036],[0,.037]],12),m.steel,centre(0),[slope,0,0]);
  const pointer = new THREE.Mesh(casting([[-.004,-.012],[.004,-.012],[.001,.044],[-.001,.044]],.0018),m.steel);
  pointer.position.set(...centre(.033));
  pointer.name = 'grill-thermometer';
  pointer.rotation.x=slope-Math.PI/2;
  builder.root.add(pointer);
  for (const x of [-.60, .60]) builder.geometry(stock([[x - .035, .007, .013, .022], [x + .035, .007, .013, .022]], 10, .005), m.steel);
  const setHeat=(level:number)=>{ pointer.rotation.z=2.31-4.62*level; };
  setHeat(0);
  return setHeat;
}

export function patioTable(k: FurnitureKit) {
  const { m, put } = k;
  const pedestal = turn([[0, .008], [.402, .008], [.412, 0], [.445, 0], [.461, .022], [.471, .043], [.447, .064], [.267, .084], [.176, .138], [.109, .204], [.067, .314], [.049, .56], [.058, .637], [.123, .694], [.235, .721], [0, .726]], 24);
  put(pedestal, m.black, 0, 0, 0);
  // Teak boards with actual drainage gaps, their ends trimmed to a circle.
  const r = .877, spacing = .144;
  for (let i = -6; i <= 6; i++) {
    const z0 = Math.max(-r, (i - .5) * spacing + .0035), z1 = Math.min(r, (i + .5) * spacing - .0035);
    const end = (z: number) => Math.sqrt(Math.max(.0001, r * r - z * z));
    const zs = [z0, .667 * z0 + .333 * z1, .333 * z0 + .667 * z1, z1];
    const slat = casting([...zs.map(z => [end(z), z]), ...zs.slice().reverse().map(z => [-end(z), z])], .077);
    slat.userData.villaTeakBoard = 31 * (i+7); // One common centre, thirteen different boards.
    put(slat, m.oak, 0, .782, 0, -Math.PI / 2);
  }
  for (const x of [-.26, .26]) k.box(x, .724, 0, .057, .054, 1.415, m.walnut, 0);
}

export function poolLounger(k: FurnitureKit) {
  const { m, put } = k;
  // Continuous steamed runners rise from the calf support to the headstay.
  const sections = [[-1.112,.382],[-1.077,.398],[-.90,.410],[-.465,.446],[-.30,.45],[.18,.394],[.384,.388],[.507,.411],[.602,.472],[.851,.688],[1.061,.874],[1.138,.901]];
  const side = [[-1.157,.341],...sections.map(([z,y])=>[z,y-.011]),[1.173,.892],[1.202,.84],[1.138,.762],[.634,.321],[.469,.271],[.361,.263],[-.250,.329],[-.464,.338],[-.905,.30],[-1.116,.292]];
  for (const sx of [-1, 1]) {
    const runner=casting(side,.061), p=runner.getAttribute('position'), uv=runner.getAttribute('uv');
    for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+.31*p.getY(i))/.98,(p.getZ(i)+p.getY(i))/.37+sx*.17);
    put(runner, m.oak, sx * .425, 0, 0, 0, -Math.PI / 2);
    bent(k, m.walnut, [[sx * .419, .306, -.927, .031], [sx * .419, .147, -.881, .030], [sx * .419, .033, -.789, .031], [sx * .419, .029, -.688, .030], [sx * .419, .276, -.492, .028]]);
    bent(k, m.walnut, [[sx * .419, .297, .472, .030], [sx * .419, .028, .814, .032], [sx * .419, .031, .93, .030], [sx * .419, .74, 1.106, .031]]);
  }
  for (const [z, y] of [[-1.066, .352], [-.41, .39], [.455, .324], [1.104, .848]]) rail(k, [-.421, y, z], [.421, y, z], .018, m.walnut);
  const rows=sections.map((_,i)=>i), distance=[0];
  for(let j=1;j<sections.length;j++)distance.push(distance[j-1]+Math.hypot(sections[j][0]-sections[j-1][0],sections[j][1]-sections[j-1][1]));
  const surface=(u:number,i:number,under:boolean):Point=>{
    const [z,y]=sections[i], load=1-u*u, slack=(.035+.014*Math.cos(z*3))*load;
    const dart=Math.abs(u)-(.67+.085*z), pull=.007*Math.exp(-dart*dart/.023)*Math.sin(5*z+u)*load;
    return [u*.417,y-slack+pull-(under?.011:0),z];
  };
  // Slice two narrow warp stripes from ONE continuous closed skin. Normals and
  // metre UVs match across the yarn colour changes, with no buried sidewalls.
  const cols=[-1,-.954,-.907,-.51,0,.51,.907,.954,1], g=sheet(cols,rows,surface), uv=g.getAttribute('uv');
  for(let j=0;j<uv.count;j++){
    const i=j%cols.length, row=Math.floor(j/cols.length)%rows.length;
    uv.setXY(j,cols[i]*.417/.24,distance[row]/.24);
  }
  const bands:number[][]=[[],[]], indices=g.index!;
  for(let j=0;j<indices.count;j+=3){
    const a=indices.getX(j),b=indices.getX(j+1),c=indices.getX(j+2);
    const u=Math.abs((cols[a%cols.length]+cols[b%cols.length]+cols[c%cols.length])/3);
    bands[u>.907&&u<.954?1:0].push(a,b,c);
  }
  bands.forEach((tris,i)=>{
    const piece=new THREE.BufferGeometry();
    for(const [key,attribute] of Object.entries(g.attributes))piece.setAttribute(key,attribute);
    piece.setIndex(tris);put(piece,i?m.sage:m.linen,0,0,0);
  });g.dispose();
  put(pillowForm(.632, .270, .145), m.sage, 0, .848, 1.006, -.673);
}

export function parasol(k: FurnitureKit) {
  const { m, put } = k;
  put(turn([[0, .012], [.374, .012], [.389, .004], [.453, .004], [.480, .027], [.476, .055], [.419, .111], [.288, .131], [.13, .137], [0, .137]], 18), m.stone, 0, 0, 0);
  put(turn([[.067, .126], [.071, .146], [.063, .166], [.050, .175], [.046, .278], [.040, .294]], 12), m.brass, 0, 0, 0);
  put(turn([[.036, .153], [.036, 2.235], [.045, 2.257], [.048, 2.300], [.035, 2.317], [.033, 2.856], [.051, 2.884], [.048, 2.919], [.019, 2.943], [0, 2.945]], 12), m.walnut, 0, 0, 0);
  const n = 10, panel = (r: number, y: number, hem: number) => Array.from({ length: n * 3 }, (_, i): Point => {
    const a = -2 * Math.PI * i / (n * 3), f = i % 3 ? .972 : 1, scallop = i % 3 ? hem : 0;
    return [Math.cos(a) * r * f, y - scallop, Math.sin(a) * r * f];
  });
  const canopy=loft([panel(.037, 2.875, 0), panel(.477, 2.785, .022), panel(1.07, 2.592, .037), panel(1.628, 2.365, .031),
    panel(1.638, 2.293, .076), panel(1.651, 2.296, .076), panel(1.65, 2.373, .031), panel(1.082, 2.607, .037), panel(.482, 2.800, .022), panel(.041, 2.895, 0)]);
  // Each triangular gore is cut on its radial warp. Unroll the valance down
  // from its seam; the last gore doesn't interpolate across an entire UV wrap.
  const cloth=canopy.toNonIndexed();canopy.dispose();
  const p=cloth.getAttribute('position'),uv=cloth.getAttribute('uv'),arc=2*Math.PI/n;
  for(let i=0;i<p.count;i+=3){
    const cx=p.getX(i)+p.getX(i+1)+p.getX(i+2),cz=p.getZ(i)+p.getZ(i+1)+p.getZ(i+2);
    const a=(Math.floor(Math.atan2(cz,cx)/arc)+.5)*arc, co=Math.cos(a),si=Math.sin(a);
    for(let j=i;j<i+3;j++){
      const x=p.getX(j),z=p.getZ(j),y=p.getY(j),r=x*co+z*si;
      uv.setXY(j,(z*co-x*si)/.24,(r*.95+(2.895-y)*.31+Math.max(0,2.365-y)*.68)/.24);
    }
  }
  put(cloth,m.linen,0,0,0);
  for (let i = 0; i < n; i++) k.at(0, 0, 0, Math.PI/2+i*arc, () => {
    bent(k, m.oak, [[0, 2.863, .033, .012], [0, 2.774, .47, .012], [0, 2.58, 1.07, .012], [0, 2.357, 1.622, .009]], 6);
    rail(k, [0, 2.279, .040], [0, 2.65, .838], .010, m.brass, 6);
  });
}
