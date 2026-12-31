import { smoothStock } from './villaGeometryAssembly.js';
import * as THREE from 'three';
import { type Point } from './villaFurnitureForms.js';
import { bearing } from './villaDeepMattress.js';

const smooth=THREE.MathUtils.smoothstep;
const bell=(v:number)=>Math.exp(-v*v);
const mix=THREE.MathUtils.lerp;
const widthWing=.365;
const baseZ=1.25;
const threadStart=.603;
/** Three zones in the casing: a broad bed against the mattress, a light
 * pressure basin and flatter bias-cut corners caught into the cord. */
export function envelope(x:number,z:number,width:number,guest:boolean){
  const half=width*.5;
  const edge=1-Math.max(Math.abs(x),Math.abs(z)),up=Math.max(0,(1-x*x)*(1-z*z));
  const radius=guest?.055:.067;
  const dx=Math.max(0,1-(1-Math.abs(x))*half/radius),dz=Math.max(0,1-(1-Math.abs(z))*widthWing/radius);
  const rollX=Math.sign(x)*radius*dx*(Math.sqrt(1-.5*dz*dz)-1);
  const rollZ=Math.sign(z)*radius*dz*(Math.sqrt(1-.5*dx*dx)-1);
  const u=x+rollX/half,v=z+rollZ/widthWing,a=Math.abs(u),b=Math.abs(v);
  const ear=(a*b)**3;
  const phase=guest?1.482:.264;
  const pull=guest?.004:.008;
  const draw=pull*Math.sin(3.16*u+.972*v+phase);
  const tip=.0022*Math.cos(12.66*u+6.1*v+phase)*a**3;
  const X=half*u*(1-.024*v*v+.030*ear)+.0018*b*b*Math.sin(11*u+2.78*v+phase)
    +draw*(1-a)*b+.0018*a**6*Math.sin(11*v+phase);
  const Z=baseZ+widthWing*v*(1-.037*u*u+.049*ear)+draw*.638*a+.0019*b**6*Math.sin(13.5*u+phase);
  const seam=.868+.035*ear+.0094*Math.sin(4.37*u+.734*v+phase)*b*b+
    .0043*Math.sin(5.21*v+1.29*u)*a+.0064*u*v+tip;
  const tension=Math.pow(up,guest?.478:.508);
  const brow=guest?.0062*bell(u/.46)*bell(v/.55):
    .028*bell((u-.207)/.312)*bell((v-.126)/.393)+.0091*bell((u+.35)/.275)*bell((v+.203)/.326);
  const bend=.0048*Math.sin(4.08*u-2.125*v+phase)*tension;
  const gathered=(i:number,h:number,tilt:number,t:number)=>{
    const offset=i-t-tilt*(1-h)+.024*Math.sin(h*12+phase+5*t);
    const span=.032+.056*(1-h);
    return (bell((offset+.060)/(.87*span))*.624+bell((offset-.066)/span)*.434-bell(offset/span))*
      bell((h-.853)/.20);
  };
  const pleat=gathered(u,b,.362*v,-.653)+gathered(u,b,-.247*v,.732)
    +.615*gathered(v,a,.37*u,-.58)+.674*gathered(v,a,-.251*u,.427);
  const ridge=(guest?.0062:.0098)*pleat*smooth(edge,.0,.078);
  const pullback=.0036*Math.sin(38*v+7.2*u+phase)*bell((a-.846)/.141)*smooth(edge,.002,.088);
  const height=(guest?1.061:1.066)-brow+bend;
  const top=mix(seam+.0021,height,tension)+ridge+pullback;
  const support=bearing(X,Z,guest?2.1:2.55,guest)+.00032;
  const depression=smooth(1-Math.sqrt(up),.157,1);
  const bottom=mix(support,seam-.0021,depression**1.282);
  const dye=1+.029*Math.sin(4.45*u+2.85*v+phase)*b-.088*bell(edge/.03)-.078*bell((u-threadStart)/.029)
    +2.75*ridge-.063*(brow/.03);
  return {X,Z,top,bottom,seam,dye};
}

function cuts(fine:boolean){
  const span=(n:number)=>Array.from({length:n+1},(_,j)=>-Math.cos(j*Math.PI/n));
  const strip=[threadStart,.608,.614,.624,.643,.665,.678,.687,.698,.712,.724,.733];
  const columns=span(fine?88:60).filter(x=>strip.every(q=>Math.abs(q-x)>.0044)).concat(strip).sort((a,b)=>a-b);
  return {columns,rows:span(fine?66:48)};
}

export function pillowCover(width:number,guest:boolean,fine:boolean){
  const {columns,rows}=cuts(fine);
  const layout=rows.flatMap(v=>columns.map(u=>envelope(u,v,width,guest)));
  let read=0;
  const color:number[]=[];
  const {g:piece,edges}=caseShell(columns,rows,width,color,(_u,_v,under):Point=>{
    const p=layout[read++%layout.length];
    color.push(p.dye,p.dye,p.dye);
    return [p.X,under?p.bottom:p.top,p.Z];
  });
  return {piece,edges,layout,columns,rows};
}

/** Bias the corner diagonal along the pulled ear, not across its tip.
 * The turned edges have their own normals and a chart measured around
 * the perimeter. This keeps both faces of the free fold distinct. */
