import * as THREE from 'three';
import { millSection, type Section } from './villaArchitecturalStock.js';
import type { VillaModelBuilder } from './villaModel.js';
import { exteriorPane } from './villaExteriorBuildEnvelope.js';
import { chartMillStock } from './villaMillFinish.js';
import { drawnSection } from './villaDrawnBronze.js';
import { sample01, stoneTint } from './villaWeatheredFinish.js';

type Metal=THREE.MeshStandardMaterial;
export type WindowStock={metal:Metal,stone:Metal,gasket:Metal,glass:Metal,timber:Metal};

// One continuous web and two pressure bars. The outer and inner channels
// receive separate seals. All coordinates are offsets from the glass centre.
const halfBar:Section=[
  [.015,-.064],[.022,-.063],[.025,-.062],[.027,-.060],[.027,-.049],
  [.018,-.043],[.018,-.027],[.025,-.027],[.025,-.019],[.023,-.018],
  [.023,-.014],[.011,-.014],[.011,.014],[.023,.014],[.023,.018],
  [.025,.019],[.025,.027],[.018,.027],[.018,.044],[.028,.048],[.029,.050],
  [.029,.060],[.0285,.062],[.026,.064],[.024,.065],[.022,.065],
  [.021,.064],[.019,.064],[.018,.0665],[.015,.068],
];
const bar:Section=[...halfBar,...halfBar.map(([x,d])=>[-x,d] as const).reverse()];
// The webs meet the cap on its actual contour. The two narrow grooves
// are below the daylight edge and close against the compression extrusion.
function seat(depth:number) {
  let w=0;
  for(let i=1;i<halfBar.length;i++){
    const [a,z]=halfBar[i-1]!,[b,u]=halfBar[i]!;
    if(depth<Math.min(z,u)-1e-7||depth>Math.max(z,u)+1e-7)continue;
    w=Math.max(w,z===u?Math.max(a,b):THREE.MathUtils.lerp(a,b,(depth-z)/(u-z)));
  }
  return Math.max(.010,w-.00008);
}
const sill:Section=[[-.166,-.021],[-.164,-.026],[-.161,-.03],[-.155,-.033],
  [-.12,-.033],[-.12,-.021],[-.108,-.021],[-.108,-.033],
  [.138,-.033],[.141,-.026],[.141,-.020],[.151,-.020],[.152,-.034],
  [.165,-.034],[.171,-.031],[.174,-.027],[.175,-.022],[.175,-.004],[.174,.002],
  [.17,.006],[.163,.008],[.143,.012],[.025,.022],[-.156,.022],[-.162,.019],[-.166,.013]];
const seal:Section=[[.023,.0175],[.033,.0175],[.033,.0188],[.030,.020],[.027,.024],
  [.025,.026],[.024,.021]];
const sealHead:Section=[[-.005,-.009],[.005,-.009],[.005,.009],[-.005,.009]];
const hood:Section=[[.065,.003],[.081,.002],[.083,.004],[.082,.008],[.078,.012],
  [.070,.015],[.064,.015],[.064,.012],[.073,.011],[.077,.008],[.078,.005],[.065,.006]];
const oakStop:Section=[[-.030,-.017],[.029,-.017],[.035,-.014],[.037,-.010],[.037,.013],[-.030,.013]];
const strip:Section=[[0,-.003],[.003,-.003],[.004,-.0015],[.004,.002],[.003,.003],[0,.003]];
const dual:Section=[[-.003,-.001],[.003,-.001],[.003,.0004],[.002,.0016],[-.002,.0016],[-.003,.0004]];
const post:Section=[[0,-.132],[.006,-.138],[.012,-.14],[.016,-.14],[.017,-.138],[.024,-.138],[.025,-.14],
  [.041,-.14],[.046,-.139],[.050,-.134],[.052,-.129],[.052,-.109],[.048,-.099],[.048,.098],
  [.054,.104],[.054,.129],[.052,.133],[.049,.137],[.045,.14],[.025,.14],[.024,.138],[.017,.138],
  [.016,.14],[.012,.14],[.006,.138],[0,.129],[0,.076],[.009,.069],[.009,.052],[0,.046]];
