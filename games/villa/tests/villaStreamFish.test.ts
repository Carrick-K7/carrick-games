import * as THREE from 'three';
import { beforeAll,describe,expect,it } from 'vitest';
import { createVillaStreamModel } from '../src/villaStreamModel.js';
import { VILLA_STREAM, VILLA_STREAM_SECTIONS, villaStreamSectionAt, villaStreamTerrainHeight } from '../src/villaStream.js';
import { addVillaStreamFish, createStreamFishPose, sampleStreamFish, VILLA_STREAM_FISH } from '../src/villaStreamFish.js';
import { VILLA_ALPINE_VIEWS as views } from '../src/villaAlpineRetreat.js';

const root=new THREE.Group();let fish:ReturnType<typeof addVillaStreamFish>,stream:ReturnType<typeof createVillaStreamModel>;
const meshes=(p:THREE.Object3D)=>{const list:THREE.Mesh[]=[];p.traverse(o=>{if(o instanceof THREE.Mesh)list.push(o);});return list;};
function tris(g:THREE.BufferGeometry,visit:(tr:THREE.Triangle)=>void){
  const attr=g.getAttribute('position'),idx=g.index,n=idx?.count??attr.count;
  const tr=new THREE.Triangle();for(let i=0;i<n;i+=3){
    tr.a.fromBufferAttribute(attr,idx?idx.getX(i):i);tr.b.fromBufferAttribute(attr,idx?idx.getX(i+1):i+1);
    tr.c.fromBufferAttribute(attr,idx?idx.getX(i+2):i+2);visit(tr);
  }
}
describe('free-swimming dace in the actual north stream',()=>{
  beforeAll(()=>{fish=addVillaStreamFish(root);stream=createVillaStreamModel(root);root.updateMatrixWorld(true);});
  it('keeps the ENTIRE motion envelope of every body and caudal fin clear of rock, bed, banks, vegetation and air',()=>{
    const parts=meshes(stream.root),bed=parts.find(m=>m.name==='villa-stream-basin-and-banks')!;
    const obstacles=[bed,...parts.filter(o=>(o.material as THREE.Material).name.startsWith('stream/'))];
    expect(obstacles.map(m=>(m.material as THREE.Material).name)).toContain('stream/eroded-bars-and-stone');
    expect(obstacles.map(m=>(m.material as THREE.Material).name)).toContain('stream/sedge-flags-and-rush');
    const body=fish.root.getObjectByName('stream-dace') as THREE.Mesh, tail=fish.root.getObjectByName('stream-caudal-fins') as THREE.Mesh;
    // Bounding radii are calculated from ALL rendered vertices, not an asserted
    // fish-size constant: tail rotates about its own -0.31 pivot before body yaw.
    let bodyLen=0,finLen=0,up=0,down=0;
    for(const m of [body,tail]){
      const p=m.geometry.getAttribute('position');for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);if(m===tail)finLen=Math.max(finLen,Math.hypot(x,z));else bodyLen=Math.max(bodyLen,Math.hypot(x,z));
        up=Math.max(up,y);down=Math.max(down,-y);
      }
    }
    const horiz=Math.max(bodyLen,finLen+.31), maxPitchRoll=.034+.086, hSwing=horiz*Math.sin(maxPitchRoll);
    const hits:string[]=[];let surfaceMargin=Infinity,edgeMargin=Infinity;
    for(const [ind,f] of VILLA_STREAM_FISH.entries()){
      const r=f.length*(horiz+Math.max(up,down)*Math.sin(maxPitchRoll));
      const bottom=-.299-.027-.013-f.length*(down+hSwing),top=-.299+.027+.013+f.length*(up+hSwing);
      surfaceMargin=Math.min(surfaceMargin,VILLA_STREAM.waterY-top);
      // Centerline, half span and normalized lane interpolate over the *real*
      // sections (including special bridge stations). +/- sine extrema enclose
      // times outside the sampled animation tests too. Expand for the full fish.
      const left=f.x-f.reach-.14-.043,right=f.x+f.reach+.14+.043;
      const laneLo=f.lane-.122-.046,laneHi=f.lane+.122+.046;
      // The shoal rides the CURRENT centreline, so its swept band has to
      // follow the bend. One axis-aligned box across a whole half-metre
      // section reported a false bank hit wherever the course turned: the
      // box was wider than the fish's own path, not the fish bigger than
      // its lane. Step the band along the course so each box is the local
      // section, and keep the same triangle test.
      const probe=(x:number)=>{const s=villaStreamSectionAt(x)!;return {lo:s.z+s.halfWidth*laneLo,hi:s.z+s.halfWidth*laneHi};};
      const step=.05;
      for(let x=left;x<right-1e-9;x+=step){
        const u=x,v=Math.min(right,x+step);
        const p0=probe(u),p1=probe(v);
        const zMin=Math.min(p0.lo,p1.lo)-r,zMax=Math.max(p0.hi,p1.hi)+r;
        const swept=new THREE.Box3(new THREE.Vector3(u-r,bottom,zMin),new THREE.Vector3(v+r,top,zMax));
        for(const batch of [body,tail] as THREE.InstancedMesh[])expect(batch.boundingBox!.containsBox(swept)).toBe(true);
        for(const ox of [u-r,v+r]){const q=villaStreamSectionAt(ox)!;edgeMargin=Math.min(edgeMargin,zMin-q.z+q.halfWidth,q.z+q.halfWidth-zMax);}
        for(const m of obstacles)tris(m.geometry,tr=>{if(swept.intersectsTriangle(tr))hits.push(`${ind} ${f.x.toFixed(1)} / ${(m.material as THREE.Material).name}`);});
      }
    }
    expect([...new Set(hits)]).toEqual([]);expect(edgeMargin).toBeGreaterThan(.12);expect(surfaceMargin).toBeGreaterThan(.04);
  });
  it('orients swimmers against the current, sometimes turning in feeding loops; never teleports a school',()=>{
    const samples=VILLA_STREAM_FISH.map(()=>createStreamFishPose()),previous=VILLA_STREAM_FISH.map(()=>new THREE.Vector3());
    const headings=new Float64Array(VILLA_STREAM_FISH.length);
    let upstream=0,turns=0,maxSpeed=0,maxTurnRate=0,minSeparation=Infinity,minDepth=1,minimum=1,maximum=-1;
    for(let n=0;n<=1600;n++){
      for(const [i,f] of VILLA_STREAM_FISH.entries()){
        const p=sampleStreamFish(f,n*.083,samples[i]!);const prev=previous[i]!;
        if(n){maxSpeed=Math.max(maxSpeed,Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)/.083);
          const delta=p.yaw-headings[i]!;maxTurnRate=Math.max(maxTurnRate,Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))/.083);}
        prev.set(p.x,p.y,p.z);headings[i]=p.yaw;
        if(Math.cos(p.yaw)<-.40)upstream++;if(Math.cos(p.yaw)>.40)turns++;
        for(let j=0;j<i;j++)if(VILLA_STREAM_FISH[j]!.station===f.station){const q=samples[j]!;minSeparation=Math.min(minSeparation,Math.hypot(p.x-q.x,p.z-q.z));}
        minDepth=Math.min(minDepth,p.y-villaStreamTerrainHeight(p.x,p.z)!);minimum=Math.min(minimum,p.tail);maximum=Math.max(maximum,p.tail);
      }
    }
    expect(minSeparation).toBeGreaterThan(.30);expect(maxSpeed).toBeLessThan(.57);expect(maxTurnRate).toBeLessThan(4.6);expect(minDepth).toBeGreaterThan(.105);
    expect(upstream/(1601*VILLA_STREAM_FISH.length)).toBeGreaterThan(.69);expect(turns).toBeGreaterThan(20);
    expect(maximum-minimum).toBeGreaterThan(.67);expect(new Set(VILLA_STREAM_FISH.map(f=>f.length)).size).toBeGreaterThan(5);
  });
  it('is visible below moving water from ordinary supported bridge and bank poses (not through the deck)',()=>{
    const wet=stream.root.getObjectByName('villa-stream-water') as THREE.Mesh;
    const opaque=meshes(stream.root).filter(o=>o!==wet),pose=createStreamFishPose();
    const cam=new THREE.PerspectiveCamera(64,1.6,.065,2600),ray=new THREE.Raycaster(),pt=new THREE.Vector3(),dir=new THREE.Vector3();
    for(const [v,k] of [[views.bridgeFish,1],[views.downstreamFish,2]] as const){
      cam.position.set(v.x,v.y+v.eyeHeight,v.z);cam.rotation.set(v.pitch,v.yaw,0,'YXZ');cam.updateMatrixWorld();
      for(const time of [0,2.25,8.2,14.5]){
        let visible=0;for(const f of VILLA_STREAM_FISH.filter(f=>f.station===k)){
          sampleStreamFish(f,time,pose);pt.set(pose.x,pose.y,pose.z);dir.copy(pt).sub(cam.position);
          ray.near=.065;ray.far=dir.length()-.005;ray.set(cam.position,dir.normalize());pt.project(cam);
          if(Math.abs(pt.x)>.92||Math.abs(pt.y)>.92||pt.z>=1)continue;
          if(ray.intersectObject(wet).length && !ray.intersectObjects(opaque).length)visible++;
        }
        expect(visible,`time=${time}, station=${k}`).toBeGreaterThanOrEqual(4);
      }
    }
    expect(wet.material).toMatchObject({transparent:true,depthWrite:false});
  });
  it('uses two opaque batches, distinct tail transforms, frozen clock/hidden-view early outs and no geometry uploads',()=>{
    const b=fish.root.getObjectByName('stream-dace') as THREE.InstancedMesh,t=fish.root.getObjectByName('stream-caudal-fins') as THREE.InstancedMesh;
    expect(meshes(fish.root)).toHaveLength(2);expect(b.count).toBe(VILLA_STREAM_FISH.length);expect(t.count).toBe(b.count);
    const p=b.geometry.getAttribute('position') as THREE.BufferAttribute,v=p.version,first=new THREE.Matrix4(),now=new THREE.Matrix4();
    fish.update(4);t.getMatrixAt(1,first);fish.update(4.17);t.getMatrixAt(1,now);expect(now.equals(first)).toBe(false);
    const version=b.instanceMatrix.version;fish.update(4.17);fish.update(129,{x:1000,y:93,z:59});expect(fish.root.visible).toBe(false);
    expect(b.instanceMatrix.version).toBe(version);fish.update(4);t.getMatrixAt(1,now);expect(now.equals(first)).toBe(true);expect(p.version).toBe(v);
  });
});
