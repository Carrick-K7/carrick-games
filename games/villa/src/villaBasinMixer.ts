import * as THREE from 'three';
import { MIXER_DIES } from './villaSpindleDies.js';
import { formedTube } from './villaFittingGeometry.js';
import type { BathFire } from './villaBathFires.js';
import type { PutSurface } from './villaFurnitureForms.js';
import type { VillaCloseStock } from './villaCloseStock.js';

// Axial dimensions, measured from the stone in each room. The valve
// travels along X. The outlet faces down, at the end of the second bend.
export const MIXER_GAUGE = {
  suite:{rise:.88, mounting:-.294, reach:.196, height:.294, crown:.368, axis:.077, scale:1},
  east:{rise:.94, mounting:-.306, reach:.180, height:.326, crown:.369, axis:.096, scale:1.12},
} as const;

type Blank=keyof typeof MIXER_DIES;
type Station=[number,number,number,number]; // Z, Y, dZ, dY
type Course=(u:number)=>Station;
const tau=Math.PI*2;

/** Preserve only the seating faces and through bore beyond the subpixel
 * distance. Combine the lower sleeve and spigot in the distant profile. */
const turned:Record<Blank,number[][]>={
  body:[[13,0],[36,0],[36,9],[25,14],[25,106],[16,123],[13,123],[13,0]],
  swan:[[13,105],[18,105],[18,111],[21.8,111],[21.8,116],[16,123],[13,123],[13,105]],
  outlet:[[12,0],[19,0],[19,10],[16,13],[13,13],[12,0]],
  spindle:[[5,17],[14,17],[19,25],[18.5,46],[14,52],[5,52],[5,17]],
  ferrule:[[9.2,.75],[12.29,.75],[12.29,5.2],[9.2,5.2],[9.2,.75]],
};

function grid(columns:number,rows:number){
  const count=(columns+1)*rows;
  const p=new Float32Array(count*3),n=new Float32Array(p.length),uv=new Float32Array(2*count);
  const ids:number[]=[];
  function seam(a:number,b:number,reverse=false){
    for(let i=0;i<columns;i++){
      const j=a*(columns+1)+i,k=b*(columns+1)+i;
      if(reverse)ids.push(j,j+1,k,k,j+1,k+1);
      else ids.push(j,k,j+1,k,k+1,j+1);
    }
  }
  function end(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(p,3));
    g.setAttribute('normal',new THREE.BufferAttribute(n,3));
    g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    g.setIndex(ids);
    g.userData.machined=true;
    return g;
  }
  return {p,n,uv,seam,end};
}

/** Metal brush follows the lathe on turned parts. The closure uses
 * coincident endpoints with identical normals, offset by one wrap. */
export function turnMixer(key:Blank,fine:boolean){
  const profile=fine?MIXER_DIES[key].profile:turned[key];
  const N=fine?(key==='body'?96:64):(key==='body'?10:8);
  const F=profile.length-1;
  const {p,n,uv,seam,end}=grid(N,F+1);
  let along=0;
  for(let j=0;j<=F;j++){
    const [r,y]=profile[j];
    const [r0,y0]=profile[(j+F-1)%F],[r2,y2]=profile[(j+1)%F];
    const a=Math.hypot(r-r0,y-y0),b=Math.hypot(r2-r,y2-y);
    const nx=(y-y0)/a+(y2-y)/b,ny=(r0-r)/a+(r-r2)/b;
    const d=Math.hypot(nx,ny);
    if(j)along+=a;
    for(let i=0;i<=N;i++){
      const t=tau*(i%N)/N,c=Math.cos(t),s=Math.sin(t),index=(N+1)*j+i;
      p.set([.001*r*c,.001*y,.001*r*s],index*3);
      n.set([nx*c/d,ny/d,nx*s/d],index*3);
      uv.set([i/N,along/218],index*2);
    }
    if(j)seam(j-1,j);
  }
  return end();
}

function bendPath(side:BathFire,fine:boolean){
  const {crown,reach,height}=MIXER_GAUGE[side],trace:Station[]=[];
  const first=side==='suite'?.098:.064,last=side==='suite'?.098:.030;
  const h1=crown-(side==='suite'?.082:first),h2=height+.013;
  const add=(fn:Course,steps:number)=>{
    for(let i=1;i<=steps;i++)trace.push(fn(i/steps));
  };
  trace.push([0,.123,0,1],[0,h1,0,1]);
  add(t=>{
    const a=Math.PI*.5*t,s=Math.sin(a),c=Math.cos(a);
    return [first*(1-c),h1+(crown-h1)*s,first*s,(crown-h1)*c];
  },fine?32:3);
  if(side==='east')trace.push([reach-last,crown,1,0]);
  add(t=>{
    const a=Math.PI*.5*t,s=Math.sin(a),c=Math.cos(a);
    return [reach-last+last*s,crown-(crown-h2)*(1-c),last*c,-(crown-h2)*s];
  },fine?32:3);
  return trace;
}

/** Both principal radii of curvature exceed the 16 mm outer radius.
 * Carry the inner return around the same centreline. Keep rolled lips
 * on the neighbouring turned parts, not on the longitudinal tube chart. */
