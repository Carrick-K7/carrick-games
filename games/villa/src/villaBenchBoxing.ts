import * as THREE from 'three';
import { turn, type Point } from './villaFurnitureForms.js';

const seatHeight=.528;
const lip=.498, radius=.071;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const ease=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};
const buttonRadius=.0107;

function stations(half:number,pulls:number[],fine:boolean){
  const values=new Set<number>([0]);
  // Keep the top loops and the boxing in register at the turned corners.
  for(const side of [-1,1])for(const iv of [0,.0018,.0053,.0104,.017,.025,.034,.044,.056,radius])
    values.add(side*(half-iv));
  const n=Math.ceil((half-radius)/(fine?.021:.050));
  for(let i=1-n;i<n;i++)values.add((half-radius)*i/n);
  // Edge loops around the tuft necks carry the tension into the field.
  for(const x of pulls)for(const side of [-1,1]){
    for(const iv of fine?[0,.005,.009,.012,.016,.022,.030,.043,.059,.079]:[0,.009,.014,.028,.055]){
      const k=x+side*iv;
      for(const old of values)if(Math.abs(old-k)<.0025)values.delete(old);
      values.add(k);
    }
  }
  return [...values].sort((a,b)=>a-b);
}

export function benchButtons(w:number,guest:boolean){
  const count=guest?4:3;
  return Array.from({length:count},(_,j)=>w*((j+.5)/count-.5)*.869);
}

