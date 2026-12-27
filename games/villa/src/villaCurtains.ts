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

// Concentrate the existing rows at the pinched header and the weighted bottom
// return. The centre of the drop hangs freely between them.
const stations = [0,.013,.031,.038,.058,.123,.26,.48,.67,.836,.887,.895,.901,.954,.966,1];

/** The warp stays attached to each pleat as it gathers. Borrow the repeatable
 * plain linen from the room but keep the lamp shade's lighting circuit separate. */
export function hangVillaCurtains(parent:THREE.Object3D, weave:THREE.Texture|null=null) {
  const linen = new THREE.MeshStandardMaterial({map:weave,vertexColors:true,side:THREE.DoubleSide,roughness:.94});
  const bronze = new THREE.MeshStandardMaterial({color:0x846043,metalness:.64,roughness:.37});
  // Folded rail profile with a narrow downstand and a recessed runner slot.
  // Extrude along the whole window so the rail still owns a single draw.
  const head = new THREE.Shape([
    [-.039,-.033],[-.026,-.033],[-.026,-.023],[-.014,-.023],[-.014,-.015],
    [.014,-.015],[.014,-.023],[.028,-.023],[.028,-.033],[.039,-.033],
    [.039,.021],[.035,.026],[-.035,.026],[-.039,.021],
  ].map(([x,y])=>new THREE.Vector2(x,y)));
  const panels = bays.map(([room,x0,x1,y,z])=>{
    const span=x1-x0+.07;
    const track=new THREE.ExtrudeGeometry(head,{depth:span,bevelEnabled:false,steps:1});
    track.translate(0,0,-span/2).rotateY(Math.PI/2);
    const rail = new THREE.Mesh(track,bronze);
    rail.position.set((x0+x1)/2,y+3.09,z);
    rail.name='linen/rail/'+room;
    parent.add(rail);
    const width=(x1-x0)*.5, pleats=Math.max(6, Math.round(width/.232)), cols=pleats*8, rows=stations.length-1;
    const pos = new THREE.BufferAttribute(new Float32Array(2*(cols+1)*(rows+1)*3),3);
    pos.setUsage(THREE.DynamicDrawUsage);
    const colors = new THREE.BufferAttribute(new Float32Array(pos.array.length),3);
    const uv = new THREE.BufferAttribute(new Float32Array(pos.count*2),2);
    const relief = new Float32Array(pos.count);
    const indices:number[]=[];
    const flax = new THREE.Color(room==='guest'?0xdde6db:room==='living'?0xfff7ed:0xfffbf6);
    const bolt = width*1.26, inward=-Math.sign(z);
    const selvedge = new THREE.Color(room==='guest'?0x617b70:room==='living'?0x6e8178:0xb19478);
    const yarn = new THREE.Color(0xc39157);
    let n=0;
    for (const side of [1,-1]) for(let r=0;r<=rows;r++) for(let col=0;col<=cols;col++,n++){
      const fall=stations[r], p=col/8, u=col/cols, hand=x0+side*1.8;
      // Nonuniform runner spacing, attenuated at both ends so the panels still
      // overlap at the centre. Gentle bias lets the cloth relax below each hook.
      const ease=Math.sin(Math.PI*u);
      const along=u+ease*(.136*Math.sin(1.61*p+hand)+fall*.087*Math.sin(.94*p-hand))/pleats;
      const phase=2*Math.PI*p+fall*ease*(1.12*Math.sin(1.12*p+hand)+.47*Math.cos(.47*p-hand));
      const fold=Math.cos(phase), weight=.88+.12*Math.cos(1.64*p+hand);
      const sleeve=Math.min(1, (cols-col)/5);
      relief[n]=inward*fold*weight*(.30+.70*sleeve);
      const height=3.084-3.021*fall+fall**5*(.016*fold+.010*Math.sin(p*2+hand));
      pos.setY(n,height);
      uv.setXY(n,along*bolt,3.04*fall);
      // The deep return is darker than the crest facing the room. Two closely
      // spaced rows bind the hem with a warm thread above the reinforced tape.
      const shade=(.82+.244*fold+.072*Math.sin(2*phase)+.044*Math.sin(p*1.57+hand))
        *(r===0 ? .52 : r===1 ? .71 : r===2 ? .92 : r===rows ? .69 : r===rows-1 ? .86 : 1);
      // The heading runs with the cloth, as do the brass-coloured pick
      // and the deeper green return. No band is projected onto a moving fold.
      const dyed = r===2 || r===rows-4 || col===cols-3 ? yarn :
        r<2 || r>=rows-2 || col>cols-3 ? selvedge : flax;
      colors.setXYZ(n,dyed.r*shade,dyed.g*shade,dyed.b*shade);
      if (r && col) {
        const a=n-cols-2,b=n-cols-1,c=n-1;
        if (side===1) indices.push(a,c,b,b,c,n);
        else indices.push(a,b,c,b,n,c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(indices);g.setAttribute('position',pos);g.setAttribute('color',colors);g.setAttribute('uv',uv);
    const mesh=new THREE.Mesh(g,linen);
    mesh.name='linen/draw/'+room;
    mesh.position.set(x0,y,z);
    mesh.receiveShadow=true;
    parent.add(mesh);
    let last=-1, drift=0;
    return (v:number) => {
      if (last===v) return;
      if(last>=0)drift+=(Math.sign(v-last)-drift)*Math.min(1,Math.abs(v-last)*10);
      last=v;
      n=0;
      const gather=Math.min(.222,width*.185);
      for(const side of [1,-1]) for(let r=0;r<=rows;r++) {
        const fall=stations[r];
        const lag=Math.sin(v*Math.PI)*fall*fall*.045*drift;
        const span=gather+(width-gather+.009)*v-lag;
        const depth=(.015+.036*Math.min(1,fall/.12)+.016*fall)*(1-.28*v);
        for(let col=0;col<=cols;col++,n++){
          const u=uv.getX(n)/bolt;
          const edge=(side===1 ? 0 : 2*width)+side*u*span;
          pos.setX(n,edge);
          pos.setZ(n,relief[n]*depth+inward*.011*fall+side*.011*u**5);
        }
      }
      pos.needsUpdate=true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
    };
  });
  return (state?:VillaCurtains) => panels.forEach((draw,i)=>draw(state?.shade[bays[i][0]] ?? 0));
}
