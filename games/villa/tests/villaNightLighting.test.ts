import { afterAll, describe, expect, it, vi } from 'vitest';
import { beforeFurnishedScene } from './villaFurnishedScene.js';
import * as THREE from 'three';
import { createVillaHome, VILLA_HOME_LIGHTS } from '../src/villaHome.js';
import { createVillaHomeModel } from '../src/villaHomeModel.js';
import { furnishVilla } from '../src/villaFurnishings.js';
import { bindVillaLinenShade, villaShadeCircuit } from '../src/villaLinenShades.js';
import { VILLA_PATH_LIGHTS, villaPathCircuit } from '../src/villaPathLights.js';
import { createVillaPathField, VILLA_PATH_FIELD } from '../src/villaPathIrradiance.js';
import { addSurveyedSun } from '../src/villaSolarSurvey.js';
import { createVillaSouthGate } from '../src/villaSouthGate.js';
import { VILLA_PET_FEEDER_SITES } from '../src/villaPetFeederLayout.js';
import { VILLA_PET_REST_SPOTS } from '../src/villaPetRoutine.js';
import { VILLA_BADMINTON } from '../src/villaBadmintonLayout.js';
import { villaCollides } from '../src/villaWorld.js';
import { villaCarOverlaps } from '../src/villaDriving.js';
import { villaPickupOverlaps } from '../src/villaPickup.js';
import { fitExteriorGlass } from '../src/villaExteriorBuildEnvelope.js';
import { VILLA_GARAGE_BAYS, VILLA_GARAGE_ALL_BAYS } from '../src/villaEstateLayout.js';
import { VILLA_ESTATE_ROAD_PATHS } from '../src/villaDrivingCourse.js';
import { VILLA_PET_VISIT_ROUTE } from '../src/villaPets.js';

function sample(map: THREE.DataTexture,x: number,z: number) {
  // Sample the actual R8 download-free light texture as GL_LINEAR does, not
  // the unquantized expression which generated it. These are linear incident
  // red-channel irradiance values, NOT measured screenshot luminance or lux.
  const f=VILLA_PATH_FIELD, {width:w,height:h,data}=map.image;
  const u=(x-f.x)/f.pitch-.5,v=(z-f.z)/f.pitch-.5;
  if(u<0||v<0||u>=w-1||v>=h-1) return 0;
  const i=Math.floor(u),j=Math.floor(v),sx=u-i,sz=v-j, a=data as Uint8Array;
  return f.max/255*((1-sz)*((1-sx)*a[j*w+i]+sx*a[j*w+i+1])+sz*((1-sx)*a[(j+1)*w+i]+sx*a[(j+1)*w+i+1]));
}
const scene=new THREE.Scene(), lamps=createVillaHomeModel(scene), field=createVillaPathField(), gate=createVillaSouthGate(scene);
const slots = Array.from({length:6},(_,i)=>scene.getObjectByName(`villa-home-light-slot-${i}`) as THREE.PointLight);
let furnishings: ReturnType<typeof furnishVilla>;
const points: {room:string; position:THREE.Vector3; kind:string}[]=[];
beforeFurnishedScene('NightLighting', ()=>{
  const paint = new Proxy({}, {get:()=>()=>undefined,set:()=>true});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>paint})});
  try { furnishings=furnishVilla(scene,(room,p,kind)=>{
    points.push({room,position:new THREE.Vector3(p.x,p.y,p.z),kind}); lamps.addPractical(room,p,kind);
  }); } finally {vi.unstubAllGlobals();}
  scene.updateMatrixWorld(true);
});
afterAll(()=>{
  const mats=new Set<THREE.Material>(), maps=new Set<THREE.Texture>();
  scene.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.Line){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m);}});
  for(const m of mats){for(const v of Object.values(m))if(v instanceof THREE.Texture)maps.add(v);m.dispose();} maps.forEach(m=>m.dispose());field.dispose();scene.clear();
});
const vec=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
function surfaces(root:THREE.Object3D){const meshes:THREE.Mesh[]=[];root.traverse(o=>{if(o instanceof THREE.Mesh)meshes.push(o);});return meshes;}
function shadeIn(room:string){
  const materials=surfaces(scene).filter(o=>o.name==='Batched villa details').map(o=>o.material).filter(m=>m instanceof THREE.MeshStandardMaterial && bindVillaLinenShade(m));
  expect(materials).toHaveLength(1);
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader} as Parameters<THREE.Material['onBeforeCompile']>[0];
  (materials[0] as THREE.MeshStandardMaterial).onBeforeCompile(shader,{} as THREE.WebGLRenderer);
  return shader.uniforms.villaClothLevels.value[villaShadeCircuit(room)] as number;
}

