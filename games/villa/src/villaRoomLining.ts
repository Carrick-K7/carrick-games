import { fitSwitchPlate,plateStock } from './villaEscutcheon.js';
import { celadonTile, wetWallPanel } from './villaCeladon.js';
export { wetWallPanel } from './villaCeladon.js';
import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { millSection, slabFaces, type Section } from './villaArchitecturalStock.js';
import { cutInteriorFloor, type FloorTrade } from './villaInteriorFlooring.js';
import { insideOccupiedFabric } from './villaMillFinish.js';
import { finishTexture, sample01 } from './villaWeatheredFinish.js';
import { STOREY, VILLA_BLOCKS, VILLA_OPENING_SCHEDULE, VILLA_ROOMS, villaRoomAt, type VillaBlock } from './villaWorld.js';
import { BATH_DOOR_IDS, bathHallPlate } from './villaBathDoorLayout.js';
import { VILLA_BEDROOM_LAYOUT } from './villaBedroomLayout.js';
import { VILLA_EAST_WALL } from './villaEstateLayout.js';

function ordered(name:string,pigment:string,role:'oak'|'limestone'|'plaster',tint:string,r:number,vertex=false){
  const m=villaMaterial(pigment,r);m.name='inside/'+name;m.userData.villaInteriorFinish=role;m.userData.villaInteriorSwatchTint=tint;m.vertexColors=vertex;return m;
}
function everydayMat(kind:'wool'|'rubber'){
  const wool=kind==='wool',s=128,u=new Uint8Array(s*s*4);
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
    const yarn=wool?((x>>1)%2===((y>>1)%2)?.90:1.07):1;
    const grit=sample01(x,y),n=(wool?.79+.39*grit:grit>.92?1.77:.83+.29*grit)*yarn;
    const c=wool?[78,82,78]:[83,87,82];const i=(y*s+x)*4;u.set([n*c[0]!,n*c[1]!,n*c[2]!,255],i);
  }
  const m=villaMaterial('#ffffff',.99);m.name='inside/'+(wool?'cinema-loop-pile':'fitness-rubber');m.vertexColors=true;
  m.map=finishTexture(m.name,s,s,u);m.map.repeat.setScalar(wool?10:6);return m;
}
export function roomFinishes(){
  const plank=ordered('quartered-oak','white','oak','#f3e9de',.61,true),stone=ordered('honed-mineral-floor','#f1e5cf','limestone','#f3f0e8',.71,true);
  const floor:Record<FloorTrade,THREE.MeshStandardMaterial>={plank,parquet:plank,washed:plank,terrazzo:stone,wool:everydayMat('wool'),rubber:everydayMat('rubber')};
  return {floor,wall:ordered('lime-finish','#e8e1d6','plaster','#f8f7f3',.88,true),ceiling:ordered('chalk-soffit','#f6ecda','plaster','#f6ecda',.96,true),
    rail:ordered('waxed-ash','#b8a58d','oak','#e3e3da',.66),board:ordered('limed-oak-wall','#a89475','oak','#e6ddd0',.67,true),
    reveals:villaMaterial('#726b61',.91), tile:celadonTile(),ceramicJoint:villaMaterial('#b9b6a7',.91)};
}
export type RoomFinishes=ReturnType<typeof roomFinishes>;
/** Room colour travels as a pure vertex tint: no new swatch, no extra byte and
 *  no extra draw call, while the plaster role still binds the same finish. A warm
 *  living room, a soft bedroom, a cool wet room and a dark cinema must not read
 *  as one undifferentiated white box. */
export type InteriorTint = readonly [number, number, number];
// Linear reflectance relative to the mineral base coat. Keep the ceiling
// bright, with just enough of the surrounding colour to soften the junction.
const NEUTRAL_TINT: InteriorTint = [.84,.73,.59];
const ROOM_TINT: Record<string, InteriorTint> = {
  living:[.81,.65,.48], 'east-lounge':[.79,.63,.46], dining:[.79,.59,.41],
  kitchen:[.88,.79,.67], 'tea-room':[.49,.58,.41],
  master:[.60,.535,.455], guest:[.71,.62,.53],
  wardrobe:[.72,.61,.46], ensuite:[.56,.65,.63],
  bath:[.56,.65,.63], cinema:[1,1,1],
  gaming:[.52,.59,.62], snooker:[.39,.52,.43],
  gym:[.69,.74,.68], utility:[.73,.74,.66],
  study:[.49,.51,.38], 'reading-hall':[.78,.63,.46],
  massage:[.73,.60,.51], gallery:[.79,.70,.57],
};
/** The room that owns this point, and its paint. A soffit is the same room one
 *  step quieter, so the ceiling never reads as a second, colder plane. */
