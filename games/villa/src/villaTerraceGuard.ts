import * as THREE from 'three';
import { millSection, type Section } from './villaArchitecturalStock.js';
import { GUARD_MILL } from './villaGuardMill.js';
import type { VillaModelBuilder } from './villaModel.js';
import { VillaCloseStock } from './villaCloseStock.js';
import { STOREY, VILLA_RAILS, type VillaCollider } from './villaWorld.js';

type G=THREE.BufferGeometry;
type RGB=readonly [number,number,number];
// Linear tints relative to the patinated bronze carrier. A light graphite
// gasket remains distinct from the lit bolt faces and the dark rail
// in a night sky. No emissive term on any of the forged pieces.
const shade:RGB=[.57,.63,.68],rim:RGB=[2.56,2.31,1.86],bronze:RGB=[1.44,1.38,1.27];
const metric=(s:Section):Section=>s.map(([a,h])=>[a*.001,h*.001]);
const cap=metric(GUARD_MILL.cap);
const recess:Section=[[-.044,0],[.044,0],[.044,.052],[.037,.065],[.019,.072],[.011,.072],
  [.011,.050],[-.011,.050],[-.011,.072],[-.019,.072],[-.037,.065],[-.044,.052]];
const bead:Section=[[.009,.050],[.011,.050],[.011,.069],[.014,.071],[.014,.073],[.009,.076]];
const pocket:Section=[[.009,-.010],[.009,-.023],[.012,-.022],[.012,-.021],[.0106,-.021],[.0106,-.010]];
const exterior=(r:VillaCollider)=>r.minY>=STOREY*2 && (r.minX<-20||r.maxX>20)||r.minZ>8.5;
const panels=VILLA_RAILS.filter(exterior);
export function villaGuardStock(){
  return new VillaCloseStock(panels.map(r=>new THREE.Box3(
    new THREE.Vector3(r.minX,r.minY,r.minZ),new THREE.Vector3(r.maxX,r.maxY,r.maxZ))));
}

export function guardTone(g:G,color:RGB=[1,1,1]) {
  const count=g.getAttribute('position').count,c=new Float32Array(count*3);
  for(let i=0;i<count;i++)c.set(color,i*3);
  g.setAttribute('color',new THREE.BufferAttribute(c,3));return g;
}