describe('Villa night optics, field and existing lamp budget',()=>{
  it('fits each directed centre inside its actual recessed lens; the view from above sees opaque metal',()=>{
    const targets=surfaces(scene.getObjectByName('villa-room-light-fixtures')!), lens=lamps.glow('garden');
    expect(VILLA_HOME_LIGHTS.find(r=>r.id==='garden')!.fixtures).toEqual(VILLA_PATH_LIGHTS.map(s=>s.bulb));
    for(const [i,s] of VILLA_PATH_LIGHTS.entries()) {
      const p=s.bulb, marker=scene.getObjectByName(`home-light/garden/${i}`)!;
      expect(marker.position.toArray()).toEqual([p.x,p.y,p.z]);
      if(s.kind!=='hood' && s.kind!=='wide')continue;
      const below=new THREE.Raycaster(vec(p.x,p.y-.17,p.z),vec(0,1,0),0,.26).intersectObjects<THREE.Mesh>(targets,false)[0];
      const above=new THREE.Raycaster(vec(p.x,p.y+.20,p.z),vec(0,-1,0),0,.26).intersectObjects<THREE.Mesh>(targets,false)[0];
      expect(below?.object.material,s.id).toBe(lens);expect(below.point.y).toBeCloseTo(p.y-.008,4);
      expect(above?.object.material,s.id).toBeInstanceOf(THREE.MeshStandardMaterial);expect(above.object.material).not.toBe(lens);
    }
  });
  it('keeps solid posts out of visitor, pet, badminton and swept vehicle routes including the largest pickup',()=>{
    const boxes=lamps.pathColliders;
    for(const s of VILLA_PATH_LIGHTS.filter(s=>s.kind!=='pier')) expect(villaCollides({x:s.x,y:s.footY,z:s.z},boxes)).toBe(true);
    const checkWalk=(x:number,z:number)=>expect(villaCollides({x,y:0,z},boxes),`${x},${z}`).toBe(false);
    function walk(points:readonly (readonly number[])[]){for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[nx,nz]=points[i],steps=Math.ceil(Math.hypot(nx-x,nz-z)/.12);
      for(let j=0;j<=steps;j++)checkWalk(x+(nx-x)*j/steps,z+(nz-z)*j/steps);
    }}
    walk(VILLA_PET_VISIT_ROUTE);walk([[0,11.5],[28.6,11.5],[42.2,11.5],[42.2,-5]]);
    walk([[-14.1,11.5],[0,11.5],[0,7]]);
    // The hall's approach: out of the house's north door, west along the alley
    // to the porch, then in through the door itself.
    walk([[0,-19.60],[VILLA_BADMINTON.entrance.x,-19.60],[VILLA_BADMINTON.entrance.x,VILLA_BADMINTON.entrance.z-1]]);
    for(const side of [-.60,.60])walk([[side,-18.6],[side,-53.8]]);
    walk(VILLA_PET_FEEDER_SITES.map(s=>[s.bowl.approachX,s.bowl.approachZ]));
    // The roller-door row is swept along its own door corridor; the open
    // gallery row has no door, so its corridor is the central aisle.
    for(const b of VILLA_GARAGE_BAYS)for(let z=-2;z<=8;z+=.25){
      const pose={x:b.x,z,yaw:0};expect(boxes.some(c=>villaPickupOverlaps(pose,c)),b.id).toBe(false);
    }
    for(const b of VILLA_GARAGE_ALL_BAYS)for(let z=-10.5;z<=-6.5;z+=.25){
      const pose={x:b.x,z,yaw:0};expect(boxes.some(c=>villaPickupOverlaps(pose,c)),b.id).toBe(false);
    }
    for(const path of VILLA_ESTATE_ROAD_PATHS)for(let i=1;i<path.length;i++) {
      const a=path[i-1],b=path[i];if(Math.min(a.z,b.z)>33)continue;
      const dx=b.x-a.x,dz=b.z-a.z,steps=Math.ceil(Math.hypot(dx,dz)/.4);
      for(let k=0;k<=steps;k++) { const pose={x:a.x+dx*k/steps,z:a.z+dz*k/steps,yaw:Math.atan2(dx,dz)};
        expect(boxes.some(c=>villaPickupOverlaps(pose,c)||villaCarOverlaps(pose,c)),JSON.stringify(pose)).toBe(false); }
    }
  });
  it('lights the physical feeding aisle, paving, turns and bridge ramps, not beds, the playing floor or distant land',()=>{
    const out:Record<string,number>={};
    for(const station of VILLA_PET_FEEDER_SITES){
      const value=sample(field,station.bowl.approachX,station.bowl.approachZ);out[station.id]=value;
      expect(value,station.id).toBeGreaterThan(.19);expect(value).toBeLessThan(.94);
    }
    for(const [id,s] of Object.entries(VILLA_PET_REST_SPOTS)){
      // Include the edge facing a route, not merely the centre of an empty den.
      for(const dx of [-.50,0,.50])for(const dz of [-.50,0,.50]) expect(sample(field,s.x+dx,s.z+dz),id).toBe(0);
    }
    // The hall's own approach point sits on its threshold paving, west of the
    // porch door; the old east-lawn station now belongs to the enlarged garage.
    for(const [x,z] of [[0,10.65],[-5.5,11.35],[14.3,11.4],[24.4,11.4],[29.8,10.8],[40.6,5.5],[58.4,11.7],[-14.5,-19.8],[0,-23.0],[-.9,-34.0],[.9,-42.0],[0,-50.2]]) {
      const value=sample(field,x,z);out[`${x},${z}`]=value;expect(value,`${x},${z}`).toBeGreaterThan(.05);
    }
    expect(sample(field,VILLA_BADMINTON.centre.x,VILLA_BADMINTON.centre.z)).toBe(0);
    expect(sample(field,14,127)).toBe(0);expect(sample(field,-99,-505)).toBe(0);
    if(process.env.VILLA_NIGHT_REPORT) console.info('R8 down-light / clear or rain at full circuit:',out);
  });
  it('keeps one shared 33 KiB R8 field on selected actual PBR receivers in software AND live-sun shaders',()=>{
    for(const software of [true,false]){
      const root=new THREE.Scene(), level={value:.75}, geo=new THREE.PlaneGeometry();
      const mats=['estate-road-asphalt','stream-walking-gravel','living-lawn','alpine / silver firn and slate'].map(name=>{
        const m=new THREE.MeshStandardMaterial();m.name=name;const mesh=new THREE.Mesh(geo,m);mesh.receiveShadow=true;root.add(mesh);return m;
      });
      const handle=addSurveyedSun(root,undefined,undefined,software,level);
      type Shader=Parameters<THREE.Material['onBeforeCompile']>[0];
      const programs=mats.map(m=>{const sh={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader} as Shader;
        m.onBeforeCompile(sh,{} as THREE.WebGLRenderer);return sh;});
      for(const r of programs.slice(0,3)){
        expect(r.uniforms.villaPathField).toBe(programs[0].uniforms.villaPathField);expect(r.uniforms.villaPathLevel).toBe(level);
        expect(r.fragmentShader).toContain('else irradiance+=villaPathIrradiance'); // no indoor/upper-storey cast, not emissive colour
      }
      expect(programs[3].uniforms.villaPathField).toBeUndefined();expect(programs[3].fragmentShader).not.toContain('villaPathIrradiance');
      const m=programs[0].uniforms.villaPathField.value as THREE.DataTexture;
      expect([m.image.width,m.image.height,m.format,m.generateMipmaps]).toEqual([192,176,THREE.RedFormat,false]);
      expect(m.image.data!.byteLength).toBe(33*1024);const disposed=vi.fn();m.addEventListener('dispose',disposed);
      handle.dispose();handle.dispose();expect(disposed).toHaveBeenCalledTimes(1);expect(programs[0].uniforms.villaPathField.value).toBeNull();
      geo.dispose();mats.forEach(m=>m.dispose());
    }
  });
  it('keeps actual room sources through the windows at the lawn spawn, rather than turning the glass into a warm lamp',()=>{
    const state=createVillaHome(), view=vec(-17,1.65,19.5);state.darkness=1;
    lamps.setView(state,view);
    const through=slots.filter(l=>l.intensity>0&&l.userData.room==='living');expect(through.length).toBeGreaterThan(0);
    expect(slots.filter(l=>l.intensity>0&&l.userData.kind==='path').length).toBeLessThanOrEqual(2);
    const p=vec(-18.1,.02,4.90), E=through.reduce((sum,l)=>{const d=l.position.distanceTo(p);
      return sum+l.intensity*Math.max(0,1-(d/l.distance)**4)**2*(l.position.y-p.y)/(d*d*d);},0);
    expect(E).toBeGreaterThan(1);
    state.lightLevels.living=0;lamps.setView(state,view);expect(slots.some(l=>l.intensity>0 && l.userData.room==='living')).toBe(false);
    const glass=new THREE.MeshStandardMaterial({transparent:true,opacity:.13});fitExteriorGlass(new THREE.Group(),glass);
    const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader} as Parameters<THREE.Material['onBeforeCompile']>[0];
    glass.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
    expect(glass.emissive.getHex()).toBe(0);expect(shader.fragmentShader).toContain('glancing - .24 * duskTransmission * (1.-glancing)');
    expect(shader.fragmentShader).toContain('outgoingLight = gardenLight *');glass.map?.dispose();glass.dispose();
    if(process.env.VILLA_NIGHT_REPORT)console.info('Spawn through south window, switched local red irradiance at the actual parquet:',E,'; head-on optical transmission .57 noon / .81 midnight');
  });
  it('attenuates rather than whitens daylight lamps; the garden switch removes the field, gate and local spill',()=>{
    const state=createVillaHome(), s=VILLA_PATH_LIGHTS.find(s=>s.id==='bridge-south')!,eye=vec(s.x,1.65,s.z);
    state.darkness=0;state.rain=0;lamps.update(0,state,eye);
    expect(lamps.pathLampLevel.value).toBeGreaterThan(0);expect(lamps.pathLampLevel.value).toBeLessThan(.02);
    expect(lamps.glow('garden').emissiveIntensity).toBeLessThan(.035);
    state.darkness=state.rain=1;lamps.update(3,state,eye);expect(lamps.pathLampLevel.value).toBe(1);
    const slot=slots.find(l=>l.intensity>0&&l.userData.fixture===s.id)!;
    expect(slot?.position.toArray()).toEqual([s.bulb.x,s.bulb.y,s.bulb.z]);expect(slot.distance).toBeLessThan(4);
    const opal=surfaces(gate.root).map(o=>o.material).find(m=>!Array.isArray(m)&&m.name==='gate / lantern opal') as THREE.MeshStandardMaterial;
    for(const level of [1,.4,0]){
      state.lightLevels.garden=level;gate.update(4,eye,{},1,level);lamps.update(4,state,eye);
      expect(lamps.pathLampLevel.value).toBeCloseTo(level* villaPathCircuit(1));expect(opal.emissiveIntensity).toBeCloseTo(level*1.12);
      expect(lamps.glow('garden').emissiveIntensity).toBeCloseTo(level*1.48);
    }
    expect(slots.every(l=>!l.intensity||l.userData.room!=='garden')).toBe(true);
  });
  it('marks exactly the triangles beside the seven rooms’ actual shaded bulbs, leaving all other linen dark',()=>{
    const batched=surfaces(scene).filter(m=>m.name==='Batched villa details');expect(batched.length).toBeLessThanOrEqual(41);
    const linen=batched.filter(m=>m.material instanceof THREE.MeshStandardMaterial && bindVillaLinenShade(m.material));expect(linen).toHaveLength(1);
    const shared=surfaces(scene).filter(o=>o.material===linen[0].material);
    expect(shared.filter(m=>m!==linen[0]).map(m=>m.name).sort()).toEqual(
      ['cinema','guest','massage','master','tea-room','utility'].map(room=>'lighting/'+room+'-linen'));
    const unique=new Set<number>();let neutral=0, mixed=false, furthest=0;
    for(const m of shared){
      const g=m.geometry, pos=g.getAttribute('position'),ids=g.getAttribute('uv1');
      expect(ids.count).toBe(pos.count);
      const room=m===linen[0]?'living':m.name.slice(9,-6);
      const bulbs=points.filter(q=>q.room===room);
      const index=(k:number)=>g.index?.getX(k)??k;
      let active=0;
      for(let i=0;i<(g.index?.count??pos.count);i+=3){
        const id=ids.getX(index(i));
        mixed ||= ids.getX(index(i+1))!==id || ids.getX(index(i+2))!==id;
        if(id===0){neutral++;mixed ||= m!==linen[0];continue;}
        mixed ||= id!==villaShadeCircuit(room);
        unique.add(id);active++;
        for(let j=i;j<i+3;j++){
          const p=new THREE.Vector3().fromBufferAttribute(pos,index(j));
          furthest=Math.max(furthest,Math.min(...bulbs.map(q=>q.position.distanceTo(p))));
        }
      }
      expect(active).toBeGreaterThan(0);
    }
    expect(mixed).toBe(false);expect(furthest).toBeLessThan(.50);expect(neutral).toBeGreaterThan(500);
    expect(unique).toEqual(new Set(['living','master','guest','tea-room','utility','cinema','massage'].map(villaShadeCircuit)));
  });
  it('uses the actual positioned floor, dining and bedside bulbs and leaves the hearth, aquarium and sleeping corners independent',()=>{
    const state=createVillaHome(), eye=vec(-10.3,1.65,4.8);state.darkness=1;state.rain=0;
    expect(points.filter(p=>p.kind==='pendant')).toHaveLength(3);
    expect(points.filter(p=>p.kind==='bedside' && (p.room==='master'||p.room==='guest'))).toHaveLength(4);
    const light=scene.getObjectByName('fireplace/light') as THREE.PointLight, aquarium=scene.getObjectByName('aquarium/light') as THREE.PointLight;
    const all=slots.map(l=>l.uuid), live=(fireplace:boolean)=>{
      lamps.update(0,state,eye);furnishings.update(0,{home:state,roomLights:state.roomLights,nightFactor:state.darkness,evening:true,fireplace,aquariumOn:false,gaming:false,fedUntil:0});
    };
    live(true);
    const floorLamp=points.find(p=>p.room==='living'&&p.kind==='standing')!;
    expect(slots.some(s=>s.intensity>1 && s.userData.kind==='practical' && s.position.equals(floorLamp.position))).toBe(true);
    expect(slots.filter(s=>s.intensity>0).every(s=>s.userData.kind!=='path')).toBe(true);
    expect(shadeIn('living')).toBeGreaterThan(.29);expect(shadeIn('master')).toBeLessThan(.25);
    // Exactly the inverse-square distance window & receiver cosine used by THREE.
    const incident=(l:THREE.PointLight,x:number,y:number,z:number)=>{const d=l.position.distanceTo(vec(x,y,z));
      return l.intensity/Math.max(.01,d**l.decay)*Math.max(0,1-(d/l.distance)**4)**2*Math.max(0,(l.position.y-y)/d);};
    lamps.setView(state,vec(-18.2,5.25,3.6));
    const bedroom=(x:number,z:number)=>slots.reduce((sum,l)=>sum+(l.userData.room==='master'?incident(l,x,3.64,z):0),0);
    const pillowSide=bedroom(-20.08,.88), farCorner=bedroom(-23.38,8.25);
    expect(pillowSide).toBeGreaterThan(.6);expect(farCorner).toBeLessThan(pillowSide*.18);
    const near=incident(light,-10,.20,1.38), far=incident(light,-10,.01,4.5);
    expect(near).toBeGreaterThan(3);expect(near).toBeGreaterThan(20*far);expect(incident(light,-10,0,7)).toBe(0);
    for(const key of Object.keys(state.lightLevels)) {state.lightLevels[key]=0;state.roomLights[key]=false;}live(true);
    expect(slots.every(s=>s.intensity===0)).toBe(true);expect(shadeIn('living')).toBe(0);
    expect(light.intensity).toBeGreaterThan(6);expect(aquarium.intensity).toBe(0);
    live(false);expect(light.intensity).toBe(0);expect(slots.map(l=>l.uuid)).toEqual(all);
    if(process.env.VILLA_NIGHT_REPORT)console.info('Hearth incident at flagstone / far parquet:',near,far,'; master bedside / far corner:',pillowSide,farCorner,'; authored practical bulbs:',points.length);
  });
});

