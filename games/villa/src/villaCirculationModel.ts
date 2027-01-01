import { stairReturn } from './villaStairCasting.js';
import { castSaddle,dressGrip,rakePost } from './villaStairCarving.js';
import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { millSection, turnSection, type Section } from './villaArchitecturalStock.js';
import type { VillaSurfaces } from './villaEnvelope.js';
import { dressTimber, exteriorTimber } from './villaWeatheredFinish.js';
import { STOREY, VILLA_NORTH_RAMPS, VILLA_RAMPS, VILLA_RAILS, type VillaCollider, type VillaRamp } from './villaWorld.js';
import { markLongProfiles } from './villaProfileViewport.js';
import { guardTone, terraceGuard } from './villaTerraceGuard.js';
import type { VillaCloseStock } from './villaCloseStock.js';
import { fitVillaStairBody, villaStairFinishes } from './villaStairModel.js';

const grip: Section = [[-.018,-.021],[.018,-.021],[.031,-.014],[.035,-.004],[.035,.010],[.028,.021],[.014,.026],[-.014,.026],[-.028,.021],[-.035,.010],[-.035,-.004],[-.031,-.014]];
const post: Section = [[-.018,-.017],[.018,-.017],[.018,.011],[.010,.018],[-.011,.018],[-.018,.011]];
const shoe: Section = [[-.044,0],[.044,0],[.044,.052],[.037,.065],[.019,.072],[.011,.072],[.011,.050],[-.011,.050],[-.011,.072],[-.023,.072],[-.044,.056]];

// A 50 × 47 mm grasping section. The 11 mm underside key is milled into the
// timber, not a dark line: each post's brass tongue enters it from below.
const handstock: Section = [[-.006,-.025],[-.006,-.014],[.006,-.014],[.006,-.025],[.013,-.024],[.017,-.016],
  [.023,-.008],[.025,.001],[.023,.011],[.017,.019],[.008,.022],[-.008,.022],[-.017,.019],[-.023,.011],[-.025,.001],[-.023,-.008],[-.017,-.016],[-.013,-.024]];
const railHeight=1.025, offset=.035;
type RailPoint = [number,number,number];

/** Run the same section and its longitudinal grain through both turnbacks. Cross
 * sections stay vertical in plan, including where the incline levels into a bend. */
const fineGrip=dressGrip(handstock);
function sweepHandstock(path: RailPoint[],close=false) {
  const p:number[]=[], uv:number[]=[], idx:number[]=[], centers=path.map(v=>new THREE.Vector3(...v));
  const right=new THREE.Vector3(), up=new THREE.Vector3(), section=close?fineGrip:handstock, n=section.length;
  const rings=centers.map((c,i)=>{
    const prev=centers[Math.max(0,i-1)], next=centers[Math.min(centers.length-1,i+1)];
    const tangent=c.clone().sub(prev).normalize().add(next.clone().sub(c).normalize()).normalize();
    right.set(tangent.z,0,-tangent.x).normalize(); up.crossVectors(tangent,right);
    return section.map(([x,y])=>c.clone().addScaledVector(right,x).addScaledVector(up,y).toArray());
  });
  // Share normals down the length, preserve the arrises across the milled slot.
  let around=0;
  for(let j=0;j<n;j++) {
    const k=(j+1)%n, next=around+Math.hypot(section[k][0]-section[j][0],section[k][1]-section[j][1]), base=p.length/3;
    let along=0;
    for(let i=0;i<rings.length;i++) {
      if(i) along+=centers[i].distanceTo(centers[i-1]);
      p.push(...rings[i][j],...rings[i][k]); uv.push(along/2.5,around/.32,along/2.5,next/.32);
      const a=base+2*i; if(i) idx.push(a-2,a-1,a+1,a-2,a+1,a);
    }
    around=next;
  }
  const cap=THREE.ShapeUtils.triangulateShape(section.map(([x,y])=>new THREE.Vector2(x,y)),[]);
  for(const i of [0,rings.length-1]) {
    const start=p.length/3; rings[i].forEach((v,j)=>{p.push(...v);uv.push(section[j][0]/.32,section[j][1]/.32);});
    for(const [a,b,c] of cap) idx.push(start+a,start+(i?b:c),start+(i?c:b));
  }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();
  if(close){
    // The key retains square corners. Adjacent faces of the curved
    // shoulder agree at the seam even in grazing specular light.
    const normals=g.getAttribute('normal'),a=new THREE.Vector3(),c=new THREE.Vector3();
    for(let j=5;j<n;j++)for(let i=0;i<rings.length;i++){
      const k=2*(j*rings.length+i),l=k-2*rings.length+1;
      a.fromBufferAttribute(normals,k).add(c.fromBufferAttribute(normals,l)).normalize();
      normals.setXYZ(k,a.x,a.y,a.z);
      normals.setXYZ(l,a.x,a.y,a.z);
    }
  }
  return g;
}

