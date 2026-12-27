import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createVillaVehicle } from '../src/villaVehicle.js';
import { createVillaPickupModel } from '../src/villaPickupModel.js';
import { createVillaSuvModel } from '../src/villaSuvModel.js';
import { createVillaScooterModel } from '../src/villaScooterModel.js';
import { createVillaActivities } from '../src/villaActivities.js';
import { createVillaDrivingCourse, VILLA_FRONT_LINK, villaRoadCrossSection } from '../src/villaDrivingCourse.js';
import { VILLA_SCENIC_ROAD } from '../src/villaDriving.js';

type Point = [number, number, number];
function cast(frame: THREE.Object3D, targets: THREE.Object3D[], from: Point, dir: Point, far: number) {
  return new THREE.Raycaster(frame.localToWorld(new THREE.Vector3(...from)),
    new THREE.Vector3(...dir).transformDirection(frame.matrixWorld), .00001, far).intersectObjects(targets,true);
}
// The wheel does not move during this scan. Bake its final skinned position
// once per vertex, retaining every face (including any accidental cover).
// Float64 preserves Three's ray-intersection coordinates without a second
// rounding. Live steering, deformation and clearance tests use the car itself.
function stationarySurfaces(root: THREE.Object3D) {
  const surfaces = new THREE.Group(), p = new THREE.Vector3();
  root.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    let geometry = part.geometry;
    if (part instanceof THREE.SkinnedMesh || part.morphTargetInfluences?.length) {
      const count = geometry.getAttribute('position').count;
      const position = new THREE.BufferAttribute(new Float64Array(count * 3), 3);
      for (let i = 0; i < count; i++) {
        part.getVertexPosition(i, p);
        position.setXYZ(i, p.x, p.y, p.z);
      }
      geometry = geometry.clone();
      geometry.morphAttributes = {};
      geometry.setAttribute('position', position);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    }
    const mesh = new THREE.Mesh(geometry, part.material);
    mesh.matrixWorld.copy(part.matrixWorld);
    mesh.layers.mask = part.layers.mask;
    surfaces.add(mesh);
  });
  return surfaces;
}
function dispose(root: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  root.traverse(n => { if (n instanceof THREE.Mesh) { n.geometry.dispose(); (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => materials.add(m)); } });
  materials.forEach(m => m.dispose()); root.clear();
}
const specs = [
  { id:'sedan', root:'villa-vehicle', prefix:'vehicle', deck:.628, cup:-.005, outer:.96, radius:.347, hub:.355, axle:1.46, spokeRuns:5,
    pocket:{z:.171, x:.801, lip:.540}, hinge:[.96,0,.9] },
  { id:'pickup', root:'villa-pickup', prefix:'pickup', deck:1.138, cup:.13, outer:1.2, radius:.397, hub:.41, axle:1.725, spokeRuns:6,
    pocket:{z:.187, x:.913, lip:.867}, hinge:[1.02,0,1.21] },
  { id:'suv', root:'villa-suv', prefix:'suv', deck:1.011, cup:-.07, outer:.99, radius:.407, hub:.42, axle:1.45, spokeRuns:10,
    pocket:{z:-.053, x:.816, lip:.704}, hinge:[.99,0,1.05] },
] as const;

