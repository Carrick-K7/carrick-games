import { gripAggregate } from './villaStairCarving.js';
import type { VillaCloseStock } from './villaCloseStock.js';
import * as THREE from 'three';
import { millSection, type Section } from './villaArchitecturalStock.js';
import type { VillaSurfaces } from './villaEnvelope.js';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { STAIR_JOINERY as J, STAIR_TURN, rampTurn, stairSoffitY } from './villaStairLayout.js';
import { sample01 } from './villaWeatheredFinish.js';
import { STOREY, VILLA_ALL_RAMPS, VILLA_NORTH_RAMPS, VILLA_RAMPS, type VillaRamp } from './villaWorld.js';

function finish(name: string, color: string, roughness: number, metalness = 0) {
  const m = villaMaterial(color, roughness, metalness); m.name = `stair/${name}`; return m;
}
function swatch(stock: THREE.MeshStandardMaterial, name: string, finish: 'oak'|'plaster', tint: string, roughness: number) {
  const m = stock.clone(); m.name = `stair/${name}`; m.color.set(tint); m.roughness = roughness; m.metalness = 0;
  m.userData.villaInteriorFinish = finish; m.userData.villaInteriorSwatchTint = tint; return m;
}
export function villaStairFinishes(m: VillaSurfaces) {
  // The envelope's glass map encodes *exterior* reflections. A laminated
  // interior guard transmits the actual room; never stamp that map on it.
  const pane = m.glass.clone(); pane.name = 'stair/low-iron safety glass'; pane.map = null; pane.opacity = .065; pane.depthWrite = false;
  const saddles=finish('brushed saddle','#ae8961',.275,.866);
  saddles.userData.villaMilledShadow=true;
  saddles.userData.villaPolish=.135;
  const posts=finish('satin mushroom bronze','#998572',.36,.618);
  posts.userData.villaMilledShadow=true;
  return {
    hand: swatch(m.oak, 'oiled grip', 'oak', '#dec5ac', .53),
    nose: swatch(m.oak, 'end lipping', 'oak', '#ead4b9', .60),
    tread: swatch(m.oak, 'quartered tread', 'oak', '#f6eadb', .64),
    soffit: swatch(m.plaster, 'lime soffit', 'plaster', '#fff9ef', .96),
    cheek: finish('folded edge', '#d6cfc2', .86), riser: finish('putty riser', '#c6b9a5', .88),
    insert: finish('mineral grip insert', '#887865', .93),
    posts,saddles,pane,
  };
}
type Finishes = ReturnType<typeof villaStairFinishes>;

// Long grain across the step; only the narrow end-grain return switches axes.
function millOak(g: THREE.BufferGeometry, piece: number, across=0) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv');
  const u = sample01(piece,63), v = sample01(piece,35);
  for (let i=0; i<p.count; i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    uv.setXY(i, u + (Math.abs(n.getX(i)) > .78 ? (z-y)/.40 : (x+across)/1.80), v+(z+y)/.24);
  }
  return g;
}