export function roomTint(x:number, y:number, z:number, kind:'wall'|'ceiling'='wall'): InteriorTint {
  const room = villaRoomAt({x,y,z}).id;
  if (kind === 'ceiling' && room === 'cinema') return [.26,.28,.27];
  const base = ROOM_TINT[room] ?? NEUTRAL_TINT;
  return kind === 'ceiling'
    ? [1 + (base[0]-1)*.21, 1 + (base[1]-1)*.21, 1 + (base[2]-1)*.21]
    : base;
}
export function putInteriorFloor(b:VillaModelBuilder,v:VillaBlock,top:number,m:RoomFinishes){
  for(const {trade,geometry} of cutInteriorFloor(v,top)){if(geometry.getAttribute('position').count)b.geometry(geometry,m.floor[trade]);else geometry.dispose();}
}
/** Assign the two sides of actual perimeter wall stock independently, never
 * wallpapering the garden elevation or duplicating an opening with a huge plane. */
export function faceInteriorWalls(b:VillaModelBuilder,v:VillaBlock,m:RoomFinishes,original:THREE.Material){
  const geometry=slabFaces(v.x,v.y,v.z,v.w,v.h,v.d),p=geometry.getAttribute('position'),n=geometry.getAttribute('normal'),indices=Array.from(geometry.index!.array);
  const outside:number[]=[],uv=geometry.getAttribute('uv');
  const pos:number[]=[],normal:number[]=[],color:number[]=[],tex:number[]=[];
  // Shade the actual plaster at the skirting and the crown, including the
  // separate blocks over and under a window. Keep the central wall intact
  // for the opaque-wall visibility test and retain its original diagonal.
  const floor=Math.floor(v.y/STOREY)*STOREY, low=v.y-v.h/2, high=v.y+v.h/2;
  const cuts=[low,...[floor+.27,floor+3.04,floor+3.20].filter(h=>h>low+.001&&h<high-.001),high];
  const contact=(h:number)=>1-.43*Math.max(0,1-(h-floor)/.27)-.58*THREE.MathUtils.smoothstep(h-floor,3.04,3.30);
  for(let i=0;i<indices.length;i+=6){
    const a=indices[i]!,nx=n.getX(a),ny=n.getY(a),nz=n.getZ(a),x=v.x+nx*(v.w/2+.016),y=v.y+ny*(v.h/2+.016),z=v.z+nz*(v.d/2+.016);
    const face=indices.slice(i,i+6);
    if(!insideOccupiedFabric(x,y,z)){outside.push(...face);continue;}
    const cinema=x>=17&&y<3.55&&z< -9,wet=y>=3.60&&x>8&&x<17&&z<1&&z> -9;
    const base=cinema?[.43,.46,.45]:wet?[.91,.95,.95]:[1,.99,.974];
    const tint=roomTint(x,y,z,'wall');
    for(let strip=0;strip<(ny?1:cuts.length-1);strip++)for(const j of face){
      const h=ny?p.getY(j):cuts[p.getY(j)<v.y?strip:strip+1];
      const gain=ny?1:contact(h);
      pos.push(p.getX(j),h,p.getZ(j));normal.push(nx,ny,nz);
      tex.push(uv.getX(j)*2.5,ny?uv.getY(j)*2.5:h);
      color.push(gain*base[0]*tint[0],gain*base[1]*tint[1],gain*base[2]*tint[2]);
    }
  }
  if(pos.length){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
    g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
    b.geometry(g,m.wall);
  }
  if(outside.length){geometry.clearGroups();geometry.setIndex(outside);b.geometry(geometry,original);}else geometry.dispose();
}
/** The real ceiling build-up: the soffit drops 100 mm below the slab, every
 *  room keeps its own colour, and a moulded cornice closes the junction so the
 *  wall head is no longer one hard line against a raw slab. */