export function coveredButton(fine:boolean,x:number){
  const g=turn([[0,0],[.0066,0],[.0082,.00087],[.0094,.00251],[.0102,.003],
    [buttonRadius,.00385],[.01037,.00465],[.00984,.0051],[.0088,.00557],
    [.0061,.00614],[.0036,.00636],[0,.00643]],fine?36:12);
  const p=g.getAttribute('position'),uv=g.getAttribute('uv');
  const tint=[];
  for(let i=0;i<p.count;i++){
    const a=p.getX(i),v=p.getY(i),b=p.getZ(i);
    uv.setXY(i,a+x,b+.89);
    const tone=.42+.47*ease(v/.0055);
    tint.push(tone,tone,tone);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
  return g.translate(x,seatHeight-.0151,0);
}

/** The quiet bench uses a single length of cloth. Fold the corners
 * into a quadrant, then pull the top down around the covered buttons.
 * Both spacings share the outer seam at the exact height of the cord. */
export function benchBoxing(w:number,d:number,fine:boolean,guest:boolean,seed:number){
  const anchors=benchButtons(w,guest);
  const a=w/2-.018,b=d/2-.014;
  const xs=stations(a,anchors,fine),zs=stations(b,[0],fine);
  const nx=xs.length,nz=zs.length;
  const points:Point[]=[],tex:number[]=[],tint:number[]=[],indices:number[]=[];
  const add=(p:Point,u:number,v:number,t:number)=>{
    tex.push(u,v);
    tint.push(t,t,t);
    return points.push(p)-1;
  };
  for(const [j,v] of zs.entries())for(const [i,u] of xs.entries()){
    const du=clamp(1-(a-Math.abs(u))/radius),dv=clamp(1-(b-Math.abs(v))/radius);
    const x=u+Math.sign(u)*du*radius*(Math.sqrt(1-.5*dv*dv)-1);
    const z=v+Math.sign(v)*dv*radius*(Math.sqrt(1-.5*du*du)-1);
    const rim=Math.sqrt(Math.max(0,1-du**5))*Math.sqrt(Math.max(0,1-dv**5));
    const soft=1-ease(Math.hypot(Math.abs(z)/b,Math.abs(x)/a)-.54);
    let y=lip+rim*(seatHeight-lip-.0021*(1-soft)+.00084*Math.sin(x*26+seed)*Math.sin(43*z));
    let tone=.94+.06*rim;
    for(const [k,centre] of anchors.entries()){
      const dx=x-centre,r=Math.hypot(dx,z);
      if(r>.147)continue;
      const weight=1-ease((r-.067)/.08);
      const fan=7*Math.atan2(z,dx)+seed+k*2.41+8.56*r;
      const tuck=(.5+.5*Math.cos(fan))**3;
      const slope=1-ease((r-.009)/.073);
      const pull=.0124*slope+.0019*tuck*weight*ease((r-.009)/.009)*(1-ease((r-.023)/.066));
      y=THREE.MathUtils.lerp(y,seatHeight-pull,weight);
      tone-=.24*slope+.15*tuck*weight;
    }
    const id=add([x,y,z],x,z,tone);
    if(i&&j)indices.push(id-nx-1,id-1,id,id-nx-1,id,id-nx);
  }
  // Walk clockwise on the sewing pattern. The same wire is used by
  // the existing seat mill to lay a cord and individual lockstitches.
  const rim:number[]=[];
  for(let i=0;i<nx;i++)rim.push(i);
  for(let i=1;i<nz;i++)rim.push(i*nx+nx-1);
  for(let i=nx-2;i>=0;i--)rim.push(nx*(nz-1)+i);
  for(let i=nz-2;i>0;i--)rim.push(nx*i);
  const wire=rim.map(i=>points[i]);
  const run=[0];
  const corners=wire.map(([x,,z],i)=>{
    const next=wire[(i+1)%wire.length];
    run.push(run[i]+Math.hypot(next[0]-x,next[2]-z));
    return new THREE.Vector2(Math.sign(x)*Math.max(0,Math.abs(x)-(a-radius)),
      Math.sign(z)*Math.max(0,Math.abs(z)-(b-radius))).normalize();
  });
  const profile=[
    [lip,0,.66],[.494,-.002,.42],[.4922,-.0022,.54],[.490,-.00074,.81],
    [.481,.0019,.93],[.462,.0032,.946],[.431,.0035,.92],[.414,.0027,.86],
    [.404,.0003,.77],[.397,-.004,.68],[.392,-.010,.64],[.3897,-.017,.59],[.389,-.027,.55]
  ];
  let prior:number[]=[];
  for(const [level,[y,r,tone]]of profile.entries()){
    const row=[];
    for(let i=0;i<=wire.length;i++){
      const j=i%wire.length,q=wire[j],n=corners[j];
      const give= Math.sin(run[j]*36.31+seed)*.00116+Math.sin(run[j]*71.17+seed)*.00049;
      const dr=r+give*ease((y-.389)/.03)*ease((.49-y)/.026);
      const k=add([q[0]+dr*n.x,y,q[2]+dr*n.y],run[i],y,tone);
      if(level&&i)indices.push(prior[i-1],prior[i],k,prior[i-1],k,k-1);
      row.push(k);
    }
    prior=row;
  }
  const base=add([0,.389,0],0,0,.72);
  for(let i=0;i<wire.length;i++){
    const [x,y,z]=points[prior[i]];
    add([x,y,z],x,z,.64);
  }
  for(let i=0;i<wire.length;i++)indices.push(base,base+i+1,base+1+(i+1)%wire.length);
  const g=new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  g.computeVertexNormals();
  // The knot row follows the paid-out edge, independent of the very
  // small intervals needed by the curved boxing and the tuft controls.
  const circumference=run[wire.length],knots=Math.round(circumference/.00775);
  let at=0;
  g.userData.upholsteryCord=Array.from({length:knots},(_,i):Point=>{
    const s=circumference*i/knots;
    while(run[at+1]<s)at++;
    const u=(s-run[at])/(run[at+1]-run[at]);
    const a=wire[at],b=wire[(at+1)%wire.length];
    return [THREE.MathUtils.lerp(a[0],b[0],u),lip,THREE.MathUtils.lerp(a[2],b[2],u)];
  });
  return g;
}
