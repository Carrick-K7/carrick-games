import {deepMattress} from '../src/villaDeepMattress.js';
import {headChannels} from '../src/villaHeadboard.js';
import * as THREE from 'three';
import {describe,expect,it} from 'vitest';
import { brow,bedHalf,shoulder,crestHeight,turnedFoot,rearPanel,type Side } from '../src/villaBowerProfile.js';
import { fitBed } from '../src/villaBedRail.js';

function metrics(g:THREE.BufferGeometry){
  const p=g.getAttribute('position'),ix=g.index,n=g.getAttribute('normal');
  let mass=0,worst=Infinity,surface=1,bad=0;
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),d=a.clone(),e=a.clone(),f=a.clone(),w=a.clone();
  const id=(i:number)=>ix?.getX(i)??i;
  for(let i=0;i<(ix??p).count;i+=3){
    const x=id(i),y=id(i+1),z=id(i+2);
    a.fromBufferAttribute(p,x);b.fromBufferAttribute(p,y);c.fromBufferAttribute(p,z);
    mass+=a.dot(d.crossVectors(b,c))/6;
    w.crossVectors(b.sub(a),c.sub(a));worst=Math.min(worst,w.length());
    const alignment=w.normalize().dot(d.fromBufferAttribute(n,x).add(e.fromBufferAttribute(n,y)).add(f.fromBufferAttribute(n,z)).normalize());
    surface=Math.min(surface,alignment);
    if(!(alignment>0))bad++;
  }
  return {triangles:(ix??p).count/3,mass:mass*1e6,worst,surface,bad};
}

describe('Sawn headboard, foot rail and bed runners',()=>{
  for(const room of ['master','guest'] as Side[])for(const fine of [false,true]){
    it('maintains two concentric mouldings and the recessed backing on the '+room+(fine?' fine':' room')+' profile',()=>{
      const path=shoulder(room,fine),half=bedHalf(room),top=crestHeight(room,.057);
      expect(path[0]).toEqual(path.at(-1));
      expect(top(0)).toBeCloseTo(1.733,6);
      let perimeter=0;
      for(let i=1;i<path.length;i++){
        const [x,y,nx,ny]=path[i],[a,b]=path[i-1];
        expect(Math.hypot(nx,ny)).toBeCloseTo(1,6);
        perimeter+=Math.hypot(x-a,y-b);
      }
      const planes=[brow(room,'brow',fine),brow(room,'key',fine),rearPanel(room,fine)];
      for(const g of planes)g.computeBoundingBox();
      expect(planes[0].boundingBox!.max.x).toBeCloseTo(half,6);
      expect(planes[2].boundingBox!.max.x).toBeCloseTo(half-.057,6);
      expect(planes[2].boundingBox!.max.z).toBeCloseTo(1.912,6);
      for(const [j,g] of planes.entries()){
        const r=metrics(g);
        if(process.env.BED_AUDIT)console.log(room,fine,j,r,perimeter);
        expect(r.mass).toBeGreaterThan(0);expect(r.worst).toBeGreaterThan(1e-11);
        expect(r.bad).toBe(0);
        if(j===1)expect(r.mass).toBeCloseTo(3.529*(perimeter-.0302*2*Math.PI)*2,0);
        g.dispose();
      }
    });
    it('keeps all exterior faces readable on the '+room+' frame '+fine,()=>{
      const parts=new Map<string,number>(),flaws:string[]=[];
      let cost=0;
      fitBed(room,fine,(_material,g,label)=>{
        parts.set(label,1+(parts.get(label)??0));
        const r=metrics(g);
        cost+=r.triangles;
        if(r.worst<1e-11||r.bad)flaws.push(label+JSON.stringify(r));
        g.dispose();
      });
      if(process.env.BED_AUDIT)console.log('frame',room,fine,cost,flaws.slice(0,3));
      expect(flaws).toEqual([]);
      for(const k of ['ankle','band','sole','pin','block','rail'])expect(parts.get(k)).toBe(4);
      expect(parts.get('slat')).toBe(10);
    });
  }
  for(const fine of [true,false])it('agrees with both revolved CAD volumes at the '+(fine?'fine':'room')+' cut',()=>{
    for(const [part,cc] of [['ankle',2597.9778],['band',111.38621]] as const){
      const g=turnedFoot(part,fine),r=metrics(g);
      if(process.env.BED_AUDIT)console.log(fine,part,r.mass,r.mass/cc-1);
      expect(Math.abs(r.mass/cc-1)).toBeLessThan(fine?.002:.020);
      g.dispose();
    }
  });
});

