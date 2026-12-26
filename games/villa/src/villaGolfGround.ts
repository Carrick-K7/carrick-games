import * as THREE from 'three';
import { AirportStock } from './villaAirportStock.js';
import { NatureMesh, type P3 } from './villaNatureGeometry.js';
import { GOLF_CUP, GOLF_TURF, golfSand, golfStripe, golfWater, type GolfOval } from './villaGolfCourse.js';
import { golfTreeShadows, type golfFinishes } from './villaGolfFinish.js';
import { southHeight, VILLA_GOLF } from './villaSouth.js';

const up:P3=[0,1,0], turn=2*Math.PI;

/** Ellipses are expressed in the surveyed hole's own frame. Use the same
 * stations for a lip and the fill under it, including at a shallow angle. */
function oval(b:AirportStock,x:number,z:number,w:number,d:number,y:number,c:number,n=48) {
  b.fan([x,y,z],Array.from({length:n},(_,i):P3=>[x+w*Math.cos(i*turn/n),y,z+d*Math.sin(i*turn/n)]),c,up);
}
type Rim = [xRadius:number,zRadius:number,y:number];
function edge(b:AirportStock,x:number,z:number,inner:Rim,outer:Rim,c:number,n=48) {
  b.sheet(n,1,(u,v)=>{
    const [w,d,y]=v?outer:inner;
    return [x+w*Math.cos(u*turn),y,z+d*Math.sin(u*turn)];
  },c,up);
}

function bunker(cut:AirportStock,sand:AirportStock,{x,z,rx,rz}:GolfOval) {
  const y=GOLF_TURF.sand;
  // A darker, damp line along the raked sand; turf curls down on both sides.
  oval(sand,x,z,rx-.49,rz-.49,y,0xe8d2a5);
  edge(sand,x,z,[rx-.49,rz-.49,y],[rx-.12,rz-.12,y+.003],0xd7ba8a);
  edge(sand,x,z,[rx-.12,rz-.12,y+.003],[rx,rz,.029],0xab895d);
  edge(cut,x,z,[rx,rz,.029],[rx+.17,rz+.17,.025],0x476737);
  edge(cut,x,z,[rx+.17,rz+.17,.025],[rx+.61,rz+.61,.014],0x63944b);
  edge(cut,x,z,[rx+.61,rz+.61,.014],[rx+.81,rz+.81,-.045],0x577b40);
}

/** Low clumps of sedge break the reflection on the long banks. Batch
 * all blades with the stakes. They don't extend into the playable turf. */
function sedge(stock:AirportStock,o:GolfOval,seed:number) {
  const m=new NatureMesh();
  for(let j=0;j<320;j++){
    const a=turn*(j+.5)/320;
    const density=Math.sin(7*a+seed)+.43*Math.cos(a*21);
    if(density<.16)continue;
    const x=o.x+(o.rx+.02)*Math.cos(a),z=o.z+(o.rz+.02)*Math.sin(a);
    for(let i=0;i<6;i++){
      const turn=i*2.4+j*1.27;
      const dx=Math.cos(turn),dz=Math.sin(turn),w=.024+.012*Math.cos(i*1.9);
      const u=x+.12*dx,v=z+.12*dz,h=.11+.13*density+.083*Math.sin(i+j*2);
      m.tri(m.point([u-dz*w,.016,v+dx*w]),m.point([u+dz*w,.016,v-dx*w]),
        m.point([u+dx*h*.64,h,v+dz*h*.64]));
    }
  }
  stock.put(m.geometry(),(_x,y)=>y>.19?0xb7b767:y>.045?0x829947:0x395a35);
}
function pond(cut:AirportStock,water:AirportStock,posts:AirportStock,o:GolfOval,seed:number) {
  const {x,z,rx,rz}=o,y=GOLF_TURF.water;
  // Three shallows, a narrow damp margin, then a soft fall into the grass.
  oval(water,x,z,rx-2.1,rz-2.1,y,0x376f74,96);
  edge(water,x,z,[rx-2.1,rz-2.1,y],[rx-.7,rz-.7,y],0x437e7b,96);
  edge(water,x,z,[rx-.7,rz-.7,y],[rx,rz,y],0x619281,96);
  edge(cut,x,z,[rx,rz,y],[rx+.19,rz+.19,.027],0x5a6740,96);
  edge(cut,x,z,[rx+.19,rz+.19,.027],[rx+.72,rz+.72,.014],0x6c8849,96);
  edge(cut,x,z,[rx+.72,rz+.72,.014],[rx+1.1,rz+1.1,-.045],0x577c40,96);
  sedge(posts,o,seed);
  for(const side of [-1,1])for(const offset of [-.7,0,.7]){
    const cx=x+side*(rx*Math.sqrt(1-offset*offset)+.25),cz=z+offset*rz;
    posts.rod([cx,-.05,cz],[cx,.65,cz],.045,0xc54927);
    posts.rod([cx,.65,cz],[cx,.72,cz],.045,0xeee7cd);
  }
}

