import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { formedTube,panel,surround,vessel,type PathStation,type IndexedFittingBuilder } from './villaFittingGeometry.js';
import { VillaCloseStock } from './villaCloseStock.js';
import { VILLA_ELEVATOR as e } from './villaElevator.js';
import { sample01 } from './villaWeatheredFinish.js';

export const liftStock=()=>new VillaCloseStock([new THREE.Box3(
  new THREE.Vector3(e.minX,0,e.minZ),new THREE.Vector3(e.maxX,10.1,e.maxZ),
)]);

/** Cut 16 individual pieces from the same aggregate slab, with one true
 * 1.5 mm arris all around. Rotate in the stock plane, never flip the exposed face. */
export function cabinTerrazzo(w:number,d:number,index:number){
  const g=new RoundedBoxGeometry(w,.008,d,1,.0015);
  const uv=g.getAttribute('uv'),p=g.getAttribute('position');
  const phase=index%4*Math.PI/2,c=Math.cos(phase),s=Math.sin(phase);
  const u=sample01(index,252),v=sample01(index,98);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i)-.004;
    uv.setXY(i,u+x*c-z*s+y*.52,v+x*s+z*c+y*.43);
  }
  // The mineral bed already encloses the bottom face of each stone.
  // Preserve the arris, removing only triangles completely under that bed.
  const exposed:number[]=[];
  for(let i=0;i<p.count;i+=3){
    if(Math.max(p.getY(i),p.getY(i+1),p.getY(i+2))>-.003)exposed.push(i,i+1,i+2);
  }
  g.setIndex(exposed);
  return g;
}

export function liftRail(b:IndexedFittingBuilder,bronze:THREE.Material,steel:THREE.Material,span:number){
  // The straight is tangent to both bent ends. Keep the shanks, saddles
  // and bearing faces concentric inside the original 77 mm projection.
  const half=span/2,bend=.039,tip=.077-bend;
  const path:PathStation[]=[[-half,0,0,.024],[-half,0,.012,.0205],[-half,0,.024,.0205]];
  for(let i=0;i<=16;i++){
    const a=i*Math.PI/32;
    path.push([-half+bend*(1-Math.cos(a)),0,tip+bend*Math.sin(a),.0205]);
  }
  path.push([-half+bend+.018,0,.077,.0205]);
  const right=path.slice().reverse().map(([x,y,z,r]):PathStation=>[-x,y,z,r]);
  b.geometry(formedTube([...path,...right],48,0,[0,1,0]),bronze,[0,1.02,-7.367]);
  for(const x of [-half,half]){
    const foot=vessel([[.0215,0],[.030,0],[.031,.0009],[.031,.0023],[.030,.0031],
      [.028,.0035],[.0278,.0047],[.0278,.0077],[.0271,.0085],[.023,.0107],
      [.0225,.0113],[.0213,.0119],[.020,.0119],[.020,0]],64);
    b.geometry(drawnRings(foot,64),steel,[x,1.02,-7.367],[Math.PI/2,0,0]);
    const collet=vessel([[.0203,0],[.0214,0],[.0218,.0006],[.0218,.0025],[.0211,.0031],
      [.0211,.0053],[.0219,.0059],[.0219,.0079],[.0213,.0086],[.0202,.0086]],48);
    b.geometry(collet,bronze,[x,1.02,-7.351],[Math.PI/2,0,0]);
  }
}

export function plungerEnamel(){
  const m=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.32,metalness:.25,
    clearcoat:.48,clearcoatRoughness:.22});
  m.name='cabin / green vitreous enamel';
  return m;
}
export function plungerFace(fine:boolean) {
  const cap=fine?vessel([[.94,0],[.987,.0007],[1,.0014],[1,.0068],[.992,.0078],[.976,.0088],
    [.94,.00986],[.90,.0104],[.89,.01061],[.862,.01136],[.825,.0115],[.74,.0115],[0,.0115]],96):
    vessel([[.94,0],[1,.001],[1,.007],[.94,.010],[.83,.0115],[0,.0115]],24);
  const p=cap.getAttribute('position'),uv=new Float32Array(p.count*2);
  const c=new Float32Array(3*p.count);
  const silver=new THREE.Color(0xcac7b9),inset=new THREE.Color(0x193433);
  for(let i=0;i<p.count;i++){
    const r=Math.hypot(p.getX(i),p.getZ(i));
    (r<.878?inset:silver).toArray(c,3*i);
    uv[2*i]=.43+p.getX(i)*.039;
    uv[2*i+1]=.31+p.getZ(i)*.13;
  }
  cap.setAttribute('color',new THREE.BufferAttribute(c,3));
  cap.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  return cap;
}

