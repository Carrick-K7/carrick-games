import * as THREE from 'three';
import { VILLA_BADMINTON as B } from './villaBadmintonLayout.js';
import { BadmintonStock, badmintonWoodGrain } from './villaBadmintonStock.js';
import { badmintonNet } from './villaBadmintonEquipment.js';

const hx=(B.bounds.maxX-B.bounds.minX)/2,hz=(B.bounds.maxZ-B.bounds.minZ)/2;
const maple=0xd1b48d,endWood=0xb89b74, beamWood=0xc5a178,cedar=0x987c60, reveal=0x434f49, zinc=0x58665e;
const backWall=0x798b7e,linen=0xeee9cf,stone=0xb8b39c,brass=0xb7a173;
const u=(x:number)=>x-B.centre.x,v=(z:number)=>z-B.centre.z;
export const badmintonParkedGrip = {x:u(B.rack.x)-.005,y:.855,z:v(B.rack.z)-.56};
const floorPanel=(b:BadmintonStock,l:number,r:number,n:number,s:number,ink:number,y=0,seed=0)=>
  b.quad([l,y,s],[r,y,s],[r,y,n],[l,y,n],ink,(r-l)/2.3,(s-n)/.31,seed);
function court(physical:BadmintonStock,wood:BadmintonStock) {
  const L=B.courtLength/2,W=B.courtWidth/2,S=B.singlesWidth/2, lw=B.line, mx=8.24,mz=4.19;
  physical.box(0,-.065,0,hx*2,.115,hz*2,0x786f5c);
  // Flush silicated maple apron: stagger the actual abutting ends, cut the boards
  // at the green mat rather than burying a second complete floor beneath it.
  const tones=[0xdac4a1,0xd6bd99,0xddc7a5,0xdac1a0,0xd1b996];let row=0;
  for(const [from,to,inner] of [[-hz,-mz,false],[-mz,mz,true],[mz,hz,false]] as const) {
    const count=Math.ceil((to-from)/.136);
    for(let j=0;j<count;j++,row++) {
      const n=from+j*(to-from)/count,s=from+(j+1)*(to-from)/count;
      for(const [a,b] of inner?[[-hx,-mx],[mx,hx]]:[[-hx,hx]]) {
        let l=a,i=0; while(l<b-.00001) {
          const r=Math.min(b,l+(i===0 ? .65+(row*7%13)*.14 : 1.74+(row*13+i*7)%9*.107));
          floorPanel(wood,l+.0005,r-.0005,n+.00055,s-.00055,tones[(row*7+i*3)%5]!,0,.21*row+.19*i);l=r;i++;
        }
      }
    }
  }
  // The 40 mm ink is PART of the planar rubber face, not coplanar decals.
  // Length and doubles/singles widths are measured to the OUTSIDE of their lines.
  const longitudinal=[[-W,-W+lw],[-S,-S+lw],[S-lw,S],[W-lw,W]];
  const cross=[[-L,-L+lw],[-L+B.doublesLongInset-lw,-L+B.doublesLongInset],[-B.shortService-lw,-B.shortService],
    [B.shortService,B.shortService+lw],[L-B.doublesLongInset,L-B.doublesLongInset+lw],[L-lw,L]];
  const xs=[-mx,...cross.flat(),mx],zs=[-mz,...longitudinal.slice(0,2).flat(),-lw/2,lw/2,...longitudinal.slice(2).flat(),mz];
  for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++) {
    const x=(xs[i-1]!+xs[i]!)/2,z=(zs[j-1]!+zs[j]!)/2;
    const mark=(Math.abs(x)<L && longitudinal.some(([a,b])=>z>a && z<b)) ||
      (Math.abs(z)<W && cross.some(([a,b])=>x>a && x<b)) || (Math.abs(z)<lw/2 && Math.abs(x)>B.shortService && Math.abs(x)<L);
    floorPanel(physical,xs[i-1]!,xs[i]!,zs[j-1]!,zs[j]!,mark?linen:0x54756c);
  }
  const {landing:l}=B;
  // A flush limestone landing, not a riser. The 14 mm outer bevel meets the mown lawn surface.
  const le=u(l.minX),ri=u(l.maxX),no=v(l.minZ),so=v(l.maxZ);
  physical.box((le+ri)/2,-.044,(no+so)/2,ri-le,.058,so-no,stone);
  for(let i=0;i<3;i++){const x=le+i*(ri-le)/3+.0015,r=le+(i+1)*(ri-le)/3-.0015;
    floorPanel(physical,x,r,no,so-.12,i===1?0xb9b49f:stone);physical.quad([x,-.014,so],[r,-.014,so],[r,0,so-.12],[x,0,so-.12],stone);}
}
function walls(physical:BadmintonStock,wood:BadmintonStock,glass:BadmintonStock) {
  const dark=0x48564f,plinth=0x989b88,frame=0xb89870,entry=u(B.entrance.x),d=B.doorWidth/2;
  const frameX=Array.from({length:6},(_,i)=>(i/5*2-1)*(hx-.12));
  // Tall garden lights are genuine openings above a lined, impact-resistant dado.
  // Jambs and the portal header end at the exact same faces as the walking colliders.
  for(const side of [-1,1]) {
    const z=side*(hz-.122), spans = side===1 ? [[-hx,entry-d],[entry+d,hx]] : [[-hx,hx]];
    for(const [l,r] of spans) {
      const mid=(l+r)/2,w=r-l;
      physical.box(mid,.10,z,w,.20,.236,plinth); physical.box(mid,1.50,z,w,2.62,.182,dark);
      const count=Math.ceil(w/.56);
      for(let i=0;i<count;i++) {const a=l+w*(i+.5)/count;
        wood.member([a,.197,side*(hz-.023)],[a,2.79,side*(hz-.023)],w/count-.010,.036,i%5===2?0x967d61:0xa08669,.003);
      }
      // Cut maple lining and a continuous recessed toe/sill; the inner face is never a duplicate of the outer boards.
      const panels=Math.ceil(w/1.5);
      for(let i=0;i<panels;i++)wood.box(l+w*(i+.5)/panels,1.47,side*(hz-.225),w/panels-.010,2.51,.018,i%3===1?0xc3a47d:0xc9ae88);
      wood.box(mid,.157,side*(hz-.223),w,.16,.031,endWood);
    }
    if(side===1) wood.box(entry,B.doorHeight+.081,z,d*2,.162,.236,maple);
    wood.member([-hx,2.945,z],[hx,2.945,z],.237,.210,frame,.011);
    physical.box(0,2.997,z,2*hx,.043,.244,reveal);
    for(let j=0;j<frameX.length;j++) {
      const x=frameX[j]!;wood.member([x,.195,z],[x,8.80,z],.235,.215,beamWood,.013);
      if(j===frameX.length-1)break;
      const q=frameX[j+1]!, mid=(x+q)/2;
      for(const height of [5.96,8.71])physical.box(mid,height,z,q-x,.076,.137,dark);
      physical.box(mid,5.848,z,.061,5.71,.135,dark);
      for(const [a,b] of [[x+.105,mid-.026],[mid+.026,q-.105]]) {
        // One thin two-sided glazing sheet per cut light, not a painted wall.
        glass.quad([a,2.99,z],[b,2.99,z],[b,8.73,z],[a,8.73,z],0xe5f1ed);
      }
    }
    wood.member([-hx,8.74,z],[hx,8.74,z],.24,.245,beamWood,.014);
  }
  // Solid, quiet end walls behind the cork. A separate glazed gable and glulam
  // uprights carry the longitudinal trusses right down to the ground.
  for(const sign of [-1,1]) {
    const x=sign*(hx-.12), inside=sign*(hx-.223), outside=sign*(hx-.022);
    physical.box(x,.10,0,.239,.20,2*hz,plinth); physical.box(x,3.27,0,.192,6.16,2*hz-.22,backWall);
    const n=19;
    for(let i=0;i<n;i++) {
      const z=(i+.5)/n*(2*hz-.21)-hz+.105, w=(2*hz-.21)/n;
      wood.member([outside,.205,z],[outside,6.35,z],.033,w-.011,i%4===1?0x957e63:0x9c8469,.0035);
    }
    for(let j=0;j<8;j++) {const w=(2*hz-.22)/8,z=-hz+.11+(j+.5)*w;wood.box(inside,1.26,z,.027,2.1,w-.01,j%3===0?0xbfa37c:0xc6ac85);}
    wood.member([x,6.37,-hz+.11],[x,6.37,hz-.11],.23,.22,frame,.009);
    const zs=[-hz+.12,-3.82,-2.25,0,2.25,3.82,hz-.12];
    for(let j=0;j<zs.length;j++) {
      const z=zs[j]!,top=B.roofTop-B.roofPitch*Math.abs(z)-.16;
      const load=Math.abs(Math.abs(z)-2.25)<.01 || Math.abs(z)===hz-.12;
      if(load) wood.member([x,.19,z],[x,top,z],.20,.213,beamWood,.01);
      else physical.box(x,(6.44+top)/2,z,.159,top-6.44,.067,dark);
      if(j===zs.length-1)break;
      const z1=zs[j+1]!,top1=B.roofTop-B.roofPitch*Math.abs(z1)-.16;
      glass.quad([x,6.45,z],[x,6.45,z1],[x,top1,z1],[x,top,z],0xe5f1ed);
    }
  }
  // Bronze/gasket stop returns belong outside the clear opening; no invisible door leaf.
  for(const sign of [-1,1]) {
    const x=entry+sign*(d+.043);wood.box(x,1.421,hz-.12,.086,2.842,.244,maple);
    physical.box(x,1.421,hz-.018,.045,2.842,.024,brass);
  }
  const porch=B.porch,pc=(v(porch.minZ)+v(porch.maxZ))/2,pd=porch.maxZ-porch.minZ;
  wood.box(entry,3.073,pc,porch.maxX-porch.minX-.04,.118,pd-.026,maple);
  physical.box(entry,3.143,pc,porch.maxX-porch.minX,.034,pd,zinc);
  for(const x of [entry-1.42,entry+1.42])physical.member([x,3.55,hz-.10],[x,3.135,hz+.78],.024,.030,brass,.002);
  // Inlaid feather at the entry: a few real cut-brass strokes, not a permanently floating UI label.
  const sx=entry-d-.36,sz=hz+.003;physical.box(sx,1.54,sz,.233,.32,.012,dark);
  physical.member([sx-.046,1.443,sz+.009],[sx+.051,1.637,sz+.009],.010,.010,brass,.001);
  for(let j=0;j<4;j++){const x=sx-.032+j*.018,y=1.486+j*.033;physical.member([x,y,sz+.010],[x-.026, y+.055,sz+.010],.009,.010,brass,0);physical.member([x,y,sz+.010],[x+.040,y+.020,sz+.010],.009,.010,brass,0);}
}
function roof(p:BadmintonStock,w:BadmintonStock) {
  const l=u(B.roof.minX),r=u(B.roof.maxX),reach=v(B.roof.maxZ),level=(z:number)=>B.roofTop-.018-B.roofPitch*Math.abs(z);
  for(const [a,b] of [[-reach,0],[0,reach]]) {
    const hi=level(a),lo=level(b), thickness=.16;
    p.quad([l,lo,b],[r,lo,b],[r,hi,a],[l,hi,a],zinc);
    w.quad([l,hi-thickness,a],[r,hi-thickness,a],[r,lo-thickness,b],[l,lo-thickness,b],0xc8af88,(r-l)/2.3,(b-a)/.31);
    p.quad([l,hi,a],[l,hi-thickness,a],[l,lo-thickness,b],[l,lo,b],zinc);
    p.quad([r,lo,b],[r,lo-thickness,b],[r,hi-thickness,a],[r,hi,a],zinc);
    // Turned standing seams follow the fall. Keep the cap below 20 mm above the surveyed top.
    for(let i=0;i<=22;i++){const x=l+.05+(r-l-.1)*i/22;p.member([x,hi+.004,a],[x,lo+.004,b],.021,.021,0x65736a,.002);}
  }
  for(const sign of [-1,1]) {const z=sign*reach; p.box(0,level(z)-.083,z,2*hx+.8,.171,.035,zinc);
    w.member([l+.03,level(z)-.147,z-sign*.06],[r-.03,level(z)-.147,z-sign*.06],.125,.114,endWood,.009);}
  p.member([l,B.roofTop+.004,0],[r,B.roofTop+.004,0],.084,.022,zinc,.007);
  for(let j=0;j<=5;j++) {
    const x=(2*j/5-1)*(hx-.12);
    for(const side of [-1,1])w.member([x,level(side*(hz-.11))-.27,side*(hz-.11)],[x,level(0)-.27,0],.164,.237,beamWood,.012);
  }
  // Two 19 m longitudinal Warren trusses. The lower face is 8.23 m above the existing support.
  for(const z of [-2.25,2.25]) {
    const h=level(z)-.247, bottom=B.clearHeight+.12;
    w.member([-hx+.11,bottom,z],[hx-.11,bottom,z],.180,.240,beamWood,.012);
    w.member([-hx+.11,h,z],[hx-.11,h,z],.155,.18,beamWood,.009);
    for(let j=0;j<10;j++){const a=(2*j/10-1)*(hx-.12),b=(2*(j+1)/10-1)*(hx-.12);
      w.member([a,j%2?h:bottom+.07,z],[b,j%2?bottom+.07:h,z],.108,.125,endWood,.005);
      if(j%2===0)p.rod([a,bottom+.015,z-.093],[a,bottom+.015,z+.093],.022,.022,brass,7);
    }
  }
}
function fittings(p:BadmintonStock,w:BadmintonStock,racquet:THREE.BufferGeometry,shuttle:THREE.BufferGeometry) {
  const rz=v(B.rack.z), rx=u(B.rack.x), inner=hx-B.wall;
  // Maple cradle on the east end with separated pins for two handles, a hollow shuttle cup and spare feathers.
  w.box(inner-.034,1.04,rz,.066,1.30,1.735,cedar);w.box(inner-.06,1.533,rz,.113,.23,1.735,maple);
  for(const z of [rz-.816,rz+.816]) w.member([inner-.03,.087,z],[inner-.03,1.673,z],.081,.097,endWood,.008);
  w.box((inner+rx-.044)/2,.827,rz,inner-rx+.044,.041,1.73,maple);
  for(const dz of [-.56,-.20])for(const side of [-1,1]){
    p.rod([inner-.04,1.417,rz+dz+side*.069],[rx-.016,1.417,rz+dz+side*.069],.009,.010,brass);
    p.rod([rx-.016,1.417,rz+dz+side*.069],[rx-.025,1.435,rz+dz+side*.069],.010,.010,reveal);
  }
  p.stamp(racquet,rx-.005,.855,rz-.20,-Math.PI/2);
  for(const dz of [0,.232,.397]) {
    for(let j=0;j<12;j++){const a=2*Math.PI*j/12,b=2*Math.PI*(j+1)/12;
      p.quad([rx+.024*Math.cos(b),.848,rz+dz+.024*Math.sin(b)],[rx+.024*Math.cos(a),.848,rz+dz+.024*Math.sin(a)],
        [rx+.020*Math.cos(a),.878,rz+dz+.020*Math.sin(a)],[rx+.020*Math.cos(b),.878,rz+dz+.020*Math.sin(b)],brass);}
    if(dz)p.stamp(shuttle,rx,.88,rz+dz);
  }
  const tx=u(B.trainer.x);
  // Enclosed belt drive and brass slide rails fixed to the wall, not a stand on the playing floor.
  for(const z of [-2.58,0,2.58])p.box(-hx+.306,1.216,z,.174,.30,.084,reveal);
  w.box(tx-.228,1.216,0,.252,.404,5.56,cedar);p.box(tx-.094,1.246,0,.048,.317,5.43,reveal);
  for(const h of [1.105,1.373])p.rod([tx-.069,h,-2.735],[tx-.069,h,2.735],.020,.020,brass,9);
  for(const z of [-2.74,2.74])p.box(tx-.104,1.233,z,.13,.428,.083,zinc);
}
export function addBadmintonPavilion(root:THREE.Group,racquet:THREE.BufferGeometry,shuttle:THREE.BufferGeometry) {
  const p=new BadmintonStock(),w=new BadmintonStock(),g=new BadmintonStock();court(p,w);walls(p,w,g);roof(p,w);fittings(p,w,racquet,shuttle);
  const net=badmintonNet(p);
  const solid=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.84});solid.name='badminton/mineral-sport-and-metal';
  const timber=new THREE.MeshStandardMaterial({map:badmintonWoodGrain(),vertexColors:true,roughness:.69});timber.name='badminton/maple-and-glulam';
  const light=new THREE.MeshStandardMaterial({color:0xc6d8d1,vertexColors:true,roughness:.22,metalness:.11,transparent:true,opacity:.19,side:THREE.DoubleSide,depthWrite:false});light.forceSinglePass=true;light.name='badminton/garden-glass';
  for(const [batch,mat,name] of [[p,solid,'badminton/structure'],[w,timber,'badminton/maple'],[g,light,'badminton/clerestories']] as const) {
    const geo=batch.geometry();geo.userData.villaRigidBatch=true;const mesh=new THREE.Mesh(geo,mat);mesh.name=name;mesh.castShadow=!mat.transparent;mesh.receiveShadow=true;root.add(mesh);
  }
  root.add(net);return solid;
}
