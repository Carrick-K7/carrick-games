import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTeaRoomLiquor, sampleTeaDecant, sampleTeaSip, TEA_GAIWAN_OUTLET, TEA_TASTING_SCALE } from '../src/villaTeaLiquor.js';
import { TEA_GRAVITY, TEA_TASTING_DOSE as dose, TEA_INFUSION_PULSE as tea, TEA_WATER_PULSE as water, TEA_DROP_M3, teaFlightTime, teaFlux, teaIssued, teaLevelForVolume } from '../src/villaTeaLiquorPhysics.js';
import { CUP_SIDES, cupInner, teaCupShell } from '../src/villaTeaWare.js';
import { TEA_COLLECTION } from '../src/villaTeaCollection.js';
import type { TeaRoomPhase } from '../src/villaTeaRoom.js';

type Mesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
const roots: THREE.Object3D[]=[];
const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), asML=(v:number)=>v*1e6;
afterEach(()=>{
  const gs=new Set<THREE.BufferGeometry>(),ms=new Set<THREE.Material>();
  for(const root of roots.splice(0)){root.traverse(o=>{if(o instanceof THREE.Mesh){gs.add(o.geometry);ms.add(o.material as THREE.Material);}});root.clear();}
  gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());vi.restoreAllMocks();
});
function service(){
  const root=new THREE.Group(), bowl=new THREE.Group(),cup=new THREE.Group(); roots.push(root);root.add(bowl,cup);
  bowl.scale.setScalar(2.18);cup.scale.setScalar(TEA_TASTING_SCALE);cup.position.set(.405,.5,.168);
  const api=createTeaRoomLiquor(root,bowl,cup), bowlTip=v(.362,.65,.152),kettleTip=v(-.04,.78,-.06);
  const s={phase:'idle' as TeaRoomPhase,elapsed:0,leaf:'wuyi-dahongpao'},axis=Math.atan2(cup.position.x-bowlTip.x,cup.position.z-bowlTip.z);
  function tick(phase: TeaRoomPhase,t: number,colour=0xbb7938){
    s.phase=phase;s.elapsed=t;const decant=phase==='pouring',sip=phase==='drinking';
    bowl.rotation.set(decant?sampleTeaDecant(t).pitch:0,axis,0,'YXZ');
    if(decant)bowl.position.copy(bowlTip).sub(v(TEA_GAIWAN_OUTLET.x,TEA_GAIWAN_OUTLET.y,TEA_GAIWAN_OUTLET.z).multiplyScalar(2.18).applyQuaternion(bowl.quaternion));
    else bowl.position.set(-.015,.55,-.033);
    cup.rotation.set(sip?sampleTeaSip(t).pitch:0,sip?.56:0,0,'YXZ');
    api.update(s,colour,phase==='steeping'?Math.min(1,t/5):1,kettleTip,bowlTip);root.updateMatrixWorld(true);
  }
  const part=(n:string)=>root.getObjectByName('tea-room/'+n) as Mesh;
  return {root,api,s,tick,kettleTip,bowlTip,stream:part('stream'),source:part('bowl-liquor'),cup:part('cup-liquor')};
}
function vertices(m:Mesh){
  const g=m.geometry,ix=g.index!, ids=new Set<number>();for(let i=0;i<g.drawRange.count;i++)ids.add(ix.getX(g.drawRange.start+i));
  return [...ids].sort((a,b)=>a-b).map(i=>v().fromBufferAttribute(g.getAttribute('position'),i));
}
const world=(m:Mesh,p:THREE.Vector3)=>p.clone().applyMatrix4(m.matrixWorld);
const distance=(x:number,z:number)=>Math.hypot(x,z);
const radiusAt=(y:number)=>{
  for(let i=2;i<cupInner.length;i++){
    const [r,h]=cupInner[i],[p,k]=cupInner[i-1];if(y<=h)return p+(r-p)*Math.max(0,(y-k)/(h-k));
  }return .042;
};
const nativeRim=Array.from({length:CUP_SIDES},(_,j)=>v(Math.cos(j*2*Math.PI/CUP_SIDES),0,Math.sin(j*2*Math.PI/CUP_SIDES)));
/** Independent oracle: slice perpendicular to the pottery axis, clip each
 * 28-gon against the waterline and sum its shoelace area by midpoint quadrature.
 * No face coefficients, inversion or per-degree tables from the solver. */
