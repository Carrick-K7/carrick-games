import * as THREE from 'three';
import {beforeAll,describe,expect,it} from 'vitest';
import {createVillaAlpineRetreat,VILLA_ALPINE_VIEWS as views} from '../src/villaAlpineRetreat.js';
import {villaAlpineSurfaceHeight,VILLA_ALPINE_EXTENT as extent} from '../src/villaAlpineRetreatRange.js';
import {pineBoleRadius,VILLA_PINE_GROVES} from '../src/villaAlpineRetreatPines.js';
import {createPineSquirrelPose,samplePineSquirrel,VILLA_PINE_SQUIRRELS} from '../src/villaAlpineRetreatSquirrels.js';
import {createVillaHome} from '../src/villaHome.js';
import {createVillaHouseClock} from '../src/villaHouseClock.js';
import {addVillaRegionalGround,addVillaRollingDowns,villaRegionalGrassColor} from '../src/villaRollingDowns.js';
import {villaRegionalMeadowHeight} from '../src/villaDownlandRelief.js';
import {VILLA_ESTATE_BOUNDS, villaEstateContains} from '../src/villaEstateLayout.js';
import {VILLA_GARDEN_TREES} from '../src/villaGarden.js';
import {moveVillaPlayer,PLAYER_RADIUS,villaCollides,villaSupportAt,VILLA_WALL_COLLIDERS,VILLA_RAILS} from '../src/villaWorld.js';
import {VILLA_STREAM_PATH,villaStreamSectionAt} from '../src/villaStream.js';

// The silver-summit dusk reference is specifically 18:00, not the wall hour at CI.
const root=new THREE.Group(),home=createVillaHome(undefined,createVillaHouseClock(new Date(2026,5,18,18,0).getTime()));let model:ReturnType<typeof createVillaAlpineRetreat>,divide:THREE.Object3D;
const meshes=(r:THREE.Object3D)=>{const result:THREE.Mesh[]=[];r.traverse(o=>{if(o instanceof THREE.Mesh)result.push(o);});return result;};
const camera=(v:typeof views.terrace)=>{const c=new THREE.PerspectiveCamera(64,1.6,.065,2600);c.position.set(v.x,v.y+v.eyeHeight,v.z);c.rotation.set(v.pitch,v.yaw,0,'YXZ');c.updateMatrixWorld();return c;};

