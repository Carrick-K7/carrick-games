import * as THREE from 'three';
import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import { APRON_Y, addVillaValleyAirfield, VILLA_AIRFIELD_STANDS } from '../src/villaValleyAirfield.js';
import { VILLA_ESTATE_BOUNDS } from '../src/villaEstateLayout.js';
import { VILLA_AIRFIELD as field, VILLA_RUNWAY_MARKINGS, VILLA_TAXIWAYS, villaAirfieldX as xGrid, villaAirfieldPavementContains } from '../src/villaAirfieldLayout.js';

const scene=new THREE.Scene(),parts:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[]=[];
let air:THREE.Group,ground:THREE.Mesh,fleet:THREE.Mesh;
const down=(mesh:THREE.Object3D,x:number,z:number,y=25)=>new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(0,-1,0),0,40).intersectObject(mesh,true)[0];
const tint=(h:THREE.Intersection)=>{const face=h.face!,c=(h.object as THREE.Mesh).geometry.getAttribute('color');return new THREE.Color(c.getX(face.a),c.getY(face.a),c.getZ(face.a)).getHex();};
beforeAll(()=>{air=addVillaValleyAirfield(scene);scene.updateMatrixWorld(true);air.traverse(o=>{if(o instanceof THREE.Mesh)parts.push(o);});[ground,fleet]=parts;});
afterAll(()=>{for(const g of new Set(parts.map(o=>o.geometry)))g.dispose();for(const m of new Set(parts.map(o=>o.material)))m.dispose();scene.clear();});