function fitFlight(b: VillaModelBuilder, r: VillaRamp, flight: number, m: Finishes,detail?:VillaCloseStock) {
  const width = r.maxX-r.minX, length = Math.abs(r.endZ-r.startZ), rise = r.top-r.bottom;
  const pitch = length/J.steps, step = rise/J.steps, dir = Math.sign(r.endZ-r.startZ);
  const rake = (s: number) => rise*s/length;
  const underside = (s: number) => stairSoffitY(r, r.startZ+dir*s)-r.bottom;
  // Work up the flight in local +Z on both runs. No rotation of a bounding
  // box at the folds: the ends are vertical cuts at the EXACT landing faces.
  b.at((r.minX+r.maxX)/2, r.bottom, r.startZ, dir>0?0:Math.PI, () => {
    const bed: [number,number][] = [[0,r.bottom===0?-.006:0]]; // buried at grade; don't overlay the parquet
    const back = J.riserSetback+J.riserSkin;
    for (let i=0; i<J.steps; i++) {
      const s = i*pitch+back, seat = (i+1)*step-J.oakThickness;
      bed.push([s,bed[bed.length-1][1]], [s,seat]);
    }
    bed.push([length,rise-J.oakThickness]);
    // Both waists bear 80 mm onto the half-landing's cut ledge. This tongue
    // is part of the load-carrying section, not a plate painted over a butt.
    // The landing is at one end of the flight: the tongue follows it, so a
    // branch flight can leave a landing northward and still bear on it.
    const turn=rampTurn(r);
    if(turn==='end') bed.push([length+J.turnBearing,rise-J.oakThickness], [length+J.turnBearing,rise-J.bearingBed], [length,rise-J.bearingBed]);
    bed.push([length,underside(length)], [0,underside(0)]);
    if(turn==='start') bed.push([0,-J.bearingBed], [-J.turnBearing,-J.bearingBed], [-J.turnBearing,-J.oakThickness], [0,-J.oakThickness]);
    b.geometry(millSection('x',width,bed),m.soffit);

    for (let i=0; i<J.steps; i++) {
      const s = i*pitch, h = (i+1)*step, heel = i===J.steps-1 ? pitch : pitch+J.riserSetback;
      const stock = (profile: Section, material: THREE.Material, w=width, x=0, grain=false) => {
        const g = millSection('x',w,profile);
        b.geometry(grain ? millOak(g,32*flight+i,x) : g,material,[x,h,s]);
      };
      // A 28 mm projecting, eased solid-oak lip. The previous board extends
      // under THIS lip to the riser face; there's no open slot under the nose.
      const t=J.oakThickness, lip=.065;
      stock([[0,-.024],[.004,-.033],[.010,-t],[lip,-t],[lip,0],[.018,0],[.008,-.003],[.002,-.010],[0,-.015]],m.nose,width,0,true);
      stock([[J.riserSetback,-step],[back,-step],[back,-t],[J.riserSetback,-t]],i===0?m.nose:m.riser,width,0,i===0);
      // A real, stopped pocket: the strip is 16 mm wide, bedded at -3 mm,
      // 0.6 mm shy of the wood. The 60 mm end blocks are not cut through.
      const a=J.insertFromNose, e=a+J.insertWidth, inner=width-2*J.insertEndMargin;
      stock([[lip,-t],[heel,-t],[heel,0],[e,0],[e,-.003],[a,-.003],[a,0],[lip,0]],m.tread,inner,0,true);
      const strip=()=>stock([[a,-.003],[e,-.003],[e-.001,-.0006],[a+.001,-.0006]],m.insert,inner);
      if(detail)detail.model(strip,()=>stock(gripAggregate(a,e-a),m.insert,inner));
      else strip();
      for (const side of [-1,1]) stock([[lip,-t],[heel,-t],[heel,0],[lip,0]],m.tread,J.insertEndMargin,side*(width-J.insertEndMargin)/2,true);
    }

    // Folded rim over the carrying edge: a 16 × 22 mm glazing pocket, an
    // 18 mm cheek and an actual 4 mm butt joint bedded against a recessed
    // backing tongue. The 9 mm lower return stays continuous under the joint.
    for (const side of [-1,1]) {
      const edge = (a: number, c: number, lo: (s:number)=>number, hi: (s:number)=>number,
        mat: THREE.Material, from=0, to=length) => {
        const sec: Section = [[from,lo(from)],[to,lo(to)],[to,hi(to)],[from,hi(from)]];
        b.geometry(millSection('x',c-a,sec),mat,[side*(width/2+(a+c)/2),0,0]);
      };
      const outer=J.sideOutset, inner=outer-J.cheekThickness, groove=(s:number)=>rake(s)-.022;
      edge(0,inner,underside,groove,m.soffit);
      edge(0,.023,groove,rake,m.cheek); edge(.039,inner,groove,rake,m.cheek);
      const hem=(s:number)=>underside(s)+.009, fold=(s:number)=>rake(s)-.012;
      edge(inner,outer,underside,hem,m.cheek); edge(inner,outer,fold,rake,m.cheek);
      edge(inner,outer,hem,fold,m.cheek,0,length/2-.002);
      edge(inner,outer-.003,hem,fold,m.cheek,length/2-.002,length/2+.002);
      edge(inner,outer,hem,fold,m.cheek,length/2+.002,length);
      // Individual laminated lights bed between real posts. No secondary bars
      // across the view, and no invisible metre-wide hole beneath the grip.
      for (let i=0; i<J.steps; i+=2) edge(.025,.037,groove,s=>rake(s)+.927,m.pane,i*pitch+.022,(i+2)*pitch-.022);
    }
  });
}

/** One half-landing and every flight that bears on it: the pair that
 *  arrives from the south and the pair that leaves or arrives from the north. */
