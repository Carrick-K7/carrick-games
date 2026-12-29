import { WOOL_LOOM } from '../src/villaThrowCut.js';
import { support, cache } from './villaSupportingFaces.js';
import { checkSection } from './villaTextileSection.js';
import { VillaCloseStock } from '../src/villaCloseStock.js';
import { seatTrimmings } from '../src/villaSeatCording.js';
import { sofaFrame } from '../src/villaFurnitureTextiles.js';
import { clothCutAt } from '../src/villaUpholsteryFinish.js';
import type { FurnitureKit } from '../src/villaFurnitureForms.js';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { casedPillow, tailoredPad, chaiseThrow, type PadUse } from '../src/villaUpholsterySeats.js';

it('keeps the extra crown samples facing up even at the gathered shoulders and under the chaise turn',()=>{
  for(const use of ['seat','chaise','back','reclining'] as PadUse[])for(const lean of [-.90,.65,.27,-.43]){
    const h=use==='back'?.219:use==='reclining'?.251:.235;
    const d=use==='back'?.647:use==='reclining'?.68:use==='chaise'?2.13:.98;
    const g=tailoredPad(use==='reclining'?.659:.91,d,h,use,.28,lean);
    try{
      checkSection(g,true);
      const loop=g.userData.upholsteryCord;
      expect(loop).toHaveLength(36);
      const p=g.getAttribute('position');
      for(let j=0;j<loop.length;j++)
        expect(new THREE.Vector3(...loop[j]).distanceTo(new THREE.Vector3().fromBufferAttribute(p,99+37+j))).toBeLessThan(1e-6);
      if(use==='chaise'){
        const wool=chaiseThrow(.927,g);
        try{
          const q=wool.getAttribute('position'), u=wool.getAttribute('uv');
          const {along:rows,across:n,div,toe}=WOOL_LOOM;
          expect(rows).toBe(44);expect(n).toBe(61);
          const face=rows*n,point=(i:number)=>new THREE.Vector3().fromBufferAttribute(q,i);
          const measured=(count:number,countOther:number,step:number,other:number,axis:number)=>{
            for(let j=1;j<count;j++){
              let path=0;
              for(let k=0;k<countOther;k++){
                const a=j*step+k*other;
                path+=point(a).distanceTo(point(a-step));
              }
              const delta=u.getComponent(j*step,axis)-u.getComponent((j-1)*step,axis);
              expect(delta).toBeGreaterThan(0);
              expect(delta).toBeCloseTo(path/countOther,6);
              expect(u.getComponent(j*step+face,axis)).toEqual(u.getComponent(j*step,axis));
            }
          };
          measured(rows,n,n,1,1);
          measured(n,rows,1,n,0);
          // The original 44 stitches, including the four rows of the original
          // underside, still coincide with the same pad triangles.
          for(let row=0;row<4;row++)for(let k=0;k<11;k++){
            const upper=face+(toe+row*div)*n+k*div,base=row*11+k;
            expect(q.getX(upper)).toBeCloseTo(p.getX(base),6);
            expect(q.getY(upper)-p.getY(base)).toBeCloseTo(.002,6);
            expect(q.getZ(upper)).toBeCloseTo(p.getZ(base),6);
          }
          checkSection(wool);
        }finally{wool.dispose();}
      }
    }finally{g.dispose();}
  }
});

