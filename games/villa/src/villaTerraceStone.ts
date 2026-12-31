import * as THREE from 'three';
import { millSection, type Section } from './villaArchitecturalStock.js';
import { courseSurface } from './villaFloorFinish.js';
import { dressTimber, dressedCourses, sample01, stoneTint } from './villaWeatheredFinish.js';
import type { VillaModelBuilder } from './villaModel.js';
import type { VillaBlock } from './villaWorld.js';

const balcony={west:-11.365,east:1.365,south:11.365,north:9.13};
const roof={west:-24.065,east:28.065,south:8.865,north:-18.065};
const half=.024;

/** The slots are removed from the flags before running the bronze lips.
 * Both upper decks keep the same bedding datum over the original substrate. */
export function paveTerrace(b:VillaModelBuilder,v:VillaBlock,top:number,stone:THREE.Material){
  const {west,east,south,north}=v.assembly==='balcony-slab'?balcony:roof;
  const x0=v.x-v.w/2,x1=x0+v.w,z0=v.z-v.d/2,z1=z0+v.d;
  const length=1.48,pitch=.78;
  function course(a:number,c:number,d:number,e:number){
    const left=Math.max(a,x0),right=Math.min(c,x1),far=Math.max(d,z0),near=Math.min(e,z1);
    if(right-left<.003||near-far<.003)return;
    const g=courseSurface((right+left)/2,top,(near+far)/2,right-left,near-far,length,pitch,.007,.005);
    if(!g.getAttribute('position').count){g.dispose();return;}
    dressedCourses(g,length,pitch,top,(x,z)=>Math.exp(-Math.min(Math.abs(x-west),Math.abs(x-east),
      Math.abs(z-north),Math.abs(z-south))/.061));
    const uv=g.getAttribute('uv'),colors=g.getAttribute('color');
    for(let k=0;k<uv.count;k++){
      uv.setXY(k,uv.getX(k)*2.5/2.56,uv.getY(k)*2.5/1.28);
      colors.setXYZ(k,colors.getX(k)*1.08,colors.getY(k)*1.11,colors.getZ(k)*1.14);
    }
    b.geometry(g,stone);
  }
  course(x0,x1,z0,north-half);
  course(x0,x1,south+half,z1);
  course(x0,west-half,north-half,south+half);
  course(east+half,x1,north-half,south+half);
  if(v.assembly==='balcony-slab'){
    // The landing replaces the first row of flags directly outside the
    // bedroom. The bronze threshold bridges the existing linear drain.
    course(west+half,-8.55,north+half,9.634);
    course(-6.15,east-half,north+half,9.634);
    course(west+half,east-half,9.634,south-half);
    bedroomLanding(b,stone,top,north+half);
  }else course(west+half,east-half,north+half,south-half);
}

const fold:Section=[[.005,-.007],[.005,-.0017],[.0064,-.0003],[.022,-.0003],
  [.024,-.002],[.024,-.008],[.021,-.008],[.020,-.004],[.008,-.004],[.008,-.007]];
const returnStrip:Section=[[-.005,-.186],[.003,-.186],[.008,-.19],[.008,-.195],[.014,-.199],[.014,-.206],
  [.010,-.21],[-.001,-.208],[-.004,-.202],[-.014,-.202],[-.016,-.192]];
const frame:Section=[[0,-.009],[.018,-.009],[.024,-.015],[.024,-.145],[.017,-.153],
  [.005,-.153],[.004,-.173],[-.003,-.173],[-.003,-.009]];
const rim:Section=[[-.008,-.011],[-.006,-.001],[.018,-.001],[.026,-.006],[.026,-.019],[.016,-.021],[.012,-.009]];
const metalEdge:Section=[[-.003,-.181],[.007,-.181],[.011,-.174],[.011,-.16],[-.003,-.16]];