export const VILLA_CEILING_DROP = .10;
/** Depth into the room and drop BELOW the ceiling. A shadow pocket separates
 * the smoked-oak fillet from the plaster scoop. Its feather edge stops short
 * of the installed curtain uplights, which still supply the night wash. */
// Form the ogee from the same section around each mitre. The shoulder
// changes from convex to hollow without a hard band across the ceiling.
function scoop(){
  const out:[number,number][]=[];
  for(let i=1;i<=22;i++){
    const t=i/22,u=1-t;
    out.push([.082*u**3+3*.0955*u*u*t+3*.098*u*t*t+.165*t**3,
      .076*u**3+3*.076*u*u*t+3*.022*u*t*t+.014*t**3]);
  }
  return out;
}
const CORNICE_SECTION:Section=[[-.004,-.004],[-.004,.006],[.050,.006],
  [.052,.0064],[.0534,.0076],[.054,.010],[.054,.062],[.0546,.066],
  [.0562,.070],[.0585,.0732],[.061,.075],[.065,.0758],[.068,.076],
  [.075,.076],[.076,.0745],[.078,.0745],[.079,.076],[.082,.076],
  ...scoop(),[.179,.012],[.185,.0118],[.188,.0121],[.190,.0132],[.192,.0136],
  [.194,.0135],[.196,.0126],[.198,.0104],[.200,.009],[.207,.0075],
  [.211,.0065],[.213,.0048],[.214,.002],[.214,-.004]];
const OAK_SECTION:Section=[[-.003,0],[-.003,.101],[.016,.101],[.018,.1008],[.021,.0998],
  [.023,.0983],[.025,.096],[.026,.093],[.026,.086],[.024,.084],[.024,.081],[.026,.079],
  [.026,.074],[.025,.072],[.023,.070],[.022,.068],[.022,.035],[.0225,.033],
  [.025,.031],[.026,.029],[.026,.026],[.0248,.024],[.0248,.021],[.026,.019],
  [.026,.012],[.024,.009],[.021,0]];

/** Blend only the matching edge normals of shallow adjoining cuts. Each
 * milled face has its own six vertices; never interpolate across a flute or
 * into a cap. Mitres change the lengths of the rays, not the cross-section. */
function dressCove(g:THREE.BufferGeometry,count:number){
  const n=g.getAttribute('normal');
  const original=Array.from({length:count},(_,i)=>new THREE.Vector3().fromBufferAttribute(n,6*i));
  for(let i=0;i<count;i++){
    const j=(i+1)%count;
    const a=original[i]!,b=original[j]!;
    if(a.dot(b)<.912)continue;
    const v=a.clone().add(b).normalize();
    for(const k of [6*i+1,6*i+2,6*i+4,6*j,6*j+3,6*j+5])n.setXYZ(k,v.x,v.y,v.z);
  }
}
export interface VillaWallRun { axis:'x'|'z'; fixed:number; base:number; from:number; to:number }

/** Full-height plaster walls, grouped per line and continued across their own
 *  openings: a cornice runs over a door head, it does not stop at the jamb. */