it('stops the rolled piping and the lockstitch inside the draped wool on both profiles',()=>{
  const material=new THREE.MeshStandardMaterial(), frame=new THREE.MeshStandardMaterial();
  const root=new THREE.Group(), stock=new VillaCloseStock(), pieces:THREE.BufferGeometry[]=[];
  const cut=seatTrimmings(root,stock,material)(new THREE.Matrix4(),'sofa-living');
  const kit={
    m:{walnut:frame,linen:frame},
    put(g,m,x,y,z,rx=0,ry=0,rz=0){
      const uv=g.getAttribute('uv');
      if(m!==material||!uv||clothCutAt(uv.getX(0),uv.getY(0))!=='throw'){g.dispose();return;}
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz))).translate(x,y,z);
      pieces.push(g);
    },
  } as FurnitureKit;
  try{
    sofaFrame(kit,4.2,frame,true,4,'tailored',material,'sofa-living',cut);
    cut.hang();
    expect(pieces).toHaveLength(1);
    const blanket=pieces[0];
    blanket.computeBoundingBox();
    const box=blanket.boundingBox!;
    const pts=blanket.getAttribute('position');
    const vertex=(g:THREE.BufferGeometry,i:number)=>new THREE.Vector3()
      .fromBufferAttribute(g.getAttribute('position'),g.index?.getX(i)??i);
    const surface:{v:THREE.Vector3[];area:THREE.Box3}[]=[];
    for(let i=0;i<pts.count;i+=3){
      const v=[0,1,2].map(j=>vertex(blanket,i+j));
      surface.push({v,area:new THREE.Box3().setFromPoints(v)});
    }
    const ray=new THREE.Ray(),hit=new THREE.Vector3(),issue=new THREE.Box3();
    const pierce=(left:THREE.Vector3[],right:THREE.Vector3[])=>{
      for(let i=0;i<3;i++){
        ray.origin.copy(left[i]);
        const far=ray.direction.subVectors(left[(i+1)%3],left[i]).length();
        ray.direction.normalize();
        if(ray.intersectTriangle(right[0],right[1],right[2],false,hit)&&hit.distanceTo(ray.origin)<=far)
          issue.expandByPoint(hit);
      }
    };
    const check=()=>{
      for(const m of root.children){
        if(!(m instanceof THREE.Mesh))continue;
        const g:THREE.BufferGeometry=m.geometry;
        if(!g.boundingBox)g.computeBoundingBox();
        const matrix=new THREE.Matrix4(),range=new THREE.Box3();
        let candidates=0;
        for(let id=0;id<(m instanceof THREE.InstancedMesh?m.count:1);id++){
          if(m instanceof THREE.InstancedMesh)m.getMatrixAt(id,matrix);
          range.copy(g.boundingBox!).applyMatrix4(matrix);
          if(!range.intersectsBox(box))continue;
          const local=surface.filter(row=>row.area.intersectsBox(range));
          if(!local.length)continue;
          for(let j=0;j<g.getAttribute('position').count;j+=3){
            const v=[0,1,2].map(k=>vertex(g,j+k).applyMatrix4(matrix));
            range.setFromPoints(v);
            if(!range.intersectsBox(box))continue;
            for(const b of local)if(b.area.intersectsBox(range)){
              candidates++;
              pierce(b.v,v);pierce(v,b.v);
            }
          }
        }
        expect(candidates).toBeGreaterThan(0);
        expect(issue.isEmpty(),m.name+JSON.stringify(issue)).toBe(true);
      }
    };
    check();stock.withFine(check);
  }finally{
    for(const m of root.children)if(m instanceof THREE.Mesh){
      m.geometry.dispose();if(m instanceof THREE.InstancedMesh)m.dispose();
    }
    for(const g of pieces)g.dispose();
    material.dispose();frame.dispose();
  }
});

it('draws all six cushions and five theatre head rolls as closed shells with no folded ears or reverse faces',()=>{
  for(const [w,d,h] of [[.504,.495,.263],[.65,.358,.218],[.347,.358,.177],[.54,.474,.218],[.567,.207,.151]]){
    for(const used of [true,false]){
      const g = casedPillow(w,d,h,'lumbar',used);
      try{
        checkSection(g);
        const p = g.getAttribute('position'), ids = g.index!;
        expect(ids.count / 3).toBe(1896);
        let projection = Infinity;
        const a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3();
        const edges=new Map<number,number>();
        for(let i=0;i<ids.count;i+=3){
          for(let j=0;j<3;j++){
            const u=ids.getX(i+j),v=ids.getX(i+(j+1)%3);
            const key=Math.min(u,v)*p.count+Math.max(u,v);
            edges.set(key,(edges.get(key)??0)+(u>v?1:-1));
          }
          if(i<2*24*18*6){
            a.fromBufferAttribute(p,ids.getX(i));
            b.fromBufferAttribute(p,ids.getX(i+1)).sub(a);
            c.fromBufferAttribute(p,ids.getX(i+2)).sub(a);
            projection=Math.min(projection,b.cross(c).normalize().y*(i<24*18*6?1:-1));
          }
        }
        expect(projection).toBeGreaterThan(.10);
        expect(edges.size).toBe(ids.count/2);
        expect([...edges.values()].every(v=>v===0)).toBe(true);
      }finally{g.dispose();}
    }
  }
});