describe('Seven independent relief panels',()=>{
  for(const room of ['master','guest'] as Side[])for(const fine of [false,true])it('checks the '+room+' face and the physical upholstery at '+fine,()=>{
    const parts:THREE.Mesh[]=[],mat=new THREE.MeshStandardMaterial({side:THREE.DoubleSide});
    const bad:string[]=[];
    let cost=0;
    headChannels(room,fine,(_finish,g,label)=>{
      const r=metrics(g);
      cost+=r.triangles;
      const p=new THREE.Mesh(g,mat);
      p.name=label;
      parts.push(p);
      if(r.worst<1e-11||r.bad||r.mass<0)bad.push(label+JSON.stringify(r));
    });
    const width=2*(bedHalf(room)-.061)/7;
    const depth=(x:number,y:number)=>{
      const cast=new THREE.Raycaster(new THREE.Vector3(x,y,1.55),new THREE.Vector3(0,0,1));
      return cast.intersectObjects(parts,false)[0]?.point.z??1.95;
    };
    const readings=Array.from({length:15},(_,i)=>depth(width*(i/2-3.5),1.107));
    if(process.env.BED_AUDIT)console.log('velvet',room,fine,cost,bad.slice(0,3),readings.join(' '));
    expect(parts.filter(p=>p.name==='channel')).toHaveLength(7);
    expect(parts.filter(p=>p.name==='welting')).toHaveLength(8);
    const facing=parts.filter(p=>p.name==='lining');
    expect(facing).toHaveLength(1);
    const arc=crestHeight(room,.061);
    for(let k=1;k<=6;k++)for(const shift of [-.012,-.006,.006,.012]){
      const x=width*(k-3.5)+shift;
      for(const drop of [.003,.007,.012,.023]){
        const y=arc(x)-drop;
        const cast=new THREE.Raycaster(new THREE.Vector3(x,y,1.65),new THREE.Vector3(0,0,1));
        const layer=cast.intersectObject(facing[0],false);
        expect(layer[0].point.z).toBeCloseTo(1.8586,5);
        expect(layer.at(-1)!.point.z).toBeCloseTo(1.86,5);
        expect(depth(x,y)).toBeLessThan(1.859);
      }
    }
    const tails=parts.filter(p=>p.name.endsWith('-tail'));
    expect(tails).toHaveLength(10);
    for(const mesh of tails){
      mesh.geometry.computeBoundingBox();
      const box=mesh.geometry.boundingBox!;
      expect(box.max.z).toBeCloseTo(1.86032,5);
      expect(box.min.z).toBeLessThan(1.835);
    }
    for(let k=0;k<8;k++){
      const i=width*(k-3.5);
      const welt=parts.filter(p=>p.name==='welting')[k],tail=tails[k];
      for(let j=1;j<16;j++){
        const y=.51+.055*j;
        const cast=new THREE.Raycaster(new THREE.Vector3(i,y,1.65),new THREE.Vector3(0,0,1));
        const cords=cast.intersectObject(welt,false),tape=cast.intersectObject(tail,false);
        expect(cords.length).toBeGreaterThanOrEqual(2);
        expect(tape.length).toBeGreaterThanOrEqual(2);
        expect(tape[0].distance).toBeGreaterThan(cords[0].distance);
        expect(tape[0].distance).toBeLessThan(cords.at(-1)!.distance);
      }
    }
    expect(bad).toEqual([]);
    for(let i=0;i<15;i++){
      expect(readings[i]).toBeGreaterThan(1.703);
      expect(readings[i]).toBeLessThan(1.85);
      if(i%2){
        expect(readings[i-1]-readings[i]).toBeGreaterThan(.047);
        expect(readings[i+1]-readings[i]).toBeGreaterThan(.047);
      }
    }
    for(let i=-21;i<=21;i++){
      expect(depth(i*width/6,.801)).toBeGreaterThan(1.775);
    }
    for(const p of parts)p.geometry.dispose();
    mat.dispose();
  });
});

