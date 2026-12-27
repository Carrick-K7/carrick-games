import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { VillaModelBuilder } from '../src/villaModel.js';
import { bindRoomSurfaces } from '../src/villaInteriorSurfaces.js';
import { VILLA_GARAGE_ALL_BAYS, VILLA_GARAGE_BAYS, VILLA_GARAGE_COLUMNS, VILLA_GARAGE_EXTENT } from '../src/villaEstateLayout.js';
import { motorWorkshop } from '../src/villaMotorWorkshop.js';
import { motorGallery } from '../src/villaMotorGallery.js';

describe('Garage acoustic ceiling and service corner',()=>{
  const scene=new THREE.Scene(), dark=new THREE.MeshStandardMaterial();
  const shell=new VillaModelBuilder(scene,'gallery');
  motorGallery(shell,dark);shell.finish();
  const stations=motorWorkshop(scene,new THREE.MeshStandardMaterial(),dark);
  scene.updateMatrixWorld(true);
  it('preserves all five approaches and the narrower pedestrian bay, with transoms above',()=>{
    expect(VILLA_GARAGE_ALL_BAYS).toHaveLength(5);
    expect(shell.colliders).toHaveLength(VILLA_GARAGE_COLUMNS.length);
    for(const {x,z,width} of VILLA_GARAGE_COLUMNS){
      expect(shell.colliders).toContainEqual({minX:x-width/2,maxX:x+width/2,minZ:z-width/2,maxZ:z+width/2,minY:0,maxY:7.39});
    }
    const ray=(x:number,y:number)=>new THREE.Raycaster(new THREE.Vector3(x,y,VILLA_GARAGE_EXTENT.maxZ+1),
      new THREE.Vector3(0,0,-1),0,2).intersectObject(shell.root);
    for(const {doorMinX,doorMaxX,x} of VILLA_GARAGE_BAYS){
      for(const px of [doorMinX+.005,x,doorMaxX-.005])for(const y of [.08,1.64,3.06])
        expect(ray(px,y)).toHaveLength(0);
      expect(ray(x,3.24).length).toBeGreaterThan(0);
      expect(ray(x+.3,5.07).some(hit=>(hit.object as THREE.Mesh).material.transparent)).toBe(true);
    }
  });
  it('uses room swatches with an independent lacquer relief and one shared draw per finish',()=>{
    const maps={oak:new THREE.Texture(),limestone:new THREE.Texture(),plaster:new THREE.Texture()};
    const normals={...maps,oak:new THREE.Texture()};
    bindRoomSurfaces(scene,maps,normals);
    const slats=shell.root.children.filter(o=>o instanceof THREE.Mesh&&o.material.map===maps.oak);
    expect(slats).toHaveLength(1);
    const oak=(slats[0] as THREE.Mesh).material;
    expect(oak.normalMap).toBe(normals.oak);
    expect(oak.normalScale.x).toBeGreaterThan(0);expect(oak.normalScale.x).toBeLessThan(.4);
    let count=0;
    scene.traverse(o=>{if(o instanceof THREE.Mesh){count++;expect(o.geometry.attributes.position.count).toBeGreaterThan(0);}});
    expect(count).toBeLessThanOrEqual(15);
  });
  it('leaves the ring spanners open to the backboard and presents five handles to the working aisle',()=>{
    const item=scene.getObjectByName('garage-maintenance-equipment')!;
    for(const [i,mm] of [19,24,30].entries()){
      const k=mm/30,x=29.28+(i-1)*.24,y=1.774-.0152*k;
      const probe=(dx:number,dy:number)=>new THREE.Raycaster(new THREE.Vector3(x+dx*k,y+dy*k,-25.49),
        new THREE.Vector3(0,0,-1),0,.114).intersectObject(item);
      expect(probe(0,-.008)).toHaveLength(0);
      for(const sign of [-1,1])expect(probe(sign*.021,0).length).toBeGreaterThan(0);
      expect(probe(0,-.134).length).toBeGreaterThan(0);
    }
    for(const height of [.408,.528,.648,.762,.842]){
      const hit=new THREE.Raycaster(new THREE.Vector3(30,height,-24),new THREE.Vector3(-1,0,0),0,1).intersectObject(item)[0];
      expect(hit.point.x).toBeCloseTo(29.352,4);
    }
  });
  it('keeps sockets, hoses, jack, cabinet and three spare tyres inside the original five barriers',()=>{
    const footprint=stations.map(c=>[c.minX,c.maxX,c.minZ,c.maxZ,c.minY,c.maxY].map(x=>Number(x.toFixed(4))));
    expect(footprint).toEqual([
      [28.55,32.25,-25.705,-24.855,0,2.14],[28.625,29.375,-24.7,-23.3,0,.98],
      [29.91,30.49,-21.89,-20.61,0,1.06],[32.19,33.01,-21.31,-20.49,0,.68],
      [29.015,29.485,-22.005,-21.535,0,1.5],
    ]);
    let outside=0;
    for(const name of ['garage-maintenance-equipment','charging-pedestal-details']){
      const root=scene.getObjectByName(name)!;
      root.traverse(o=>{
        if(!(o instanceof THREE.Mesh))return;
        const p=o.geometry.attributes.position;
        for(let j=0;j<p.count;j++){
          const x=p.getX(j),y=p.getY(j),z=p.getZ(j);
          if(!stations.some(b=>x>=b.minX-.001&&x<=b.maxX+.001&&z>=b.minZ-.001&&z<=b.maxZ+.001&&
            y>=b.minY-.001&&y<=b.maxY+.001))outside++;
        }
      });
    }
    expect(outside).toBe(0);
  });
});