export function plungerSeat(b:IndexedFittingBuilder,ring:THREE.Material,rubber:THREE.Material,
  x:number,y:number,z:number,r:number,fine:boolean){
  // A fine annular rebate separates the line of reflected light on
  // the rim from the return that bears on the black elastomer seal.
  const seat=fine?vessel([[r+.001,0],[r+.0088,0],[r+.0096,.0006],[r+.010,.0014],[r+.010,.0021],
    [r+.0097,.0028],[r+.009,.0045],[r+.0084,.00514],[r+.0079,.0054],[r+.0076,.0048],[r+.0072,.00474],
    [r+.0069,.00556],[r+.0058,.00639],[r+.0051,.00662],[r+.0043,.00664],[r+.003,.0064],
    [r+.0021,.0057],[r+.001,.004],[r+.001,0]],96):
    vessel([[r+.001,0],[r+.009,0],[r+.010,.002],[r+.009,.005],[r+.006,.0065],[r+.003,.006],[r+.001,.004],[r+.001,0]],24);
  b.geometry(seat,ring,[x,y,z],[-Math.PI/2,0,0]);
  b.geometry(vessel([[r-.001,.001],[r+.0012,.001],[r+.0012,.004],[r-.001,.004]],fine?72:20),
    rubber,[x,y,z],[-Math.PI/2,0,0]);
}

/** A shallow recessed service panel returns into the cabin ceiling.
 * Vents still pierce the carrier at x=±1.06 m, outside the centre
 * panel. Its lowest point stays behind the opal troughs. */
export function serviceCrown(b:IndexedFittingBuilder,stone:THREE.Material,bronze:THREE.Material,dark:THREE.Material,close:boolean){
  const seat=(g:THREE.BufferGeometry,m:THREE.Material,h:number)=>b.geometry(g,m,[0,h,-6.245],[Math.PI/2,0,0]);
  seat(surround(1.722,1.973,.067,[[0,-.002],[0,.002],[.025,.002],[.025,-.002]],close?14:3),dark,2.349);
  seat(surround(1.712,1.963,.062,close?
    [[0,-.003],[0,.001],[.001,.0024],[.003,.0034],[.005,.0036],[.008,.0031],
      [.010,.0017],[.011,.0002],[.011,-.003]]:
    [[0,-.003],[0,.003],[.011,.003],[.011,-.003]],close?14:3),bronze,2.346);
  seat(panel(1.676,1.927,.043,.008,close?.002:0),stone,2.343);
  if(!close)return;
  for(const end of [-1,1]){
    // The two rows do not cross the bedded ventilation slots.
    for(const sign of [-1,1])b.geometry(vessel([[.006,0],[.006,.0004],[.004,.0011],[.003,.0011],
      [.002,.0004],[.0001,.0004]],24),bronze,[sign*.81,2.339,end*.929-6.245],[Math.PI,0,0]);
  }
}

/** Unroll each stainless fitting round its perimeter. Retain a duplicate
 * vertex at the tool seam so the final face never stretches backwards over
 * the preceding rings. Constant UVs on a brushed material produce a
 * singular tangent frame, especially on the narrow elevator glazing stops. */
export function drawnRings(g:THREE.BufferGeometry,columns:number) {
  const vertices=g.getAttribute('position'),n=g.getAttribute('normal');
  if(!g.index||vertices.count%columns)throw Error('Invalid folded strip');
  const rows=vertices.count/columns, count=vertices.count+rows;
  const p=new Float32Array(count*3), normals=new Float32Array(count*3),uv=new Float32Array(count*2);
  const src=(j:number,i:number)=>j*columns+i%columns;
  const dst=(j:number,i:number)=>j*(columns+1)+i;
  const pos=(j:number,i:number)=>new THREE.Vector3().fromBufferAttribute(vertices,src(j,i));
  let width=0;
  for(let j=0;j<rows;j++){
    let length=0;
    if(j)width+=pos(j,0).distanceTo(pos(j-1,0));
    for(let i=0;i<=columns;i++){
      const k=dst(j,i);
      if(i)length+=pos(0,i).distanceTo(pos(0,i-1));
      pos(j,i).toArray(p,k*3);
      new THREE.Vector3().fromBufferAttribute(n,src(j,i)).toArray(normals,k*3);
      uv.set([length/1.60,width/.256],k*2);
    }
  }
  const map:number[]=[];
  for(let t=0;t<g.index.count;t+=3){
    const row=[0,1,2].map(k=>g.index!.getX(t+k));
    const wrap=row.some(v=>v%columns===columns-1);
    for(const v of row){
      const i=v%columns;
      map.push(dst(Math.floor(v/columns),wrap&&i===0?columns:i));
    }
  }
  g.setAttribute('position',new THREE.BufferAttribute(p,3));
  g.setAttribute('normal',new THREE.BufferAttribute(normals,3));
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  g.setIndex(map);
  return g;
}