it('seats all 11 actual shells against their own supports, including both library widths and each different recline',()=>{
  const frame=new THREE.MeshStandardMaterial(),fabric=new THREE.MeshStandardMaterial();
  const sites=[
    [3.2,3,'tailored','east-suite'],[1.5,1,'reading','library-east'],
    [4.2,4,'tailored','living'],[2.6,2,'tailored','master'],[3,3,'tailored','guest-lounge'],
    [1.3,1,'reading','library-bay'],[1.4,1,'reading','library-west'],
    [2.6,3,'cinema','cinema-three'],[1.9,2,'cinema','cinema-double'],
  ] as const;
  let fitted=0;
  try{
    for(const [w,n,style,name] of sites){
      const loose:THREE.BufferGeometry[]=[], crowns:THREE.BufferGeometry[]=[], backs:THREE.BufferGeometry[]=[];
      const kit={
        m:{walnut:frame,linen:frame},box(){},
        put(g,m,x,y,z,rx=0,ry=0,rz=0){
          const uv=g.getAttribute('uv');
          if(m===fabric&&clothCutAt(uv.getX(0),uv.getY(0))==='throw'){g.dispose();return;}
          const part=g.userData.villaLooseCushion ? loose : y===.559 ? crowns : y>.91&&y<1 ? backs : undefined;
          if(!part||m!==fabric){g.dispose();return;}
          g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz))).translate(x,y,z);
          part.push(g);
        },
      } as FurnitureKit;
      try{
        const stock=new VillaCloseStock(),root=new THREE.Group();
        const trim=seatTrimmings(root,stock,fabric)(new THREE.Matrix4(),'sofa-'+name);
        sofaFrame(kit,w,frame,name==='living',n,style,fabric,'sofa-'+name,trim);
        trim.hang();
        expect(crowns).toHaveLength(n);
        expect(backs).toHaveLength(n);
        const horizontal=crowns.map(cache);
        const cord=root.getObjectByName('upholstery/cord/sofa-'+name) as THREE.Mesh;
        const gap=(a:ReturnType<typeof cache>,b:THREE.BufferGeometry)=>-support(a,b,0,0)[0].dy;
        const checkFit=()=>{
          // A distinct cord follows each real seat and then its back.
          const p=cord.geometry.getAttribute('position') as THREE.BufferAttribute;
          const size=p.count/(2*n);
          const pieces=Array.from({length:n*2},(_,i)=>{
            const section=new THREE.BufferGeometry();
            section.setAttribute('position',new THREE.Float32BufferAttribute(p.array.slice(i*size*3,(i+1)*size*3),3));
            return section;
          });
          try{
            for(let i=0;i<n;i++){
              const saddle=horizontal[i],seam=cache(pieces[2*i]),back=backs[i],edge=pieces[2*i+1];
              const delta=Math.min(gap(saddle,back),gap(saddle,edge),gap(seam,back),gap(seam,edge));
              expect(delta,name).toBeGreaterThan(.00085);
              expect(delta,name).toBeLessThan(.003);
            }
          }finally{for(const p of pieces)p.dispose();}
        };
        try{
          for(const g of backs)checkSection(g);
          checkFit();
          stock.withFine(checkFit);
        }finally{
          for(const m of root.children)if(m instanceof THREE.Mesh){
            m.geometry.dispose();
            if(m instanceof THREE.InstancedMesh)m.dispose();
          }
        }
        const vertical=backs.map(g=>cache(g.rotateX(Math.PI/2)));
        for(const g of loose){
          const check=(pieces:ReturnType<typeof cache>[])=>{
            const gap=-Math.max(...pieces.map(b=>support(b,g,0,0)[0].dy));
            expect(gap,name).toBeGreaterThan(.00185);
            expect(gap,name).toBeLessThan(.00215);
          };
          if(style!=='cinema')check(horizontal);
          g.rotateX(Math.PI/2);
          check(vertical);
          fitted++;
        }
      }finally{for(const g of [...loose,...crowns,...backs])g.dispose();}
    }
    expect(fitted).toBe(11);
  }finally{fabric.dispose();frame.dispose();}
});
