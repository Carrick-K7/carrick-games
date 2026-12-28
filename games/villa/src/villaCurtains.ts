import { draperyStock } from './villaDraperyStock.js';
import { foldedTrack } from './villaCurtainTrack.js';
import * as THREE from 'three';
import type { VillaPosition } from './villaWorld.js';

export const CURTAIN_ROOMS = ['living','master','guest'] as const;
export type CurtainRoom = typeof CURTAIN_ROOMS[number];
type Shades<T> = Record<CurtainRoom,T>;
export interface VillaCurtains {
  closed: Shades<boolean>;
  shade: Shades<number>;
  phase: Shades<number>;
}
export const CURTAIN_KEY = 'carrick:villa:linen:v1';
const bays: ReadonlyArray<[CurtainRoom,number,number,number,number]> = [
  ['living', -12.12,-4.38,0,8.79],
  ['master', -23.32,-14.08,3.6,8.81],
  ['master', -12.12,-8.71,3.6,8.81],
  // Stop at the return wall. Keep both sides of the balcony door walkable.
  ['master', -5.98,-4.16,3.6,8.81],
  ['guest', -23.32,-13.88,3.6,-18.02],
];

export { bays as VILLA_CURTAIN_BAYS };

export function createVillaCurtains():VillaCurtains {
  const closed = {living:false,master:false,guest:false};
  try {
    const value = JSON.parse(window.localStorage.getItem(CURTAIN_KEY) ?? 'null');
    for (const key of CURTAIN_ROOMS) closed[key] = value?.[key] === true;
  } catch { /* An inaccessible or corrupt preference starts with open glazing. */ }
  const shade = {living:+closed.living,master:+closed.master,guest:+closed.guest};
  return {closed,shade,phase:{...shade}};
}

export function curtainNear(p:VillaPosition) {
  return bays.find(([,x0,x1,y,z])=> Math.abs(p.y-y)<.35 && p.x>=x0 && p.x<=x1 &&
    (z-p.z)*Math.sign(z)>=-.06 && Math.abs(z-p.z)<1.65)?.[0];
}
export function toggleVillaCurtain(c:VillaCurtains,id:CurtainRoom) {
  c.closed[id]=!c.closed[id];
  try { window.localStorage.setItem(CURTAIN_KEY,JSON.stringify(c.closed)); } catch { /* In-memory controls still work. */ }
}

export function advanceVillaCurtains(c:VillaCurtains,dt:number) {
  if(!Number.isFinite(dt)||dt<=0)return;
  for (const key of CURTAIN_ROOMS) {
    const t = c.phase[key], end = +c.closed[key];
    if(t===end) continue;
    const next = t + Math.sign(end-t) * Math.min(Math.abs(end-t),dt/2.65);
    c.phase[key] = next;
    c.shade[key] = next*next*(3-2*next);
  }
}

// Closely spaced rows at heading and hem keep the turned edges and two
// narrow picks in the cloth as it gathers. The leading edge has its own
// selvedge. U and V are attached to the cut and do not change in motion.
const stations = [0,.0034,.006,.011,.017,.024,.028,.029,.0299,.031,.036,.048,
  .068,.094,.133,.209,.32,.43,.57,.69,.79,.856,.892,.893,.894,.896,.899,
  .902,.903,.904,.921,.952,.964,.966,.968,.989,.994,.997,.999,1];
const division=18;
const ease=(x:number)=>THREE.MathUtils.smoothstep(x,0,1);

/** This indexed cloth has tightly packed XYZ and no pole vertices.
 * Accumulate areas in index order, keeping the same float rounding at
 * each corner as BufferGeometry.computeVertexNormals. During a traverse
 * all five panels can change in one frame. */