export function villaWallRuns(): VillaWallRun[] {
  const lines=new Map<string,{axis:'x'|'z';fixed:number;base:number;spans:{from:number;to:number}[]}>();
  for(const v of VILLA_BLOCKS){
    if(v.material!=='plaster'||!v.solid||v.h<3.39||v.y>=7)continue;
    const alongX=Math.abs(v.d-.22)<1e-6, alongZ=Math.abs(v.w-.22)<1e-6;
    if(!alongX&&!alongZ)continue;
    const axis=alongX?'x':'z', fixed=alongX?v.z:v.x;
    const from=alongX?v.x-v.w/2:v.z-v.d/2, to=alongX?v.x+v.w/2:v.z+v.d/2;
    const base=v.y-v.h/2, key=base+'|'+axis+'|'+fixed.toFixed(4);
    const line=lines.get(key)??{axis,fixed,base,spans:[]};
    line.spans.push({from,to});lines.set(key,line);
  }
  const runs:VillaWallRun[]=[];
  for(const line of lines.values()){
    line.spans.sort((a,b)=>a.from-b.from);
    let current=line.spans[0]!;
    for(const span of line.spans.slice(1)){
      const bridged=VILLA_OPENING_SCHEDULE.some(o=>o.axis===line.axis&&Math.abs(o.base-line.base)<1e-6
        &&Math.abs(o.fixed-line.fixed)<1e-6&&o.from<=current.to+.06&&o.to>=span.from-.06);
      if(bridged){current={from:current.from,to:span.to};continue;}
      runs.push({axis:line.axis,fixed:line.fixed,base:line.base,from:current.from,to:current.to});
      current=span;
    }
    runs.push({axis:line.axis,fixed:line.fixed,base:line.base,from:current.from,to:current.to});
  }
  return runs;
}
/** The dropped ceiling plane of one storey, cut on every room boundary so a
 *  single cell never mixes two rooms' colour. */
function ceilingFields(base:number,runs:VillaWallRun[]){
  const fields:{x0:number;x1:number;z0:number;z1:number;y:number}[]=[];
  for(const v of VILLA_BLOCKS){
    if(v.assembly!=='storey-slab')continue;
    const soffit=v.y-v.h/2;
    if(Math.abs(soffit-3.4-base)>1e-6)continue;
    let x0=v.x-v.w/2,x1=v.x+v.w/2,z0=v.z-v.d/2,z1=v.z+v.d/2;
    const wall=(axis:'x'|'z',fixed:number,from:number,to:number)=>runs.find(r=>r.axis===axis
      &&Math.abs(r.base-base)<1e-6&&Math.abs(r.fixed-fixed)<1e-6&&r.from<to&&r.to>from);
    const west=wall('z',x0+.2,z0,z1); if(west)x0=west.fixed;
    const east=wall('z',x1-.2,z0,z1); if(east)x1=east.fixed;
    const north=wall('x',z0+.2,x0,x1); if(north)z0=north.fixed;
    const south=wall('x',z1-.2,x0,x1); if(south)z1=south.fixed;
    if(x1-x0<.02||z1-z0<.02)continue;
    const y=soffit-VILLA_CEILING_DROP, floor=Math.round(base/3.6);
    const cutX=new Set<number>([x0,x1]), cutZ=new Set<number>([z0,z1]);
    for(const room of VILLA_ROOMS){
      if(room.floor!==floor)continue;
      for(const c of [room.minX,room.maxX]) if(c>x0&&c<x1)cutX.add(c);
      for(const c of [room.minZ,room.maxZ]) if(c>z0&&c<z1)cutZ.add(c);
    }
    const xs=[...cutX].sort((a,b)=>a-b), zs=[...cutZ].sort((a,b)=>a-b);
    for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
      const ax=xs[i]!,bx=xs[i+1]!,az=zs[j]!,bz=zs[j+1]!;
      if(bx-ax<.01||bz-az<.01)continue;
      fields.push({x0:ax,x1:bx,z0:az,z1:bz,y});
    }
  }
  return fields;
}
/** One batch merges only like attributes: a finish that carries a vertex
 *  tint needs the colour channel on every piece that joins it. */
export function tintGeometry(geometry:THREE.BufferGeometry,tint:InteriorTint):THREE.BufferGeometry{
  if(geometry.getAttribute('color'))return geometry;
  const count=geometry.getAttribute('position').count;
  const rgb=new Float32Array(count*3);
  for(let i=0;i<count;i++){rgb[i*3]=tint[0];rgb[i*3+1]=tint[1];rgb[i*3+2]=tint[2];}
  geometry.setAttribute('color',new THREE.BufferAttribute(rgb,3));
  return geometry;
}

/** Split the moulding only where a transverse wall reaches THIS side. Cut
 * both pieces to the same 45° bisector so a corner has no coplanar overlap. */
