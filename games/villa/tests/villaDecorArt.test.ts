import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createDecorArt, DECOR_ART, type DecorArtId } from '../src/villaDecorArt.js';

function sample(id: DecorArtId, inspect: (art: THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>,
  contact: THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>) => void) {
  const root = createDecorArt(id);
  const [art,contact] = root.children as THREE.Mesh[];
  try {
    expect(root.children).toHaveLength(2);
    const other = root.clone();
    expect((other.children[0] as THREE.Mesh).geometry).toBe(art.geometry);
    expect((other.children[0] as THREE.Mesh).material).toBe(art.material);
    expect(art.material).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(contact.material).toBeInstanceOf(THREE.MeshBasicMaterial);
    inspect(art as Parameters<typeof inspect>[0],contact as Parameters<typeof inspect>[1]);
  } finally {
    for (const m of [art,contact]) {
      m.geometry.dispose();
      const surface = m.material as THREE.MeshStandardMaterial;
      surface.map?.dispose(); surface.roughnessMap?.dispose(); surface.dispose();
    }
  }
}
const near = 1e-6;
describe('the Villa collection',()=>{
  it('has unique durable identifiers and a choice of small pieces and picture shapes',()=>{
    expect(new Set(DECOR_ART.map(a=>a.id)).size).toBe(DECOR_ART.length);
    expect(DECOR_ART.filter(a=>a.mount==='table'&&a.width<=.26&&a.depth<=.17).length).toBeGreaterThanOrEqual(4);
    for (const portrait of [true,false]) expect(DECOR_ART.some(a=>a.mount==='wall'&&(a.height>a.width)===portrait)).toBe(true);
  });

  it.each(DECOR_ART)('$id keeps the moulding, leaves, feet and soft occlusion inside the real placement bounds',item=>{
    sample(item.id,(art,shadow)=>{
      const wall=item.mount==='wall';
      for (const m of [art,shadow]) {
        const {min,max} = m.geometry.boundingBox!;
        expect(Math.max(Math.abs(min.x),Math.abs(max.x))).toBeLessThanOrEqual(item.width*.5+near);
        expect(min.y).toBeGreaterThanOrEqual((wall?-item.height*.5:0)-near);
        expect(max.y).toBeLessThanOrEqual((wall?item.height*.5:item.height)+near);
        expect(min.z).toBeGreaterThanOrEqual((wall?0:-item.depth*.5)-near);
        expect(max.z).toBeLessThanOrEqual((wall?item.depth:item.depth*.5)+near);
      }
      const bounds=art.geometry.boundingBox!;
      expect(wall?bounds.min.z:bounds.min.y).toBeCloseTo(0,6);
      expect(bounds.max.y-bounds.min.y).toBeGreaterThan(.92*item.height);
      expect(art.castShadow&&art.receiveShadow).toBe(true);
      expect(art.material.transparent).toBe(false);
      expect(shadow.castShadow||shadow.receiveShadow||shadow.material.depthWrite).toBe(false);
      expect(shadow.material.transparent&&shadow.material.vertexColors).toBe(true);
      const shadowColors=shadow.geometry.getAttribute('color');
      expect(shadowColors.itemSize).toBe(4);
      expect(shadowColors.getW(0)).toBeGreaterThan(.3);
      expect(shadowColors.getW(shadowColors.count-1)).toBe(0);
      const outward = wall ? new THREE.Vector3(0,0,1) : new THREE.Vector3(0,1,0);
      const normal = shadow.geometry.getAttribute('normal');
      let facing = 1;
      const v = new THREE.Vector3();
      for(let i=0;i<normal.count;i++) facing=Math.min(facing,v.fromBufferAttribute(normal,i).dot(outward));
      expect(facing).toBeGreaterThan(.99);
      const point=shadow.geometry.boundingBox!.getCenter(v).addScaledVector(outward,.01);
      expect(new THREE.Raycaster(point,outward.negate(),0,.02).intersectObject(shadow).length).toBeGreaterThan(0);
      const g=art.geometry, p=g.getAttribute('position'), n=g.getAttribute('normal'), ix=g.index!;
      expect(ix.count/3).toBeLessThan(5200);
      expect(g.getAttribute('color').count).toBe(p.count);
      expect(g.getAttribute('uv').count).toBe(p.count);
      const a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3();
      let shortest=1, smallest=1;
      for (let i=0;i<p.count;i++) shortest=Math.min(shortest,a.fromBufferAttribute(n,i).lengthSq());
      for(let i=0;i<ix.count;i+=3){
        a.fromBufferAttribute(p,ix.getX(i)); b.fromBufferAttribute(p,ix.getX(i+1)); c.fromBufferAttribute(p,ix.getX(i+2));
        smallest=Math.min(smallest,b.sub(a).cross(c.sub(a)).lengthSq());
      }
      expect(shortest).toBeGreaterThan(.99);
      expect(smallest).toBeGreaterThan(1e-24);
    });
  });

  it('seats the picture and hinged rear strut separately, with the image facing the viewer',()=>{
    for(const id of ['portrait-cat','portrait-dog','estate'] as const) sample(id,(art,shade)=>{
      const down=(z:number)=>new THREE.Raycaster(new THREE.Vector3(0,-.001,z),new THREE.Vector3(0,1,0),0,.003).intersectObject(art)[0];
      const item=DECOR_ART.find(a=>a.id===id)!;
      expect(down(-item.depth*.367)).toBeDefined();
      expect(down(0)).toBeUndefined();
      expect(down(item.depth*.32)).toBeDefined();
      const front=new THREE.Raycaster(new THREE.Vector3(0,.09,1),new THREE.Vector3(0,0,-1)).intersectObject(art)[0];
      expect(front.face!.normal.z).toBeGreaterThan(.95);
      expect(front.face!.normal.y).toBeGreaterThan(.12);
      expect(shade.geometry.boundingBox!.min.z).toBeLessThan(-.05);
    });
  });

  it('keeps original illustrated plates deterministic, mip-filtered and separate from their white trim swatch',()=>{
    const ops:string[]=[];
    class Path { constructor(s:string) {ops.push(s);} }
    const ctx=new Proxy({}, { get:(_o,k)=>k==='createLinearGradient'?()=>({addColorStop(){}}):(...args:unknown[])=>{
      if(k==='fillRect'||k==='ellipse')ops.push(String(k)+args.join(','));
    },set:()=>true });
    vi.stubGlobal('Path2D',Path);
    vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
    try {
      const signatures=new Set<string>();
      for(const item of DECOR_ART.filter(a=>a.mount==='wall'||a.id==='estate'||a.id.startsWith('portrait-'))) {
        const draw=()=>{
          ops.length=0;
          sample(item.id,art=>{
            const map=art.material.map!;
            expect(map.colorSpace).toBe(THREE.SRGBColorSpace);
            expect(map.generateMipmaps&&map.anisotropy>=2).toBe(true);
            expect(map.minFilter).toBe(THREE.LinearMipmapLinearFilter);
            const image=new THREE.Raycaster(new THREE.Vector3(0,item.mount==='wall'?0:item.height/2,1),new THREE.Vector3(0,0,-1)).intersectObject(art)[0];
            expect(image.uv!.x).toBeCloseTo(.5*(1-32/map.image.width),2);
            expect(image.uv!.y).toBeCloseTo(.5,1);
            expect(art.geometry.getAttribute('uv').getX(0)).toBeGreaterThan(1-32/map.image.width);
          });
          expect(ops.some(op=>op.startsWith('M'))).toBe(true);
          expect(ops.some(op=>op.includes('NaN')||op.includes('Infinity'))).toBe(false);
          return ops.join('|');
        };
        const trace=draw();
        expect(draw()===trace).toBe(true); signatures.add(trace);
      }
      expect(signatures.size).toBe(7);
    } finally {vi.unstubAllGlobals();}
  });
});
