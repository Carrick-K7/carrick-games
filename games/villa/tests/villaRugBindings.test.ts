import { STAIR_HOLE, VILLA_BLOCKS } from '../src/villaWorld.js';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { woolRug } from '../src/villaFurnitureAccents.js';
import { tieBundle, tieEdges } from '../src/villaRugBindings.js';
import { dress } from '../src/villaUpholsteryFinish.js';
import { VillaCloseStock } from '../src/villaCloseStock.js';
import { furnishVilla } from '../src/villaFurnishings.js';

afterEach(()=>vi.unstubAllGlobals());
/** Check the projected envelope, including the strip between the two
 * real rows of knots, against the union of structural slab rectangles.
 * Adjacent slabs can meet beneath the runner. Test each cell bounded
 * by their true edges rather than just checking the rug corners. */
function supported(b:THREE.Box3,level:number){
  const slabs=VILLA_BLOCKS.filter(v=>(v.assembly==='storey-slab'||v.assembly==='ground-slab')&&
    Math.abs(v.y+v.h/2-level)<1e-5);
  const samples=(lo:number,hi:number,lines:number[])=>{
    const edges=[lo,...new Set(lines.filter(v=>v>lo&&v<hi)),hi].sort((a,b)=>a-b);
    return edges.slice(1).map((v,i)=>(v+edges[i])*.5);
  };
  // This generous margin includes the four corner bindings beyond
  // the last cord, lateral yarn curl and the end of the hem.
  const xs=samples(b.min.x-.15,b.max.x+.15,slabs.flatMap(v=>[v.x-v.w/2,v.x+v.w/2]));
  const zs=samples(b.min.z-.15,b.max.z+.15,slabs.flatMap(v=>[v.z-v.d/2,v.z+v.d/2]));
  return xs.every(x=>zs.every(z=>slabs.some(v=>Math.abs(x-v.x)<=v.w/2+.00001&&Math.abs(z-v.z)<=v.d/2+.00001)));
}

function checkFaces(g:THREE.BufferGeometry,name:string){
  const uv=g.getAttribute('uv'),p=g.getAttribute('position'),n=g.getAttribute('normal'),idx=(i:number)=>g.index?.getX(i)??i;
  const pt=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,i);
  let area=Infinity,dye=Infinity,surface=Infinity;
  for(let i=0;i<(g.index?.count??p.count);i+=3){
    const a=idx(i),b=idx(i+1),c=idx(i+2);
    const d=(uv.getX(b)-uv.getX(a))*(uv.getY(c)-uv.getY(a))-(uv.getY(b)-uv.getY(a))*(uv.getX(c)-uv.getX(a));
    dye=Math.min(dye,Math.abs(d));
    area=Math.min(area,pt(b).sub(pt(a)).cross(pt(c).sub(pt(a))).length());
    surface=Math.min(surface,new THREE.Vector3().fromBufferAttribute(n,a).length());
  }
  expect(area,name).toBeGreaterThan(1e-10);expect(dye,name).toBeGreaterThan(1e-12);
  expect(surface,name).toBeGreaterThan(.99);
}

it('keeps dye area across rolled hems, sides, backs, both lashings and the cut faces of the seven loose yarns',()=>{
  const cuts=[woolRug(6.1,4.038,.028,4,.018),woolRug(6.6,4.388,.010,-1,.0049)];
  for(const detailed of [false,true])cuts.push(tieBundle(detailed),dress(tieBundle(detailed),'flax'));
  try{
    cuts.forEach((g,i)=>checkFaces(g,'cut '+i));
    for(const [i,bed] of [.018,.0049].entries()){
      cuts[i].computeBoundingBox();
      expect(cuts[i].boundingBox!.min.y+bed).toBeCloseTo(.0005,6);
    }
    for(const i of [2,4]){
      const g=cuts[i],p=g.getAttribute('position');
      const tips=new Set<number>();
      g.computeBoundingBox();expect(g.boundingBox!.min.y).toBeGreaterThan(0);
      expect(g.boundingBox!.min.z).toBeCloseTo(-.009,6);
      for(let j=0;j<p.count;j++)if(p.getZ(j)>.039)tips.add(p.getZ(j));
      expect(tips.size).toBeGreaterThanOrEqual(i===4?7:1);
      expect(p.count/3).toBe(i===4?1766:68);
    }
  }finally{cuts.forEach(g=>g.dispose());}
});