function crownRun(b:VillaModelBuilder,m:RoomFinishes,run:VillaWallRun,side:number,runs:VillaWallRun[]){
  const alongX=run.axis==='x', face=run.fixed+side*.11;
  const joints=runs.filter(r=>r.axis!==run.axis&&Math.abs(run.base-r.base)<1e-5&&
    r.fixed>=run.from-.001&&r.fixed<=run.to+.001&&r.from<=face&&r.to>=face).map(r=>r.fixed);
  const stops=[run.from,...joints.filter(c=>c>run.from+.001&&c<run.to-.001),run.to].sort((a,b)=>a-b);
  for(let k=1;k<stops.length;k++){
    const from=stops[k-1],to=stops[k],mid=(from+to)/2,span=to-from;
    if(span<.66)continue;
    const start=joints.some(c=>Math.abs(c-from)<.001),end=joints.some(c=>Math.abs(c-to)<.001);
    const x=alongX?mid:face,z=alongX?face:mid;
    if(!insideOccupiedFabric(x,run.base+1.7,z)||x>VILLA_EAST_WALL.inner)continue;
    const tint=roomTint(x,run.base+1.7,z,'ceiling');
    for(const profile of [CORNICE_SECTION,OAK_SECTION]){
      const oak=profile===OAK_SECTION;
      const section:Section=profile.map(([d,drop])=>[side*d,-drop]);
      const g=millSection(run.axis,span,section,start&&end?'socketed':'closed');
      dressCove(g,section.length);
      const p=g.getAttribute('position'),uv=g.getAttribute('uv'),rgb=new Float32Array(p.count*3);
      for(let j=0;j<p.count;j++){
        const d=side*(alongX?p.getZ(j):p.getX(j)),s=alongX?p.getX(j):p.getZ(j);
        const cut=s<0?(start ? .11+d : 0):(end ? -.11-d : 0);
        if(alongX)p.setX(j,s+cut);else p.setZ(j,s+cut);
        if(oak){
          const shade=.44+.49*THREE.MathUtils.smoothstep(-p.getY(j),.012,.094);
          if(j<section.length*6)uv.setXY(j,(mid+s+cut)/1.8,uv.getY(j)*2.5/.18);
          rgb.set([shade,shade*.81,shade*.59],j*3);
        }else{
          // The pocket sees very little sky. The rounded arris catches the
          // diffuse wash and fades back into the untouched central field.
          const gain=.31+.76*THREE.MathUtils.smoothstep(d,.053,.068)
            -.24*THREE.MathUtils.smoothstep(d,.077,.108)+.17*THREE.MathUtils.smoothstep(d,.108,.191);
          if(j<section.length*6)uv.setXY(j,(mid+s+cut)/2.5,uv.getY(j));
          rgb.set([tint[0]*gain,tint[1]*gain,tint[2]*gain],j*3);
        }
      }
      g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
      b.geometry(g,oak?m.board:m.ceiling,[x,run.base+3.4-VILLA_CEILING_DROP,z]);
    }
  }
}
/** Build the dropped ceiling and the cornice that closes it. The slab soffit
 *  stays as the plenum backing; nothing is drawn twice in the same place. */
export function fitCeiling(b:VillaModelBuilder,m:RoomFinishes){
  const runs=villaWallRuns();
  for(const base of [0,3.6]){
    for(const f of ceilingFields(base,runs)){
      const tint=roomTint((f.x0+f.x1)/2,f.y,(f.z0+f.z1)/2,'ceiling');
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute([f.x0,f.y,f.z0, f.x1,f.y,f.z0, f.x1,f.y,f.z1, f.x0,f.y,f.z1],3));
      g.setAttribute('normal',new THREE.Float32BufferAttribute([0,-1,0, 0,-1,0, 0,-1,0, 0,-1,0],3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute([f.x0,f.z0, f.x1,f.z0, f.x1,f.z1, f.x0,f.z1],2));
      g.setAttribute('color',new THREE.Float32BufferAttribute([...tint,...tint,...tint,...tint],3));
      g.setIndex([0,1,2,0,2,3]);
      b.geometry(g,m.ceiling);
    }
  }
  // Join only the two inhabited storeys, never the adjoining garage.
  const rooms=runs.filter(r=>r.axis==='x'?r.from<VILLA_EAST_WALL.inner-.01:r.fixed<=VILLA_EAST_WALL.inner);
  for(const run of rooms)for(const side of [-1,1])crownRun(b,m,run,side,rooms);
}
/** Wainscot runs on the room side of a wall. Each run stops short of every
 *  opening, so no dado crosses a window, a door or its approach. */