const kerf:Section=[[.015,-.003],[.022,-.003],[.022,.001],[.020,.0025],[.017,.0025],[.015,.001]];
const kick:Section=[[.001,-.139],[.010,-.144],[.046,-.144],[.053,-.138],
  [.054,-.126],[.05,-.117],[.049,-.105],[.041,-.129],[.009,-.131],[.001,-.132]];

function timber(axis:'x'|'y',length:number,shape:Section,part:number){
  const g=millSection(axis,length,shape);
  chartMillStock(g,'walnut',true,part);
  return g;
}

/** Centreline join of a mortised stile and a horizontal head. Only the
 * frame faces share an exact through mitre. UV length follows its
 * end points so a single piece keeps an unbroken grain. */
function easedFrame(axis:'x'|'y',span:number,shape:Section,offset:number,member:number){
  const g=timber(axis,span,shape,member),p=g.getAttribute('position');
  const uv=g.getAttribute('uv'),n=g.getAttribute('normal');
  for(let i=0;i<p.count;i++){
    const a=axis==='x'?p.getX(i):p.getY(i);
    if(axis==='y'&&a<0)continue;
    const delta=axis==='x'?Math.sign(a)*p.getY(i)/1.48:offset*p.getX(i)*1.48;
    if(axis==='x')p.setX(i,a+delta);else p.setY(i,a+delta);
    if(Math.abs(axis==='x'?n.getX(i):n.getY(i))<.86)uv.setX(i,uv.getX(i)+delta/1.8);
  }
  g.computeVertexNormals();
  return g;
}

// Both edges of the inlay stop at the diagonal in the mortise, including
// the narrow reflection on its sloping sides. Leave a 0.12 mm saw line.
function brassJoint(axis:'x'|'y',span:number,side:number,face:number,piece:number){
  const shape:Section=dual.map(([w,d])=>axis==='x'?[face*d,w*1.48]:[side*w,face*d]);
  const g=drawnSection(axis,span,shape,piece,1.83),p=g.getAttribute('position'),uv=g.getAttribute('uv');
  for(let i=0;i<p.count;i++){
    const t=axis==='x'?p.getX(i):p.getY(i);
    if(axis==='y'&&t<0)continue;
    const delta=axis==='x'?Math.sign(t)*(p.getY(i)/1.48-.00006):p.getX(i)*side*1.48-.00006;
    if(axis==='x')p.setX(i,t+delta);else p.setY(i,t+delta);
    uv.setX(i,uv.getX(i)+delta/1.6);
  }
  g.computeVertexNormals();
  return g;
}

export function casePassage(b:VillaModelBuilder,length:number,outside:boolean,seed:number,m:WindowStock){
  const half=length/2;
  for(const side of [-1,1]){
    const piece=seed+side*43;
    const upright=easedFrame('y',2.96,post.map(([w,d])=>[side*w,d]),side,piece);
    b.geometry(upright,m.timber,[side*half,1.48,0]);
    for(const face of [-1,1]){
      const pin=brassJoint('y',2.99034,side,face,piece+face);
      b.geometry(pin,m.metal,[side*(half+.0205),1.49517,face*.1388]);
      if(outside){
        b.geometry(drawnSection('y',.135,kick.map(([a,x])=>[a*side,x*face]),piece+face,1.16),
          m.metal,[half*side,.075,0]);
        b.geometry(drawnSection('y',.006,kick.map(([a,x])=>[a*side,x*face*1.008]),piece+face,1.90),
          m.metal,[half*side,.146,0]);
      }
    }
  }
  b.geometry(easedFrame('x',length,post.map(([w,d])=>[d,w*1.48]),0,seed+81),m.timber,[0,2.96,0]);
  for(const face of [-1,1]){
    b.geometry(brassJoint('x',length+.041,1,face,seed+face),
      m.metal,[0,2.99034,face*.1388]);
  }
  if(!outside)return;
  // Each tread bar rises from a cut land. Intervals between bars and
  // the relieved end of the apron remain open down to the bronze bed.
  const saddle:Section=[[-.13,-.006],[.215,-.006],[.215,.002],[.206,.004],[.093,.009],
    [.08,.009],[.073,.006],[.062,.006],[.058,.009],[-.103,.009],[-.13,.002]];
  b.geometry(drawnSection('x',length,saddle,seed+127,1.08),m.metal);
  for(const i of [-2,-1,0,1,2]){
    b.geometry(drawnSection('x',length-.045,kerf,seed+7*i,1.73),m.metal,[0,.009,.028*i-.031]);
  }
  b.geometry(millSection('x',length-.005,[[.061,.006],[.061,.009],[.073,.009],[.073,.006]]),m.gasket);
}

