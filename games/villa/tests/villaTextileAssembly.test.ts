import * as THREE from 'three';
import { beforeFurnishedScene } from './villaFurnishedScene.js';
import { afterAll, expect, it, vi } from 'vitest';
import { STAIR_HOLE, VILLA_BLOCKS } from '../src/villaWorld.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { clothCutAt } from '../src/villaUpholsteryFinish.js';
import { isFixedRoomPart } from './villaInteriorContactBake.js';
import { checkSection } from './villaTextileSection.js';

// The inspections read the same installed upholstery. The stock
// switches restore the regular meshes even when a callback throws.
const root = new THREE.Scene();
let kit: ReturnType<typeof furnishVilla>;
beforeFurnishedScene('TextileAssembly', () => {
  const context = new Proxy({}, { get: () => () => undefined, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  try { kit = furnishVilla(root); } finally { vi.unstubAllGlobals(); }
});

afterAll(() => {
  const owned = new Set<THREE.BufferGeometry | THREE.Material | THREE.InstancedMesh | THREE.Texture>();
  root.traverse(o => {
    if (o instanceof THREE.InstancedMesh) owned.add(o);
    if (!(o instanceof THREE.Mesh)) return;
    owned.add(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      owned.add(m);
      for (const t of Object.values(m)) if (t instanceof THREE.Texture) owned.add(t);
    }
  });
  for (const item of owned) item.dispose();
  root.clear();
});

it('fits the dyed edge to nine indoor sofas and four upstairs seats with shared stitch dies and no loose thread outside the cull bounds',()=>{
  const cushions=root.getObjectsByProperty('name','upholstery/loose-cushions') as THREE.Mesh[];
  expect(cushions).toHaveLength(1);
  const pillows=cushions[0];
  expect(pillows.material).toBe(kit.sewn);
  expect(pillows.castShadow&&pillows.receiveShadow&&isFixedRoomPart(pillows)).toBe(true);
  const cases=pillows.geometry.getAttribute('position');
  expect(cases.count/3).toBe(11*1896);
  const cuts=pillows.geometry.getAttribute('uv'), order:string[]=[];
  for(let i=0;i<cases.count;i+=3*1896)order.push(clothCutAt(cuts.getX(i),cuts.getY(i)));
  expect(order.filter(c=>c==='hide')).toHaveLength(5);
  expect(order.filter(c=>c==='twill')).toHaveLength(3);
  expect(order.filter(c=>c==='velvet')).toHaveLength(3);
  const stitches:THREE.InstancedMesh[]=[], cords:THREE.Mesh[]=[];
  root.traverse(o=>{
    if(o instanceof THREE.InstancedMesh&&o.name.startsWith('upholstery/stitch/'))stitches.push(o);
    if(o instanceof THREE.Mesh&&o.name.startsWith('upholstery/cord/'))cords.push(o);
  });
  const suite=new Set(['bench-master','bench-guest-window','chair-master-reading','chair-guest']);
  const upstairs=stitches.filter(t=>suite.has(t.name.split('/').pop()!));
  const originalSeats=stitches.filter(t=>!upstairs.includes(t));
  expect(originalSeats).toHaveLength(9);
  expect(originalSeats.reduce((n,t)=>n+t.count,0)).toBe(16780);
  expect(upstairs).toHaveLength(4);
  expect(new Set(upstairs.map(t=>t.name.split('/').pop()))).toEqual(suite);
  expect(Object.fromEntries(upstairs.map(t=>[t.name.split('/').pop(),t.count]))).toEqual({
    'chair-master-reading':224,'bench-master':626,'chair-guest':225,'bench-guest-window':729
  });
  expect(cords).toHaveLength(13);expect(stitches).toHaveLength(cords.length);
  const molds=new Set<THREE.BufferGeometry>(),bounds=new THREE.Box3(),m=new THREE.Matrix4();
  const check=()=>{
    expect(new Set(stitches.map(o=>o.geometry)).size).toBe(1);
    const die=stitches[0].geometry;
    molds.add(die);
    checkSection(die);
    die.computeBoundingBox();
    for(const [idx,o] of stitches.entries()){
      const cord=cords[idx];
      expect(cord.name.replace('/cord/','/stitch/')).toBe(o.name);
      expect(o.name).not.toContain('roof');
      expect(o.material).toBe(kit.sewn);expect(cord.material).toBe(kit.sewn);
      checkSection(cord.geometry);
      let min=Infinity,max=0,outside=0;
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,m);
        const span=m.determinant()*.00684;
        min=Math.min(min,span);max=Math.max(max,span);
        if(!o.boundingBox!.containsBox(bounds.copy(die.boundingBox!).applyMatrix4(m)))outside++;
      }
      expect(min).toBeGreaterThan(.003);
      expect(max).toBeLessThan(.010);
      expect(outside,o.name).toBe(0);
    }
  };
  check();kit.closeStock.withFine(check);
  expect(molds.size).toBe(2);
  const eye=new THREE.PerspectiveCamera(43,16/9,.05,900);
  eye.position.set(-8.1,.72,5.037);eye.lookAt(-8,.61,5.3);
  const old=stitches.map(t=>t.geometry);
  kit.closeStock.draw(eye,()=>{
    expect(stitches.filter((t,i)=>t.geometry!==old[i]).map(t=>t.name)).toEqual(['upholstery/stitch/sofa-living']);
  },1080);
  expect(stitches.every((t,i)=>t.geometry===old[i])).toBe(true);
});

