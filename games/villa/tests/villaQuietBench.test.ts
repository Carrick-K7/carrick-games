import * as THREE from 'three';
import { expect, it } from 'vitest';
import { footBench, type Bench } from '../src/villaQuietBench.js';
import { settleDie } from '../src/villaSettleDie.js';
import { VILLA_BEDROOM_LAYOUT } from '../src/villaBedroomLayout.js';
import { benchButtons } from '../src/villaBenchBoxing.js';
import { dress,clothCutAt } from '../src/villaUpholsteryFinish.js';

function measure(g:THREE.BufferGeometry) {
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),idx=g.index;
  const u=new THREE.Vector3(),v=u.clone(),w=u.clone(),a=u.clone(),m=u.clone();
  let least=Infinity,volume=0,bad=0,order=0;
  const count=idx?.count??p.count;
  for(let i=0;i<count;i+=3){
    const [j,k,l]=[i,i+1,i+2].map(t=>idx?idx.getX(t):t);
    u.fromBufferAttribute(p,j);v.fromBufferAttribute(p,k);w.fromBufferAttribute(p,l);
    a.copy(v).sub(u).cross(w.sub(u));
    volume+=u.dot(a)/6;
    least=Math.min(least,a.length());
    m.fromBufferAttribute(n,j).add(v.fromBufferAttribute(n,k)).add(w.fromBufferAttribute(n,l));
    if(m.dot(a)<-1e-12)bad++;
    if(m.dot(a)<=0)order++;
  }
  g.computeBoundingBox();
  return {least,volume,bad,order,faces:count/3,box:g.boundingBox!};
}

function topAt(g:THREE.BufferGeometry,x:number,z:number){
  const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial());
  const ray=new THREE.Raycaster(new THREE.Vector3(x,.62,z),new THREE.Vector3(0,-1,0));
  const first=ray.intersectObject(mesh,false)[0];
  mesh.material.dispose();
  expect(first).toBeDefined();
  return first.point.y;
}
for(const which of ['master','guest'] as Bench[])for(const fine of [false,true]){
  it(which+' measures the rolled oak against the solid die and preserves the seat datum, fine '+fine,()=>{
    const ref=settleDie[which],foot=which==='guest'?0:.026;
    const parts=new Map<string,THREE.BufferGeometry[]>(), totals=new Map<string,number>();
    footBench((_,g,name)=>{
      const list=parts.get(name)??[];
      parts.set(name,[...list,g]);
      const {box,least,bad,volume,faces,order}=measure(g);
      totals.set(name,(totals.get(name)??0)+faces);
      if(process.env.SETTLE_STUDY&&!list.length)console.log(name,least,volume,bad,order,box.min.y,box.max.y);
      expect.soft(least,name).toBeGreaterThan(1e-13);
      expect.soft(bad,name).toBe(0);
      expect.soft(volume,name).toBeGreaterThan(0);
      if(name==='bent'){
        const difference=Math.abs(volume*1e9/ref.volume-1);
        expect.soft(difference).toBeLessThan(fine?.001:.009);
        if(process.env.SETTLE_STUDY)console.log('error',difference);
      }
    },which,fine,1.7);
    if(process.env.SETTLE_STUDY)console.log(Object.fromEntries(totals));
    for(const [name,start,end,n] of [
      ['glide',foot,foot+.005,4],['shoe',foot+.005,foot+.012,4],
      ['bent',foot+.012,.338,2],['dish',.338,.382,1],['slip',.382,.389,1],
      ['stretcher',.252,.296,1]
    ]as const){
      const pieces=parts.get(name)!;
      expect(pieces).toHaveLength(n);
      for(const g of pieces){
        expect(g.boundingBox!.min.y).toBeCloseTo(start,6);
        expect(g.boundingBox!.max.y).toBeCloseTo(end,6);
      }
    }
    const body=parts.get('cushion')![0], {width,depth}=VILLA_BEDROOM_LAYOUT[which].bench;
    const box=body.boundingBox!;
    expect(box.min.y).toBeCloseTo(.389,6);
    expect(box.max.y).toBeLessThan(.533);
    expect(box.min.z).toBeGreaterThan(-depth/2);
    expect(box.max.x).toBeLessThan(width/2);
    const anchors=benchButtons(width,which==='guest');
    expect(parts.get('button')).toHaveLength(anchors.length);
    for(const x of anchors){
      const neck=topAt(body,x,0);
      expect(neck).toBeGreaterThan(.513);
      expect(neck).toBeLessThan(.517);
      expect(topAt(body,x+.099,.001)-neck).toBeGreaterThan(.008);
    }
    const g=dress(body.clone(),'flax');
    const uv=g.getAttribute('uv');
    let cotton=0;
    for(let i=0;i<uv.count;i++)if(clothCutAt(uv.getX(i),uv.getY(i))==='flax')cotton++;
    expect(cotton).toBe(uv.count);
    g.dispose();
  });
}
