import * as THREE from 'three';
import { millSection, type Section } from './villaArchitecturalStock.js';
import type { VillaModelBuilder } from './villaModel.js';
import { sample01, stoneTint } from './villaWeatheredFinish.js';
import { STOREY, VILLA_BLOCKS, type VillaBlock } from './villaWorld.js';
import { VILLA_WEST_WALL as W, VILLA_EAST_WALL as E, VILLA_NORTH_WALL as N,
  VILLA_SOUTH_WALL as S, VILLA_GARAGE_EXTENT as G } from './villaEstateLayout.js';

type Facing={fixed:number, x:boolean, sign:1|-1, start:number, end:number, pavilion?:boolean};
type Point=[number,number,number];
const fronts:Facing[]=[
  {x:true,fixed:S.inner,sign:1,start:W.inner,end:E.inner},
  {x:true,fixed:N.inner,sign:-1,start:W.inner,end:E.inner-.111},
  {x:false,fixed:W.inner,sign:-1,start:N.inner,end:S.inner},
  {x:false,fixed:E.inner,sign:1,start:G.maxZ+.111,end:S.inner},
  {x:false,fixed:-1.15,sign:-1,start:-14.3,end:1.25,pavilion:true},
  {x:false,fixed:3.27,sign:1,start:-14.3,end:1.25,pavilion:true},
  {x:true,fixed:-14.3,sign:-1,start:-1.15,end:3.27,pavilion:true},
];
const dividers=[.178,.744,1.308,1.872,2.436,3,3.328];
const seam=.0021, bevel=.0026;
// The oak slab used to continue 51 mm outside the splash course. Wrap
// the supporting slab edge too. The opening has its own bronze threshold.
const sole:Section=[[.109,.004],[.195,.004],[.209,.001],[.214,-.006],
  [.214,-.047],[.21,-.052],[.203,-.052],[.199,-.037],[.192,-.037],
  [.192,-.068],[.156,-.068],[.156,-.039],[.109,-.039]];

function panel(v:VillaBlock,f:Facing){
  const center=f.x?v.x:v.z, length=f.x?v.w:v.d;
  const fixed=f.x?v.z:v.x;
  if(v.material!=='plaster'||(v.y>=7)!==!!f.pavilion||fixed!==f.fixed||(f.x?v.d:v.w)!==.22)return;
  const start=Math.max(f.start,center-length/2),end=Math.min(f.end,center+length/2);
  if(end-start<.01)return;
  const dir=f.x?f.sign:-f.sign;
  const left=dir>0?start:-end,right=dir>0?end:-start;
  const corner=(u:number)=>f.pavilion?(Math.abs(u-f.start)<1e-5||f.x&&Math.abs(u-f.end)<1e-5):f.x?Math.min(Math.abs(u-W.inner),Math.abs(u-E.inner))<1e-5:
    Math.min(Math.abs(u-N.inner),Math.abs(u-S.inner))<1e-5;
  const base=f.pavilion?STOREY*2:v.y>STOREY?STOREY:0;
  const high=v.y+v.h/2-base;
  return {left,right,base,lo:v.y-v.h/2-base,hi:high<.34?.265:high,
    west:corner(dir*left),east:corner(dir*right)};
}

/** Panels are mitred on adjoining elevations. Their exposed 26 mm returns
 * turn through the grain. At each bed the bevel rolls into a 4.2 mm joint
 * with a darker bedding plane 16 mm behind. Keep the opaque structural
 * wall intact for visibility, and off the sheltered garage wall. */
export function faceVillaStone(b:VillaModelBuilder,m:THREE.MeshStandardMaterial){
  for(const [index,f] of fronts.entries()){
    const xyz:number[]=[],uv:number[]=[],colors:number[]=[];
    const yaw=f.x?(f.sign===1?0:Math.PI):f.sign*Math.PI*.5;
    for(const [i,v] of VILLA_BLOCKS.entries()){
      const face=panel(v,f);
      if(!face)continue;
      const {base,left,right,hi,lo,west,east}=face;
      const across=right-left;
      const unit=Math.ceil(across/1.91);
      const seed=17*i+43*index;
      if(Math.abs(lo)<1e-5&&base===0){
        const g=millSection('x',across,sole);
        const pos=g.getAttribute('position'),uv=g.getAttribute('uv');
        for(let j=0;j<pos.count;j++){
          const a=pos.getX(j),z=pos.getZ(j);
          pos.setX(j,a+(a>0&&east?z:a<0&&west?-z:0));
          uv.setXY(j,uv.getX(j)+.81*sample01(i,922),uv.getY(j)*2+.9*sample01(i,76));
        }
        g.computeVertexNormals();
        b.at(f.x?0:f.fixed,0,f.x?f.fixed:0,yaw,()=>{
          b.geometry(stoneTint(g,seed,j=>.76+pos.getY(j)*4.1),m,[(left+right)/2,0,0]);
        });
      }
      for(let row=0;row<dividers.length-1;row++){
        const bottom=Math.max(lo,dividers[row]!),top=Math.min(hi,dividers[row+1]!);
        if(top-bottom<.017)continue;
        const offset=row%2===1&&unit>1?.5:0;
        const count=unit+2*offset;
        for(let c=0;c<count;c++){
          const x0=Math.max(left,left+(c-offset)*across/unit);
          const x1=Math.min(right,left+(c+1-offset)*across/unit);
          const course=row*23+c, hue=sample01(seed,course)-.5;
          const u0=sample01(seed+353,course),v0=sample01(seed+89,course);
          const tint=.955+.067*sample01(seed-7357,course);
          // Every dressed face uses identical physical chart scale. On a
          // return add the depth as an unfolded length on the corresponding axis.
          function quad(points:Point[],side:number,gain:number){
            for(const k of [0,1,2,0,2,3]){
              const [x,y,z]=points[k]!;
              const t=.136-z;
              const s=x+(side===1?t:side===3?-t:0);
              const h=y+(side===2?t:side===0?-t:0);
              xyz.push(x,base+y,z);
              uv.push(u0+(s-x0)/2.56,v0+(h-bottom)/1.28);
              const deep=side<0?1:1-.45*THREE.MathUtils.smoothstep(t,.003,.017);
              const p=tint*deep*gain;
              colors.push(p*(1+.043*hue),p,p*(1-.056*hue));
            }
          }
          const ring=(inset:number,z:number):Point[]=>{
            const a=x0+(c===0&&west?-z:inset),d=x1+(c===count-1&&east?z:-inset);
            return [[a,bottom+inset,z],[d,bottom+inset,z],[d,top-inset,z],[a,top-inset,z]];
          };
          // A continuous bed, a vertical edge and two facets of eased arris.
          quad(ring(0,.120),-1,.46);
          const rings=[ring(seam,.1098),ring(seam,.1334),
            ring(seam+.00097,.13538),ring(seam+bevel,.136)];
          quad(rings[3]!, -1,1);
          for(let side=0;side<4;side++){
            // Adjacent mitres share one internal cut. No duplicated triangles
            // in the diagonal seam. The stone faces meet exactly at the arris.
            if((side===3&&c===0&&west)||(side===1&&c===count-1&&east))continue;
            const next=(side+1)%4;
            for(let level=1;level<rings.length;level++){
              const a=rings[level-1]!,d=rings[level]!;
              quad([a[side]!,a[next]!,d[next]!,d[side]!],side,level===1?.85:1);
            }
          }
        }
      }
    }
    if(!xyz.length)continue;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    b.geometry(g,m,[f.x?0:f.fixed,0,f.x?f.fixed:0],[0,yaw,0]);
  }
}
