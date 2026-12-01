import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AirportStock } from './villaAirportStock.js';
import { createVillaFlight, VILLA_FLIGHT_GEAR, type VillaFlightState } from './villaFlight.js';
import { privatePlaneCanopy, privatePlaneGear, privatePlaneHull, privatePlaneWings, type RigPart } from './villaPrivatePlaneCraft.js';
import { privatePlaneCabin } from './villaPrivatePlaneCabin.js';
import type { VillaCollider } from './villaWorld.js';

/** Integration: create once in this game's scene; keep collider identities; call
 * update(state) from the ordinary vehicle update. Local +X right, +Y up, -Z nose.
 * Three submitted surfaces: opaque stock, articulated stock, transparent glazing.
 * No extra cameras, display-space instruments, textures, draw overrides or lights. */
export function createVillaPrivatePlane(parent:THREE.Object3D) {
  const root=new THREE.Group();root.name='villa-private-plane';parent.add(root);
  const finish=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.57,metalness:.13});finish.name='Willow / enamel, metal and stitched trim';
  const glass=new THREE.MeshStandardMaterial({color:0xd1e4e0,vertexColors:true,roughness:.16,metalness:.07,transparent:true,opacity:.145,side:THREE.DoubleSide,depthWrite:false});
  glass.name='Willow / clear wraparound glazing';glass.forceSinglePass=true;
  const bench=new THREE.Group(), stocks:THREE.BufferGeometry[]=[], moving:THREE.BufferGeometry[]=[], bones:THREE.Bone[]=[];
  const stock=(name:string,mat:THREE.Material=finish)=>new AirportStock(bench,name,mat);
  const finished=(b:AirportStock)=>(b.finish().children[0] as THREE.Mesh<THREE.BufferGeometry>).geometry;
  const rig:RigPart=(name,pivot,build)=>{
    const b=stock(name);build(b);const g=finished(b);g.translate(...pivot);
    const bone=new THREE.Bone();bone.name=`willow-${name}`;bone.position.set(...pivot);
    const count=g.getAttribute('position').count, ids=new Uint16Array(count*4), weights=new Float32Array(count*4);
    for(let i=0;i<count;i++){ids[4*i]=bones.length;weights[4*i]=1;}
    g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ids,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    bones.push(bone);moving.push(g);
  };
  const hull=stock('formed fuselage'), canopy=stock('framed canopy'), panes=stock('laminated panes',glass),
    wings=stock('lifting surfaces'), cabin=stock('trimmed cabin'), gear=stock('gear and fittings');
  privatePlaneHull(hull);privatePlaneCanopy(canopy,panes);privatePlaneWings(wings,rig);privatePlaneCabin(cabin,rig);privatePlaneGear(gear,rig);
  const hullG=finished(hull),wingsG=finished(wings),canopyG=finished(canopy);
  stocks.push(hullG,wingsG,canopyG,finished(cabin),finished(gear));
  const shell=new THREE.Mesh(mergeGeometries(stocks)!,finish);shell.name='willow-airframe-and-cabin';shell.castShadow=shell.receiveShadow=true;root.add(shell);
  const windshield=new THREE.Mesh(finished(panes),glass);windshield.name='willow-glazing';windshield.castShadow=false;root.add(windshield);
  const movingG=mergeGeometries(moving)!,mechanism=new THREE.SkinnedMesh(movingG,finish);mechanism.name='willow-articulated-stock';
  mechanism.castShadow=mechanism.receiveShadow=true;root.add(mechanism);mechanism.add(...bones);
  const skeleton=new THREE.Skeleton(bones);mechanism.bind(skeleton); // single rigid influence per vertex
  // The parent disposes every scene geometry once. Couple the only auxiliary GPU
  // resource (Three's optional bone texture) to that owned lifetime as well.
  movingG.addEventListener('dispose',()=>skeleton.dispose());
  movingG.computeBoundingBox();mechanism.boundingBox=movingG.boundingBox!.clone().expandByScalar(.27);
  mechanism.boundingSphere=mechanism.boundingBox.getBoundingSphere(new THREE.Sphere());
  const node=(key:string)=>bones.find(v=>v.name===`willow-${key}`)!;
  const prop=node('propeller'),nose=node('nose-wheel'),port=node('port-wheel'),starboard=node('starboard-wheel');
  const ailerons=[node('port-aileron'),node('starboard-aileron')],rudder=node('tail-rudder'),elevator=node('tail-elevator');
  const yokes=[node('pilot-yoke'),node('passenger-yoke')],pointers=[node('speed-pointer'),node('height-pointer'),node('power-pointer')],ball=node('attitude-ball'),power=node('power-lever');
  nose.rotation.order='YXZ';
  // Split actual authored extents: a long box as tall/wide as the fin & wing
  // would incorrectly prevent walking UNDER the wing to the painted doorstep.
  const localBounds:THREE.Box3[]=[];
  const boundsWhere=(geometries:THREE.BufferGeometry[],include:(y:number,z:number)=>boolean)=>{
    const box=new THREE.Box3(),v=new THREE.Vector3();
    for(const g of geometries){const p=g.getAttribute('position');for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);if (include(v.y,v.z))box.expandByPoint(v);}}
    localBounds.push(box);
  };
  boundsWhere([hullG],(_y,z)=>z< -1.2);boundsWhere([hullG,canopyG],(_y,z)=>z>=-1.26&&z<1.49);
  boundsWhere([hullG],(_y,z)=>z>=1.34&&z<3.3);boundsWhere([wingsG,hullG],(_y,z)=>z>=3.3);
  boundsWhere([wingsG],(y,z)=>y>=2.33&&z<1.1);
  for(const w of VILLA_FLIGHT_GEAR)localBounds.push(new THREE.Box3(new THREE.Vector3(w.x-.11,0,w.z-w.r),new THREE.Vector3(w.x+.11,w.r*2,w.z+w.r)));
  const colliders:VillaCollider[]=localBounds.map(()=>({minX:0,minY:0,minZ:0,maxX:0,maxY:0,maxZ:0}));
  const box=new THREE.Box3();[...stocks,...moving].forEach(g=>g.dispose());bench.clear();
  let lastParked=false,lastProp=NaN,lastWheel=NaN;
  const update=(s:VillaFlightState)=>{
    const moved=root.position.x!==s.x||root.position.y!==s.y||root.position.z!==s.z||root.rotation.x!==s.pitch||root.rotation.y!==-s.heading||root.rotation.z!==-s.bank;
    if (moved) {
      root.position.set(s.x,s.y,s.z);root.rotation.set(s.pitch,-s.heading,-s.bank,'YXZ');root.updateWorldMatrix(true,false);
      for(let i=0;i<colliders.length;i++){
        box.copy(localBounds[i]).applyMatrix4(root.matrixWorld);const c=colliders[i];
        c.minX=box.min.x;c.maxX=box.max.x;c.minY=box.min.y;c.maxY=box.max.y;c.minZ=box.min.z;c.maxZ=box.max.z;
      }
    }
    const parked=s.phase==='parked';
    if (parked && lastParked && !moved && s.propAngle===lastProp && s.wheelAngle===lastWheel) return;
    prop.rotation.z=s.propAngle;nose.rotation.y=-s.steer*.48;
    nose.rotation.x=-s.noseWheelAngle;
    port.rotation.x=starboard.rotation.x=-s.wheelAngle;
    ailerons[0].rotation.x=s.stickBank*.32;ailerons[1].rotation.x=-s.stickBank*.32;
    elevator.rotation.x=-s.stickPitch*.31;rudder.rotation.y=s.stickBank*.25;
    for(const yoke of yokes) {yoke.rotation.z=-s.stickBank*.80;yoke.position.z=-.487+s.stickPitch*.061;}
    const angle=(v:number)=>(.74-Math.max(0,Math.min(v,1))*1.48)*Math.PI;
    pointers[0].rotation.z=angle(s.speed/36);pointers[1].rotation.z=angle((s.y-s.groundY)/180);pointers[2].rotation.z=angle(s.throttle);
    ball.rotation.set(-s.pitch,0,s.bank,'ZXY');power.rotation.x=-.48+.99*s.throttle;
    lastParked=parked;lastProp=s.propAngle;lastWheel=s.wheelAngle;
  };
  update(createVillaFlight());return {root,colliders,update};
}
