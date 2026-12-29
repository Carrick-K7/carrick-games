import { fitFirebox, kilnStock } from '../src/villaFirebox.js';
import { HEARTH_FLAMES } from '../src/villaInteriorHearth.js';
import { firewood,billets } from '../src/villaFirewood.js';
import { cache,support } from './villaSupportingFaces.js';

import * as THREE from 'three';
import { hearthCuts,KILN_WIDTH } from '../src/villaKilnChart.js';
import { VILLA_FIREPLACE_WALL } from '../src/villaLivingLayout.js';
import { VILLA_FIRE_TRANSFER } from '../src/villaKilnPlate.js';
import { VILLA_EMBER_PLATE } from '../src/villaEmberPlate.js';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { grateStock } from '../src/villaIronHearth.js';
import { FIRED_STOCK } from '../src/villaCastGrate.js';

it('rests the hearth irons on four feet with separate turned heads and four seated bars',()=>{
  const g=grateStock(), finish=new THREE.MeshBasicMaterial();
  try{
    const mesh=new THREE.Mesh(g,finish);
    const shoot=(x:number,y:number,z:number,dx=0,dy=-1,dz=0)=>
      new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(dx,dy,dz),0,1)
        .intersectObject(mesh,false)[0]?.point;
    for (const side of [-1,1]) {
      const x=.616*side;
      for(const z of [.129,.59]){
        expect(shoot(x,.175,z,0,1)?.y).toBeCloseTo(.221,6);
        expect(shoot(x+side*.025,.175,z,0,1)).toBeUndefined();
      }
      expect(shoot(x,.19,.351,0,1)?.y).toBeGreaterThan(.282);
      for(const a of [-1,1]){
        const start=x+a*.08;
        expect(shoot(start,.452,.596,-a,0)?.x).toBeCloseTo(x+a*.02545,6);
        expect(shoot(start,.452,.614,-a,0)?.x).toBeCloseTo(x+a*.017,6);
      }
    }
    for(const station of FIRED_STOCK.sockets){
      for(const x of [-.71,-.616,-.488,0,.298,.616,.71]){
        expect(shoot(x,.67,station*.001)?.y).toBeCloseTo(.343,6);
        expect(shoot(x,.15,station*.001,0,1)?.y).toBeLessThan(.313);
      }
      expect(shoot(.734,.66,station*.001)).toBeUndefined();
    }
    expect(shoot(0,.66,.235)).toBeUndefined();
    expect(shoot(0,.66,.342)).toBeUndefined();
    expect(shoot(0,.66,.475)).toBeUndefined();
  }finally{g.dispose();finish.dispose();}
});

it('keeps the facing, bearing planes and bevel normals on the metric castings',()=>{
  const g=grateStock(),p=g.getAttribute('position'),n=g.getAttribute('normal');
  try{
    expect(p.count/3).toBe(7280);
    const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),face=a.clone(),v=a.clone();
    let minimum=1,aligned=1;
    for(let i=0;i<p.count;i+=3){
      a.fromBufferAttribute(p,i); b.fromBufferAttribute(p,i+1); c.fromBufferAttribute(p,i+2);
      face.crossVectors(b.sub(a),c.sub(a));
      minimum=Math.min(minimum,face.length()/2);
      face.normalize();
      for(let j=i;j<i+3;j++){
        v.fromBufferAttribute(n,j);
        aligned=Math.min(aligned,v.dot(face));
      }
    }
    expect(minimum).toBeGreaterThan(8e-7);
    expect(aligned).toBeGreaterThan(.86);
    expect(g.getAttribute('color').count).toBe(p.count);
  }finally{g.dispose();}
});

it('supports both low logs on flat grate crowns and rests the third log across both with six measured contacts',()=>{
  const irons=grateStock(),rails=cache(irons);
  const logs=[0,1,2].map(id=>firewood(id));
  try {
    for(const [i,g] of logs.entries()){
      const {x}=billets[i];
      const [a,b]=i===2?[support(cache(logs[0]),g,0,0)[0],support(cache(logs[1]),g,0,1)[1]]:support(rails,g,x);
      for(const h of [a,b]){
        expect(Math.abs(h.dy)).toBeLessThan(.000001);
        if(i<2)expect(h.y).toBeCloseTo(.343,6);
      }
      expect(a.x).toBeLessThan(x);
      expect(b.x).toBeGreaterThan(x);
      expect(b.x-a.x).toBeGreaterThan(.105);
    }
    expect(logs[1].boundingBox!.min.z).toBeGreaterThan(logs[0].boundingBox!.max.z);
  }finally{irons.dispose();for(const g of logs)g.dispose();}
});

