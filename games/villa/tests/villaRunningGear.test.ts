import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createVillaActivities } from '../src/villaActivities.js';
import { createVillaDriving } from '../src/villaDriving.js';
import { createVillaVehicle } from '../src/villaVehicle.js';
import { createVillaPickupModel } from '../src/villaPickupModel.js';
import { createVillaSuvModel } from '../src/villaSuvModel.js';
import { createSport } from '../src/villaSportsModel.js';
import { villaFinishStocks } from '../src/villaCollectionBindings.js';
import { addVillaAirportApproach } from '../src/villaAirportApproach.js';
import { wheelArc } from '../src/villaRunningGear.js';

const models = [
  ['driving', createVillaVehicle], ['pickup', createVillaPickupModel], ['suv', createVillaSuvModel],
  ['cabriolet', (g: THREE.Group) => createSport(g,'cabriolet')],
  ['roadster', (g: THREE.Group) => createSport(g,'roadster')],
] as const;

describe.each(models)('%s running gear', (field, build) => {
  it('turns both uprights, keeps the calipers fixed while rolling and unwinds on reverse', () => {
    const scene = new THREE.Group(), car = build(scene);
    const body = car.sprungBody.parent!, tyres = villaFinishStocks(body)!.tyres;
    const cast = tyres[0].mesh.parent!.children.find(o =>
      o instanceof THREE.SkinnedMesh && o.material.name === 'wheel/turned-alloy') as THREE.SkinnedMesh;
    const p = cast.geometry.getAttribute('position'), uv = cast.geometry.getAttribute('uv');
    const sample = (fixed: boolean, front: boolean) => {
      for (let i=0; i<p.count; i++) {
        if ((p.getZ(i)>0)===front && p.getX(i)>0 && (fixed ? uv.getX(i)<-1 : uv.getX(i)>2))
          return () => cast.getVertexPosition(i,new THREE.Vector3());
      }
      throw new Error('missing caliper or disc');
    };
    const clip = sample(true,true), rotor = sample(false,true), rear = sample(true,false);
    const pose = {...createVillaDriving(), x:44,z:10,yaw:0,steering:0};
    const state = {...createVillaActivities(), [field]: pose};
    const update = () => {car.update(1,state); scene.updateMatrixWorld(true);};
    try {
      update();
      const initial = clip(), back = rear();
      pose.steering = .33; update();
      expect(clip().distanceTo(initial)).toBeGreaterThan(.02);
      expect(rear().distanceTo(back)).toBeLessThan(1e-6);
      const fronts = tyres.filter(t=>t.mesh.position.z>0);
      const angles = fronts.map(t => (t.mesh as THREE.SkinnedMesh).skeleton.bones[0].rotation.y);
      expect(angles[0]).toBeLessThan(-.33);
      expect(angles[1]).toBeGreaterThan(-.33);
      expect(angles[1]).toBeLessThan(0);
      const locked = clip(), mark = rotor(), scroll = tyres[0].mesh.material.map!.offset.y;
      pose.z+=.26;update();
      expect(clip().distanceTo(locked)).toBeLessThan(1e-6);
      expect(rotor().distanceTo(mark)).toBeGreaterThan(.047);
      expect(tyres[0].mesh.material.map!.offset.y).not.toBeCloseTo(scroll,4);
      pose.z-=.26; update();
      expect(rotor().distanceTo(mark)).toBeLessThan(1e-6);
      pose.z+=250;update();
      expect(rotor().distanceTo(mark)).toBeLessThan(1e-6);
      pose.steering=0;update();
      expect(clip().distanceTo(initial)).toBeLessThan(1e-6);
    } finally { dispose(scene); }
  });
});