function measuredVolume(level:number,pitch:number,scale:number){
  let sum=0;
  for(let row=2;row<cupInner.length;row++){
    const [,y]=cupInner[row-1],[,Y]=cupInner[row],dy=((pitch===0?Math.min(Y,level):Y)-y)/70;
    if(dy<=0)continue;
    for(let k=0;k<70;k++){
      const h=y+(k+.5)*dy,r=radiusAt(h),border:THREE.Vector3[]=[];
      for(let i=0;i<CUP_SIDES;i++){
        const a=nativeRim[i],b=nativeRim[(i+1)%CUP_SIDES];
        const A=h*Math.cos(pitch)-r*a.z*Math.sin(pitch)-level,B=h*Math.cos(pitch)-r*b.z*Math.sin(pitch)-level;
        if(A<0)border.push(a);if((A<0)!==(B<0))border.push(v().lerpVectors(a,b,A/(A-B)));
      }
      let area=0;for(let j=0;j<border.length;j++){const a=border[j],b=border[(j+1)%border.length];area+=a.x*b.z-a.z*b.x;}
      sum+=Math.abs(area)*r*r*.5*dy;
    }
  }return sum*scale**3;
}
// The jet is packed as twelve-sided sections. Only inspect the active draw,
// never stale reserved slots. The disconnected pearls have their own sections.
function jetSections(m:Mesh){
  const points=vertices(m), out:{centre:THREE.Vector3;area:number;points:THREE.Vector3[]}[]=[];
  for(let i=0;i<points.length;i+=12){
    const p=points.slice(i,i+12).map(v=>world(m,v)),centre=v(),sum=v();for(let j=0;j<p.length;j++){centre.add(p[j]);sum.add(v().crossVectors(p[j],p[(j+1)%p.length]));}
    out.push({centre:centre.multiplyScalar(1/p.length),area:sum.length()/2,points:p});
  }return out;
}
function liveProfile(m:Mesh){
  const pts=vertices(m), centre=pts[0], pitch=m.parent!.rotation.x, scale=m.parent!.scale.x;
  return {pts,centre,level:centre?.y*Math.cos(pitch)-centre?.z*Math.sin(pitch),pitch,scale};
}

