import * as THREE from 'three';
import { JARS } from './villaMoonJarData.js';

const tau=Math.PI*2;
const palette=[
  [0x315468,0x48738c,0x80adb3,0xb1c8c2], // cloud blue
  [0x335c53,0x507c6a,0x96bba0,0xc3d0ad], // celadon
  [0x394a67,0x536b84,0x87a4b4,0xc2c7bd], // blue-grey
] as const;

/** Closed revolved section. Put the periodic seam at the back, but leave
 * the normals continuous there. The unglazed annulus sits on y=0. */
export function moonJar(id:number,size:number,near=true){
  const mould=JARS[id];
  const crown=mould.findIndex(([,y])=>y===149.8);
  const rings=mould.filter((point,i)=>near || i%2===0 || i<11 || i===crown || i>=mould.length-3 || point[1]>134);
  const n=near?192:64;
  const dye=palette[id].map(c=>new THREE.Color(c));
  const foot=new THREE.Color(0x986947);
  const wet=new THREE.Color(0x263c3f);
  const slip:number[]=[],p:number[]=[],q:number[]=[],rgb:number[]=[],indices:number[]=[];
  const seams:[number,number][]=[];
  const rim=rings.findIndex(([,y])=>y===149.8);
  const start:number[]=[];
  let s=0;
  for(let j=0;j<rings.length;j++){
    const [r,y]=rings[j];
    if(j)s+=Math.hypot(r-rings[j-1][0],y-rings[j-1][1]);
    const inner=j>rim;
    const ease=THREE.MathUtils.smoothstep;
    const dip=ease(y,6,15)*(1-ease(y,123,147));
    const t=ease(y,9,151);
    const row=start[j]=p.length/3;
    for(let i=0;i<(r===0?1:n+1);i++){
      const u=i/n,b=tau*u;
      const turn=b+s*.00024;
      const groove=(.5+.5*Math.cos((id===0?14:id===1?18:12)*turn))**3;
      const shift=(.32*Math.sin(b*(id+2)+id)+.13*Math.cos(4*b+1+s*.04))*ease(r,0,45)*ease(y,6,21);
      // The mean of the cubed cosine lobe is 5/16. Centre it to keep the
      // incised clay and displaced shoulders in balance on all three wheels.
      const radius=(r+shift+dip*(5/16-groove)*(inner?.07:.46))*size*.001;
      const height=y+.156*Math.sin(3*b+id)*ease(y,111,148);
      p.push(radius*Math.cos(b),height*size*.001,-radius*Math.sin(b));
      const color=dye[0].clone().lerp(dye[1],ease(r,36,94))
        .lerp(dye[2],.46*t+.19*t*t+.17*(1-groove)*dip)
        .lerp(dye[3],ease(y,135,150)*.91);
      if(inner)color.lerp(wet,ease(140-y,0,51)*.73);
      const raw=foot.clone().multiplyScalar(.89+.11*Math.sin(b*4)*ease(r,3,45));
      color.lerp(raw,1-ease(y,5.9,7.46));
      if(r===0)color.copy(inner?wet:foot);
      slip.push(inner?-.87:ease(y,6.6,8.45)*(.82+.18*ease(y,11,39)));
      rgb.push(color.r,color.g,color.b);
      // Three repetitions complete a full revolution.
      q.push(3*u+id*.37,.061+s/214);
    }
    if(r>0)seams.push([row,row+n]);
    if(!j)continue;
    const prev=start[j-1];
    for(let i=0;i<n;i++){
      const a=prev+i,b=row+i;
      if(rings[j-1][0]===0)indices.push(prev,b+1,b);
      else if(r===0)indices.push(a,a+1,row);
      else indices.push(a,a+1,b+1,a,b+1,b);
    }
  }
  const g=new THREE.BufferGeometry();
  for(const [key,data,w]of [['position',p,3],['color',rgb,3],['uv',q,2]] as const)
    g.setAttribute(key,new THREE.Float32BufferAttribute(data,w));
  g.setAttribute('slipHeight',new THREE.Float32BufferAttribute(slip,1));
  g.setIndex(indices);g.computeVertexNormals();
  const normal=g.getAttribute('normal');
  for(const [a,b]of seams){
    const m=new THREE.Vector3().fromBufferAttribute(normal,a).add(new THREE.Vector3().fromBufferAttribute(normal,b)).normalize();
    for(const k of [a,b])normal.setXYZ(k,m.x,m.y,m.z);
  }
  return g;
}
