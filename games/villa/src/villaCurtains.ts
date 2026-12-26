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

/** Pairs travel towards the centre. Both the pleat depth and the lag of the
 * hem vary with the draw, while the top edge stays attached to the runners. */
export function hangVillaCurtains(parent:THREE.Object3D) {
  const linen = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.94});
  const bronze = new THREE.MeshStandardMaterial({color:0x846043,metalness:.64,roughness:.37});
  const panels = bays.map(([room,x0,x1,y,z])=>{
    const rail = new THREE.Mesh(new THREE.BoxGeometry(x1-x0+.07,.038,.062),bronze);
    rail.position.set((x0+x1)/2,y+3.09,z);
    rail.name='linen/rail/'+room;
    parent.add(rail);
    const width=(x1-x0)*.5, pleats=Math.max(6, Math.round(width/.232)), cols=pleats*8, rows=12;
    const pos = new THREE.BufferAttribute(new Float32Array(2*(cols+1)*(rows+1)*3),3);
    pos.setUsage(THREE.DynamicDrawUsage);
    const colors = new THREE.BufferAttribute(new Float32Array(pos.array.length),3);
    const indices:number[]=[];
    const flax = new THREE.Color(room==='guest'?0xcac9b1:room==='living'?0xe5d4bc:0xe4d7c4);
    let n=0;
    for (const side of [1,-1]) for(let r=0;r<=rows;r++) for(let col=0;col<=cols;col++,n++){
      const shade = (r===0?.73:r===rows?.89:1) * (.92+.08*Math.cos(col*Math.PI/4)) * (.99+.01*Math.sin(n*1.832));
      colors.setXYZ(n,flax.r*shade,flax.g*shade,flax.b*shade);
      if (r && col) {
        const a=n-cols-2,b=n-cols-1,c=n-1;
        if (side===1) indices.push(a,c,b,b,c,n);
        else indices.push(a,b,c,b,n,c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(indices);g.setAttribute('position',pos);g.setAttribute('color',colors);
    const mesh=new THREE.Mesh(g,linen);
    mesh.name='linen/draw/'+room;
    mesh.position.set(x0,y,z);
    mesh.receiveShadow=true;
    parent.add(mesh);
    let last=-1;
    return (v:number) => {
      if (last===v) return;
      const dir=Math.sign(v-last);
      last=v;
      n=0;
      const gather=Math.min(.20,width*.16);
      for(const side of [1,-1]) for(let r=0;r<=rows;r++) {
        const fall=r/rows;
        const lag=Math.sin(v*Math.PI)*fall*fall*.045*dir;
        const span=gather+(width-gather+.009)*v-lag;
        for(let col=0;col<=cols;col++,n++){
          const u=col/cols, a=col*Math.PI/4;
          const wave=a+.37*fall*Math.sin(a*.58+side);
          const ripple=Math.cos(wave)*(.05-.029*v)*(.82+.3*fall);
          const h=3.084-2.99*fall+.019*fall**4*Math.cos(wave);
          const edge=(side===1 ? 0 : 2*width)+side*u*span;
          pos.setXYZ(n,edge,h,(ripple-.016*fall)*Math.sign(z)+side*.011*u**5);
        }
      }
      pos.needsUpdate=true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
    };
  });
  return (state?:VillaCurtains) => panels.forEach((draw,i)=>draw(state?.shade[bays[i][0]] ?? 0));
}