it('wraps the firebox continuously with clay, leaves cut mortar, and starts every flame inside wood',()=>{
  const root=new THREE.Group(),map=new THREE.Texture();
  const material=fitFirebox(root,0,-.31,map);
  const kiln=root.getObjectByName('hearth/fired-surfaces') as THREE.Mesh;
  const g=kiln.geometry,p=g.getAttribute('position'),q=g.getAttribute('uv1'),n=g.getAttribute('normal');
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),d=new THREE.Vector3();
  let area=1,thin=1,normal=1,mixed=0;
  const count=[0,0,0,0,0,0];
  try {
    expect(root.children).toHaveLength(2);
    for(const m of root.children){
      expect(m.castShadow&&m.receiveShadow).toBe(true);
      expect((m as THREE.Mesh).geometry.userData.villaRigidBatch).toBe(true);
    }
    for(let i=0;i<p.count;i+=3){
      const channel=Math.floor(q.getY(i)/4);
      count[channel]++;
      if(channel!==Math.floor(q.getY(i+1)/4)||channel!==Math.floor(q.getY(i+2)/4))mixed++;
      const u=q.getX(i),v=q.getY(i);
      thin=Math.min(thin,Math.abs((q.getX(i+1)-u)*(q.getY(i+2)-v)-(q.getY(i+1)-v)*(q.getX(i+2)-u)));
      a.fromBufferAttribute(p,i);
      b.fromBufferAttribute(p,i+1).sub(a);
      c.fromBufferAttribute(p,i+2).sub(a);
      d.crossVectors(b,c);
      area=Math.min(area,d.length());
      d.normalize();
      a.fromBufferAttribute(n,i).add(b.fromBufferAttribute(n,i+1)).add(c.fromBufferAttribute(n,i+2)).normalize();
      normal=Math.min(normal,d.dot(a));
    }
    expect(count).toEqual([25920,480,9781,4596,20480,640]);
    expect(mixed).toBe(0);
    expect(area).toBeGreaterThan(1e-7);
    expect(thin).toBeGreaterThan(1e-12);
    expect(normal).toBeGreaterThan(.20);
    const ray=new THREE.Raycaster();
    for(const z of [-.13,.062,.27,.53])for(let i=0;i<57;i++){
      const theta=Math.PI*(i+.5)/57;
      ray.ray.origin.set(0,.941,z);
      ray.ray.direction.set(.89*Math.cos(theta),.347*Math.sin(theta),0).normalize();
      const top=ray.intersectObject(kiln,false)[0];
      expect(top?.uv1?.y).toBeGreaterThanOrEqual(12);
      const p=top.point;
      const r=Math.hypot(p.x/.89,(p.y-.941)/.347);
      expect(r).toBeGreaterThan(.99);
      expect(r).toBeLessThan(1.078);
    }
    material.side=THREE.DoubleSide;
    for(const [x,y,z] of HEARTH_FLAMES){
      ray.ray.origin.set(x,.83,z);
      ray.ray.direction.set(0,-1,0);
      const hits=ray.intersectObject(kiln,false).filter(h=>h.uv1!.y<8);
      expect(hits.filter(h=>h.point.y>y).length%2).toBe(1);
      expect(Math.min(...hits.map(h=>Math.abs(h.point.y-y)))).toBeGreaterThan(.010);
    }
  }finally{for(const m of root.children)if(m instanceof THREE.Mesh){m.geometry.dispose();m.material.dispose();}map.dispose();}
});

it('keeps cold soot and glowing embers in two independently verified linear plates',()=>{
  for(const t of [VILLA_FIRE_TRANSFER.shade,VILLA_EMBER_PLATE.relief]){
    const file=readFileSync(new URL('../public/'+t.path,import.meta.url));
    expect(file.length).toBe(t.bytes);
    expect(createHash('sha256').update(file).digest('hex')).toBe(t.sha256);
    expect(file.toString('ascii',8,16)).toBe('WEBPVP8L');
    expect(file.readUInt32LE(4)).toBe(file.length-8);
    const size=file.readUInt32LE(21);
    expect([1+(size&16383),1+(size>>>14&16383)]).toEqual([t.w,t.h]);
  }
});

it('preserves a padded projection for the billets, pith, every clinker, masonry and ash',()=>{
  const g=kilnStock(VILLA_FIREPLACE_WALL.backZ),q=g.getAttribute('uv2');
  try{
    const width=KILN_WIDTH,seen=new Set<number>();
    let tight=1000,invalid=0;
    const chart=(i:number)=>{
      const u=q.getX(i)*width,v=q.getY(i)*width;
      const index=hearthCuts.findIndex(([x,y,w,h])=>u>x && v>y && u<x+w && v<y+h);
      if(index<0){invalid++;return -1;}
      const [x,y,w,h]=hearthCuts[index];
      const margin=Math.min(u-x,v-y,x+w-u,y+h-v);
      tight=Math.min(tight,margin);
      if(margin<(index>=14?4.95:15.95))invalid++;
      seen.add(index);return index;
    };
    expect(q.count).toBe(g.getAttribute('position').count);
    for(let i=0;i<q.count;i+=3){
      const k=chart(i);
      if(chart(i+1)!==k||chart(i+2)!==k)invalid++;
      if(k<10||k>=14){
        const [u,v]=[q.getX(i),q.getY(i)];
        const area=(q.getX(i+1)-u)*(q.getY(i+2)-v)-(q.getY(i+1)-v)*(q.getX(i+2)-u);
        if(Math.abs(area)<1e-12)invalid++;
      }
    }
    expect(seen.size).toBe(14+71);
    expect(tight).toBeGreaterThan(4.95);
    expect(invalid).toBe(0);
  }finally{g.dispose();}
});