const DADO_RUNS: readonly {x:number;y:number;z:number;w:number;h:number;yaw:number}[] = [
  // ground floor
  {x:-13.10, y:.007, z:8.878, w:2.20, h:1.15, yaw:Math.PI},   // living room, south pier
  {x:-3.00, y:.007, z:8.878, w:3.00, h:1.15, yaw:Math.PI},     // living room, south pier (full solid band to the hall door)
  // The living room's west wall carries a real pool-garden door and two
  // windows: no continuous dado band survives there, so the run moved to the
  // south wall's west return, which meets the west return at the corner.
  {x:-23.63, y:.007, z:8.878, w:0.86, h:1.15, yaw:Math.PI},   // living room, south wall, west return
  {x:-24.088, y:.007, z:8.50, w:1.00, h:1.15, yaw:Math.PI/2},  // living room, west return
  {x:-11.500, y:.007, z:-8.878, w:5.60, h:1.15, yaw:0},       // dining, north wall (dining side), clear of the tea room's switch return
  // first floor
  {x:-12.50, y:3.607, z:-18.078, w:3.00, h:1.15, yaw:0},       // guest room, north wall
  {x:12.50, y:3.607, z:-9.122, w:9.00, h:1.15, yaw:Math.PI},   // study, south wall
  {x:18.25, y:3.607, z:8.878, w:2.50, h:1.15, yaw:Math.PI},    // reading hall, south wall
  {x:17.122, y:3.607, z:8.25, w:1.50, h:1.15, yaw:Math.PI/2},  // reading hall, west return
  {x:2.50, y:3.607, z:-18.078, w:11.00, h:1.20, yaw:0},        // gallery, north wall
  {x:16.00, y:3.607, z:8.878, w:2.00, h:1.15, yaw:Math.PI},    // gallery, south wall
];
/** Planed oak. Develop UVs around the full bead, including the end-grain
 * faces. Projecting X onto the vertical edge would collapse its slope chart.
 * The two narrow passes in the profile are a quirk and a round, in metres. */
function mould(axis:'x'|'y',length:number,section:Section,piece:number,open=false){
  const g=millSection(axis,length,section,open?'socketed':'closed');
  dressCove(g,section.length);
  const uv=g.getAttribute('uv'),p=g.getAttribute('position');
  const u=sample01(piece,265),v=sample01(piece,8);
  for(let i=0;i<uv.count;i++){
    if(i<section.length*6){
      uv.setXY(i,u+uv.getX(i)*2.5/1.8,v+uv.getY(i)*2.5/.18);
    }else{
      uv.setXY(i,u+(axis==='x'?p.getY(i):p.getX(i))/.18,v+p.getZ(i)/.18);
    }
  }
  return g;
}

const BOLECTION:Section=[
  [-.003,-.037],[.026,-.037],[.028,-.036],[.029,-.034],[.029,-.0325],[.027,-.0315],
  [.027,-.030],[.029,-.0285],[.0305,-.027],[.032,-.026],[.035,-.0245],
  [.038,-.024],[.039,-.024],[.039,-.022],[.0375,-.021],[.0375,-.020],
  [.0405,-.019],[.042,-.0182],[.0438,-.0164],[.0447,-.0145],[.045,-.0125],
  [.045,-.009],[.0448,-.007],[.0443,-.005],[.0432,-.003],[.041,-.0013],
  [.038,-.0004],[.035,0],[-.003,0],
];
const PLANTED_BEAD:Section=[[-.013,0],[.013,0],[.013,.019],[.0127,.0205],[.012,.0215],
  [.0106,.0222],[.009,.0225],[.008,.0223],[.0071,.0216],[.0064,.0216],
  [.0061,.0229],[.0052,.0244],[.0038,.0258],[.002,.0267],[0,.027],
  [-.002,.0267],[-.0038,.0258],[-.0052,.0244],[-.0061,.0229],[-.0064,.0216],
  [-.0071,.0216],[-.008,.0223],[-.009,.0225],[-.0106,.0222],[-.012,.0215],[-.0127,.0205],[-.013,.019]];

