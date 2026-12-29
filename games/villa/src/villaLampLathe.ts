import * as THREE from 'three';
import { type Profile, turn } from './villaFurnitureForms.js';
import { LAMP_CUTS } from './villaLampCuts.js';

/** Turns in mm on the CAD drawing. The ceramic's neck and the lighting
 * conduit are through-openings. The split vitreous reflector shares its
 * two rims with the metal pressing, down to their sampling positions. */
type Turned=keyof typeof LAMP_CUTS;
type Surface=Turned|'vitreous'|'pressing';
export function lampProfiles(part:Surface,fine:boolean,scale=1){
  const shade=part==='vitreous'||part==='pressing';
  const cut:ReadonlyArray<readonly[number,number,number]>=LAMP_CUTS[shade?'enamel':part];
  const slice=cut.filter(q=>fine||q[2]===1);
  if(shade){
    const boundary=slice.findIndex(q=>q[0]===18&&q[1]===189);
    if(boundary<1)throw Error('Missing neck on the reflector');
    if(part==='vitreous')slice.splice(0,boundary);
    else slice.length=boundary+1;
  }
  return slice.map(([radius,y])=>[radius*scale*.001,y*scale*.001] as [number,number]);
}

export function lampTurn(part:Surface,fine:boolean,scale=1){
  const profile=lampProfiles(part,fine,scale);
  const n=fine?(part==='walnut'||part==='celadon'?72:96):24;
  return latheSurface(profile,n);
}

/** Unwrap by length down the real section, from one radial seam.
 * Use the same tangent at the ends of a closed smooth contour.
 * For a sharp shoulder keep individual normals on its mating faces. */
export function latheSurface(profile:Profile,n:number){
  const g=turn(profile,n);
  const normal=g.getAttribute('normal'),uv=g.getAttribute('uv');
  const p=new THREE.Vector2(),q=new THREE.Vector2();
  let length=0,row=0;
  const lengths:number[]=[];
  for(let i=0;i<profile.length;i++){
    if(i)length+=p.fromArray(profile[i]).distanceTo(q.fromArray(profile[i-1]));
    lengths.push(length);
  }
  const last=profile.length-1;
  for(let i=0;i<=last;i++){
    const count=profile[i][0]?n+1:1;
    for(let j=0;j<count;j++)uv.setY(row+j,lengths[i]/length);
    row+=count;
  }
  if(profile[0][0]===profile[last][0]&&profile[0][1]===profile[last][1]&&profile[0][0]!==0){
    const a=new THREE.Vector3(),b=new THREE.Vector3();
    for(let i=0;i<=n;i++){
      const k=row-n-1+i;
      a.fromBufferAttribute(normal,i);b.fromBufferAttribute(normal,k);
      if(a.dot(b)<.94)continue;
      a.add(b).normalize();
      normal.setXYZ(i,a.x,a.y,a.z);normal.setXYZ(k,a.x,a.y,a.z);
    }
  }
  return g;
}