describe('the static regional airport outside the eastern fence',()=>{
  it('keeps all submitted vertices out of the play area in two opaque batches, without a photo plane, extra lights or texture',()=>{
    expect(parts).toHaveLength(2);expect(new Set(parts.map(p=>p.material)).size).toBe(1);
    let count=0,invalid=0;const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),n=a.clone();
    for(const m of parts){const g=m.geometry,p=g.getAttribute('position'),norm=g.getAttribute('normal'),index=g.index;
      expect(m.material.vertexColors&&!m.material.transparent&&!m.material.map&&!m.castShadow&&!m.receiveShadow&&m.frustumCulled).toBe(true);
      for(let j=0;j<(index?.count??p.count);j+=3){const id=(k:number)=>index?.getX(j+k)??j+k;
        a.fromBufferAttribute(p,id(0));b.fromBufferAttribute(p,id(1));c.fromBufferAttribute(p,id(2));
        if(Math.min(a.x,b.x,c.x)<VILLA_ESTATE_BOUNDS.maxX+10)invalid++;
        const f=b.sub(a).cross(c.sub(a));if(f.lengthSq()<1e-16)invalid++;f.normalize();
        for(let k=0;k<3;k++){n.fromBufferAttribute(norm,id(k));if(!Number.isFinite(n.lengthSq())||Math.abs(n.length()-1)>.001||f.dot(n)<-.001)invalid++;}count++;
      }
    }
    // The field now carries a 900 m runway, a full-length parallel taxiway, five
    // connectors, a private apron with five marked stands, a six metre promenade,
    // an apron service road and a car park: 18,189 submitted triangles.
    expect(invalid).toBe(0);expect(count).toBeLessThan(19_000);expect(air.children.every(o=>o instanceof THREE.Group)).toBe(true);
  });
  it('grounds three physically different parked planes on nine gear bearings, leaving clear space between wing and nose gear',()=>{
    expect(VILLA_AIRFIELD_STANDS.map(s=>s.kind)).toEqual(['regional','commuter','club']);
    const p=fleet.geometry.getAttribute('position'),near=new Map<string,Set<string>>();
    for(const stand of VILLA_AIRFIELD_STANDS)near.set(stand.kind,new Set());
    for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-APRON_Y)<.006){
      const x=p.getX(i),z=p.getZ(i),s=VILLA_AIRFIELD_STANDS.reduce((a,b)=>Math.hypot(x-a.x,z-a.z)<Math.hypot(x-b.x,z-b.z)?a:b);
      const dx=x-s.x,dz=z-s.z,lx=dx*Math.cos(s.yaw)-dz*Math.sin(s.yaw),lz=dx*Math.sin(s.yaw)+dz*Math.cos(s.yaw);
      near.get(s.kind)!.add(lz>1?'fore':lx<0?'port':'starboard');expect(down(ground,x,z,APRON_Y+.12)!.point.y).toBeCloseTo(APRON_Y,2);
    }
    const roofs:number[]=[];
    for(const s of VILLA_AIRFIELD_STANDS){expect(near.get(s.kind)).toEqual(new Set(['fore','port','starboard']));
      const c=Math.cos(s.yaw),sn=Math.sin(s.yaw),sample=(x:number,z:number)=>down(fleet,s.x+x*c+z*sn,s.z-x*sn+z*c);
      roofs.push(sample(0,0)!.point.y);
      for(const hand of [-1,1]){expect(sample(hand*(s.kind==='club'?3:6),s.kind==='regional'?-1:0)).toBeDefined();
        expect(sample(hand*(s.kind==='club'?3:6),s.kind==='club'?2.1:5.4)).toBeUndefined();}
    }
    expect(roofs[0]).toBeGreaterThan(roofs[1]+.45);expect(roofs[1]).toBeGreaterThan(roofs[2]+1);
  });
  it('faces a glazed entrance and supported canopy towards the actual new landside arrival, not the runway',()=>{
    const face=(x:number,y:number)=>new THREE.Raycaster(new THREE.Vector3(x,APRON_Y+y,75),new THREE.Vector3(0,0,-1),0,15).intersectObject(ground)[0];
    const x=field.terminal.x,door=face(x+.46,1.65),handle=face(x+.148,1.21),sign=face(x+2.83,3.47),canopy=down(ground,x-3,65.88);
    expect(tint(door)).toBe(0x537582);expect(handle.point.z-door.point.z).toBeGreaterThan(.085);
    expect(sign.point.z).toBeGreaterThan(65.95);expect(tint(sign)).toBe(0x314f52);expect(canopy!.point.y-APRON_Y).toBeGreaterThan(3.10);
  });
  it('lays stripes on an open runway, connects each taxiway to the apron and gives the tower an elevated glazed cab',()=>{
    const {runway}=field,x=(runway.minX+runway.maxX)/2;
    const stripe=down(ground,x,8)!,gap=down(ground,x,13)!,side=down(ground,runway.minX+VILLA_RUNWAY_MARKINGS.edgeInset,6)!;
    expect(tint(stripe)).toBe(0xe6ddc5);expect(tint(side)).toBe(tint(stripe));expect(tint(gap)).not.toBe(tint(stripe));
    expect(stripe.point.y-gap.point.y).toBeGreaterThan(.005);expect(down(fleet,x,8)).toBeUndefined();
    // Every connector is physically paved from the parallel taxiway to the
    // runway, on the render geometry and not only on the centreline predicate.
    for(const z of VILLA_TAXIWAYS){const c=field.connectors[VILLA_TAXIWAYS.indexOf(z)]!;
      for(const xx of [c.minX+1,(c.minX+c.maxX)/2,c.maxX-1]){
        expect(Math.abs(down(ground,xx,z)!.point.y-APRON_Y)).toBeLessThan(.04);
        expect(villaAirfieldPavementContains(xx,z)).toBe(true);}}
    const canopy=down(ground,xGrid(123.9),55.1)!,roof=down(ground,field.terminal.x+1.7,field.terminal.z)!;expect(canopy.point.y-roof.point.y).toBeGreaterThan(6.5);
    const glass=new THREE.Raycaster(new THREE.Vector3(xGrid(114),APRON_Y+10.5,55.1),new THREE.Vector3(1,0,0),0,9).intersectObject(ground)[0];expect(tint(glass)).toBe(0x536e7b);
    expect(runway.maxZ-runway.minZ).toBe(900);
    for(const z of [runway.minZ+3.9,runway.maxZ-3.9])expect(tint(down(ground,x+.68,z)!)).toBe(tint(stripe));
    // Taxi from the private stand on render geometry, not just a centreline
    // predicate: include two main-wheel tracks and the fillet / runway seam.
    for(let xx=field.privateStand.x;xx<=x;xx+=.42)for(const dz of [-1.2,0,1.2]){
      const z=field.taxiZ+dz;expect(villaAirfieldPavementContains(xx,z)).toBe(true);
      expect(Math.abs(down(ground,xx,z,APRON_Y+.10)!.point.y-APRON_Y)).toBeLessThan(.04);expect(down(fleet,xx,z)).toBeUndefined();
    }
  });
});
