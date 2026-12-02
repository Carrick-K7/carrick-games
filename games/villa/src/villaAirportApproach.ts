import * as THREE from 'three';
import { VILLA_AIRFIELD } from './villaAirfieldLayout.js';
import { VILLA_AIRPORT_APPROACH_STATIONS as stations, VILLA_AIRPORT_CAP_STEPS, VILLA_AIRPORT_DROPOFF as head, VILLA_AIRPORT_SHOULDER, villaAirportRoadbedHeight, villaApproachCapPoint, villaApproachOffset } from './villaAirportApproachLayout.js';
import { VILLA_AIRPORT_MOUTH, VILLA_AIRPORT_THROAT_END, type VillaPavingRow } from './villaAirportApproachMouth.js';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';
import { villaRegionalMeadowHeight } from './villaDownlandRelief.js';
import { VILLA_SOUTH_GATE as gate } from './villaSouthGateLayout.js';
import { mineralAggregate } from './villaWeatheredDrive.js';
import { registerVillaAirportContact } from './villaMotorFinish.js';

type Point = { x: number; z: number };
const smooth = (n: number) => { const t = Math.max(0, Math.min(1, n)); return t*t*(3-2*t); };
const mix = (a: number, b: number, t: number) => a+(b-a)*t;
const grade = (p: Point) => villaAirportRoadbedHeight(p.x,p.z,villaTerrainGroundHeight);
// The original road is 40 mm above terrain, including its sealed edge. The new
// mouth laps the seal, then meets actual tyre height outside the gate.
const top = (p: Point) => grade(p) + .004 + .053 * (p.x >= 34 ? 0 : 1-smooth((p.z-gate.z)/10));
const curb = (p: Point) => p.x > 80 ? smooth((97-p.z)/18) : 0;
const shoulder = (p: Point) => mix(VILLA_AIRPORT_SHOULDER,head.footway,curb(p));

/** A single indexed, upward-facing opaque surface batch. Vertices meet along
 * each strip; finish changes do not add transparent decals or shadow passes. */
