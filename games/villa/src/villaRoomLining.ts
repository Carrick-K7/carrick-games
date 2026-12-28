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
    reveals:villaMaterial('#726b61',.91), tile:villaMaterial('#c5d1c1',.32),ceramicJoint:villaMaterial('#b9b6a7',.91)};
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
/** Full-height ceramic jamb/tile relief: a tiny rolled shoulder and lowered grout bed,
 * instead of an image containing its own fictitious joints or a raised grout wire grid. */
export function wetWallPanel(w:number,h:number){
  const xyz:number[]=[],uv:number[]=[],color:number[]=[];const nx=Math.round(w/.24),ny=Math.round(h/.39),pw=w/nx,ph=h/ny;
  for(let iz=0;iz<ny;iz++)for(let ix=0;ix<nx;ix++){
    const x=-w/2+ix*pw,y=iz*ph,v=.88+.12*sample01(ix,iz+34), tint=.981+.04*sample01(ix,iz+16),gap=.0017;
    const rect=(e:number,depth:number)=>[[x+e,y+e,depth],[x+pw-e,y+e,depth],[x+pw-e,y+ph-e,depth],[x+e,y+ph-e,depth]];
    const a=rect(gap,.002),z=rect(gap+.0028,.0073+.0012*sample01(ix,iz+155));
    const tri=(u:number[],q:number[],s:number[],f:number)=>{for(const p of [u,q,s]){xyz.push(...p);uv.push(p[0]!,p[1]!);color.push(v*f*tint,v*f,v*f/tint);}};
    tri(z[0]!,z[1]!,z[2]!,1);tri(z[2]!,z[3]!,z[0]!,1);
    for(let i=0;i<4;i++){const j=(i+1)%4;tri(a[i]!,a[j]!,z[j]!,.95);tri(a[i]!,z[j]!,z[i]!,.95);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));g.computeVertexNormals();return g;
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
    const bead:Section=[[-.013,0],[.013,0],[.013,.021],[.008,.027],[-.008,.027],[-.013,.021]];
    for(const x of [-edge,-half,half,edge]){
      b.geometry(tintGeometry(millSection('y',height,bead),[.78,.62,.48]),m.board,[x,0,0]);
    }
    b.geometry(millSection('x',2*edge+.026,[[0,0],[.026,0],[.021,.018],[0,.018]]),m.rail,[0,height/2,0]);
  });
}
/** No wall cells across a window, threshold, hinge sweep or switch. Real lining and
 * rails only at the backs of installed furniture; the eastern empty hall stays empty. */
export function fitRoomLining(b:VillaModelBuilder,m:RoomFinishes){
  m.tile.name='inside/celadon-glaze';m.tile.vertexColors=true;
  const glazed=(x:number,y:number,z:number,yaw:number,w:number,h:number)=>b.at(x,y,z,yaw,()=>{
    b.box(0,h/2,0,w,h,.008,m.ceramicJoint,0);b.geometry(wetWallPanel(w,h),m.tile,[0,0,.004]);
    b.geometry(millSection('x',w,[[0,-.008],[.011,-.008],[.014,-.005],[.014,0],[0,0]]),m.rail,[0,h+.007,.001]);
  });
  glazed(12.5,3.609,-8.883,0,8.75,2.46);glazed(16.885,3.609,-6.71,-Math.PI/2,4.3,2.46);
  // Water-resistant lining also returns to the corner behind the two actual basins.
  glazed(-8.47,3.609,-8.882,0,8.79,1.42);
  // Tongue and groove lower wall, with a planted bolection cap and returned ends.
  // Wood is split into individually cut panels; the gaps see the wall backing.
  const dado=(x:number,y:number,z:number,w:number,h:number,yaw:number)=>b.at(x,y,z,yaw,()=>{
    b.box(0,h/2,-.002,w,h,.010,m.reveals,0);const count=Math.ceil(w/.197),pw=w/count;
    for(let i=0;i<count;i++){
      const left=-pw/2+.0018,right=pw/2-.0018;
      const g=millSection('y',h,[[left,0],[right,0],[right,.012],[right-.003,.017],[left+.003,.017],[left,.012]],'socketed'),p=g.getAttribute('position'),uv=g.getAttribute('uv'),rgb=new Float32Array(p.count*3),tone=.85+.14*sample01(i,77);
      for(let j=0;j<p.count;j++){uv.setXY(j,p.getY(j)/1.8+sample01(i,9),p.getX(j)/.18+sample01(i,5));rgb.set([tone,tone*.99,tone*.96],j*3);}
      g.setAttribute('color',new THREE.BufferAttribute(rgb,3));b.geometry(g,m.board,[-w/2+(i+.5)*pw,h/2,.002]);
    }
    b.geometry(millSection('x',w+.042,[[-.003,-.037],[.028,-.037],[.030,-.030],[.043,-.020],[.045,-.008],[.042,0],[-.003,0]]),m.rail,[0,h+.016,.000]);
  });
  dado(-18.49,3.607,.123,5.06,1.27,0);       // head of master bed, stopping short of the fitted wardrobe
  bedWall(b,m);
  dado(-10.50,3.607,-9.125,7.32,1.12,Math.PI); // quiet guest sitting area
  for(const run of DADO_RUNS)dado(run.x,run.y,run.z,run.w,run.h,run.yaw);
  // Standard socket/switch faces are 86mm, not switches big enough to live on the floor.
  // Stations are held to solid doorway returns rather than floating by an approximate room centre.
  const switchFace=(x:number,y:number,z:number,yaw:number)=>b.at(x,y,z,yaw,()=>{
    b.box(0,0,.002,.086,.086,.007,m.rail,.002);b.box(0,0,.007,.060,.055,.005,m.reveals,0);
    b.box(0,-.001,.009,.051,.046,.005,m.ceramicJoint,.001);
  });
  switchFace(-1.77,1.13,8.882,Math.PI);switchFace(-14.73,1.13,-9.111,Math.PI); // seated on the tea doorway's east plaster return
  switchFace(-4.12,4.73,4.05,-Math.PI/2);switchFace(23.23,4.73,-8.88,0);
  // Small tactile return controls on the dry sides only: when the leaves park,
  // the hall visitor sees masonry here, not the finger cups on its other side.
  for (const which of BATH_DOOR_IDS) {
    const p=bathHallPlate(which);
    b.at(p.x,p.y,p.z,p.outward*Math.PI/2,()=>{
      b.box(0,0,.002,.065,.126,.004,m.reveals,.002);
      b.box(0,0,.007,.050,.096,p.depth-.004,m.ceramicJoint,.003);
      for(const y of [-.007,.007]) b.box(0,y,p.depth+.0006,.029,.002,.0012,m.rail,.0005);
    });
  }
}