it('keeps the difference between coarse and fine tips within the one-pixel switch distance',()=>{
  const cuts=[tieBundle(false),tieBundle(true)];
  function triangles(g:THREE.BufferGeometry){
    const p=g.getAttribute('position');
    const at=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,i);
    return Array.from({length:p.count/3},(_,i)=>new THREE.Triangle(at(i*3),at(i*3+1),at(i*3+2)));
  }
  const nearest=new THREE.Vector3(),pt=new THREE.Vector3();
  // Sample both ways. Ends as well as face interiors must be close.
  // The transformed warp includes up to 0.142 of shear from the knot.
  const subs=4;
  try{
    for(const [i,g] of cuts.entries()){
      const coarse=triangles(g),fine=triangles(cuts[1-i]);let error=0;
      for(const t of coarse)for(let j=0;j<=subs;j++)for(let k=0;k<=subs-j;k++){
        pt.copy(t.a).multiplyScalar(1-(j+k)/subs).addScaledVector(t.b,j/subs).addScaledVector(t.c,k/subs);
        let d=1;
        for(const other of fine)d=Math.min(d,other.closestPointToPoint(pt,nearest).distanceToSquared(pt));
        error=Math.max(error,d);
      }
      expect(Math.sqrt(error)*1.30).toBeLessThan(.007);
    }
  }finally{cuts.forEach(g=>g.dispose());}
});

it('follows the two real hems in a rotated frame and restores their shared dies on exceptions and disposal',()=>{
  const root=new THREE.Group(),stock=new VillaCloseStock(),add=tieEdges(root,stock),m=new THREE.MeshStandardMaterial();
  const frame=new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(28,3.6,2);
  for(const pos of [0,34])add(frame,pos,.018,0,6.1,4.15,.018,m,true);
  const [a,b]=root.children as THREE.InstancedMesh[],far=a.geometry;
  expect(far).toBe(b.geometry);
  const camera=new THREE.PerspectiveCamera(64,1,.065,900);
  const origin=new THREE.Vector3(0,0,-2).applyMatrix4(frame);camera.position.copy(origin);
  let fine!:THREE.BufferGeometry;
  try{
    expect(()=>stock.draw(camera,()=>{
      fine=a.geometry;expect(fine).not.toBe(far);expect(b.geometry).toBe(far);
      throw Error('exit');
    })).toThrow('exit');
    expect(a.geometry).toBe(far);
    camera.position.copy(new THREE.Vector3(0,4.5,-2).applyMatrix4(frame));
    stock.draw(camera,()=>expect(a.geometry).toBe(far),464);
    stock.draw(camera,()=>expect(a.geometry).toBe(fine),2160);
    camera.zoom=2.4;camera.updateProjectionMatrix();
    stock.draw(camera,()=>expect(a.geometry).toBe(fine),464);
    const spy=vi.fn();fine.addEventListener('dispose',spy);
    stock.withFine(()=>{expect(a.geometry).toBe(fine);expect(b.geometry).toBe(fine);});
    expect(b.geometry).toBe(far);
    far.dispose();b.geometry.dispose();expect(spy).toHaveBeenCalledTimes(1);
  }finally{a.dispose();b.dispose();m.dispose();}
});