class Paving {
  p: number[] = []; uv: number[] = []; colors: number[] = []; indices: number[] = [];
  private tint = new THREE.Color();
  vertex(p: Point, y: number, color: number, tone = 1, repeat = .64) {
    const i=this.p.length/3; this.p.push(p.x,y,p.z); this.uv.push(p.x/repeat,p.z/repeat);
    this.tint.setHex(color).multiplyScalar(tone); this.colors.push(this.tint.r,this.tint.g,this.tint.b); return i;
  }
  face(a: number,b: number,c: number) {
    const p=this.p, dx=p[3*b]!-p[3*a]!, dz=p[3*b+2]!-p[3*a+2]!, ex=p[3*c]!-p[3*a]!, ez=p[3*c+2]!-p[3*a+2]!;
    const det=dz*ex-dx*ez; if(Math.abs(det)>1e-9)this.indices.push(a,det>0?b:c,det>0?c:b);
  }
  rows(previous: number[],next: number[]) { for(let j=1;j<previous.length;j++) { this.face(previous[j-1]!,next[j-1]!,previous[j]!); this.face(previous[j]!,next[j-1]!,next[j]!); } }
  geometry() {
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));g.setIndex(this.indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();g.userData.villaRigidBatch=true;return g;
  }
}
const fabric = (p: Point) => .028*Math.sin(.41*p.x+.21*p.z)+.018*Math.cos(.19*p.x-.34*p.z);
function bed(b:Paving, rows: VillaPavingRow[]) {
  const fractions=[-1,-.94,-.72,-.48,0,.48,.72,.94,1];
  let previous:number[]=[], outer:number[][]=[[],[]];
  for(const row of rows) {
    const pavement=fractions.map(f=>{const p=row.point(row.half*f),nearMouth=p.x<32&&p.z<160;
      const wheel=Math.cos(4*Math.PI*f),edge=Math.abs(f)>=.99;
      return b.vertex(p,top(p),edge?0x8b8a7c:nearMouth?0x73746d:0x686d6c,1+fabric(p)-.026*wheel);});
    b.rows(previous,pavement);previous=pavement;
    for(const [sideIndex,side] of [-1,1].entries()) {
      const lip=row.point(side*row.half),concrete=curb(lip),w=shoulder(lip);
      // In the court the grass plinth already supports the walk. On the open
      // road the fill batters down over several metres to the exterior meadow.
      const exterior=lip.x>50?1:smooth((lip.z-162)/2.2);
      const toeWidth=mix(.22,8.3+.85*Math.sin(.09*lip.z+.045*lip.x),exterior)*(1-concrete)+.21*concrete;
      const at=(d:number)=>row.point(side*(row.half+d)), foot=at(w+toeWidth);
      const toeY=mix(mix(villaTerrainGroundHeight(lip.x,lip.z)-.035,villaRegionalMeadowHeight(foot.x,foot.z)-.08,exterior),VILLA_AIRFIELD.benchY-.03,concrete);
      const inner=top(lip)-.006, outerY=inner+mix(-.032,.016,concrete);
      const profile=[
        b.vertex(lip,inner,concrete>.5?0xb1ada2:0x958e7e,.97,1.02),
        b.vertex(at(.16),inner+concrete*.018,concrete>.5?0xd0c8b3:0xa59b85,1+fabric(lip),.95),
        b.vertex(at(w),outerY,concrete>.5?0xbcb7a5:0x97967d,.98+fabric(lip),1.05),
      ];
      for(const t of [.43,1]) {const p=at(w+toeWidth*t);profile.push(b.vertex(p,mix(outerY,toeY,smooth(t)),t<.25?0x838965:t<.7?0x71815b:0x61724e,.94+fabric(p),1.7));}
      b.rows(outer[sideIndex]!,profile); outer[sideIndex]=profile;
    }
  }
}
function headCourt(b:Paving) {
  const centre=b.vertex(head,top(head),0x686d6c),r=head.radius,w=head.footway;
  let previous:number[]=[];
  for(let i=0;i<=VILLA_AIRPORT_CAP_STEPS;i++) {
    const p=(d:number)=>villaApproachCapPoint(i/VILLA_AIRPORT_CAP_STEPS,d);
    const ring=[r*.48,r*.94,r,r+.16,r+w,r+w+.21].map((d,k)=>{
      const q=p(d);return b.vertex(q,k<3?top(q):k===3?top(q)+.012:k===4?top(q)+.01:VILLA_AIRFIELD.benchY-.03,
        [0x686d6c,0x686d6c,0x8b8a7c,0xd0c8b3,0xbcb7a5,0x71815b][k]!,1+fabric(q));});
    if(previous.length){b.face(centre,previous[0]!,ring[0]!);b.rows(previous,ring);}previous=ring;
  }
}
function markings(b:Paving) {
  const strip=(start:number,end:number,side:number,width:number,color:number)=>{
    let last:number[]=[];
    // Interpolate the painted cuts on the already-chorded road rows. A stripe
    // sampled independently every N metres slips below a concave road at a crest.
    for(let i=1;i<stations.length;i++){
      const a=stations[i-1]!,c=stations[i]!;if(c.s<=start)continue;if(a.s>=end)break;
      const row=(s:number)=>[-.5,.5].map(k=>{
        const pa=villaApproachOffset(a,side*(a.half-.31)+k*width),pc=villaApproachOffset(c,side*(c.half-.31)+k*width),t=(s-a.s)/(c.s-a.s);
        const p={x:mix(pa.x,pc.x,t),z:mix(pa.z,pc.z,t)};return b.vertex(p,mix(top(pa),top(pc),t)+.011,color,.96+fabric(p));
      });
      if(!last.length)last=row(Math.max(a.s,start));const next=row(Math.min(c.s,end));b.rows(last,next);last=next;
    }
  };
  const last=stations[stations.length-1]!.s-22;
  for(const side of [-1,1])strip(16,last,side,.105,0xc5c4b6);
  for(let s=18;s+3.4<=last;s+=9)strip(s,s+3.4,0,.14,0xe1d6ab);
}
export function addVillaAirportApproach(parent:THREE.Object3D): THREE.Group {
  const root=new THREE.Group();root.name='villa-airport-approach';parent.add(root);
  const b=new Paving(),rows=[...VILLA_AIRPORT_MOUTH];
  for(const p of stations) if(p.s>VILLA_AIRPORT_THROAT_END-stations[0]!.z+1e-6)rows.push({half:p.half,point:(d:number)=>villaApproachOffset(p,d)});
  bed(b,rows);headCourt(b);markings(b);
  const mat=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.95,map:mineralAggregate()});mat.name='airport approach / sealed aggregate, limestone and turf';
  const mesh=new THREE.Mesh(b.geometry(),mat);mesh.name='airport approach / junction to terminal forecourt';mesh.receiveShadow=true;root.add(mesh);
  registerVillaAirportContact(parent,root);return root;
}