function updateFolds(xyz:Float32Array,tri:ArrayLike<number>,out:Float32Array){
  out.fill(0);
  for(let i=0;i<tri.length;i+=3){
    const a=3*tri[i],b=3*tri[i+1],c=3*tri[i+2];
    const ax=xyz[a]-xyz[b],ay=xyz[a+1]-xyz[b+1],az=xyz[a+2]-xyz[b+2];
    const cx=xyz[c]-xyz[b],cy=xyz[c+1]-xyz[b+1],cz=xyz[c+2]-xyz[b+2];
    const x=cy*az-cz*ay,y=cz*ax-cx*az,z=cx*ay-cy*ax;
    out[a]+=x;out[a+1]+=y;out[a+2]+=z;
    out[b]+=x;out[b+1]+=y;out[b+2]+=z;
    out[c]+=x;out[c+1]+=y;out[c+2]+=z;
  }
  for(let i=0;i<out.length;i+=3){
    const x=out[i],y=out[i+1],z=out[i+2];
    const scale=1/(Math.sqrt(x*x+y*y+z*z)||1);
    out[i]=x*scale;out[i+1]=y*scale;out[i+2]=z*scale;
  }
}

/** Keep upper creases in the actual mouth of the rail. The breadth of a
 * closed pleat consumes part of its fullness, leaving a shallower wave. */