describe('room tea as one measured serving',()=>{
  it('clips and inverts the real faceted volumes instead of applying the same fill height to dissimilar vessels',()=>{
    expect(asML(dose)).toBeCloseTo(132.8975,3);expect(teaLevelForVolume(dose,TEA_TASTING_SCALE,0)).toBeCloseTo(.037,6);
    for(const scale of [TEA_TASTING_SCALE,2.18])for(const pitch of [.08,.62,1.01,1.25])for(const amount of [.01,.45,1]){
      const h=teaLevelForVolume(amount*dose,scale,pitch);
      expect(Math.abs(asML(measuredVolume(h,pitch,scale)-amount*dose)),`pitch=${pitch} dose=${amount}`).toBeLessThan(.09);
    }
    const x=service();x.tick('infused',0);const full=liveProfile(x.source);x.tick('served',0);const served=liveProfile(x.cup);
    expect(Math.abs(asML(measuredVolume(full.level,0,full.scale)-measuredVolume(served.level,0,served.scale)))).toBeLessThan(.005);
    expect(served.centre.y).toBeGreaterThan(full.centre.y);
  });
  it('keeps the connected source against the real low lip while losing one dose; sip pickup is deterministic too',()=>{
    const x=service();const scratch=sampleTeaDecant(0);let maxGap=0;
    for(const t of [.59,.67,.8,.98,1.17,1.41,1.63,1.705]){
      x.tick('pouring',t); const m=liveProfile(x.source),c=Math.cos(m.pitch),s=Math.sin(m.pitch);
      const crest=Math.max(.056*c-.042*s,.0574*c-.0431*s);
      maxGap=Math.max(maxGap,(crest-m.level)*m.scale);
      expect((m.level-crest)*m.scale).toBeLessThan(.00082);
      expect(Math.abs(asML(measuredVolume(m.level,m.pitch,m.scale)-(dose-teaIssued(tea,t))))).toBeLessThan(.10);
      expect(sampleTeaDecant(t,scratch)).toBe(scratch);expect(scratch.pitch).toBeCloseTo(m.pitch,10);
    }
    expect(maxGap).toBeLessThan(.00002);
    for(const [sample,finish] of [[sampleTeaDecant,2.4],[sampleTeaSip,2.8]] as const){
      expect(sample(0)).toEqual({lift:0,pitch:0,outFraction:0});expect(sample(finish).outFraction).toBeCloseTo(1,12);
      expect(sample(finish).pitch).toBe(0);expect(sample(finish).lift).toBe(0);
    }
  });
  it('pays for bead, evolving jet and both terminal drops, delaying their arrival by gravity flight time',()=>{
    const x=service();
    for(const [phase,p] of [['steeping',water],['pouring',tea]] as const){
      const dst=phase==='steeping'?x.source:x.cup;
      x.tick(phase,p.bead-.001);expect(x.stream.visible).toBe(false);expect(dst.visible).toBe(false);
      x.tick(phase,p.start-.012);expect(x.stream.visible).toBe(true);expect(dst.visible).toBe(false);
      const pendant=jetSections(x.stream);expect(pendant.length).toBe(8);
      expect(Math.max(...pendant.map(s=>s.centre.y))-Math.min(...pendant.map(s=>s.centre.y))).toBeGreaterThan(.004);
      x.tick(phase,p.start+.024);expect(dst.visible).toBe(false);
      let parts=jetSections(x.stream);const tip=phase==='steeping'?x.kettleTip:x.bowlTip;
      expect(tip.y-Math.min(...parts.map(p=>p.centre.y))).toBeLessThan(.049);
      const t=(p.open+p.neck)/2;x.tick(phase,t);parts=jetSections(x.stream);
      const end=parts.at(-1)!.centre,hit=world(dst,vertices(dst)[0]);expect(end.distanceTo(hit)).toBeLessThan(.00012);
      const down=phase==='steeping'?.68:1.19, flight=teaFlightTime(tip.y-end.y,down);
      // Kettle tip is a bore centre; gaiwan tip is the rolled porcelain, so
      // the lower skin, NOT the centre, of its launch section touches that tip.
      const start=parts.findIndex(s=>phase==='steeping'?s.centre.distanceTo(tip)<.00001:s.points.some(p=>p.distanceTo(tip)<.00001));
      expect(start).toBeGreaterThanOrEqual(0);expect(flight).toBeGreaterThan(.055);
      // Simultaneous cross-sections obey a gravitational parabola and A v = Q.
      // Correct area for the known regular twelve-gon's visual sagitta.
      const plan=distance(end.x-tip.x,end.z-tip.z),jet=parts.slice(start),poly=6*Math.sin(2*Math.PI/12)/Math.PI;
      for(let i=1;i<jet.length;i++){
        const age=flight*i/(jet.length-1), q=jet[i];
        expect(Math.abs(q.centre.y-tip.y+down*age+.5*TEA_GRAVITY*age**2)).toBeLessThan(.00002);
        const flow=q.area*Math.hypot(plan/flight,down+TEA_GRAVITY*age)/poly;
        expect(flow/teaFlux(p,t-age)).toBeCloseTo(1,2);
      }
      expect(jet.at(-1)!.area).toBeLessThan(jet[1].area*.86);
      const inFlight=teaIssued(p,t)-teaIssued(p,t-flight,true);expect(asML(inFlight)).toBeGreaterThan(4);
      // Independently sum real rendered parcel sections. Not a source-only tally.
      let vStream=0;for(let i=1;i<jet.length;i++)vStream+=(jet[i-1].area+jet[i].area)/2*jet[i].centre.distanceTo(jet[i-1].centre)/poly;
      expect(Math.abs(asML(inFlight-vStream))).toBeLessThan(.16);
      const {pts,scale}=liveProfile(dst),n=(pts.length-1)/10;
      const level=pts.slice(1+6*n,1+7*n).reduce((sum,p)=>sum+p.y,0)/n; // quiet field just inside wet rim
      const gain=measuredVolume(level,0,scale);
      expect(Math.abs(asML(teaIssued(p,t)-vStream-gain))).toBeLessThan(.16);
      if(phase==='pouring'){
        const src=liveProfile(x.source);
        expect(Math.abs(asML(measuredVolume(src.level,src.pitch,src.scale)+gain+vStream-dose))).toBeLessThan(.19);
      }
      x.tick(phase,p.cut+.033);const interrupted=jetSections(x.stream);expect(dst.visible).toBe(true);
      expect(tip.y-interrupted[0].centre.y).toBeGreaterThan(.018); // tail already detached; cup still receiving
      x.tick(phase,p.last+.034);expect(x.stream.visible).toBe(true);expect(Math.max(...jetSections(x.stream).map(s=>s.centre.y))).toBeLessThan(tip.y-.02);
      x.tick(phase,p.last+flight+.034);expect(x.stream.visible).toBe(false);expect(x.stream.geometry.drawRange.count).toBe(0);
      let q=0;const dt=.00025;for(let t=p.start+dt/2;t<p.cut;t+=dt)q+=teaFlux(p,t)*dt;
      expect(asML(q+TEA_DROP_M3.reduce((a,b)=>a+b,0))).toBeCloseTo(asML(dose),4);
    }
  });
  it('keeps a wet, flattened lip ribbon that gathers into a narrow round thread outside the rolled rim',()=>{
    const x=service();x.tick('pouring',1.18);const slices=jetSections(x.stream),first=slices[0],b=x.source.parent!;
    const local=first.points.map(p=>b.worldToLocal(p.clone()));
    const dx=(Math.max(...local.map(p=>p.x))-Math.min(...local.map(p=>p.x)))*b.scale.x,dy=(Math.max(...local.map(p=>p.y))-Math.min(...local.map(p=>p.y)))*b.scale.x;
    expect(dx).toBeGreaterThan(dy*3);expect(dx).toBeLessThanOrEqual(.0281);expect(dy).toBeLessThan(.0061);
    const skin=vertices(x.source).map(p=>world(x.source,p)),feet=first.points;
    let gap=Infinity;for(const f of feet)for(const s of skin)gap=Math.min(gap,f.distanceTo(s));
    expect(gap).toBeLessThan(.0024);
    const free=slices.find(s=>s.centre.distanceTo(x.bowlTip)>.037 && s.centre.y<x.bowlTip.y)!,radii=free.points.map(p=>p.distanceTo(free.centre));
    expect(Math.max(...radii)/Math.min(...radii)).toBeLessThan(1.25);expect(Math.max(...radii)).toBeLessThan(.0065);
  });
  it('keeps tilted menisci inside each real polygon facet; both axes and gravity cannot be faked with a scaled disc',()=>{
    const x=service(); const half=Math.PI/CUP_SIDES;
    for(const phase of ['drinking','pouring'] as const)for(const t of [.40,.69,.93,1.24,1.55,1.70,1.80]){
      x.tick(phase,t);const m=phase==='pouring'?x.source:x.cup,{pts,centre,pitch,scale}=liveProfile(m);if(!pts.length)continue;
      let worst=-Infinity,top=-Infinity,low=Infinity;
      const ix=m.geometry.index!,attr=m.geometry.getAttribute('position'),norm=m.geometry.getAttribute('normal');
      const a=v(),b=v(),d=v(),samples=[...pts];
      for(let k=0;k<m.geometry.drawRange.count;k+=3){
        const i=ix.getX(k);expect(a.fromBufferAttribute(norm,i).length()).toBeCloseTo(1,4);
        samples.push(a.fromBufferAttribute(attr,i).add(b.fromBufferAttribute(attr,ix.getX(k+1))).add(d.fromBufferAttribute(attr,ix.getX(k+2))).multiplyScalar(1/3).clone());
      }
      for(const p of samples){
        const a=Math.atan2(p.z,p.x),theta=(Math.floor(a/(2*half))+.5)*2*half;
        worst=Math.max(worst,Math.hypot(p.x,p.z)*Math.cos(a-theta)/Math.cos(half)-radiusAt(p.y));
        expect(p.y).toBeGreaterThanOrEqual(.009-1e-7);expect(p.y).toBeLessThanOrEqual(.056+1e-7);
        const h=(p.y*Math.cos(pitch)-p.z*Math.sin(pitch))*scale;top=Math.max(top,h);low=Math.min(low,h);
      }
      expect(worst*scale,`${phase} ${t}: outward through glaze`).toBeLessThan(.000025);
      expect(top-low).toBeLessThan(.0013);
      if(pitch>.85)expect(centre.z).toBeGreaterThan(.005);
    }
  });
  it('dents only the impact neighbourhood, lifts a wall-bound meniscus and relaxes before set-down',()=>{
    const x=service();x.tick('pouring',1.34);const pts=vertices(x.cup).map(p=>world(x.cup,p)),c=pts[0],n=(pts.length-1)/10;
    const quiet=pts.slice(1+7*n,1+8*n),base=quiet.reduce((sum,p)=>sum+p.y,0)/n;
    expect(base-c.y).toBeGreaterThan(.0009);expect(base-c.y).toBeLessThan(.0018);
    expect(Math.max(...quiet.map(p=>p.y))-Math.min(...quiet.map(p=>p.y))).toBeLessThan(.0002);
    const edge=pts.slice(-n);expect(Math.min(...edge.map(p=>p.y))-base).toBeGreaterThan(.00035);
    x.tick('pouring',2.33);const atRest=vertices(x.cup).map(p=>world(x.cup,p));
    const interior=atRest.slice(0,1+7*n);expect(Math.max(...interior.map(p=>p.y))-Math.min(...interior.map(p=>p.y))).toBeLessThan(.00001);
    const optical=x.cup.geometry.getAttribute('teaDepth');expect(optical.getX(0)).toBeGreaterThan(.014);expect(optical.getX(atRest.length-1)).toBeLessThan(.001);
  });
  it('exposes actual front-facing tea, not ceramic, to the overhead and ordinary crouch sightlines',()=>{
    const x=service(),cup=x.cup.parent!,body=new THREE.Mesh(teaCupShell(),new THREE.MeshStandardMaterial());cup.add(body);x.tick('served',0);
    const origin=v(.2,.9,.94),ray=new THREE.Raycaster(),direction=v(),centre=cup.getWorldPosition(v());
    ray.set(v(centre.x,1.5,centre.z),v(0,-1,0));expect(ray.intersectObjects([body,x.cup],false)[0].object).toBe(x.cup);
    let wet=0,mouth=0;
    for(let i=-19;i<=19;i++)for(let j=-19;j<=19;j++){
      if(i*i+j*j>19**2)continue;
      direction.set(.042*i/19,.0575,.042*j/19).multiplyScalar(TEA_TASTING_SCALE).add(centre).sub(origin).normalize();
      ray.set(origin,direction);const first=ray.intersectObjects([body,x.cup],false)[0];mouth++;if(first?.object===x.cup)wet++;
    }
    expect(wet/mouth).toBeGreaterThan(.24);expect(wet/mouth).toBeLessThan(.55);
  });
  it('owns three reusable, single-pass translucent meshes per scene, preserves all 18 dyes, and returns before touching the rig on paused frames',()=>{
    const a=service(),b=service();a.tick('pouring',1.25);b.tick('served',0,0x82452f);
    const meshes=[a.source,a.cup,a.stream];expect(meshes.every(m=>m.material.transparent&&!m.material.depthWrite&&m.material.side===THREE.FrontSide)).toBe(true);
    const attrs=meshes.flatMap(m=>[m.geometry.index!,...Object.values(m.geometry.attributes)] as THREE.BufferAttribute[]),versions=attrs.map(b=>b.version);
    expect(a.stream.material).not.toBe(b.stream.material);expect(a.cup.geometry).not.toBe(b.cup.geometry);expect(a.cup.material).not.toBe(b.cup.material);
    const copy=vi.spyOn(THREE.Color.prototype,'copy'),unused=new Proxy(v(),{get(){throw new Error('paused frame touched a tip');}});
    for(let i=0;i<360;i++)a.api.update(a.s,0xbb7938,1,unused,unused);
    expect(copy).not.toHaveBeenCalled();expect(attrs.map(b=>b.version)).toEqual(versions);copy.mockRestore();
    const colours=new Set<number>(),gs=meshes.map(m=>m.geometry);
    for(const tea of TEA_COLLECTION){a.tick('served',0,tea.colour);expect(a.cup.material.color.getHex()).toBe(tea.colour);colours.add(a.cup.material.color.getHex());}
    expect(colours.size).toBe(18);expect(gs).toEqual(meshes.map(m=>m.geometry));expect(b.cup.material.color.getHex()).toBe(0x82452f);
    const current=meshes.flatMap(m=>[m.geometry.index!,...Object.values(m.geometry.attributes)]);attrs.forEach((a,i)=>expect(current[i]).toBe(a));
    a.tick('steeping',3);const settled=a.source.geometry.getAttribute('position') as THREE.BufferAttribute,v0=settled.version;
    a.tick('steeping',4);a.tick('steeping',6);expect(settled.version).toBe(v0); // steep colour can keep changing; the water isn't moving
    let bytes=0;for(const a of attrs)bytes+=a.array.byteLength;expect(bytes).toBeLessThan(115_000);
    for(const m of meshes){expect(m.geometry.groups.length).toBe(0);expect(m.geometry.drawRange.count/3).toBeLessThan(1300);}
  });
});
