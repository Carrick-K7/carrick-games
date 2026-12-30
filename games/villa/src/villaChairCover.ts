import * as THREE from 'three';
import { loft, type Point, type Ring } from './villaFurnitureForms.js';

export type ChairPattern='spindle'|'ladder'|'desk'|'reading'|'rush-stool';
export const chairTop=(pattern:ChairPattern)=>pattern==='rush-stool'?.713:.451;

/** A relieved boxing strip and a separately cut crown. Pull the rear
 * corners in to leave a finger gap at the shoulders of both rear posts.
 * The fabric terminates on the level rebate, ahead of the two splats. */
export function boxedSeat(pattern:ChairPattern,near:boolean,seed:number){
  const stool=pattern==='rush-stool',arm=pattern==='reading';
  // The two piped seats keep one in every two arc samples on the
  // distant profile. Sample the full-depth bead and its roll as well.
  const tailored=arm||pattern==='ladder';
  const n=near?112:tailored?56:40,top=chairTop(pattern);
  const w=stool?.237:arm?.255:.283, d=stool?.220:.224;
  const zc=stool?0:-.049,h=stool?.065:arm?.095:pattern==='desk'?.078:.084;
  const power=arm?.61:stool?.48:.43;
  const rings:Ring[]=[],tints:number[]=[];
  const bearing=(phi:number)=>{
    const s=Math.sin(phi),c=Math.cos(phi);
    const u=Math.sign(c)*Math.abs(c)**power,v=Math.sign(s)*Math.abs(s)**power;
    return [w*u*(1-.051*v-.051*v*v),zc+d*v-.0034*u*u];
  };
  // Use approximately equal arc intervals on the long faces as well
  // as the radii. Otherwise a superellipse leaves sparse seam samples.
  const steps=2048;
  const path=[0];
  for(let i=0;i<steps;i++){
    const [x,z]=bearing(-2*Math.PI*i/steps),[xx,zz]=bearing(-2*Math.PI*(i+1)/steps);
    path.push(path[i]+Math.hypot(xx-x,zz-z));
  }
  const loop:number[][]=[];
  for(let i=0,j=0;i<n;i++){
    const arc=path[steps]*i/n;
    while(path[j+1]<arc)j++;
    loop.push(bearing(-2*Math.PI*(j+(arc-path[j])/(path[j+1]-path[j]))/steps));
  }
  const plain=[[.887,0,.61],[.953,.04,.82],[.989,.126,.97],[1,.36,1],
    [.992,.594,.93],[.981,.661,.75],[.985,.675,.57],[.994,.685,.81],
    [1,.713,1.06],[.998,.737,1.1],[.990,.757,.94],[.974,.77,.68],[.969,.782,.85]];
  const courses=tailored?[0,1,2,3,5,6,8,10,12]:[0,2,3,5,8,12];
  for(const [j,[s,l,shade]] of plain.entries()){
    if(!near&&!courses.includes(j))continue;
    rings.push(loop.map(([x,z],i):Point=>{
      const relax=Math.sin(38*Math.PI*i/n+seed)*Math.cos(12*Math.PI*i/n+1.31*seed);
      const slack=(.00066+.00038*Math.sin(i*2*Math.PI/n))*relax;
      const size=s+slack*(l>.4?.71:1.27);
      return [x*size,top+l*(h+slack),zc+(z-zc)*size];
    }));
    tints.push(shade);
  }
  const boxing=rings.length-1;
  const seam=near&&tailored?rings[8].slice().reverse():null;
  // A single shaped panel. Allow a slight dip and two restrained puckers
  // in the filled corners without pulling open the piped seam.
  const spread=pattern==='desk'?.184:arm?.216:.154;
  const press=(u:number,v:number)=>Math.exp(-u*u-v*v);
  const stations=near?[.962,.945,.915,.87,.82,.76,.70,.63,.55,.47,.39,.31,.23,.16,.09,.043]:
    tailored?[.945,.87,.82,.76,.63,.47,.31,.16,.043]:[.92,.78,.60,.39,.18,.06];
  for(const s of stations){
    rings.push(loop.map(([px,pz]):Point=>{
      const u=s*px/w,v=s*(pz-zc)/d;
      const edge=.969-s;
      const shoulder=1-Math.exp(-edge*17);
      const rise=.782+.241*shoulder;
      const dish=spread*press((u-.061*Math.sin(seed))/.55,(v-.09)/.52);
      const dart=.078*press((Math.abs(u)-.79)/.084,(v-.71+.056*Math.sin(seed+u))/.22);
      const tuck=.008*Math.sin(72*u+16*v+seed)*press((Math.abs(u)-.65)/.26,(v+.88)/.17);
      return [w*u,top+h*(rise-shoulder*(dish+dart+tuck+.013*v)),zc+d*v];
    }));
    tints.push(Math.min(1,.878+(.969-s)*1.94));
  }
  const g=loft(rings),skin=g.toNonIndexed(),uv=skin.getAttribute('uv');
  const pos=skin.getAttribute('position'),color=new Float32Array(pos.count*3);
  const side=(rings.length-1)*n*6;
  for(let j=0;j<pos.count;j++){
    const id=g.index!.getX(j),row=Math.floor(id/n),point=id%n;
    const shade=j<side?tints[row]:j<side+n*3?.61:1;
    color.fill(shade,3*j,3*(j+1));
    if(j<boxing*n*6){
      const u=point===0&&Math.floor(j/6)%n===n-1?1:point/n;
      uv.setXY(j,path[steps]*u,pos.getY(j)-top);
    }else uv.setXY(j,pos.getX(j),pos.getZ(j));
  }
  g.dispose();
  skin.setAttribute('color',new THREE.BufferAttribute(color,3));
  if(seam)skin.userData.upholsteryCord=seam;
  return skin;
}
