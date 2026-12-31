import * as THREE from 'three';
import { millSection,type Section } from './villaArchitecturalStock.js';
import { drawnSection } from './villaDrawnBronze.js';
import { terraceButton } from './villaTerraceGuard.js';
import { exteriorPane } from './villaExteriorBuildEnvelope.js';
import { loggiaCuts } from './villaLoggiaCuts.js';
import type { VillaModelBuilder } from './villaModel.js';
import type { WindowStock } from './villaOpeningStock.js';

type Member=keyof typeof loggiaCuts;
type Axis='x'|'y'|'z';
type Point=[number,number,number];
export function loggiaMember(key:Member,part:number){
  const {length,profile}=loggiaCuts[key];
  const section:Section=profile.slice(0,-1).map(([u,v])=>key==='keep'?[v*.001,u*.001]:[u*.001,v*.001]);
  const axis=key==='shoe'||key==='track'?'x':'y';
  return drawnSection(axis,length*.001,section,part,key==='pull'?1.64:1.04);
}

// All offsets are measured from the open passage, facing the garden.
// The leaf stays in the sheltered parking bay outside the west light.
// Double pressure beads, recessed cups and a suspended bottom shoe
// leave the entire original stone and bronze threshold walkable.
export function hangLoggia(b:VillaModelBuilder,width:number,seed:number,m:WindowStock) {
  const left=-width/2-.019,west=left-2.374;
  const x0=west+.066,x1=left-.144,mid=(x0+x1)/2;
  const axis=.222,sill=.016,top=2.945,head=2.968,rail=-1.16;
  if(Math.abs(width-2.30)>.00001)throw Error('Revise the parking pocket for the new span');
  let piece=seed+570;
  const bronze=(along:Axis,size:number,section:Section,at:Point,gain=1)=>
    b.geometry(drawnSection(along,size,section,piece++,gain),m.metal,at);
  const rubber=(along:Axis,size:number,section:Section,at:Point)=>
    b.geometry(millSection(along,size,section),m.gasket,at);
  function mould(w:number,d:number,r:number):Section{
    return [[-w+r,-d],[w-r,-d],[w,-d+r],[w,d-r],[w-r,d],[-w+r,d],[-w,d-r],[-w,-d+r]];
  }
  function button(x:number,y:number,z:number,r:number,h:number,gain:number) {
    const g=new THREE.CylinderGeometry(r,r,h,32);
    const tone=new Float32Array(g.getAttribute('position').count*3).fill(gain);
    g.setAttribute('color',new THREE.BufferAttribute(tone,3));
    b.geometry(g,m.metal,[x,y,z],[Math.PI/2,0,0]);
  }
  b.geometry(loggiaMember('track',piece++),m.metal,[rail,head,axis]);
  for(const end of [-1,1]){
    const edge=rail+end*2.4;
    bronze('x',.006,mould(.043,.038,.002),[edge+.003*end,head+.039,axis],1.34);
    rubber('x',.023,mould(.035,.028,.005),[edge-.0115*end,head+.040,axis]);
  }
  // A bent saddle over the rail fastens to the lintel above the
  // casing. Neither the adjacent window nor the timber takes weight.
  // The cladding stops 136 mm beyond the wall axis. Seat a 12 mm
  // return on a 1.5 mm isolator, with a 6 mm radius inside the bend.
  const stone=.136,back=stone+.0015,face=back+.012;
  const saddle:Section=[
    [back,.003],[back+.0004,.0015],[back+.0015,.0004],[back+.003,0],
    [.263,0],[.2645,.0004],[.2656,.0015],[.266,.003],[.266,.009],
    [.2656,.0105],[.2645,.0116],[.263,.012],[face+.006,.012],
    [face+.003704,.012457],[face+.001757,.013757],[face+.000457,.015704],
    [face,.018],[face,.093],[face-.0004,.0945],[face-.0015,.0956],
    [face-.003,.096],[back,.096],
  ];
  for(const x of [-3.317,-2.352,-1.264,-.13,1.114]){
    rubber('x',.09,[[stone,.004],[back,.004],[back,.092],[stone,.092]],[x,head+.078,0]);
    bronze('x',.094,saddle,[x,head+.078,0],1.19);
    for(const dx of [-.026,.026])b.geometry(terraceButton(),m.metal,[x+dx,head+.146,face]);
  }
  for(const x of [west+.176,left-.176]){
    const height=head+.029;
    // A 10 mm hanger passes between 16 mm lips. The two 38 mm
    // rollers sit on the opposed treads, clear of the roof web.
    for(const side of [-1,1]){
      const z=axis+.021*side;
      b.cylinder(x,height,z,.019,.019,.018,m.gasket,[Math.PI/2,0,0],32);
      button(x,height,z+side*.010,.012,.002,1.48);
    }
    button(x,height,axis,.005,.066,1.38);
    bronze('z',.010,[[-.021,0],[.021,0],[.021,.053],[.015,.063],[-.015,.063],[-.021,.053]],[x,top,axis]);
    bronze('x',.113,mould(.017,.003,.001),[x,top+.003,axis],1.62);
  }
  const east=width/2+.030;
  b.geometry(loggiaMember('keep',piece++),m.metal,[east,1.48,axis]);
  rubber('y',2.904,[[.014,-.028],[.022,-.030],[.024,-.028],[.024,.028],[.022,.030],[.014,.028],[.012,.020],[.016,0],[.012,-.020]],
    [east,1.48,axis]);
  // The keep is fixed to the jamb on three machined spacers. Its
  // opposed lips seal against a compressed strip on each side.
  for(const y of [.157,1.04,2.832])bronze('z',.040,mould(.019,.046,.003),[east,y,.158],.85);
  for(const s of [-1,1])rubber('y',2.90,[[-.029,.032*s],[-.025,.025*s],[-.022,.024*s],[-.017,.032*s]],[east,1.48,axis]);

  b.geometry(loggiaMember('shoe',piece++),m.metal,[mid,sill,axis]);
  // The short locating fin only stabilises the leaf while parked.
  // Its sole is bedded in the stone outside the clear passage.
  const fin=x1-.084;
  bronze('x',.116,[[-.034,0],[.034,0],[.034,.005],[.031,.008],
    [.003,.008],[.003,.029],[.002,.032],[-.002,.032],[-.003,.029],[-.003,.008],[-.031,.008],[-.034,.005]],[fin,0,axis],1.32);
  for(const offset of [-.029,.029])b.box(fin,.0085,axis+offset,.062,.001,.004,m.gasket,0);

  // A single continuous west stile, two cheeks meeting a pair of
  // opposed recessed pulls on the closing edge and a rebated head.
  const cut=1.04,pocket=left-.072;
  const channel=(x:number,w:number,y0:number,y1:number)=>{
    const a=w/2,d=.022;
    const half:Section=[[-a,-d+.003],[-a+.001,-d+.001],[-a+.003,-d],
      [-a+.009,-d],[-a+.010,-d+.0012],[-a+.013,-d+.0012],[-a+.014,-d],
      [a-.003,-d],[a-.001,-d+.001],[a,-d+.003]];
    bronze('y',y1-y0,[...half,...half.map(([u,v])=>[u,-v] as const).reverse()],[x,(y0+y1)/2,axis]);
  };
  channel(west+.033,.066,sill,top);
  for(const sign of [-1,1])channel(pocket+sign*.052,.040,sill,top);
  channel(pocket,.064,sill,cut-.109);
  channel(pocket,.064,cut+.109,top);
  b.geometry(loggiaMember('pull',piece++),m.metal,[pocket,cut,axis]);
  // The rubber backing stays against the thin web at the bottom
  // of each pocket. Leave the rolled sides and the lip exposed.
  for(const sign of [-1,1]){
    rubber('y',.204,mould(.014,.00074,.00032),[pocket,cut,axis+.00274*sign]);
    for(const y of [cut-.123,cut+.123]){
      button(pocket,y,axis+.023*sign,.0054,.002,1.99);
      b.box(pocket,y,axis+.0241*sign,.006,.0012,.0002,m.gasket,0);
    }
  }
  const h0=.106,h1=top-.068,ym=(h0+h1)/2;
  const span=x1-x0;
  bronze('x',span,mould(.022,.034,.002),[mid,top-.034,axis]);
  // A 16 mm insulating light with its own UV island on each face.
  // The shoe has a shallow rebate beneath the lower rubber.
  b.geometry(exteriorPane(span-.006,h1-h0-.008,.016),m.glass,[mid,ym,axis]);
  rubber('x',span,[[-.009,-.002],[.009,-.002],[.009,.004],[-.009,.004]],[mid,h0,axis]);
  rubber('x',span,mould(.009,.002,.0005),[mid,h1-.002,axis]);
  for(const x of [x0+.0015,x1-.0015])rubber('y',h1-h0-.008,mould(.0015,.009,.0005),[x,ym,axis]);
  for(const side of [-1,1])for(const sign of [-1,1]){
    const x=sign===1?x0:x1,y=sign===1?h0:h1;
    const bead:Section=[[0,.011],[.012,.011],[.012,.014],[.010,.017],[.003,.020],[0,.020]];
    const lip:Section=[[.004,.008],[.018,.008],[.017,.010],[.012,.012],[.012,.011],[.004,.011]];
    for(const raw of [bead,lip]){
      const strip:Section=raw.map(([offset,d])=>[sign*offset,d*side]);
      const over=raw===bead?.012:.018;
      const at:Point=[x,ym,axis],cross:Point=[mid,y,axis];
      const reversed:Section=strip.map(([r,d])=>[d,r]);
      if(raw===bead){
        bronze('y',h1-h0,strip,at,1.46);
        bronze('x',span-2*over,reversed,cross,1.46);
      }else{
        rubber('y',h1-h0-.008,strip,at);
        rubber('x',span-2*over,reversed,cross);
      }
    }
  }
}