function caseShell(columns:number[],rows:number[],width:number,dye:number[],
                   point:(u:number,v:number,under:boolean)=>Point){
  const nx=columns.length,nz=rows.length,count=nx*nz;
  const xyz:number[]=[],uv:number[]=[],indices:number[]=[],edges:number[]=[];
  for(const under of [false,true])rows.forEach((v,j)=>columns.forEach((u,i)=>{
    xyz.push(...point(u,v,under));
    uv.push(width*.5*(u+1),widthWing*(v+1));
    if(i===nx-1||j===nz-1)return;
    const a=j*nx+i+(under?count:0),b=a+nx;
    const flip=(i===0&&j===0)||(i===nx-2&&j===nz-2);
    if(flip){
      if(under)indices.push(a,a+1,b+1,b+1,b,a);
      else indices.push(a,b+1,a+1,b+1,a,b);
    }else if(under)indices.push(a,a+1,b,a+1,b+1,b);
    else indices.push(a,b,a+1,a+1,b,b+1);
  }));
  for(let x=0;x<nx;x++)edges.push(x);
  for(let j=1;j<nz;j++)edges.push(j*nx+nx-1);
  for(let x=nx-2;x>=0;x--)edges.push((nz-1)*nx+x);
  for(let j=nz-2;j>=1;j--)edges.push(j*nx);
  let arc=0;
  const top=new THREE.Vector3(),previous=top.clone();
  edges.forEach((j,i)=>{
    top.fromArray(xyz,j*3);
    if(i)arc+=top.distanceTo(previous);
    previous.copy(top);
    const a=xyz.length/3;
    for(const k of [j,j+count]){
      xyz.push(xyz[k*3],xyz[k*3+1],xyz[k*3+2]);
      dye.push(dye[k*3],dye[k*3+1],dye[k*3+2]);
      uv.push(arc,top.y-xyz[k*3+1]);
    }
    if(i){indices.push(a-2,a,a+1,a-2,a+1,a-1);}
  });
  const end=xyz.length/3,start=2*count;
  const first=new THREE.Vector3().fromArray(xyz,start*3);
  arc+=first.distanceTo(previous);
  xyz.push(...xyz.slice(start*3,start*3+6));dye.push(...dye.slice(start*3,start*3+6));
  uv.push(arc,0,arc,uv[start*2+3]);
  indices.push(end-2,end,end+1,end-2,end+1,end-1);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(dye,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);smoothStock(g);
  const n=g.getAttribute('normal');
  for(let i=0;i<2;i++){
    const m=first.fromBufferAttribute(n,start+i).add(top.fromBufferAttribute(n,end+i)).normalize();
    for(const k of [start+i,end+i])n.setXYZ(k,m.x,m.y,m.z);
  }
  return {g,edges};
}

type Cover=ReturnType<typeof pillowCover>;

/** Closed tubular piping with one longitudinal seam. An upright reference
 * keeps the cord from rotating as it traverses the four lifted ears. */
export function coverCord({layout,edges}:Cover,fine:boolean){
  const rail=edges.map(k=>{
    const v=layout[k];return new THREE.Vector3(v.X,v.seam,v.Z);
  });
  const facets=fine?14:7,r=.00358;
  const pos:number[]=[],normal:number[]=[],index:number[]=[],uv:number[]=[];
  const axis=new THREE.Vector3(0,1,0);
  let run=0;
  const count=rail.length;
  for(let i=0;i<=count;i++){
    const p=rail[i%count],previous=rail[(i+count-1)%count],next=rail[(i+1)%count];
    const d=p.clone().sub(previous).normalize().add(next.clone().sub(p).normalize()).normalize();
    const u=axis.clone().cross(d).normalize(),v=d.clone().cross(u);
    if(i)run+=p.distanceTo(previous);
    for(let j=0;j<=facets;j++){
      const angle=j*2*Math.PI/facets;
      const n=u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle));
      pos.push(p.x+r*n.x,p.y+r*n.y,p.z+r*n.z);
      normal.push(n.x,n.y,n.z);uv.push(run,angle*r);
      if(i&&j){
        const a=(i-1)*(facets+1)+j-1,b=a+facets+1;
        index.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  return g;
}

/** An envelope opening. The casing turns under at the free edge; the
 * closure tapers into the solid welt. The cut shares every triangle with
 * the underlying cover so even the underside of the lip is supported. */
export function tuckedFlap({layout,columns,rows}:Cover,width:number){
  const from=columns.indexOf(threadStart);
  const us=columns.slice(from),dye:number[]=[];
  let k=0;
  const {g}=caseShell(us,rows,width,dye,(u,v,under):Point=>{
    const i=k++%(us.length*rows.length);
    const j=columns.length*Math.floor(i/us.length)+from+i%us.length;
    const {X,Z,top}=layout[j];
    const press=smooth(1-Math.max(u,Math.abs(v)),0,.135);
    const roll=bell((u-.614)/.014);
    const ribbons=bell((u-.678)/.006)+bell((u-.712)/.007);
    const lay=.0027+.0041*roll+.0013*ribbons-.001*bell((u-.643)/.008)+.00036*Math.cos(7.6*v);
    const h=under?.00052:.00136+press*lay;
    const tone=(under?.71:1)-.143*bell((u-.643)/.011)-.054*roll;
    dye.push(tone+.055*ribbons,tone+.068*ribbons,tone+.042*ribbons);
    return [X,top+h,Z];
  });
  return g;
}
