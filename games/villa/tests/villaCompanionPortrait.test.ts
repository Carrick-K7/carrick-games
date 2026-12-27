import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { createVillaPets, VILLA_PET_IDS } from '../src/villaPets.js';
import { createVillaPetModel } from '../src/villaPetModel.js';
import { indexVillaRigidSurfaces } from '../src/villaIndexedSurface.js';

const root=new THREE.Group(), model=createVillaPetModel(root);
const head=(id:string)=>root.getObjectByName(id+'/head/surface') as THREE.Mesh;
const zone=(uv:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,i:number)=>Math.round(uv.getY(i)/4);

describe('companion close-up in the live moving batches',()=>{
  it('keeps one contiguous UV island per triangle even after rigid indexing',()=>{
    const {before,after}=indexVillaRigidSurfaces(root);
    expect(before).toBeGreaterThan(after);
    let eyes=0, coat=0;
    root.traverse(o=>{
      if(!(o instanceof THREE.Mesh) || o.material!==head('dog').material)return;
      const g=o.geometry,attr=g.getAttribute('uv1'),p=g.getAttribute('position');
      expect(attr.count).toBe(p.count);
      const count=g.index?.count??p.count;
      for(let i=0;i<count;i+=3){
        const refs=[0,1,2].map(d=>g.index?g.index.getX(i+d):i+d);
        const [a]=refs, r=zone(attr,a), animal=Math.round(attr.getX(a)/4);
        if(!refs.every(k=>zone(attr,k)===r && Math.round(attr.getX(k)/4)===animal))
          throw Error(o.name+' interpolates between two different UV islands');
        if(!animal && r) throw Error(o.name+' applies the groom to furniture');
        if(r===6)eyes++;
        else if(r>0)coat++;
      }
    });
    expect(eyes).toBeGreaterThan(700);
    expect(coat).toBeGreaterThan(19000);
  });

  it.each(['dog','dog-teddy','cat'])('%s visibly faces the visitor and physically closes both eyes',id=>{
    const state=createVillaPets(),mesh=head(id),g=mesh.geometry,uv=g.getAttribute('uv1');
    const pet=state.pets.find(p=>p.id===id)!;
    Object.assign(pet.companion!,{attention:0,stroke:0,curl:0});
    const point=new THREE.Vector3(), depth=new THREE.Vector3(0,0,1);
    const apparentEyes=()=>{
      root.updateMatrixWorld(true);
      const pupils=new Set<number>();
      for(let i=0;i<uv.count;i++){
        if(zone(uv,i)!==6 || Math.abs(uv.getX(i)%4)>.01 || Math.abs(uv.getY(i)-24)>.15)continue;
        mesh.getVertexPosition(i,point);
        const side=Math.sign(point.x);
        const ray=new THREE.Raycaster(point.clone().addScaledVector(depth,.4).applyMatrix4(mesh.matrixWorld),
          depth.clone().negate().transformDirection(mesh.matrixWorld));
        const front=ray.intersectObject(mesh,false)[0];
        if(front?.face && zone(uv,front.face.a)===6 && front.point.distanceTo(point.clone().applyMatrix4(mesh.matrixWorld))<.001)pupils.add(side);
      }
      return pupils.size;
    };
    model.update(3,state);expect(apparentEyes()).toBe(2);
    const blink=id==='dog'?4.86:id==='dog-teddy'?2.88:5.44;
    model.update(blink,state);expect(mesh.morphTargetInfluences![0]).toBeGreaterThan(.99);
    expect(apparentEyes()).toBe(0);
    model.update(blink+.22,state);expect(apparentEyes()).toBe(2);
    pet.restBlend=1;model.update(7,state);expect(apparentEyes()).toBe(0);
    pet.restBlend=0;pet.companion!.stroke=1.25;model.update(7,state);
    expect(mesh.morphTargetInfluences![0]).toBeGreaterThan(.6);
  });

  it('gives the poodle a short muzzle and round crown, and the collie a raised, folded ear silhouette',()=>{
    const bounds=(id:string)=>new THREE.Box3().setFromBufferAttribute(head(id).geometry.getAttribute('position') as THREE.BufferAttribute);
    const a=bounds('dog'), b=bounds('dog-teddy');
    expect(b.max.z).toBeLessThan(a.max.z-.02);
    expect(b.max.x).toBeGreaterThan(a.max.x+.026);
    const size=(id:string)=>root.getObjectByName('villa-pet-'+id)!.scale.x;
    expect(size('dog-teddy')).toBeLessThan(size('dog')*.8);
    for(const id of ['dog','dog-teddy']){
      const p=head(id).geometry.getAttribute('position');
      let top=-1;
      for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i))>.09)top=Math.max(top,p.getY(i));
      if(id==='dog')expect(top).toBeGreaterThan(.14);
      else expect(top).toBeLessThan(.134);
    }
  });

  it.each(VILLA_PET_IDS)('%s reaches the food in a stationary hand dish at both ends of the nod',id=>{
    const s=createVillaPets(),pet=s.pets.find(p=>p.id===id)!;
    Object.assign(pet,{mode:'eating',x:-5.35,y:0,z:14.4,yaw:.73,feedCount:7,timer:1.05,restBlend:0});
    const mesh=head(id),dish=root.getObjectByName(id+'/food-plate')!;
    let previous:THREE.Vector3|undefined;
    for(const t of [Math.PI/20,3*Math.PI/20]){
      model.update(t,s);root.updateMatrixWorld(true);
      expect(dish.visible).toBe(true);
      if(previous)expect(dish.position.equals(previous)).toBe(true);
      previous=dish.position.clone();
      const p=mesh.geometry.getAttribute('position'),v=new THREE.Vector3();
      const transform=dish.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
      let bottom=Infinity,clearance=Infinity;
      for(let i=0;i<p.count;i++){
        mesh.getVertexPosition(i,v).applyMatrix4(transform);
        bottom=Math.min(bottom,v.y);
        if(Math.hypot(v.x,v.z)<.055&&p.getZ(i)>.077)clearance=Math.min(clearance,v.y);
      }
      const surface=pet.kind==='parrot'?.021:pet.kind==='rabbit'?.026:.035;
      expect(bottom).toBeGreaterThan(.008);
      expect(Math.abs(clearance-surface)).toBeLessThan(.016);
    }
    pet.mode='happy';model.update(2,s);expect(dish.visible).toBe(false);
  });
});

afterAll(()=>root.traverse(o=>{
  if(o instanceof THREE.Mesh){o.geometry.dispose();o.material.map?.dispose();o.material.dispose();}
}));