describe.each(specs)('$id built trim, through the final material batches', spec => {
  const scene = new THREE.Group(); let car: THREE.Object3D, open: (yes:boolean)=>void;
  beforeAll(()=>{
    if(spec.id==='sedan') { const model=createVillaVehicle(scene);open=yes=>{model.update(0,{...createVillaActivities(),carDoorOpen:yes});}; }
    else if(spec.id==='pickup') { const model=createVillaPickupModel(scene);open=yes=>{model.update(0,{pickupDoorOpen:yes});}; }
    else { const model=createVillaSuvModel(scene);open=yes=>{model.update(0,{suvDoorOpen:yes});}; }
    car=scene.getObjectByName(spec.root)!;open(false);scene.updateMatrixWorld(true);
  });
  afterAll(()=>dispose(scene));
  it('joins the crowned horn pad to cast thumb shelves but leaves actual hand space in the cockpit wheel',()=>{
    const wheel=scene.getObjectByName(`${spec.prefix}-steering-wheel`)!;
    const face=(x:number,y:number)=>cast(wheel,[wheel],[x,y,-.13],[0,0,1],.22)[0];
    const boss=face(0,-.010), shoulder=face(.064,-.010);
    expect(boss).toBeDefined();expect(shoulder).toBeDefined();
    expect(shoulder!.distance-boss!.distance).toBeGreaterThan(.005);
    for(const side of [-1,1]){
      expect(face(side*.111,.005)).toBeDefined();expect(face(side*.072,.098)).toBeUndefined();
    }
    // A glove-wide single web in the utility pickup; two tapering branches on the touring wheels.
    expect(Boolean(face(0,-.109))).toBe(spec.id==='pickup');
    if(spec.id!=='pickup') expect(face(.034,-.109)).toBeDefined();
  });
  it('has a well below the console lip, not a disk or a second lid under the aperture',()=>{
    const cabin=scene.getObjectByName(`${spec.prefix}-cabin`)!;
    const height=(x:number)=>{const hit=cast(car,[cabin],[x,spec.deck+.05,spec.cup],[0,-1,0],.2)[0];
      expect(hit).toBeDefined(); return car.worldToLocal(hit.point.clone()).y;};
    expect(height(.006)).toBeCloseTo(spec.deck-.077,3);
    expect(height(.051)-height(.006)).toBeGreaterThan(.075);
    expect(height(.091)).toBeCloseTo(spec.deck+.001,3);
  });
  it('keeps a deep storage pocket and turned lip on the moving driver leaf, closed and open',()=>{
    const leaf=scene.getObjectByName(`${spec.prefix}-driver-door`)!, {x,z,lip}=spec.pocket;
    for(const opened of [false,true]) {
      open(opened);scene.updateMatrixWorld(true);
      const depth=(xx:number)=>cast(leaf,[leaf],[xx-spec.hinge[0],lip+.023,z-spec.hinge[2]],[0,-1,0],.23)[0]?.distance;
      const centre=depth(x);
      expect(centre).toBeDefined();expect(centre!).toBeGreaterThan(.09);
      // Search a short transverse row rather than aiming at one triangle's edge.
      const nearby=Array.from({length:17},(_,i)=>depth(x+(i-8)*.005)).filter((d):d is number=>d!==undefined);
      expect(Math.min(...nearby)).toBeLessThan(.043); expect(centre!-Math.min(...nearby)).toBeGreaterThan(.065);
    }
    open(false);scene.updateMatrixWorld(true);
  });
  it('has model-specific open windows between the spokes, with no fake disk at the wheel face',()=>{
    const body=stationarySurfaces(scene.getObjectByName(`${spec.prefix}-body`)!);
    for(const sign of [-1,1]){
      const filled=Array.from({length:150},(_,i)=>{
        const a=i*Math.PI*2/150, r=spec.radius*.57;
        return cast(car,[body],[sign*(spec.outer+.02),spec.hub+Math.cos(a)*r,spec.axle+Math.sin(a)*r],[-sign,0,0],spec.id==='pickup'?.22:.14).length>0;
      });
      const metal=filled.filter(Boolean).length;
      expect(metal).toBeGreaterThan(12);expect(metal).toBeLessThan(100);
      expect(filled.filter((v,i)=>v&&!filled[(i+filled.length-1)%filled.length])).toHaveLength(spec.spokeRuns);
    }
  });
});