/** Read every bay from the existing opening schedule so gaskets stop
 * at the true glazing edges. No opaque face across a door or pane. */
export function fitFixedLight(b:VillaModelBuilder,length:number,seed:number,m:WindowStock) {
  const half=length/2,n=Math.ceil(length/1.65),step=length/n;
  const sillStock=millSection('x',length+.045,sill),uv=sillStock.getAttribute('uv');
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*2.5/2.56+sample01(seed,18),uv.getY(i)*2.5/1.28+sample01(seed,30));
  b.geometry(stoneTint(sillStock,seed),m.stone,[0,.3,0]);
  for(let i=0;i<n;i++){
    const x=-half+(i+.5)*step,member=seed+i*37;
    b.geometry(exteriorPane(step-.034,2.622,.035),m.glass,[x,1.648,0]);
    // The outer sill drains on both sides of each bay. Bronze hoods
    // shelter the recessed openings; cheek plates close the ends.
    for(const sign of [-1,1]){
      const cx=x+sign*(step/2-Math.min(.14,step*.25));
      const y=.317;
      b.geometry(drawnSection('x',.047,hood,member+sign,1.56),m.metal,[cx,y,0]);
      b.box(cx,y+.008,.069,.042,.0094,.002,m.gasket,0);
      for(const end of [-1,1]){
        b.geometry(drawnSection('x',.0017,[[.066,.003],[.081,.003],[.077,.010],[.066,.014]],
          member+end,1.32),m.metal,[cx+end*.0226,y,0]);
      }
      for(const face of [-1,1]){
        b.geometry(millSection('y',2.565,seal.map(([w,d])=>[-sign*w,d*face]),'socketed'),
          m.gasket,[x+sign*step/2,1.651,0]);
        const height=sign<0?.339:2.963;
        b.geometry(millSection('x',step-.055,seal.map(([w,d])=>[d*face,-sign*w]),'socketed'),
          m.gasket,[x,height,0]);
      }
    }
  }
  for(let i=0;i<=n;i++){
    const x=-half+i*step;
    // The stile continues to the shoulders in the head and sill. Its
    // chamfers stop on the cap's matching depth to avoid coplanar ends.
    const stile=drawnSection('y',2.624,bar,seed+i,1,'socketed');
    const p=stile.getAttribute('position'),uv=stile.getAttribute('uv');
    for(let j=0;j<p.count;j++){
      const k=Math.sign(p.getY(j)),cut=seat(p.getZ(j));
      p.setY(j,p.getY(j)-k*cut);uv.setX(j,uv.getX(j)-k*cut/1.6);
    }
    stile.computeVertexNormals();
    b.geometry(stile,m.metal,[x,1.651,0]);
    for(const side of [-1,1]){
      b.geometry(millSection('y',2.567,strip.map(([a,z])=>[side*(a+.018),z+.064]),'socketed'),
          m.gasket,[x,1.651,0]);
    }
  }
  for(const y of [.339,2.963]){
    b.geometry(drawnSection('x',length+.058,bar.map(([w,d])=>[d,w]),seed+Math.round(y*100)),m.metal,[0,y,0]);
  }
  if(n>=4)b.geometry(drawnSection('x',step-.056,bar.map(([w,d])=>[d,w*.73]),seed+106),m.metal,[half-step/2,2.426,0]);
  for(const side of [-1,1]){
    b.geometry(timber('x',length,oakStop,seed+side*13),m.timber,[0,2.997,side*.085]);
    b.geometry(millSection('x',length,sealHead),m.gasket,[0,2.985,side*.047]);
  }
}