export function createVillaStairAndGuards(parent: THREE.Object3D, m: VillaSurfaces, _galleryLight?: (id: string)=> THREE.Material, stock?:VillaCloseStock,detail?:VillaCloseStock,
    brush?:(material:THREE.MeshStandardMaterial,depth:number)=>void) {
  const b=new VillaModelBuilder(parent,'villa-stair-and-balustrades',stock);
  const finishes=villaStairFinishes(m), {hand, posts:casting, saddles:brass}=finishes;
  brush?.(casting,.66);brush?.(brass,.52);
  if(detail)b.localStock(detail,[hand,casting,brass,finishes.insert]);
  fitVillaStairBody(b,finishes,detail);
  type Return={at:number,radius:number,dir:number,landing:boolean};
  function gripRail(path:RailPoint[],turns:Return[]=[]){
    const plain=()=>b.geometry(sweepHandstock(path),hand);
    if(!detail){plain();return;}
    detail.model(plain,()=>{
      let head=0;
      const segment:RailPoint[]=[];
      for(const {at,radius,dir,landing} of turns){
        const [x,y,z]=path[at]!;
        segment.push(...path.slice(head,at+1));
        if(landing){
          // The ends enter the two sockets of a single T casting.
          b.geometry(sweepHandstock(segment,true),hand);
          b.geometry(stairReturn(dir),brass,[x+radius,y,z]);
          segment.length=0;
          segment.push(path[at+10]!);
        }else{
          for(let j=1;j<=44;j++){
            const a=Math.PI*j/44;
            segment.push([x+radius*(1-Math.cos(a)),y,z+dir*Math.abs(radius)*Math.sin(a)]);
          }
        }
        head=at+11;
      }
      segment.push(...path.slice(head));
      b.geometry(sweepHandstock(segment,true),hand);
    });
  }
  const metal=villaMaterial('#584e43',.38,.56);
  metal.name='guard/aged-bronze';metal.vertexColors=true;
  markLongProfiles(metal);
  /** One flight's handrail: the outer side is its own sweep, the inner side
   *  joins the chain, and both carry real posts and saddles. */
  const flightRail=(r:VillaRamp, chain:RailPoint[], turns:Return[], next:VillaRamp|undefined, first:boolean)=>{
    const run=r.endZ-r.startZ, rise=r.top-r.bottom, dir=Math.sign(run);
    for(const side of [-1,1]) {
      const edge=side<0?r.minX-.045:r.maxX+.045, hx=edge-side*offset, angle=-Math.atan(rise/run);
      const inboard=side===-dir, path:RailPoint[]=inboard?chain:[];
      if(!inboard || first) path.push([hx,r.bottom+railHeight,r.startZ]);
      for(const t of [.022,.978,1]) path.push([hx,r.bottom+railHeight+rise*t,r.startZ+run*t]);
      if(!inboard)gripRail(path);
      else if(next) {
        const nx=side>0?next.minX-.045+offset:next.maxX+.045-offset, radius=(nx-hx)/2;
        turns.push({at:path.length-1,radius,dir,landing:r.turn==='end'});
        for(let j=1;j<=10;j++) { const a=Math.PI*j/10;path.push([hx+radius*(1-Math.cos(a)),r.top+railHeight,r.endZ+dir*Math.abs(radius)*Math.sin(a)]); }
      }
      for(let i=0;i<=12;i+=2){
        const t=i/12,y=r.bottom+rise*t,z=r.startZ+run*t;
        // A socketed post goes through the folded bearing, not onto a floating
        // circular foot above an inclined surface. The timber still keys onto its saddle.
        const stem=()=>b.geometry(millSection('y',.978,post),casting,[edge,y+.449,z]);
        if(detail)detail.model(stem,()=>rakePost(b,casting,edge,y,z,rise/run));
        else stem();
        // A cast gooseneck shoulders against the post; its narrower tongue
        // disappears into the timber key. A hand fits behind the grip between saddles.
        const saddle: Section=[[-.016,-.094],[.015,-.094],[.017,-.077],[.035,-.067],[.040,-.054],[.040,-.011],
          [.030,-.011],[.030,-.047],[.025,-.054],[.002,-.060],[-.016,-.069]];
        const fixing=()=>b.geometry(millSection('z',.061,saddle.map(([d,h])=>[-side*d,h])),brass,[edge,y+railHeight,z],[angle,0,0]);
        if(detail)detail.model(fixing,()=>castSaddle(b,brass,edge,y+railHeight,z,side,angle));
        else fixing();
      }
    }
  };
  const inner:RailPoint[]=[],innerTurns:Return[]=[];
  VILLA_RAMPS.forEach((r,flight)=>flightRail(r,inner,innerTurns,VILLA_RAMPS[flight+1],flight===0));
  gripRail(inner,innerTurns);
  // The four-way branch keeps its own continuous handrail: up the west flight,
  // hairpin at the north arrival, down the east flight, hairpin at the landing.
  const branch:RailPoint[]=[],branchTurns:Return[]=[];
  VILLA_NORTH_RAMPS.forEach((r,flight)=>flightRail(r,branch,branchTurns,VILLA_NORTH_RAMPS[flight+1],flight===0));
  gripRail(branch,branchTurns);
  // The landings join the two chains: the divider rail crosses the landing's
  // north edge in both directions.
  for(const base of [0,STOREY]){
    const y=base+1.8+railHeight;
    gripRail([[1.09,y,-5.5],[1.09,y,-6.9]]);
    gripRail([[1.31,y,-6.9],[1.31,y,-5.5]]);
  }
  for(const r of VILLA_RAILS.filter(s=>s.maxZ-s.minZ>1||s.maxX-s.minX>1)) {
    if(terraceGuard(b,r,m.glass,metal,shoe,grip,stock))continue;
    const w=r.maxX-r.minX,d=r.maxZ-r.minZ,h=r.maxY-r.minY, length=Math.max(w,d), n=Math.ceil(length/1.85), step=length/n;
    b.at((r.minX+r.maxX)/2,r.minY,(r.minZ+r.maxZ)/2,w>d?0:Math.PI/2,()=>{
      b.geometry(guardTone(millSection('x',length,shoe)),metal,[0,0,0]);
      const inside=r.minY<7.19 && r.minZ>-13.2 && r.maxZ<.65 && r.minX>-.96 && r.maxX<3.4;
      const rebated:Section=[[-.030,-.020],[-.013,-.032],[-.010,-.032],[-.010,-.013],[.010,-.013],[.010,-.032],[.013,-.032],
        [.030,-.020],[.033,-.006],[.031,.007],[.023,.017],[.010,.021],[-.010,.021],[-.023,.017],[-.031,.007],[-.033,-.006]];
      b.geometry(inside?millSection('x',length,rebated):guardTone(millSection('x',length,grip)),inside?hand:metal,[0,h,0]);
      for(let i=0;i<n;i++){
        // Each real 18mm laminated pane terminates in the base shoe, with a visible panel joint.
        const x=-length/2+step*(i+.5);
        b.box(x,(h+.040)/2,0,step-.017,h-.077,.018,m.glass,0);
        for(const side of [-1,1]) {
          const px=x+side*(step/2-.095);
          b.geometry(guardTone(millSection('y',.065,[[-.036,-.015],[.036,-.015],[.036,.015],[.025,.020],[-.025,.020],[-.036,.015]])),metal,[px,.135,0]);
        }
      }
    });
  }
  return b.finish();
}