export function mixerBow(side:BathFire,fine:boolean){
  const path=bendPath(side,fine),L=path.length,N=fine?48:8;
  const {p,n,uv,seam,end}=grid(N,2*L+4);
  let run=0;
  for(const [j,[z,y,dz,dy]]of path.entries()){
    const mag=Math.hypot(dz,dy),u=dy/mag,v=dz/mag;
    if(j)run+=Math.hypot(z-path[j-1][0],y-path[j-1][1]);
    for(const h of [0,1]){
      const r=h?.013:.016,sign=h?-1:1;
      const row=j+h*L;
      for(let i=0;i<=N;i++){
        const t=tau*(i%N)/N,a=Math.cos(t),b=Math.sin(t),idx=row*(N+1)+i;
        const x=r*a,Y=y-r*b*v,Z=z+r*b*u;
        p.set([x,Y,Z],idx*3);n.set([a*sign,-b*v*sign,b*u*sign],idx*3);
        uv.set([run/.42,i/N],idx*2);
        if(j===0||j===L-1){
          const base=2*L+(j===0?0:2),k=(base+h)*(N+1)+i,s=j===0?-1:1;
          p.set([x,Y,Z],3*k);n.set([0,s*u,s*v],3*k);uv.set([x/.2,r*b/.2],2*k);
        }
      }
      if(j)seam(row-1,row,!!h);
    }
  }
  seam(2*L,2*L+1,true);
  seam(2*L+2,2*L+3);
  return end();
}

/** Keep the mill chart continuous over the swept bends. Unturned metal
 * parts use their own local projection, before rotating and placing them. */
export function markMetal(g:THREE.BufferGeometry, tint?:number){
  if(tint!==undefined)g.userData.nickelDye=tint;
  if(g.userData.machined)return g;
  const p=g.getAttribute('position');
  if(!g.getAttribute('normal'))g.computeVertexNormals();
  const n=g.getAttribute('normal'),uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const a=Math.abs(n.getX(i)),b=Math.abs(n.getY(i)),c=Math.abs(n.getZ(i));
    uv[i*2]=(a>b&&a>c?z:x)/.42;
    uv[i*2+1]=(b>a&&b>c?z:y)/.218;
  }
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  return g;
}

export function valveKey(side:BathFire,fine:boolean){
  const h=MIXER_GAUGE[side].axis;
  const rise=side==='suite'?0:.009;
  const base=(p:number)=>p+rise;
  return formedTube([
    [.042,h+.01,0,.0072,.008],[.043,h+.022,.002,.007,.0066],
    [.044,h+.032,.005,.006,.006],[.046,h+base(.066),.017,.0051,.0058],
    [.048,h+base(.102),.031,.0059,.0065],
    [.048,h+base(.105),.031,.0052,.0058],[.048,h+base(.107),.031,.0033,.0037],
  ],fine?36:6,0,[1,0,0]);
}

export function sinkMixer(put:PutSurface, side:BathFire, nickel:THREE.Material,
  x:number, detail?:VillaCloseStock){
  const {rise,mounting,height,reach,axis,scale}=MIXER_GAUGE[side];
  const add=(g:THREE.BufferGeometry,y=0,z=0,dx=0,rx=0,rz=0,tint?:number)=>
    put(markMetal(g,tint),nickel,x+dx,rise+y,mounting+z,rx,0,rz);
  function cut(fine:boolean){
    // Widen the east foot and taper to the common 32 mm neck. The
    // cartridge and aerator can be exchanged without changing the nozzle.
    const foot=turnMixer('body',fine);
    if(scale!==1){
      const p=foot.getAttribute('position'),n=foot.getAttribute('normal');
      const normal=new THREE.Vector3();
      for(let i=0;i<p.count;i++){
        const f=1+(scale-1)*(1-THREE.MathUtils.smoothstep(p.getY(i),.012,.058));
        const t=THREE.MathUtils.clamp((p.getY(i)-.012)/.046,0,1);
        const ds=-6*t*(1-t)*(scale-1)/.046;
        normal.set(n.getX(i)/f,n.getY(i)-ds*(n.getX(i)*p.getX(i)+n.getZ(i)*p.getZ(i))/f,n.getZ(i)/f).normalize();
        n.setXYZ(i,normal.x,normal.y,normal.z);
        p.setXYZ(i,p.getX(i)*f,p.getY(i),p.getZ(i)*f);
      }
    }
    add(foot);
    if(fine)add(turnMixer('swan',true));
    add(mixerBow(side,fine));
    add(turnMixer('outlet',fine),height,reach);
    add(turnMixer('spindle',fine),axis,0,0,0,-Math.PI/2);
    add(valveKey(side,fine));
    add(new THREE.CylinderGeometry(.0086,.0086,.0028,fine?56:8),
      axis,0,.051,0,-Math.PI/2,0xd2d5ce);
    if(!fine)return;
    // Two enamel dots on the front index. The annular grid has a
    // real clear centre and three radial rows of through passages.
    for(const sign of [-1,1])
      add(new THREE.CylinderGeometry(.00185,.00192,.00049,28),
        axis,.0041*sign,.05249,0,-Math.PI/2,sign<0?0x762918:0x143d64);
    add(turnMixer('ferrule',true),height,reach,0,0,0,0x5a605f);
    for(const r of [.0021,.0046,.0073])
      add(new THREE.TorusGeometry(r,.00034,8,48),height+.0033,reach,0,Math.PI/2,0,0x393b38);
    for(let j=0;j<14;j++){
      const angle=j*tau/14;
      const web=new THREE.CylinderGeometry(.00026,.00026,.00794,8);
      web.rotateZ(-Math.PI/2).translate(.00587,0,0).rotateY(angle);
      add(web,height+.00354,reach,0,0,0,0x484c4c);
    }
    // Incised shadow joint under the moving collar.
    add(new THREE.TorusGeometry(.02394,.00027,10,80),
      .09075,0,0,Math.PI/2,0,0x24211d);
  }
  if(detail)detail.model(()=>cut(false),()=>cut(true));else cut(false);
}