// The four vertical probes stay within 49 mm of the centre, between
// y-12 and y+9 mm. Retain every triangle whose bounds touch that volume,
// including spanning faces with all three vertices outside. Keep the
// original positions, winding and material for the actual Three casts.
function aroundFoot(meshes:THREE.Mesh[],x:number,y:number,z:number) {
  const region:THREE.Mesh[]=[];
  for(const m of meshes){
    const g=m.geometry,p=g.getAttribute('position'),k=g.index;
    if(!m.matrixWorld.equals(new THREE.Matrix4())||m instanceof THREE.InstancedMesh||
      Array.isArray(m.material)||g.drawRange.count!==Infinity||g.drawRange.start!==0){
      region.push(m);continue;
    }
    const ids:number[]=[];
    for(let t=0;t<(k??p).count;t+=3){
      const a=k?.getX(t)??t,b=k?.getX(t+1)??t+1,c=k?.getX(t+2)??t+2;
      const ax=p.getX(a),bx=p.getX(b),cx=p.getX(c);
      if(Math.min(ax,bx,cx)>x+.05||Math.max(ax,bx,cx)<x-.05)continue;
      const az=p.getZ(a),bz=p.getZ(b),cz=p.getZ(c);
      if(Math.min(az,bz,cz)>z+.05||Math.max(az,bz,cz)<z-.05)continue;
      const ay=p.getY(a),by=p.getY(b),cy=p.getY(c);
      if(Math.min(ay,by,cy)>y+.01||Math.max(ay,by,cy)<y-.013)continue;
      ids.push(a,b,c);
    }
    if(ids.length)region.push(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position',p).setIndex(ids),m.material));
  }
  return region;
}

it('seats sixteen weighted fixtures, preserving all room bulbs and the guest floor covering on each cut',()=>{
  const bodies=surfaces(scene).filter(m=>m.name.startsWith('lighting/'));
  const cases=surfaces(scene).filter(m=>m.name==='Batched villa details');
  const stands={
    master:surfaces(scene).filter(m=>m.name==='joinery/bed-master-oak'),
    guest:surfaces(scene).filter(m=>m.name==='joinery/bed-guest-walnut')
  };
  for(const region of Object.values(stands))expect(region).toHaveLength(1);
  const incoming=points.filter(p=>['standing','bedside','reading'].includes(p.kind));
  expect(bodies).toHaveLength(43);
  const screened=bodies.filter(m=>/-(brass|black|oak|walnut|enamel)$/.test(m.name));
  const materials=screened.map(m=>m.material as THREE.MeshStandardMaterial);
  expect(new Set(materials).size).toBe(5);
  expect(materials.every(m=>m.userData.villaCoveredLamp===true)).toBe(true);
  for(const m of cases)expect(materials).not.toContain(m.material);
  expect(incoming).toHaveLength(16);
  const locations:[string,number,number,number,number][]=[
    ['living',-10.8,0,6.8,1.5609],['master',-16.475,4.2,.83,.43506],['master',-20.125,4.2,.83,.43506],
    ['tea-room',-15.8,0,-17.7,1.419],['utility',-11.4,0,-9.9,1.5609],['cinema',26.6,0,-10.2,1.5609],
    ['massage',26.7,3.6,-11.7,.43506],['massage',19.4,3.6,-10.4,1.5609],
    ['reading-hall',27.2,3.6,-4.6,1.38],['master',-7.5,3.6,7.1,1.5609],
    ['guest',-22.9,4.2,-9.83,.43506],['guest',-19.7,4.2,-9.83,.43506],
    ['guest',-7.203,4.36,-17.597,.374],['guest',-12.8,3.6,-9.8,1.5609],
    ['reading-hall',18.9,3.6,-6.9,1.38],['reading-hall',19.2,3.6,1.6,1.38]
  ];
  const measure=()=>{
    const cast=new THREE.Raycaster();
    for(const [room,x,y,z,h] of locations){
      const lift=room==='guest'&&h===1.5609?.027:0;
      let c=vec(x,y+h,z);
      if(h===1.38||h===.374) {
        const scale=h===1.38?1:.71;
        const axis=vec(0,1,0).applyEuler(new THREE.Euler(.24,0,.23));
        const offset=vec(.32*scale,.071*scale,.013).addScaledVector(axis,-.192*.74*scale);
        if(h<1)offset.applyAxisAngle(vec(0,1,0),Math.PI);
        c=c.add(offset);
      }
      expect(incoming.filter(v=>v.room===room&&c.distanceTo(v.position)<.000002)).toHaveLength(1);
      const parts=bodies.filter(o=>o.name.startsWith('lighting/'+room+'-'));
      const ground=y+lift;
      // Only the four upstairs bedside cabinets carry their own wood
      // batches. Exclude neighbouring cloth, pulls and lamp hardware.
      const carrier=y===4.2&&(room==='master'||room==='guest')?stands[room]:cases;
      const feet=aroundFoot(parts,x,ground,z),under=aroundFoot(carrier,x,ground,z);
      for(const a of [.325,1.806,3.987,5.491]){
        const px=x+.049*Math.cos(a),pz=z+.049*Math.sin(a);
        cast.set(vec(px,ground-.008,pz),vec(0,1,0));cast.far=.017;
        const base=cast.intersectObjects(feet,false)[0];
        expect(base,[x,y,z,a].join()).toBeDefined();
        expect(base.point.y).toBeCloseTo(ground,5);
        cast.set(vec(px,ground+.009,pz),vec(0,-1,0));cast.far=.021;
        const support=cast.intersectObjects(under,false)[0];
        const gap=base.point.y-(support?.point.y??y);
        if(process.env.VILLA_LIGHT_STATS)console.info('foot',room,x,y,z,a,(gap*1000).toFixed(3));
        if(lift||y>4)expect(support).toBeDefined();
        expect(gap).toBeLessThan(.0001);expect(gap).toBeGreaterThan(-.0023);
      }
    }
  };
  measure();furnishings.closeStock.withFine(measure);
  const defaults=bodies.map(o=>o.geometry);
  const lens=new THREE.PerspectiveCamera(62,16/9,.04,75);
  lens.position.set(-10.55,1.58,6.26);
  lens.lookAt(-10.80,1.47,6.80);lens.updateMatrixWorld();
  // At double the projected height the principal suite is inside the
  // same detail distance. Other rooms should keep their measured stock.
  for(const height of [540,1080]){
    furnishings.closeStock.draw(lens,()=>{
      for(let i=0;i<bodies.length;i++){
        const tag=bodies[i].name;
        const close=tag.startsWith('lighting/living-')||height===1080&&tag.startsWith('lighting/master-');
        expect(bodies[i].geometry!==defaults[i],tag+' at '+height).toBe(close);
      }
    },height);
    expect(bodies.every((o,i)=>o.geometry===defaults[i])).toBe(true);
  }
});