export function fitTerraceDrains(b:VillaModelBuilder,stone:THREE.Material,metal:THREE.Material,dark:THREE.Material){
  for(const field of [roof,balcony]){
    const {west,east,south,north}=field,small=field===balcony,top=small?3.6:7.2;
    for(let side=0;side<4;side++){
      const across=side%2===0;
      const width=across?east-west:south-north;
      const x=across?(west+east)/2:side===1?east:west;
      const z=across?side===0?south:north:(south+north)/2;
      b.at(x,top,z,side*Math.PI/2,()=>{
        const span=width+(across?2*half:-2*half);
        b.box(0,-.0073,0,span,.0013,half*2,dark,0);
        for(const sign of [-1,1]){
          // Miter both lips so the open 10 mm slot continues around the turn.
          const g=millSection('x',width,fold.map(([r,y])=>[r*sign,y]),'socketed');
          const p=g.getAttribute('position');
          for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)+Math.sign(p.getX(i))*p.getZ(i));
          g.computeVertexNormals(); b.geometry(g,metal);
        }
        // Lift-out combs over the two branch inlets at each corner.
        for(const sign of [-1,1]){
          for(let j=0;j<13;j++){
            const along=sign*(width/2-.095-j*.014);
            b.box(along,-.002,0,.0045,.0025,.013,metal,0);
          }
        }
      });
    }
  }
  // The projecting loggia has a continuous turned-under drip, separate from
  // the return of the stone veneer. Its two end cheeks stop at the house.
  for(const side of [0,1,3]){
    const width=side===0?13:2.374;
    b.at(side===0?-5:side===1?1.5:-11.5,3.6,side===0?11.5:10.313,side*Math.PI/2,()=>{
      const count=Math.ceil(width/1.57),step=width/count;
      function edge(section:Section,m:THREE.Material,a=-width/2,d=width/2,index=0){
        const g=millSection('x',d-a,section);
        const p=g.getAttribute('position'),uv=g.getAttribute('uv');
        for(let j=0;j<p.count;j++){
          const u=p.getX(j)+(a+d)/2;
          const corner=Math.abs(u)>width/2-.0001&&(side===0||side===1&&u<0||side===3&&u>0);
          p.setX(j,u+(corner?Math.sign(u)*p.getZ(j):0));
          uv.setXY(j,uv.getX(j)*2.5/2.56+sample01(index,43),uv.getY(j)*2.5/1.28+sample01(index,14));
        }
        g.computeVertexNormals();
        b.geometry(m===stone?stoneTint(g,index+250,j=>.96-Math.max(0,-p.getY(j)-.13)*4):g,m);
      }
      edge(returnStrip,metal);edge(metalEdge,metal);edge(rim,metal);
      for(let j=0;j<count;j++){
        const u=-width/2+step*j;
        edge(frame,stone,u+(j?.002:0),u+step-(j===count-1?0:.002),j+side*31);
      }
    });
  }
}

/** Back-vented soffit under the main balcony. Stagger joints and keep the
 * dark liner above the open seams. Leave the folded entrance canopy free. */
export function lineLoggia(b:VillaModelBuilder,cedar:THREE.Material,dark:THREE.Material){
  const pitch=2.15/15,edge=pitch/2-.0017;
  const board:Section=[[-edge,0],[edge,0],[edge,-.010],[edge-.0021,-.012],
    [-edge+.0021,-.012],[-edge,-.010]];
  b.box(-5,3.399,10.40,12.96,.0015,2.15,dark,0);
  for(let i=0;i<15;i++) {
    const z=9.325+pitch*(i+.5);
    const ends=[-11.48,-8.61+Math.sin(i*2.64)*.59,-5.24+Math.cos(i*1.85)*.63,
      -1.97+Math.cos(i*1.6)*.65,1.48];
    for(let j=1;j<ends.length;j++) {
      const a=ends[j-1]!,d=ends[j]!;
      b.geometry(dressTimber(millSection('x',d-a-.003,board),'x',i*31+j,()=>1.44),
        cedar,[(a+d)/2,3.398,z]);
    }
  }
}

/** Four honed stones. Brush across the bedding at the doorway, leaving
 * fine broken highlights in the grooves. Heights remain below the original
 * walking plane and the open side of each kerf drains to a real joint. */
function bedroomLanding(b:VillaModelBuilder,stone:THREE.Material,top:number,north:number){
  const edge:[number,number][]=[[.002,-.0083],[.002,-.0031],[.005,0]];
  for(let i=0;i<7;i++){
    const centre=.102+i*.052;
    edge.push([centre-.0041,0],[centre-.0028,-.0012],[centre-.0021,-.00165],
      [centre+.0021,-.00165],[centre+.0028,-.0012],[centre+.0041,0]);
  }
  edge.push([.474,0],[.478,-.0031],[.478,-.0083]);
  for(let i=0;i<4;i++){
    const g=millSection('x',.596,edge);
    const p=g.getAttribute('position'),uv=g.getAttribute('uv'),n=g.getAttribute('normal');
    const t=new Float32Array(p.count*3),tone=.91+.082*sample01(i+46,371);
    for(let j=0;j<p.count;j++){
      const x=p.getX(j),z=p.getZ(j);
      const shade=tone*(.82+.18*Math.max(0,n.getY(j)))*(p.getY(j)<-.0014?.78:1);
      const cross=Math.abs(n.getX(j))>.9,vertical=Math.abs(n.getZ(j))>.9;
      uv.setXY(j,(x+i*.602+(cross?p.getY(j):0))/2.56,
        (z+.16+(vertical?p.getY(j):0)+.11*i)/1.28);
      t.set([shade*1.11,shade*1.092,shade],j*3);
    }
    g.setAttribute('color',new THREE.BufferAttribute(t,3));
    b.geometry(g,stone,[-8.25+.6*i,top,north]);
  }
}