export function createVillaPergola(parent: THREE.Object3D,m:VillaSurfaces,light:THREE.Material) {
  const b=new VillaModelBuilder(parent,'villa-mortised-pergola'), colliders:VillaCollider[]=[], timber=exteriorTimber(m);
  let cut=0;
  const postSection:Section=[[-.064,-.08],[.064,-.08],[.08,-.064],[.08,.064],[.064,.08],[-.064,.08],[-.08,.064],[-.08,-.064]];
  for(const x of [-10.3,-3.1]) for(const z of [1.3,7]) {
    // Standoff shoe keeps end grain above the roof. The inset neck enters the carrying beam.
    b.geometry(millSection('y',.016,postSection.map(([u,v])=>[u*1.53,v*1.53])),m.bronze,[x,7.208,z]);
    b.geometry(millSection('y',.077,postSection.map(([u,v])=>[u*.68,v*.68])),m.bronze,[x,7.2545,z]);
    // The shoe is visibly narrower than the end grain. Two cheek plates and a
    // real side pin bear on the post, leaving an aired/draining gap beneath it.
    const pin:Section=[[0,0],[.019,0],[.019,.004],[.014,.009],[0,.009]];
    for(const side of [-1,1]) {
      const cheek:Section=[[-.062,0],[.062,0],[.062,.137],[.048,.156],[-.048,.156],[-.062,.137]];
      b.geometry(millSection('x',.008,cheek),m.bronze,[x+side*.084,7.216,z]);
      b.geometry(turnSection(pin,10),m.bronze,[x+side*.088,7.334,z],[0,0,-side*Math.PI/2]);
    }
    b.geometry(dressTimber(millSection('y',2.574,postSection),'y',cut++),timber,[x,8.58,z]);
    b.geometry(dressTimber(millSection('y',.114,postSection.map(([u,v])=>[u*.78,v*.80])),'y',cut++),timber,[x,9.924,z]);
    colliders.push({minX:x-.08,maxX:x+.08,minZ:z-.08,maxZ:z+.08,minY:7.2,maxY:9.9});
    const side=z<4?1:-1;
    const hanger: Section=[[-.066,-.034],[.063,-.034],[.084,-.015],[.084,.028],[-.015,.045],[-.066,.026]];
    b.geometry(millSection('x',.079,hanger),m.bronze,[x,9.795,z+side*.055]);
    const knee:Section=[[.016,0],[.385,.362],[.385,.412],[.265,.412],[.205,.341],[.145,.273],[.106,.235],[.065,.214],[.016,.197]];
    const brace=dressTimber(millSection('x',.072,knee.map(([u,v])=>[u*side,v])),'z',cut++);
    const p=brace.getAttribute('position'), uv=brace.getAttribute('uv');
    for(let j=0;j<p.count;j++) uv.setXY(j,(p.getY(j)+p.getZ(j)*side)*Math.SQRT1_2/2.5,(p.getX(j)+(p.getY(j)-p.getZ(j)*side)*Math.SQRT1_2)/.35);
    b.geometry(brace,timber,[x,9.44,z]);
    for(const dx of [-.081,.081]) b.geometry(turnSection([[.014,0],[.018,.002],[.018,.006],[.014,.009],[0,.009]],8),m.bronze,[x+dx,9.76,z],[0,0,dx>0?-Math.PI/2:Math.PI/2]);
  }
  for(const x of [-10.3,-3.1]) b.geometry(dressTimber(millSection('z',6.27,[[-.10,-.098],[-.083,-.116],[.083,-.116],[.10,-.098],[.10,.055],[.063,.055],[.063,.106],[-.063,.106],[-.063,.055],[-.10,.055]]),'z',cut++),timber,[x,9.95,4.15]);
  const rafter:Section=[[-3.93,.062],[-3.88,.085],[3.88,.085],[3.93,.062],[3.90,.016],[3.84,.002],[3.76,-.053],
    [3.69,-.074],[3.66,-.074],[3.66,-.040],[3.53,-.040],[3.53,-.074],[-3.53,-.074],[-3.53,-.040],[-3.66,-.040],[-3.66,-.074],[-3.69,-.074],[-3.76,-.053],[-3.84,.002],[-3.90,.016]];
  for(let z=1.1;z<=7.2;z+=.4) b.geometry(dressTimber(millSection('z',.112,rafter),'x',cut++,(_x,_y,_z,ny)=>ny>.65?1.05:.96),timber,[-6.7,10.055,z]);
  for(const z of [1.4,6.9]) {
    const path=Array.from({length:19},(_,i)=>new THREE.Vector3(-10.25+7.1*i/18,9.8-.42*Math.sin(Math.PI*i/18),z));
    b.geometry(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),24,.009,6,false),m.bronze);
    for(let i=0;i<path.length;i+=2) {const v=path[i]!;
      b.geometry(turnSection([[.015,-.052],[.020,-.044],[.022,-.025],[.019,-.010],[.008,0]],12),m.bronze,[v.x,v.y,v.z]);
      b.geometry(turnSection([[0,-.138],[.020,-.134],[.031,-.119],[.035,-.103],[.030,-.084],[.019,-.070],[.014,-.050],[.014,-.043]],16),light,[v.x,v.y,v.z]);
    }
  }
  b.finish();return colliders;
}