it('culls the complete wool throw independently while keeping its shadow, contact card and dye',()=>{
  const pieces=root.getObjectsByProperty('name','upholstery/folded-wool') as THREE.Mesh[];
  expect(pieces).toHaveLength(1);
  const m=pieces[0],g=m.geometry;
  expect(m.material).toBe(kit.sewn);
  expect(m.frustumCulled&&m.castShadow&&m.receiveShadow&&isFixedRoomPart(m)).toBe(true);
  expect(g.boundingSphere!.radius).toBeLessThan(.72);
  expect(g.getAttribute('position').count).toBe(11968*3);
  const uv=g.getAttribute('uv'),card=g.getAttribute('uv3');
  let other=0,face=0;
  for(let i=0;i<uv.count;i++){
    if(clothCutAt(uv.getX(i),uv.getY(i))!=='throw')other++;
    if(card.getX(i)>0&&Math.floor(8*card.getX(i))+8*Math.floor(8*card.getY(i))===62)face++;
  }
  expect(other).toBe(0);expect(face).toBe(60*43*6);
  const eye=new THREE.PerspectiveCamera(45,16/9,.05,120);
  const sees=(z:number)=>{
    eye.lookAt(g.boundingSphere!.center.clone().addScaledVector(new THREE.Vector3(0,0,1),z));
    eye.updateMatrixWorld();
    return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)).intersectsObject(m);
  };
  eye.position.copy(g.boundingSphere!.center);eye.position.z+=2;
  expect(sees(0)).toBe(true);expect(sees(4)).toBe(false);
  kit.closeStock.withFine(()=>expect(m.geometry).toBe(g));
});

it('finds real texture area and exactly one fibre family per triangle on all the assembled cuts and knots',()=>{
  const check=()=>{
    const seen=new Set<string>();
    const family:Record<string,number>={flax:0,ticking:0,quilt:0,facing:0,hide:1,velvet:2,throw:3,twill:3};
    const coverage=new Float64Array(63);
    let bad=0,faces=0,placed=0;
    root.traverse(o=>{
      if(!(o instanceof THREE.Mesh)||o.material!==kit.sewn)return;
      const g:THREE.BufferGeometry=o.geometry;
      const q=g.getAttribute('uv2'),coarse=g.getAttribute('uv'),fibre=g.getAttribute('uv1');
      expect(q.count).toBe(g.getAttribute('position').count);
      const uv3=g.getAttribute('uv3');
      expect(uv3.count).toBe(q.count);
      const tile=(j:number)=>Math.floor(8*uv3.getX(j))+8*Math.floor(8*uv3.getY(j));
      for(let i=0;i<(g.index??q).count;i+=3){
        const a=g.index?.getX(i)??i,b=g.index?.getX(i+1)??i+1,c=g.index?.getX(i+2)??i+2;
        const det=(q.getX(b)-q.getX(a))*(q.getY(c)-q.getY(a))-(q.getX(c)-q.getX(a))*(q.getY(b)-q.getY(a));
        if(!Number.isFinite(det)||Math.abs(det)<1e-12)bad++;
        const cut=clothCutAt(coarse.getX(a),coarse.getY(a));
        const id=tile(a);
        if(id!==tile(b)||id!==tile(c)||id>=63)bad++;
        if(id>=0){
          // One disjoint card for each surface. The edge-on case
          // returns can sample a boundary but must not double its area.
          if(!['flax','twill','velvet','throw','hide'].includes(cut))bad++;
          const x=uv3.getX(a),y=uv3.getY(a);
          coverage[id]+=32*Math.abs((uv3.getX(b)-x)*(uv3.getY(c)-y)-(uv3.getX(c)-x)*(uv3.getY(b)-y));
          for(const i of [a,b,c])for(const t of [uv3.getX(i)*8%1,uv3.getY(i)*8%1]){
            if(t<.0489||t>.9511)bad++;
          }
        }else if(uv3.getX(a)!==-1||uv3.getY(a)!==-1)bad++;
        for(const j of [a,b,c]){
          if(clothCutAt(coarse.getX(j),coarse.getY(j))!==cut||
              Math.floor(4*fibre.getY(j))!==(family[cut]??3))bad++;
        }
        seen.add(cut);faces++;
        placed+=o instanceof THREE.InstancedMesh?o.count:1;
      }
    });
    expect(bad).toBe(0);
    for(const area of coverage){
      expect(area).toBeGreaterThan(.809);
      expect(area).toBeLessThan(.815);
    }
    expect(faces).toBeGreaterThan(70000);
    expect(placed).toBeGreaterThan(300000);
    expect([...seen].sort()).toEqual([...Object.keys(family),'reed','madder','oat','indigo'].sort());
  };
  check();
  kit.closeStock.withFine(check);
});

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

it('checks every tied end against its own real slab and both instancing bounds in all fourteen rugs',()=>{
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
  expect(bundles).toHaveLength(14);expect(far.size).toBe(2);
  test();
  kit.closeStock.withFine(()=>{
    expect(bundles.every(o=>!far.has(o.geometry))).toBe(true);
    expect(new Set(bundles.map(o=>o.geometry)).size).toBe(2);test();
  });
  expect(bundles.every(o=>far.has(o.geometry))).toBe(true);
});