export function hangVillaCurtains(parent:THREE.Object3D,weave:THREE.Texture|null=null,stock=draperyStock(weave)) {
  const {linen,bronze}=stock;
  const panels = bays.map(([room,x0,x1,y,z])=>{
    const span=x1-x0+.07;
    const rail=new THREE.Mesh(foldedTrack(span,z),bronze);
    rail.position.set((x0+x1)/2,y+3.09,z);
    rail.name='linen/rail/'+room;
    rail.receiveShadow=true;
    parent.add(rail);
    const width=(x1-x0)*.5,pleats=Math.max(6,Math.round(width/.232));
    const cols=pleats*division,rows=stations.length-1;
    const count=2*(cols+1)*(rows+1);
    const xyz=new Float32Array(count*3),normals=new Float32Array(count*3);
    const pos=new THREE.BufferAttribute(xyz,3),faces=new THREE.BufferAttribute(normals,3);
    faces.setUsage(THREE.DynamicDrawUsage);
    pos.setUsage(THREE.DynamicDrawUsage);
    const colors=new THREE.BufferAttribute(new Float32Array(count*3),3);
    const albedo=new Float32Array(count*3);
    colors.setUsage(THREE.DynamicDrawUsage);
    const uv=new THREE.BufferAttribute(new Float32Array(count*2),2);
    const relief=new Float32Array(count),edgeOffset=new Float32Array(count);
    const indices:number[]=[];
    const flax=new THREE.Color(room==='guest'?0xdde6db:room==='living'?0xfff7ed:0xfffbf6);
    const bolt=width*1.26,inward=-Math.sign(z);
    const selvedge=new THREE.Color(room==='guest'?0x617b70:room==='living'?0x6e8178:0xb19478);
    const yarn=new THREE.Color(0xc39157);
    const facing=new THREE.Color().copy(selvedge).lerp(flax,.18);
    // The closest stone apron extends 166 mm from the window plane.
    // Bias the fall indoors to preserve a gap even at the open gathering.
    const standOff=z<0?.076:z>8.8?.065:.046;
    const flare=Math.min(.066,bolt/(4*pleats));
    let n=0;
    for(const side of [1,-1])for(let r=0;r<=rows;r++)for(let col=0;col<=cols;col++,n++){
      const fall=stations[r],p=col/division,u=col/cols,hand=x0+side*1.8;
      const edge=Math.sin(Math.PI*u);
      const along=u+edge*(.119*Math.sin(1.61*p+hand)+fall*.072*Math.sin(.94*p-hand))/pleats;
      // Vertical creases drift off the runners toward the hem. A narrow
      // tuck at the top becomes a rounded, unequal loop at the bottom.
      const head=1-ease((fall-.031)/.141);
      const wander=1.09*Math.sin(1.12*p+hand)+.47*Math.cos(.47*p-hand);
      const phase=2*Math.PI*p+edge*(fall*wander+.21*Math.sin(1.1*p+hand)*Math.sin(Math.PI*fall));
      const fold=Math.cos(phase+.147*Math.sin(phase*2+.7*fall));
      const tuck=Math.sin(phase*2+.48)*Math.sin(phase)*head;
      const weight=.926+.074*Math.cos(1.64*p+hand);
      // Ease the final fold out before the overlap. With two staggered
      // returns the leading edges can pass as the two halves meet.
      const sleeve=ease(((1-along)*width-.079)/.107);
      relief[n]=inward*(fold+.091*tuck)*weight*(.04+.96*sleeve);
      edgeOffset[n]=side*u**5;
      const height=3.069-3.006*fall+fall**5*(.016*fold+.010*Math.sin(p*2+hand));
      pos.setY(n,height);
      uv.setXY(n,along*bolt,3.04*fall);
      const pick=(fall>=.029&&fall<=.0299)||(fall>=.893&&fall<=.894)||
        (fall>=.902&&fall<=.903)||col===cols-3;
      const hem=fall>=.966||fall<.028||col>=cols-2;
      const dye=pick?yarn:hem?selvedge:fall>.894&&fall<.902?facing:flax;
      const finish=fall<.031?.57+fall*13.4:fall>=.994?.97-.28*ease((fall-.994)/.006):1;
      const shade=(.847+.199*fold+.048*Math.sin(2*phase)+.039*Math.sin(p*1.57+hand))*finish;
      albedo[n*3]=dye.r*shade;albedo[n*3+1]=dye.g*shade;albedo[n*3+2]=dye.b*shade;
      if(r&&col){
        const a=n-cols-2,b=n-cols-1,c=n-1;
        if(side===1)indices.push(a,c,b,b,c,n);
        else indices.push(a,b,c,b,n,c);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setIndex(indices);g.setAttribute('position',pos);g.setAttribute('color',colors);g.setAttribute('uv',uv);
    g.setAttribute('normal',faces);
    const triangles=g.index!.array;
    // Both extremal openings, the leading offsets and full fold swing
    // are contained even as the hem lags behind a reversing traverse.
    g.boundingBox=new THREE.Box3(new THREE.Vector3(0,.036,-.17),new THREE.Vector3(Math.fround(2*width),3.07,.17));
    g.boundingSphere=g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const mesh=new THREE.Mesh(g,linen);
    mesh.name='linen/draw/'+room;
    mesh.position.set(x0,y,z);
    mesh.receiveShadow=true;
    parent.add(mesh);
    let last=-1,drift=0;
    return (v:number)=>{
      if(last===v)return;
      if(last>=0)drift+=(Math.sign(v-last)-drift)*Math.min(1,Math.abs(v-last)*10);
      last=v;
      n=0;
      const gather=Math.min(.222,width*.185);
      for(const side of [1,-1])for(let r=0;r<=rows;r++){
        const fall=stations[r],free=ease((fall-.004)/.105);
        const lag=Math.sin(v*Math.PI)*fall*fall*.045*drift;
        const reach=gather+(width-gather+.032)*v-lag;
        const amplitude=flare*Math.sqrt(1-.665*v*v)*(.76+.24*fall);
        const depth=.006+(amplitude-.006)*free;
        const bias=inward*standOff*free;
        const lead=.004+.004*free;
        // The solid angle open to the room narrows as the valleys
        // gather together. Use the true centre spacing and amplitude.
        const pitch=reach/pleats,aperture=pitch/Math.hypot(pitch,6*depth);
        for(let col=0;col<=cols;col++,n++){
          const u=uv.getX(n)/bolt;
          pos.setX(n,(side===1?0:2*width)+side*u*reach);
          pos.setZ(n,relief[n]*depth+bias+edgeOffset[n]*lead);
          const sheltered=.5-.5*inward*relief[n];
          const light=.813-(1-aperture)*(.185+.47*sheltered);
          colors.setXYZ(n,albedo[n*3]*light,albedo[n*3+1]*light,albedo[n*3+2]*light);
        }
      }
      updateFolds(xyz,triangles,normals);
      pos.needsUpdate=colors.needsUpdate=faces.needsUpdate=true;
    };
  });
  return (state?:VillaCurtains)=>panels.forEach((draw,i)=>draw(state?.shade[bays[i][0]]??0));
}