function cup(stock:AirportStock,l:number,number:number) {
  const g=GOLF_TURF.green;
  edge(stock,0,l,[GOLF_CUP,GOLF_CUP,-.037],[GOLF_CUP,GOLF_CUP,g],0x414f36);
  edge(stock,0,l,[GOLF_CUP,GOLF_CUP,g],[GOLF_CUP+.004,GOLF_CUP+.004,g+.002],0xf4ecd9);
  oval(stock,0,l,GOLF_CUP,GOLF_CUP,-.036,0x101c17);
  stock.rod([0,-.037,l],[0,2.27,l],.009,0xf6f0dd);
  for(let j=0;j<3;j++)stock.rod([0,.25+j*.54,l],[0,.52+j*.54,l],.012,0x283e37);
  stock.rod([0,2.27,l],[0,2.31,l],.023,0xcda14b);
  const colour=number<=9?0xbf3e27:0xebaa30;
  stock.sheet(12,2,(u,v)=>[u*.64,2.25-v*(.44-.32*u)-.044*u,l+.063*Math.sin(u*7)],colour,up);
  for(const side of [-1,1]){
    stock.rod([side*3,.021,0],[side*3,.16,0],.15,0xf8eed6,12,.11);
    stock.rod([side*3,.087,0],[side*3,.12,0],.136,0x986135,12,.126);
  }
}

function mow(b:AirportStock,l:number) {
  const {fairway,tee,green,fringe}=GOLF_TURF;
  for(let j=0;j<8;j++){
    b.sheet(1,36,(u,v)=>{
      const t=.07+.92*v,stripe=golfStripe(t);
      return [stripe.x+((j+u)/4-1)*stripe.width,fairway,t*l];
    },j%2?0x699f53:0x609449,up);
  }
  // A slightly longer intermediate cut on either side of the fairway.
  for(const side of [-1,1]){
    b.sheet(2,36,(u,v)=>{
      const t=.07+.92*v,stripe=golfStripe(t);
      return [stripe.x+side*(stripe.width+1.23*u),u===1?-.045:fairway-.007*u,t*l];
    },0x577e44,up);
  }
  oval(b,0,0,6.6,5.6,tee,0x639c53);
  edge(b,0,0,[6.6,5.6,tee],[7,6,.014],0x79a958);
  edge(b,0,0,[7,6,.014],[7.3,6.3,-.045],0x4b713c);
  // The open centre leaves room for the real liner and final ball drop.
  edge(b,0,l,[GOLF_CUP,GOLF_CUP,green],[13,14,green],0x89b964);
  edge(b,0,l,[13,14,green],[13.54,14.54,.035],0x78ab55);
  edge(b,0,l,[13.54,14.54,.035],[15.39,16.39,fringe],0x679d4f);
  edge(b,0,l,[15.39,16.39,fringe],[16,17,fringe],0x588945);
  edge(b,0,l,[16,17,fringe],[16.3,17.3,-.045],0x537d43);
}

export function createGolfGround(root:THREE.Object3D,paint:THREE.Material,m:ReturnType<typeof golfFinishes>) {
  const group=new THREE.Group();
  group.name='south / golf';
  root.add(group);
  const cut=new AirportStock(group,'golf/cut',m.cut),posts=new AirportStock(group,'golf/fixtures',paint);
  const sand=new AirportStock(group,'golf/bunkers',m.sand),water=new AirportStock(group,'golf/ponds',m.water);
  for(const hole of VILLA_GOLF){
    const {tee,green:g,metres:l}=hole;
    const place=(stock:AirportStock,draw:()=>void)=>stock.at(tee.x,southHeight(tee.x,tee.z),tee.z,
      Math.atan2(g.x-tee.x,g.z-tee.z),draw);
    place(cut,()=>{
      mow(cut,l);
      place(sand,()=>{for(const o of golfSand(hole))bunker(cut,sand,o);});
      place(posts,()=>{
        cup(posts,l,hole.number);
        const waterline=golfWater(hole);
        if(waterline)place(water,()=>pond(cut,water,posts,waterline,hole.number));
      });
    });
  }
  for(const stock of [cut,sand,posts,water])stock.finish();
  golfTreeShadows(root);
}