describe('Bed casing and ventilation',()=>{
  for(const room of ['master','guest'] as const)for(const fine of [false,true]){
    it('supports the complete perimeter, preserving open slots underneath / '+room+' '+fine,()=>{
      const width=room==='master'?2.55:2.1;
      const bridge:THREE.Mesh[]=[],lands:THREE.Mesh[]=[],slats:THREE.Mesh[]=[];
      const mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
      fitBed(room,fine,(_,g,kind)=>{
        const stock=kind==='rebate'?bridge:kind==='bearing'?lands:kind==='slat'?slats:null;
        if(stock)stock.push(new THREE.Mesh(g,mat));else g.dispose();
      });
      expect(lands.length).toBe(10);expect(bridge.length).toBe(1);
      const cloth=deepMattress(width,room==='guest',fine);
      const p=cloth.getAttribute('position'),bottom:number[]=[];
      // Select only the actual planar contact triangles, not the
      // projected envelope of the springs or the top piece.
      for(let j=0;j<p.count;j+=3){
        if(Math.max(p.getY(j),p.getY(j+1),p.getY(j+2))>.437001)continue;
        for(let k=j;k<j+3;k++)bottom.push(p.getX(k),p.getY(k),p.getZ(k));
      }
      const foot=new THREE.BufferGeometry();
      foot.setAttribute('position',new THREE.Float32BufferAttribute(bottom,3));
      const ticking=new THREE.Mesh(foot,mat);
      const eye=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0),0,.126);
      const launch=(x:number,z:number)=>eye.ray.origin.set(x,.48,z);
      const test=(x:number,z:number,nx:number,nz:number)=>{
        launch(x-.002*nx,z-.002*nz);
        const y=eye.intersectObject(ticking,false)[0]?.point.y;
        expect(y).toBeCloseTo(.437,6);
        expect(eye.intersectObjects(bridge,false)[0]?.point.y).toBeCloseTo(y,6);
        for(const distance of [.002,.012,.025]){
          launch(x+distance*nx,z+distance*nz);
          expect(eye.intersectObjects(bridge,false)[0]?.point.y).toBeCloseTo(.437,6);
        }
      };
      const u=width*.953*.5-.18,v=1.775*.953-.18;
      for(const a of [-1,1])for(const b of [-1,1]){
        for(let j=0;j<=16;j++){
          const theta=Math.PI*j/32,x=a*Math.cos(theta),z=b*Math.sin(theta);
          test(u*a+x*.18,v*b+z*.18,x,z);
        }
        for(let j=0;j<12;j++){
          test(a*(u+.18),b*v*(j+.42)/12,a,0);
          test(a*u*(j+.42)/12,b*(v+.18),0,b);
        }
      }
      // Open air between the slats is still visible from underneath.
      for(let i=-4;i<=4;i++){
        launch(.291,i*.345-.014375);
        expect(eye.intersectObjects([...bridge,...lands,...slats],false)).toHaveLength(0);
      }
      for(const land of lands){
        const q=land.geometry.getAttribute('position');
        let aperture=-Infinity;
        for(let i=0;i<q.count;i++){
          const dx=Math.abs(q.getX(i))-u,dz=Math.abs(q.getZ(i))-v;
          aperture=Math.max(aperture,Math.hypot(Math.max(0,dx),Math.max(0,dz)));
        }
        expect(aperture).toBeLessThan(.175);
      }
      for(const item of [...lands,...bridge,...slats,ticking])item.geometry.dispose();
      mat.dispose();cloth.dispose();
    });
  }
});