/** Cap mitres meet on the diagonal across the entire profile. The moulding
 * stops at the same wall return even where the plaster extends behind it.
 * A loose end has a full cap showing end grain, never an open sweep. */
function capRail(w:number,piece:number,cut:number){
  const g=mould('x',w+.042,BOLECTION,piece);
  if(!cut)return g;
  const p=g.getAttribute('position'),uv=g.getAttribute('uv');
  for(let j=0;j<p.count;j++){
    const x=p.getX(j);
    if(x*cut<=0)continue;
    const actual=cut-Math.sign(cut)*p.getZ(j);
    p.setX(j,actual);
    if(j<BOLECTION.length*6)uv.setX(j,uv.getX(j)+(actual-x)/1.8);
  }
  // Both rails already meet. No two coplanar end caps inside the join.
  const indices:number[]=[];
  for(let i=0;i<p.count;i+=3){
    if(i<BOLECTION.length*6||cut*p.getX(i)<0)indices.push(i,i+1,i+2);
  }
  g.setIndex(indices);return g;
}

function reedBoard(width:number,height:number,piece:number){
  const x=width/2-.0018;
  const lip:Section=[[x,0],[x,.009],[x-.0003,.0105],[x-.0011,.0118],
    [x-.0024,.0126],[x-.0036,.0128],[x-.0042,.0132],[x-.0042,.0141],
    [x-.0046,.0153],[x-.0054,.0161],[x-.0066,.0168],[x-.008,.017]];
  const g=mould('y',height,[...lip,...[...lip].reverse().map(([a,b])=>[-a,b] as const)],piece,true);
  const p=g.getAttribute('position'),rgb=new Float32Array(p.count*3);
  const tone=.85+.14*sample01(piece,77);
  for(let j=0;j<p.count;j++){
    const v=tone*(.613+.387*THREE.MathUtils.smoothstep(p.getZ(j),.009,.017));
    rgb.set([v,v*.99,v*.96],3*j);
  }
  g.setAttribute('color',new THREE.BufferAttribute(rgb,3));return g;
}

/** Three sage mineral fields above the bed dado. The oak beads sit 27 mm
 * proud of the wall, behind the curved headboard and clear of the mirror. */
function bedWall(b:VillaModelBuilder,m:RoomFinishes){
  const bed=VILLA_BEDROOM_LAYOUT.master.bed;
  const half=bed.width/2+.225, edge=half+.77, height=1.86;
  b.at(bed.x,4.893+height/2,.11,0,()=>{
    for(const [left,right] of [[-edge,-half],[-half,half],[half,edge]]){
      const w=(right-left)/2-.013;
      const field=millSection('y',height,[[-w,0],[w,0],[w,.012],[w-.008,.018],[-w+.008,.018],[-w,.012]]);
      b.geometry(tintGeometry(field,left===-half?[.42,.465,.36]:[.51,.53,.42]),m.wall,[(left+right)/2,0,0]);
    }
    for(const x of [-edge,-half,half,edge]){
      b.geometry(tintGeometry(mould('y',height,PLANTED_BEAD,Math.round(x*256)),[.78,.62,.48]),m.board,[x,0,0]);
    }
    b.geometry(mould('x',2*edge+.026,[[0,0],[.024,0],[.0255,.001],[.026,.003],[.026,.006],[.024,.008],[.022,.009],[.022,.013],[.021,.016],[.019,.018],[0,.018]],174),m.rail,[0,height/2,0]);
  });
}
/** No wall cells across a window, threshold, hinge sweep or switch. Real lining and
 * rails only at the backs of installed furniture; the eastern empty hall stays empty. */