// Hit the actual lenses in the closed car. The electric sedan and the
// pickup have separate lamps, the other three carry a full-width guide.
it.each(models)('%s has visible, switchable rear optics with its own centre treatment', (field, build) => {
  const scene = new THREE.Group(), model = build(scene);
  const body = model.sprungBody.parent!;
  const pose = {...createVillaDriving(), x:44, z:10, yaw:0, braking:false};
  const update = () => {
    model.update(1, {...createVillaActivities(), [field]:pose});
    scene.updateMatrixWorld(true);
  };
  try {
    update();
    const [x, y, centre] = {
      driving: [.53, .692, .692], pickup: [.812, 1.076, 1.076],
      suv: [.49, .902, .913], roadster: [.48, .65, .65], cabriolet: [.48, .662, .664],
    }[field];
    const rear = (x:number, y:number) => {
      const from = body.localToWorld(new THREE.Vector3(x, y, -3.3));
      const axis = new THREE.Vector3(0,0,1).transformDirection(body.matrixWorld);
      const hit = new THREE.Raycaster(from,axis,0,1.36).intersectObject(body)[0];
      const mat = (hit.object as THREE.Mesh).material;
      return mat instanceof THREE.MeshPhysicalMaterial && mat.emissive.r > mat.emissive.g * 3 && mat.emissive.r > .08 ? mat : null;
    };
    const sides = [rear(-x,y),rear(x,y)], ribbon = rear(0,centre);
    for (const m of sides) expect(m).toBeTruthy();
    expect(Boolean(ribbon)).toBe(field!=='driving' && field!=='pickup');
    const lamps = [...sides, ribbon].filter((m):m is THREE.MeshPhysicalMaterial=>m!==null);
    const before = lamps.map(m=>m.emissiveIntensity);
    pose.braking = true;
    update();
    lamps.forEach((m,i)=>expect(m.emissiveIntensity).toBeGreaterThan(before[i] * 2));
    pose.braking = false;
    update();
    expect(lamps.map(m=>m.emissiveIntensity)).toEqual(before);
  } finally { dispose(scene); }
});

it('steers to a common rear-axle centre in both directions', () => {
  for(const steer of [-.55,-.11,.25,.43])for(const x of [-.945,.945]) {
    const a=wheelArc(x,true,2.9,steer);
    expect(x+2.9/Math.tan(a.yaw)).toBeCloseTo(-2.9/Math.tan(steer),8);
    expect(a.distance*Math.cos(a.yaw)).toBeCloseTo(wheelArc(x,false,2.9,steer).distance,8);
  }
});

it('keeps all four tyre patches and the moving shadow on top of the actual motor court', () => {
  const scene=new THREE.Group();
  const sedan=createVillaVehicle(scene);
  // In the game the airport approach arrives after the vehicles.
  const drive=addVillaAirportApproach(scene);
  const body=sedan.sprungBody.parent!, tyres=villaFinishStocks(body)!.tyres;
  const shadow=scene.getObjectByName(body.name+'/moving-contact') as THREE.Mesh;
  const down=new THREE.Vector3(0,-1,0), point=new THREE.Vector3();
  try {
    for(const [x,z] of [[44,12],[57,6],[79,13],[105,19]]) {
      sedan.update(1,{...createVillaActivities(),driving:{...createVillaDriving(),x,z,yaw:0}});
      scene.updateMatrixWorld(true);
      const floor=(x:number,z:number)=>new THREE.Raycaster(new THREE.Vector3(x,2,z),down)
        .intersectObject(drive,true)[0]!.point.y;
      point.fromBufferAttribute(shadow.geometry.getAttribute('position'),22).applyMatrix4(shadow.matrixWorld);
      expect(point.y-floor(x,z)).toBeCloseTo(.004,4);
      for(const {mesh} of tyres){
        let bottom=Infinity;
        for(let i=0;i<mesh.geometry.getAttribute('position').count;i++) {
          mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
          bottom=Math.min(bottom,point.y);
        }
        expect(bottom).toBeCloseTo(floor(x+mesh.position.x,z+mesh.position.z),2);
      }
    }
  } finally { dispose(scene); }
});

function dispose(scene:THREE.Group) {
  const materials = new Set<THREE.Material>(), geo = new Set<THREE.BufferGeometry>();
  scene.traverse(item=>{ if(item instanceof THREE.Mesh) { geo.add(item.geometry);materials.add(item.material); } });
  for(const g of geo)g.dispose();
  for(const m of materials){for(const value of Object.values(m))if(value instanceof THREE.Texture)value.dispose();m.dispose();}
}