function fitTurn(b: VillaModelBuilder, flights: readonly VillaRamp[], m: Finishes) {
  const first=flights[0]!, h=rampTurn(first)==='end'?first.top:first.bottom,
    {minX,maxX,minZ,maxZ} = STAIR_TURN.case, width=maxX-minX, length=maxZ-minZ, cx=(minX+maxX)/2;
  const rim=(x0:number,x1:number,z0:number,z1:number,lo:number,hi:number) =>
    b.geometry(millSection('x',x1-x0,[[z0,lo],[z1,lo],[z1,hi],[z0,hi]]),m.soffit,[(x0+x1)/2,h,0]);
  const seat=maxZ-J.turnBearing, branch=STAIR_TURN.walk.minZ, branchSeat=branch+J.turnBearing;
  // Each flight's bearing tongue lands in the landing's edge: the south pair at
  // the mouth, the north pair at the branch edge.
  const turnZ=(r:VillaRamp)=>rampTurn(r)==='end'?r.endZ:r.startZ;
  const south=flights.filter(r=>turnZ(r)===maxZ), north=flights.filter(r=>turnZ(r)===branch);
  const gaps=(from:number,to:number,rs:readonly VillaRamp[])=>{
    const bands=rs.map(r=>[r.minX,r.maxX] as const).sort((a,b)=>a[0]-b[0]);
    const out:[number,number][]=[];let cursor=from;
    for(const [a,b] of bands){ if(a>cursor) out.push([cursor,a]); cursor=Math.max(cursor,b); }
    if(cursor<to) out.push([cursor,to]);
    return out;
  };
  rim(minX,maxX,minZ,maxZ,-J.atTurn,-J.bearingBed); // the uninterrupted bottom and the bearing ledge
  rim(minX,maxX,minZ,branch,-J.bearingBed,-J.oakThickness); // the folded rim at the branch edge
  rim(minX,maxX,branchSeat,seat,-J.bearingBed,-J.oakThickness);
  for(const [x0,x1] of gaps(minX,maxX,north)) rim(x0,x1,branch,branchSeat,-J.bearingBed,-J.oakThickness);
  for(const [x0,x1] of gaps(minX,maxX,south)) rim(x0,x1,seat,maxZ,-J.bearingBed,-J.oakThickness); // pockets left only for the actual tongues
  // Cross-laid landing boards have a 1.6 mm eased butt above their bed,
  // never a light leak. They finish at the last tread rather than over it.
  const n=8, pitch=length/n;
  for(let i=0;i<n;i++) {
    const board: Section=[[0,-J.oakThickness],[pitch,-J.oakThickness],[pitch,-.0018],[pitch-.0008,0],[.0008,0],[0,-.0018]];
    b.geometry(millOak(millSection('x',width,board),180+h*10+i),m.tread,[cx,h,minZ+i*pitch]);
  }
  // Two short hangers pick up the back rim from the ACTUAL upper storey slab
  // outside the hole. Both terminate on bearings outside the glass; no column
  // down into the ground-floor/crouching route. The forward rim joins the two waists.
  const ceiling=h+STOREY/2-J.atFloor, z=STAIR_TURN.hangerZ;
  for (const x of STAIR_TURN.hangers) {
    const side=Math.sign(x-cx), bar: Section=[[-.012,-.013],[.012,-.013],[.016,-.009],[.016,.009],[.012,.013],[-.012,.013],[-.016,.009],[-.016,-.009]];
    // Pass through the 40 mm oak deck into the structural rim, not just its finish.
    const anchor=h-.108, head=ceiling-.001;
    b.geometry(millSection('y',head-anchor,bar,'socketed'),m.posts,[x,(head+anchor)/2,z]);
    b.geometry(millSection('y',.024,[[-.035,-.050],[.035,-.050],[.035,.040],[.023,.051],[-.035,.051]]),m.saddles,[x-side*.012,h+.012,z]);
    b.geometry(millSection('y',.018,[[-.094,-.055],[.094,-.055],[.094,.055],[-.094,.055]]),m.posts,[x+side*.052,ceiling-.009,z]);
  }
}

export function fitVillaStairBody(b: VillaModelBuilder, m: Finishes, detail?:VillaCloseStock) {
  for (const [i,r] of VILLA_RAMPS.entries()) fitFlight(b,r,i,m,detail);
  for (const [i,r] of VILLA_NORTH_RAMPS.entries()) fitFlight(b,r,100+i,m,detail);
  // Every half-landing is built once, with all four flights that bear on it:
  // the pair that arrives from the south and the pair that leaves to the north.
  const landings = new Map<number, VillaRamp[]>();
  for (const r of VILLA_ALL_RAMPS) {
    const level = rampTurn(r) === 'end' ? r.top : r.bottom;
    const flights = landings.get(level);
    if (flights) flights.push(r); else landings.set(level, [r]);
  }
  for (const flights of landings.values()) fitTurn(b, flights, m);
}