it('uses the same verge endpoints on the bent front road and the entry spur as the rendered asphalt',()=>{
  const scene=new THREE.Group();createVillaDrivingCourse(scene);
  try {
    const actual=new Set<string>(),key=(x:number,z:number)=>`${Math.fround(x)}/${Math.fround(z)}`;
    scene.traverse(o=>{if(!(o instanceof THREE.Mesh)||(o.material as THREE.Material).name!=='estate-road-asphalt')return;
      const p=o.geometry.getAttribute('position');for(let i=0;i<p.count;i++)actual.add(key(p.getX(i),p.getZ(i)));});
    const path=VILLA_FRONT_LINK;
    expect(path).toHaveLength(3);
    for(let i=0;i<path.length;i++){
      const [lo,hi]=villaRoadCrossSection(path,i,VILLA_SCENIC_ROAD.width);
      expect((lo.x+hi.x)*.5).toBeCloseTo(path[i].x,8);expect((lo.z+hi.z)*.5).toBeCloseTo(path[i].z,8);
      expect(Math.hypot(hi.x-lo.x,hi.z-lo.z)).toBeCloseTo(VILLA_SCENIC_ROAD.width,8);
      expect(actual.has(key(lo.x,lo.z))).toBe(true);expect(actual.has(key(hi.x,hi.z))).toBe(true);
    }
  } finally {dispose(scene);}
});

describe('820RR fairings and rider position',()=>{
  it('separates the pillion rise, dished 825 mm rider seat and tank with recessed filler',()=>{
    const scene=new THREE.Group();createVillaScooterModel(scene);scene.updateMatrixWorld(true);
    try {
      const body=scene.getObjectByName('scooterBody')!;
      const height=(x:number,z:number,type:string)=>{
        const h=cast(body,[body],[x,1.3,z],[0,-1,0],1)[0]!;
        expect((h.object as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material.name).toBe(type);
        return body.worldToLocal(h.point.clone()).y;
      };
      const seat=(z:number)=>height(0,z,'saddle/grained-vinyl');
      expect(seat(-.272)).toBeCloseTo(.825,3);
      expect(seat(-.67)-seat(-.332)).toBeGreaterThan(.17);
      expect(seat(-.47)-seat(-.272)).toBeGreaterThan(.03);
      expect(height(.03,.077,'820RR/frame')).toBeLessThan(height(0,.077,'820RR/nickel'));
      expect(height(.11,.014,'820RR/pearl')).toBeGreaterThan(.92);
    } finally {dispose(scene);}
  });
  it('crowns the mudguard above a free spinning tyre and sweeps projector lamps back from the intake',()=>{
    const scene=new THREE.Group();createVillaScooterModel(scene);scene.updateMatrixWorld(true);
    try {
      const fork=scene.getObjectByName('scooterSteeringFork')!,guard=scene.getObjectByName('scooterHandlebars')!,wheel=scene.getObjectByName('scooterFrontWheel')!;
      const top=(x:number)=>fork.worldToLocal(cast(fork,[guard],[x,.37,.003],[0,-1,0],.17)[0].point.clone()).y;
      expect(top(.001)-top(.061)).toBeGreaterThan(.008);
      const under=cast(fork,[guard],[.007,.316,.013],[0,1,0],.08)[0],tyre=cast(fork,[wheel],[.007,.316,.013],[0,-1,0],.06)[0];
      expect(under).toBeDefined();expect(tyre).toBeDefined();expect(under.distance+tyre.distance).toBeGreaterThan(.043);
      const body=scene.getObjectByName('scooterBody')!;
      const front=(x:number,y:number)=>cast(body,[body],[x,y,1.1],[0,0,-1],.5)[0]!;
      const grille=front(0,.733);
      expect((grille.object as THREE.Mesh).material.name).toBe('820RR/inset');
      for(const side of [-1,1]){
        const lamp=front(side*.102,.732);
        expect((lamp.object as THREE.Mesh).material.name).toBe('820RR/lens');
        expect(lamp.distance-grille.distance).toBeGreaterThan(.028);
        expect(front(side*.19,.79).distance-lamp.distance).toBeGreaterThan(.066);
      }
    } finally {dispose(scene);}
  });
});