// A turned button with a real hexagonal keyway, 6 mm across flats. Draw
// the radial bands with independent normals so the shoulder stays sharp.
function button(){
  const xyz:number[]=[],rgb:number[]=[];
  const rings:Section=[...GUARD_MILL.button,[3.25,5.1],[3,4.85],[3,1.55]];
  const pt=(i:number,j:number)=>{
    const theta=Math.PI*j/12,[r,d]=rings[i]!;
    const a=i<GUARD_MILL.button.length?r:r/Math.cos((j%4-2)*Math.PI/12);
    return [.001*a*Math.cos(theta),.001*a*Math.sin(theta),.001*d];
  };
  for(let j=0;j<24;j++){
    for(let i=0;i<rings.length-1;i++){
      const a=pt(i,j),b=pt(i,j+1),c=pt(i+1,j+1),d=pt(i+1,j);
      xyz.push(...a,...b,...c,...a,...c,...d);
      const tint=i>=8?shade:i===2||i===3?bronze:rim;
      for(let k=0;k<6;k++)rgb.push(...tint);
    }
    xyz.push(0,0,.00155,...pt(9,j),...pt(9,j+1));rgb.push(...shade,...shade,...shade);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();return g;
}

function laminate(width:number,height:number,near:boolean) {
  // Negative islands belong only to safety glass. Coated exterior windows
  // and the uncoated interior stair keep their existing charts.
  const shape=near?millSection('y',height,[
    [-width/2,-.0078],[-width/2+.0012,-.009],[width/2-.0012,-.009],[width/2,-.0078],
    [width/2,.0078],[width/2-.0012,.009],[-width/2+.0012,.009],[-width/2,.0078],
  ],'socketed'):new THREE.BoxGeometry(width,height,.018);
  const uv=shape.getAttribute('uv'),normal=shape.getAttribute('normal');
  for(let j=0;j<uv.count;j++)uv.setX(j,Math.abs(normal.getZ(j))>.95?-1:-2);
  return shape;
}

/** The long rails and their returns land on shared 45 degree mitres
 * through BOTH socket and grip. The wall end of each short balcony
 * return terminates behind the outer face of the stone jamb. */
export function terraceGuard(b:VillaModelBuilder,r:VillaCollider,glass:THREE.Material,
  metal:THREE.Material,shoe:Section,grip:Section,stock?:VillaCloseStock){
  if(!exterior(r))return false;
  const x=(r.minX+r.maxX)/2,z=(r.minZ+r.maxZ)/2,along=r.maxX-r.minX>1;
  const balcony=r.minY<7, h=r.maxY-r.minY;
  const west=along? (balcony?-11.45:-24.15) : -(balcony?11.45:8.95);
  const east=along? (balcony?1.45:28.15) : -(balcony?9.106:-18.15);
  const s=Math.sign(along?z:x-(balcony?-5:2));
  const length=east-west,n=Math.ceil(Math.max(r.maxX-r.minX,r.maxZ-r.minZ)/1.85),step=length/n;
  const mill=(section:Section,y:number,color:RGB)=>{
    const g=millSection('x',length,section,'socketed'),p=g.getAttribute('position');
    for(let k=0;k<p.count;k++){
      const a=p.getX(k);
      if(a<0||along||!balcony)p.setX(k,a+Math.sign(a)*s*p.getZ(k));
    }
    g.computeVertexNormals();b.geometry(guardTone(g,color),metal,[0,y,0]);
  };
  const flip=(a:Section,side:number):Section=>a.map(([z,y])=>[z*side,y]);
  const make=(near:boolean)=>{
    const bolt=near?button():null;
    mill(near?recess:shoe,0,bronze);mill(near?cap:grip,h,bronze);
    if(near)for(const side of [-1,1]){
      mill(flip(bead,side),0,shade);
      mill(flip(pocket,side),h,shade);
      mill(flip([[.0155,-.0194],[.0197,-.0194],[.0199,-.0205],[.0153,-.0205]],side),h,rim);
      mill(flip([[.0439,.041],[.0439,.045],[.0444,.0446],[.0444,.0413]],side),0,shade);
    }
    for(let i=0;i<n;i++){
      const x=-length/2+step*(i+.5);
      const a=i===0?.011:.0085,d=i===n-1?.011:.0085;
      b.geometry(laminate(step-a-d,h-.064,near),glass,[x+(a-d)/2,(h+.040)/2,0]);
      for(const end of [-1,1]){
        const px=x+end*(step/2-.095);
        if(!bolt){
          const pad:Section=[[-.034,-.024],[.034,-.024],[.034,.024],[-.034,.024]];
          b.geometry(guardTone(millSection('y',.092,pad),bronze),metal,[px,.112,0]);
          continue;
        }
        for(const side of [-1,1]){
          b.geometry(guardTone(millSection('x',.068,flip(metric(GUARD_MILL.jaw),side)),bronze),metal,[px,0,0]);
          b.geometry(guardTone(new THREE.BoxGeometry(.071,.085,.002),shade),metal,[px,.116,side*.010]);
          b.geometry(bolt.clone(),metal,[px,.126,side*.02395],[0,side>0?0:Math.PI,0]);
        }
      }
    }
    bolt?.dispose();
  };
  b.at(x,r.minY,along?z:-(west+east)/2,along?0:Math.PI/2,()=>{
    if(stock)stock.model(()=>make(false),()=>make(true));
    else make(false);
  });
  return true;
}