describe('alpine watershed above retained pasture, silver snow and pine wildlife',()=>{
  beforeAll(()=>{model=createVillaAlpineRetreat(root);divide=root.getObjectByName('alpine-divide')!;root.updateMatrixWorld(true);});
  it('surveys real folded geometry on BOTH sides of the divide, with exact triangle flight clearance',()=>{
    const hills=meshes(divide);expect(hills).toHaveLength(4);
    expect(villaAlpineSurfaceHeight(1010,59)).toBeNull();expect(villaAlpineSurfaceHeight(0,-200)).toBeNull();expect(villaAlpineSurfaceHeight(NaN,-500)).toBeNull();
    let hits=0,greatestError=0;const ray=new THREE.Raycaster();
    for(let x=-607.5;x<663;x+=43.37)for(let z=-689.6;z<-330;z+=31.9){
      const y=villaAlpineSurfaceHeight(x,z);if(y===null)continue;
      ray.set(new THREE.Vector3(x,240,z),new THREE.Vector3(0,-1,0));const hit=ray.intersectObjects(hills)[0];expect(hit,`${x},${z}`).toBeDefined();
      hits++;greatestError=Math.max(greatestError,Math.abs(y-hit.point.y));
    }
    expect(hits).toBeGreaterThan(175);expect(greatestError).toBeLessThan(.001);
    expect(villaAlpineSurfaceHeight(-112,-512)).toBeGreaterThan(176);
    expect(villaAlpineSurfaceHeight(-112,-432)).toBeLessThan(113);expect(villaAlpineSurfaceHeight(-112,-577)).toBeLessThan(130);
    expect(extent.maxZ).toBeLessThan(-260);
  });
  it('shows distinct snow summits over the existing local downs at walking eye and from the scenic leg',()=>{
    const downParent=new THREE.Group();addVillaRollingDowns(downParent);addVillaRegionalGround(downParent);downParent.updateMatrixWorld(true);
    const occluders=[...meshes(downParent),...meshes(root.getObjectByName('brook-pines')!),...meshes(root.getObjectByName('east-pines')!)];
    const ray=new THREE.Raycaster(),dir=new THREE.Vector3(),point=new THREE.Vector3();
    for(const v of [views.terrace,views.scenicFlight]){
      const cam=camera(v);let visible=0,minU=Infinity,maxU=-Infinity;
      for(const [x,z] of [[-259,-521],[-112,-512],[-72,-529],[75,-575],[182,-570],[385,-552]]){
        const y=villaAlpineSurfaceHeight(x,z)!;point.set(x,y,z);dir.copy(point).sub(cam.position);
        ray.near=.07;ray.far=dir.length()-.05;ray.set(cam.position,dir.normalize());point.project(cam);
        if(Math.abs(point.x)>.94||Math.abs(point.y)>.94||point.z>1)continue;
        expect(ray.intersectObjects(occluders),`foreground in front of ${x},${z}`).toHaveLength(0);
        visible++;minU=Math.min(minU,point.x);maxU=Math.max(maxU,point.x);
      }
      expect(visible).toBeGreaterThanOrEqual(4);expect(maxU-minU).toBeGreaterThan(.7);
    }
    // The pilot exposed a hard fog-coloured shelf here. Probe real nearest
    // triangles, not the names of available meshes or a picture comparison.
    ray.far=2600;ray.setFromCamera(new THREE.Vector2(.13,.031),camera(views.terrace));
    const hit=ray.intersectObjects([...occluders,...meshes(divide)])[0];expect(hit?.object.parent).toBe(divide);
    expect(villaSupportAt(views.terrace.x,views.terrace.z,7.2)).toBeCloseTo(7.2);expect(villaCollides(views.terrace,[...VILLA_RAILS,...VILLA_WALL_COLLIDERS])).toBe(false);
  });
  it('feathers its low slopes into the actual local pasture datum and reflected pigment',()=>{
    let checked=0,maxError=0;const county=new THREE.Color();
    for(const m of meshes(divide)){
      const p=m.geometry.getAttribute('position'),f=m.geometry.getAttribute('alpineGround'),color=m.geometry.getAttribute('color');
      for(let i=0;i<p.count;i+=5){if(f.getZ(i)>28)continue;const x=p.getX(i),z=p.getZ(i);villaRegionalGrassColor(x,z,county);
        maxError=Math.max(maxError,Math.abs(f.getZ(i)-p.getY(i)+villaRegionalMeadowHeight(x,z)),Math.abs(color.getX(i)-county.r),Math.abs(color.getY(i)-county.g),Math.abs(color.getZ(i)-county.b));checked++;
      }
    }
    expect(checked).toBeGreaterThan(350);expect(maxError).toBeLessThan(.00001);
  });
  it('retains both lit shelves and shadowed cirques among the near-facing snow and rock',()=>{
    const hills=meshes(divide),mat=hills[0]!.material as THREE.MeshStandardMaterial;
    const shader={...THREE.ShaderLib.standard,uniforms:{} as Record<string,{value:THREE.Vector3}>};
    mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
    model.update(3,home);const sun=shader.uniforms.alpineSun.value;
    let highFacing=0,valleySnow=0,crags=0,exposedCrags=0,shelves=0,coveredShelves=0;
    const n=new THREE.Vector3(),mantle=new THREE.Vector3(),light:number[]=[];
    for(const m of hills){const g=m.geometry,p=g.getAttribute('position'),f=g.getAttribute('alpineGround'),norm=g.getAttribute('normal'),firn=g.getAttribute('alpineFirn');
      for(let i=0;i<f.count;i++){
        const y=p.getY(i),snow=f.getX(i);n.fromBufferAttribute(norm,i);
        if(y<54){if(snow>.53)valleySnow++;continue;}
        if(y<98||n.z<.04)continue;highFacing++;
        // Compare actual terrain classes rather than requiring the old fraction of dark rock everywhere.
        if(n.y<.58){crags++;if(snow<.36)exposedCrags++;}
        if(n.y>.70){shelves++;if(snow>.72)coveredShelves++;}
        if(snow>.72){mantle.set(-firn.getX(i),1,-firn.getY(i)).normalize();light.push(Math.max(0,mantle.dot(sun))*f.getY(i));}
      }
    }
    expect(highFacing).toBeGreaterThan(260);expect(light.length/highFacing).toBeGreaterThan(.40);expect(valleySnow).toBe(0);
    expect(crags).toBeGreaterThan(60);expect(exposedCrags/crags).toBeGreaterThan(.22);
    expect(shelves).toBeGreaterThan(60);expect(coveredShelves/shelves).toBeGreaterThan(.70);
    light.sort((a,b)=>a-b);const low=light[Math.floor(light.length*.1)]!,high=light[Math.floor(light.length*.9)]!;
    expect(high-low).toBeGreaterThan(.32); // a white surface still turns visibly into and away from the light
  });
  it('keeps the snow illuminant neutral or cool through every clock and weather transition',()=>{
    const hills=meshes(divide),mat=hills[0]!.material as THREE.MeshStandardMaterial;
    expect(hills.every(m=>m.material===mat)).toBe(true);
    const shader={...THREE.ShaderLib.standard,uniforms:{} as Record<string,{value:THREE.Vector3}>};
    mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
    const u=shader.uniforms,sky=u.alpineSky.value,beam=u.alpineBeam.value,air=u.alpineAir.value,revision=mat.version;
    // These are the live inputs of the compiled range material, not the global villa lights.
    for(const id of ['alpineSky','alpineBeam','alpineSun','alpineAir'])expect(shader.fragmentShader.split(id).length).toBeGreaterThan(2);
    for(const rain of [0,.4,1])for(let minute=0;minute<=100;minute++){
      model.update(3,{darkness:minute/100,rain});
      for(const c of [beam,sky,air]){
        expect(c.toArray().every(v=>Number.isFinite(v)&&v>=0)).toBe(true);
        expect(c.x).toBeLessThanOrEqual(c.y*1.035);expect(c.y).toBeLessThanOrEqual(c.z*1.035);
      }
    }
    model.update(3,{darkness:0,rain:0});const noon=sky.length()+beam.length();
    model.update(3,home);const dusk=sky.length()+beam.length(),clear=beam.length();
    expect(dusk).toBeLessThan(noon);expect(beam.x/beam.z).toBeGreaterThan(.76);
    model.update(3,{darkness:.43,rain:1});expect(beam.length()).toBeLessThan(clear*.30);expect(u.alpineClimate.value.y).toBe(1);
    model.update(3,{darkness:1,rain:0});expect(sky.length()+beam.length()).toBeLessThan(dusk*.55);
    // Crossing the evening preset should not flash; the renderer reuses the same material and uniforms.
    model.update(3,{darkness:.4299,rain:.5});const previous=[sky.clone(),beam.clone(),air.clone()];
    model.update(3,{darkness:.4301,rain:.5});[sky,beam,air].forEach((c,i)=>expect(c.distanceTo(previous[i]!)).toBeLessThan(.012));
    expect(mat.version).toBe(revision);model.update(3,home);
  });
  it('roots deliberate copse silhouettes clear of paths, orchard, airport and court; physically blocks only the bole',()=>{
    const trees=VILLA_PINE_GROVES.flatMap(g=>g.trees as readonly typeof g.trees[number][]);
    expect(model.colliders).toHaveLength(trees.length);let k=0;
    for(const grove of VILLA_PINE_GROVES){
      const g=root.getObjectByName(grove.id)!,b=g.getObjectByName('rooted-stems') as THREE.Mesh,needles=g.getObjectByName('fixed-needle-fans') as THREE.Mesh;
      expect(b.castShadow&&needles.castShadow).toBe(true);expect(needles.material).toMatchObject({alphaTest:.31,transparent:false});
      const map=(needles.material as THREE.MeshStandardMaterial).map as THREE.DataTexture,rgba=map.image.data as Uint8Array;
      let covered=0;for(let p=3;p<rgba.length;p+=4)if(rgba[p]!>.31*255)covered++;
      expect(covered/(rgba.length/4)).toBeGreaterThan(.16);expect(covered/(rgba.length/4)).toBeLessThan(.68);
      const box=needles.geometry.boundingBox!;expect(box.max.z).toBeLessThan(-41);expect(box.min.x>VILLA_STREAM_PATH.halfWidth+1||box.max.x<-VILLA_STREAM_PATH.halfWidth-1).toBe(true);
      expect(new Set(grove.trees.map(t=>t.habit)).size).toBeGreaterThan(1);
      for(const t of grove.trees){
        const c=model.colliders[k++]!,s=villaStreamSectionAt(t.x)!;expect(villaEstateContains(t.x,t.z,1)).toBe(true);expect(t.z).toBeLessThan(s.z-s.halfWidth-2);
        expect(Math.abs(t.x)).toBeGreaterThan(6);expect(VILLA_GARDEN_TREES.every(o=>Math.hypot(o.x-t.x,o.z-t.z)>8)).toBe(true);
        expect(t.x).toBeLessThan(VILLA_ESTATE_BOUNDS.maxX);expect(villaCollides({...t,y:0},[c])).toBe(true);
        expect(villaCollides({x:c.maxX+PLAYER_RADIUS+.011,y:0,z:t.z},[c])).toBe(false);
        // At the climb height the collider fit is within centimetres of the actual bark, not the crown AABB.
        const ray=new THREE.Raycaster(new THREE.Vector3(t.x+.63,t.y+.57,t.z),new THREE.Vector3(-1,0,0),0,.65);
        const hit=ray.intersectObject(b)[0];expect(hit).toBeDefined();expect(Math.abs(hit.point.x-t.x-pineBoleRadius(t,.57)),`trunk ${t.x},${t.z}`).toBeLessThan(.024);
      }
    }
    // Walk up the real bridge ramp and turn toward the copse using normal support/collision.
    let p={x:0,y:0,z:-32};const route=[[0,-45.65],[views.squirrel.x,views.squirrel.z]];
    for(const [x,z] of route){p=moveVillaPlayer(p,x-p.x,z-p.z,model.colliders);expect(p.x).toBeCloseTo(x,4);expect(p.z).toBeCloseTo(z,4);}
  });
  it('animates real brush tails, tufted heads, separate articulated fore/hind feet and a reversible trunk climb',()=>{
    const pose=createPineSquirrelPose(),first=VILLA_PINE_SQUIRRELS[0],phases=new Set<string>(),ray=new THREE.Raycaster(),axis=new THREE.Vector3();
    const bark=root.getObjectByName('brook-pines')!.getObjectByName('rooted-stems') as THREE.Mesh;
    let highest=0,fastest=0;const previous=new THREE.Vector3();
    for(let j=0;j<=520;j++){
      samplePineSquirrel(first,j*.05,pose);phases.add(pose.activity);highest=Math.max(highest,pose.y-first.tree.y);
      if(j)fastest=Math.max(fastest,Math.hypot(pose.x-previous.x,pose.y-previous.y,pose.z-previous.z)/.05);previous.set(pose.x,pose.y,pose.z);
      if(pose.y>.31){
        axis.set(pose.x-first.tree.x,0,pose.z-first.tree.z).normalize();ray.set(new THREE.Vector3(pose.x+axis.x*.2,pose.y,pose.z+axis.z*.2),axis.negate());ray.far=.29;
        const hit=ray.intersectObject(bark)[0];expect(hit).toBeDefined();expect(Math.abs(hit.distance-.2)).toBeLessThan(.026);
      }
    }
    expect([...phases].sort()).toEqual(['climb','cling','descend','forage','listen','scamper']);expect(highest).toBeCloseTo(1.28);expect(fastest).toBeLessThan(1.75);
    const coat=root.getObjectByName('squirrel-coats') as THREE.InstancedMesh,brush=root.getObjectByName('squirrel-brushes') as THREE.InstancedMesh;
    expect(brush.geometry.boundingBox!.max.y).toBeGreaterThan(.205);expect(brush.geometry.boundingBox!.min.x).toBeLessThan(-.15);
    const matrix=new THREE.Matrix4();for(const [t,dir] of [[12,1],[19,-1]]){
      model.update(t,home);coat.getMatrixAt(0,matrix);expect(new THREE.Vector3(1,0,0).transformDirection(matrix).y*dir).toBeGreaterThan(.99);
    }
    const cameraAt=camera(views.squirrel);for(const t of [1,5.7,14.65]){
      model.update(t,home,views.squirrel);coat.getMatrixAt(0,matrix);const mid=new THREE.Vector3(0,.12,0).applyMatrix4(matrix).project(cameraAt);
      expect(Math.abs(mid.x)).toBeLessThan(.84);expect(Math.abs(mid.y)).toBeLessThan(.9);
    }
    const v=coat.instanceMatrix.version;model.update(75,home,{x:1010,y:3,z:59});expect(coat.parent!.visible).toBe(false);expect(coat.instanceMatrix.version).toBe(v);
  });
  it('keeps the fixed capture mount free of wildlife, lights, network maps and per-frame geometry writes',()=>{
    const fixed=meshes(root.getObjectByName('villa-alpine-static')!),dynamic=meshes(root.getObjectByName('villa-alpine-wildlife')!);
    expect(fixed).toHaveLength(8);expect(dynamic).toHaveLength(7);expect(dynamic.every(o=>o instanceof THREE.InstancedMesh)).toBe(true);
    expect(fixed.every(o=>!(o instanceof THREE.InstancedMesh))).toBe(true);const lights:THREE.Light[]=[];root.traverse(o=>{if(o instanceof THREE.Light)lights.push(o);});expect(lights).toHaveLength(0);
    const tri=fixed.reduce((n,b)=>n+(b.geometry.index?.count??0)/3,0);expect(tri).toBeLessThan(64000);
    const versions=fixed.map(o=>(o.geometry.getAttribute('position') as THREE.BufferAttribute).version);model.update(15.3,{darkness:.43,rain:.4});
    expect(fixed.map(o=>(o.geometry.getAttribute('position') as THREE.BufferAttribute).version)).toEqual(versions);
  });
});
