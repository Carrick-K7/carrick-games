import * as THREE from 'three';
import { VillaModelBuilder } from './villaModel.js';
import { bulkGeometry, craftFeeder, feederGrain, hayGeometry, meterGeometry, servingGeometry } from './villaPetFeederCraft.js';
import { VILLA_PET_FEEDER_COLLIDERS, VILLA_PET_FEEDER_SITES } from './villaPetFeederLayout.js';
import { VILLA_FEEDER_CAPACITY, type VillaPetFeeders } from './villaPetFeeders.js';

const sites = VILLA_PET_FEEDER_SITES, DURATION = .96, POUR_COUNT = 5, HALF_PI = Math.PI / 2;
const smooth = (p: number) => p*p*(3-2*p);
/** The permanent equipment is three batches. Grains behind the clear jars, the escapements,
 * loose rack hay and the short stream of falling grains are each instanced across the lawn.
 * Each assigned edible pile can appear and disappear independently of the other five. */
export function createVillaPetFeederModel(parent: THREE.Object3D) {
  const root = new THREE.Group(); root.name = 'villa-pet-feeders'; parent.add(root);
  const enamel = new THREE.MeshStandardMaterial({ name:'feeder-powdercoat', vertexColors:true, roughness:.69, metalness:.035 });
  const steel = new THREE.MeshStandardMaterial({ name:'feeder-brushed-hardware', vertexColors:true, roughness:.41, metalness:.47 });
  const clear = new THREE.MeshStandardMaterial({ name:'feeder-clear-canisters', color:0xcedbd2, roughness:.25, metalness:.07, transparent:true, opacity:.22, depthWrite:false });
  const food = new THREE.MeshStandardMaterial({ name:'feeder-dry-food', vertexColors:true, roughness:.96 });
  const streamMaterial = new THREE.MeshStandardMaterial({ name:'feeder-falling-food', roughness:.9 });
  const fixed = new VillaModelBuilder(root,'pet-feeders/fixtures');
  for (const s of sites) fixed.at(s.bowl.x,0,s.bowl.z,0,()=>craftFeeder(fixed,enamel,steel,clear,s));
  fixed.finish().traverse(o=>{ if(o instanceof THREE.Mesh) o.name=`pet-feeders/${o.material.name}`; });

  const span = new THREE.Box3(new THREE.Vector3(-20,0,20.91),new THREE.Vector3(-12.27,.90,21.96));
  function batch(name:string, geometry:THREE.BufferGeometry, material:THREE.Material, count:number) {
    const m=new THREE.InstancedMesh(geometry,material,count);
    m.name=`pet-feeders/${name}`; m.castShadow=false; m.receiveShadow=true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Fixed conservative estate envelope, valid even when the first render contains zero portions.
    m.boundingBox=span.clone(); m.boundingSphere=span.getBoundingSphere(new THREE.Sphere()); root.add(m); return m;
  }
  const bins=batch('visible-bin-levels',bulkGeometry(),food,sites.length);
  const rotors=batch('meter-wheels',meterGeometry(),steel,sites.length);
  const hay=batch('loose-hay',hayGeometry(),food,2);
  const airborne=batch('metered-stream',new THREE.IcosahedronGeometry(1,0),streamMaterial,sites.length*POUR_COUNT);
  airborne.count=0; airborne.visible=false;
  const servings=sites.map(s=>{
    const m=new THREE.Mesh(servingGeometry(s),food); m.name=`pet-feeders/${s.id}/serving`;
    m.position.set(s.bowl.x,s.bowl.y,s.bowl.z); m.visible=false; m.receiveShadow=true; root.add(m); return m;
  });
  const temp=new THREE.Object3D(), tint=new THREE.Color();
  function place(m:THREE.InstancedMesh,i:number,x:number,y:number,z:number,sx:number,sy:number,sz:number,rx=0,ry=0) {
    temp.position.set(x,y,z); temp.rotation.set(rx,ry,0); temp.scale.set(sx,sy,sz); temp.updateMatrix(); m.setMatrixAt(i,temp.matrix);
  }
  function level(i:number,n:number) {
    const s=sites[i], r=s.binRadius*.949;
    // When empty, the remnant is entirely *inside* the opaque lower collar, not a full jar
    // painted a different colour. Otherwise the physical free surface follows the measured level.
    place(bins,i,s.bowl.x,s.binBottom+(n?.008:-.015),s.bowl.z+s.binZ,r,Math.max(.0001,(s.binHeight-.027)*n/VILLA_FEEDER_CAPACITY),r);
  }
  const resetAngle=(i:number,a:number)=>{const s=sites[i];place(rotors,i,s.bowl.x+.119,s.bowl.y+.211,s.bowl.z+.397,.047,.047,.047,a);};
  function rack(i:number,height:number) {
    const s=sites[i]; place(hay,s.id==='rabbit'?0:1,s.hay!.x,(1-height)*.132,s.hay!.z,1,height,1);
  }
  for(const [i,s] of sites.entries()) {
    bins.setColorAt(i,tint.setHex(feederGrain[s.kind])); level(i,VILLA_FEEDER_CAPACITY); resetAngle(i,0);
    if(s.hay) rack(i,1);
  }
  bins.instanceMatrix.needsUpdate=rotors.instanceMatrix.needsUpdate=hay.instanceMatrix.needsUpdate=true;
  let source:VillaPetFeeders|undefined, epoch=-1, lastTime=-Infinity, revision=-1, civil:number|null=null, motionUntil=-Infinity;
  const seen=sites.map(()=>0), start=sites.map(()=>-Infinity), stocks=sites.map(()=>VILLA_FEEDER_CAPACITY),
    levels=sites.map(()=>1), angles=sites.map(()=>0);
  function update(state:VillaPetFeeders,time:number):void {
    if(source!==state||epoch!==state.presentationEpoch) {
      source=state; epoch=state.presentationEpoch; lastTime=motionUntil=-Infinity; revision=-1; seen.fill(0); start.fill(-Infinity);
    }
    const now=Number.isFinite(time)?Math.max(lastTime,time):lastTime;
    if(revision===state.revision && civil===state.sampledMinute && (now===lastTime || lastTime>=motionUntil)) { lastTime=now; return; }
    revision=state.revision; civil=state.sampledMinute;
    let kernels=0,dirtyBins=false,dirtyRotors=false,dirtyHay=false;
    for(let i=0;i<sites.length;i++) {
      const s=sites[i], cup=servings[i], reading=state.station(s.id);
      if(stocks[i]!==reading.stock) { stocks[i]=reading.stock; level(i,reading.stock); dirtyBins=true; }
      if(levels[i]!==reading.hayLevel && s.hay) {levels[i]=reading.hayLevel; rack(i,reading.hayLevel); dirtyHay=true;}
      if(reading.sequence!==seen[i]) {seen[i]=reading.sequence; start[i]=reading.droppedAt??now; motionUntil=Math.max(motionUntil,start[i]+DURATION);}
      const age=start[i]===-Infinity?Infinity:now-start[i], part=Math.max(0,Math.min(1,age/DURATION));
      const angle=HALF_PI*(reading.sequence-(reading.sequence?1-smooth(part):0));
      if(angles[i]!==angle) {angles[i]=angle;resetAngle(i,angle);dirtyRotors=true;}
      // Kernels first slide down the folded raceway, then fall from its projecting lip. Only
      // already-created servings become visible; looking away/using CCTV can never create food.
      const fill=Math.max(0,Math.min(1,(age-.31)/.59));
      cup.visible=reading.occupied && fill>0;
      if(cup.visible) {
        const breadth=Math.sqrt(fill);cup.scale.set(breadth,Math.max(.015,fill),breadth);
        cup.position.y=s.bowl.y-.028*(1-fill);
      }
      if(age<0||age>=DURATION) continue;
      for(let j=0;j<POUR_COUNT;j++) {
        const t=(age-j*.099)/.48;
        if(t<0||t>=1) continue;
        const slide=Math.min(1,t/.65), fall=Math.max(0,(t-.65)/.35), r=s.kind==='dog'?.014:s.kind==='cat'?.010:.007;
        const x=s.bowl.x+.013*Math.sin(j*2.4+slide*1.2), z=s.bowl.z+.300-.251*slide-.050*fall;
        const y=s.bowl.y+.184-.093*slide-.008*fall-.080*fall*fall;
        place(airborne,kernels,x,y,z,r,s.kind==='parrot'?r*.58:r*.80,s.kind==='rabbit'?r*1.85:r*1.2,j+t*4,j*.83+t*2.3);
        airborne.setColorAt(kernels++,tint.setHex(feederGrain[s.kind]).multiplyScalar(.86+.08*(j%4)));
      }
    }
    if(dirtyBins) bins.instanceMatrix.needsUpdate=true;
    if(dirtyRotors) rotors.instanceMatrix.needsUpdate=true;
    if(dirtyHay) hay.instanceMatrix.needsUpdate=true;
    if(kernels) {airborne.instanceMatrix.needsUpdate=true;airborne.instanceColor!.needsUpdate=true;}
    airborne.count=kernels; airborne.visible=kernels>0; lastTime=now;
  }
  return { colliders:VILLA_PET_FEEDER_COLLIDERS, update };
}