export function fitRoomLining(b:VillaModelBuilder,m:RoomFinishes){
  const hardware=plateStock();
  let pour=0;
  const glazed=(x:number,y:number,z:number,yaw:number,w:number,h:number)=>b.at(x,y,z,yaw,()=>{
    // Press the fine joint to 1.75–2.95 mm below the fired faces.
    // The back remains flush with the original substrate at -4 mm.
    b.box(0,h/2,.002775,w,h,.01355,m.ceramicJoint,0);
    // Keep the indexed shoulders per wall for room culling. An expanded
    // full-house batch would repeat every smooth ring six times.
    const g=wetWallPanel(w,h,pour++);
    g.translate(0,0,.004).rotateY(yaw).translate(x,y,z);
    const mesh=new THREE.Mesh(g,m.tile);
    mesh.name='bath / fired slip '+pour;
    mesh.castShadow=true;mesh.receiveShadow=true;b.root.add(mesh);
    b.geometry(millSection('x',w,[[-.001,-.008],[.010,-.008],[.012,-.00765],[.013,-.007],
      [.0136,-.006],[.014,-.004],[.014,-.003],[.0138,-.0017],[.0131,-.0008],[.012,0],[-.001,0]]),
      hardware.bronze,[0,h+.007,.001]);
  });
  glazed(12.5,3.609,-8.883,0,8.75,2.46);glazed(16.885,3.609,-6.71,-Math.PI/2,4.3,2.46);
  // Water-resistant lining also returns to the corner behind the two actual basins.
  glazed(-8.47,3.609,-8.882,0,8.79,1.42);
  // Tongue and groove lower wall, with a planted bolection cap and returned ends.
  // Wood is split into individually cut panels; the gaps see the wall backing.
  let timber=0;
  const dado=(x:number,y:number,z:number,w:number,h:number,yaw:number)=>b.at(x,y,z,yaw,()=>{
    b.box(0,h/2,-.002,w,h,.010,m.reveals,0);const count=Math.ceil(w/.197),pw=w/count;
    for(let i=0;i<count;i++){
      b.geometry(reedBoard(pw,h,++timber),m.board,[-w/2+(i+.5)*pw,h/2,.002]);
    }
    // West lounge and reading corners meet at the surveyed plaster planes.
    // Side returns have negative local X toward the corner. South walls
    // have positive local X there. A zero value leaves both ends capped.
    const corner=x===-23.63?x+24.088:x===18.25?x-17.122:yaw===Math.PI/2?z-8.878:0;
    b.geometry(capRail(w,++timber,corner),m.rail,[0,h+.016,0]);
  });
  dado(-18.49,3.607,.123,5.06,1.27,0);       // head of master bed, stopping short of the fitted wardrobe
  bedWall(b,m);
  dado(-10.50,3.607,-9.125,7.32,1.12,Math.PI); // quiet guest sitting area
  for(const run of DADO_RUNS)dado(run.x,run.y,run.z,run.w,run.h,run.yaw);
  // Standard socket/switch faces are 86mm, not switches big enough to live on the floor.
  // Stations are held to solid doorway returns rather than floating by an approximate room centre.
  const switchFace=(x:number,y:number,z:number,yaw:number)=>b.at(x,y,z,yaw,()=>fitSwitchPlate(b,hardware));
  // The seated rim overlaps the plaster by 0.4 mm. At the lounge the
  // 86 mm plate clears the 1.173 m rail by 59 mm at its lower corner.
  switchFace(-1.77,1.275,8.89,Math.PI);switchFace(-14.73,1.13,-9.11,Math.PI);
  switchFace(-4.11,4.73,4.05,-Math.PI/2);switchFace(23.23,4.73,-8.89,0);
  // Small tactile return controls on the dry sides only: when the leaves park,
  // the hall visitor sees masonry here, not the finger cups on its other side.
  for (const which of BATH_DOOR_IDS) {
    const p=bathHallPlate(which);
    b.at(p.x,p.y,p.z,p.outward*Math.PI/2,()=>{
      b.box(0,0,.002,.065,.126,.004,m.reveals,.002);
      b.box(0,0,.007,.050,.096,p.depth-.004,m.ceramicJoint,.003);
      for(const y of [-.007,.007]) b.box(0,y,p.depth+.0006,.029,.002,.0012,hardware.bronze,.0005);
    });
  }
}