it('checks every tied end against its own real slab and both instancing bounds in all fourteen rugs',()=>{
  const context=new Proxy({},{get:()=>()=>undefined,set:()=>true});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>context})});
  const root=new THREE.Scene(),kit=furnishVilla(root);
  const bundles=root.getObjectByName('rug/warp')!.children as THREE.InstancedMesh[];
  const far=new Set(bundles.map(o=>o.geometry));
  const floors=[0,3.6,0,3.6,3.6,0,3.6,3.6,3.6,3.6,3.6,3.6,7.2,7.2];
  const test=()=>{
    const mat=new THREE.Matrix4(),box=new THREE.Box3(),point=new THREE.Vector3();
    let slots=0,lowest=Infinity,highest=-Infinity;
    for(const [j,o] of bundles.entries()){
      const slab=floors[j];
      const projection=root.getObjectByName('rug/shade/'+j) as THREE.Mesh;
      expect(projection.material).toBe(kit.warpShade);
      expect(kit.warpShade.depthWrite).toBe(false);
      expect(projection.castShadow).toBe(false);
      const g=projection.geometry;
      g.computeBoundingBox();
      expect(g.boundingBox!.min.y).toBeCloseTo(slab+.00018,5);
      expect(g.boundingBox!.max.y).toBeCloseTo(slab+.00018,5);
      expect(supported(g.boundingBox!,slab)).toBe(true);
      const index=g.index!,pos=g.getAttribute('position'),uv=g.getAttribute('uv');
      let signedArea=Infinity,minU=1,maxU=0,error=0;
      for(let i=0;i<index.count;i+=3){
        const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
        const cross=(pos.getZ(b)-pos.getZ(a))*(pos.getX(c)-pos.getX(a))-
          (pos.getX(b)-pos.getX(a))*(pos.getZ(c)-pos.getZ(a));
        signedArea=Math.min(signedArea,cross);
      }
      expect(signedArea,'upward triangles on rug '+j).toBeGreaterThan(1e-10);
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,mat);
        const h=mat.elements[5]*.018+.00033;
        const expected=[.0049,.017,.018,.020,.022].findIndex(v=>Math.abs(v-h)<1e-6);
        expect(expected).toBeGreaterThanOrEqual(0);
        for(let k=0;k<4;k++){
          const a=4*i+k;
          const u=uv.getX(a);
          minU=Math.min(minU,u);maxU=Math.max(maxU,u);
          const s=(u*6-expected)*.064-.032,t=uv.getY(a)*.0768-.01;
          point.set(s,0,t).applyMatrix4(mat);
          error=Math.max(error,Math.hypot(point.x-pos.getX(a),point.z-pos.getZ(a)));
        }
      }
      expect(maxU-minU).toBeCloseTo(1/6,6);
      expect(error).toBeLessThan(.000005);
      expect(supported(o.boundingBox!,slab),o.name).toBe(true);
      if(j===3){
        expect(o.boundingBox!.max.z).toBeLessThan(STAIR_HOLE.minZ-.79);
        expect(o.boundingBox!.min.x).toBeGreaterThan(-3);
        expect(o.boundingBox!.max.x).toBeGreaterThan(5.6);
      }
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,mat);slots++;
        if(!(mat.determinant()>0))throw Error('Inverted instance');
        // For this rotation plus single-axis shear use the largest
        // singular value of the two horizontal columns and vertical scale.
        const u=new THREE.Vector3().setFromMatrixColumn(mat,0),v=new THREE.Vector3().setFromMatrixColumn(mat,2);
        const a=u.lengthSq(),b=v.lengthSq(),c=u.dot(v);
        const stretch=Math.sqrt(.5*(a+b+Math.hypot(a-b,2*c)));
        if(Math.max(stretch,Math.abs(mat.elements[5]))>1.30)throw Error('Oversize warp');
        box.copy(o.geometry.boundingBox!).applyMatrix4(mat);
        if(!o.boundingBox!.clone().expandByScalar(.00001).containsBox(box))throw Error('Outside batch box');
        if(!o.boundingSphere!.containsPoint(point.copy(box.min))||!o.boundingSphere!.containsPoint(box.max))throw Error('Outside sphere');
        lowest=Math.min(lowest,box.min.y-slab);
        highest=Math.max(highest,box.max.y-slab);
      }
    }
    expect(slots).toBe(1068);expect(lowest).toBeGreaterThan(0);expect(lowest).toBeLessThan(.0007);expect(highest).toBeLessThan(.025);
  };
  try{
    expect(bundles).toHaveLength(14);expect(far.size).toBe(2);
    test();
    kit.closeStock.withFine(()=>{
      expect(bundles.every(o=>!far.has(o.geometry))).toBe(true);
      expect(new Set(bundles.map(o=>o.geometry)).size).toBe(2);test();
    });
    expect(bundles.every(o=>far.has(o.geometry))).toBe(true);
  }finally{
    const owned=new Set<THREE.BufferGeometry|THREE.Material|THREE.InstancedMesh|THREE.Texture>();
    root.traverse(o=>{if(o instanceof THREE.InstancedMesh)owned.add(o);if(o instanceof THREE.Mesh){
      owned.add(o.geometry);
      for(const m of Array.isArray(o.material)?o.material:[o.material]){
        owned.add(m);for(const t of Object.values(m))if(t instanceof THREE.Texture)owned.add(t);
      }
    }});
    owned.forEach(t=>t.dispose());
  }
});

it('uses both fringe envelopes, including off-axis eyes, and leaves disabled shadow guides alone',()=>{
  const a=new THREE.Box3(new THREE.Vector3(-1,-.1,-.2),new THREE.Vector3(1,.1,.2));
  const b=a.clone().translate(new THREE.Vector3(0,0,3));
  const stock=new VillaCloseStock(), ends=new THREE.Mesh(), shade=new THREE.Mesh();
  stock.enclose(ends,[a,b]);
  stock.enclose(shade,[a.clone().union(b)],12.02);
  const eye=new THREE.PerspectiveCamera(42,1,.01,500);
  const inspect=(x:number,y:number,z:number,aim:number,detail:boolean,ground:boolean)=>{
    eye.position.set(x,y,z);
    eye.lookAt(0,0,aim);
    stock.draw(eye,()=>expect([ends.visible,shade.visible]).toEqual([detail,ground]));
  };
  try{
    inspect(0,4,15,2,true,false);
    inspect(0,1,3.8,3,true,true);
    inspect(0,1,1.5,1.5,false,true);
    eye.setViewOffset(4000,2000,0,0,100,100);
    // The continuous ground strip can conservatively overlap even if
    // neither row of threads does. Moving back clears all three boxes.
    inspect(0,1,3.8,3,false,true);
    inspect(0,4,7,3,false,false);
    eye.clearViewOffset();
    ends.position.y=125;
    shade.visible=false;
    expect(()=>stock.draw(eye,()=>{
      expect(ends.visible).toBe(false);expect(shade.visible).toBe(false);
      throw Error('restore both');
    })).toThrow('restore both');
    expect(ends.visible).toBe(true);expect(shade.visible).toBe(false);
    ends.castShadow=true;
    inspect(0,1,3.8,3,true,false);
    ends.castShadow=false;
    ends.frustumCulled=false;
    inspect(0,1,3.8,3,true,false);
    expect(()=>stock.enclose(ends,[a])).toThrow();
  }finally{ends.geometry.dispose();ends.material.dispose();shade.geometry.dispose();shade.material.dispose();}
});
