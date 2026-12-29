import * as THREE from 'three';
import { BED_CUTS } from './villaBedCuts.js';
import { casting,turn } from './villaFurnitureForms.js';

type Corner=readonly [inset:number,depth:number,full:number];
type Bearing=readonly [x:number,y:number,nx:number,ny:number];
export type Side='master'|'guest';
export const bedHalf=(room:Side)=>room==='guest'?1.2:1.425;
export const bedWall=1.832;

export function shoulder(room:Side,fine:boolean){
  const half=bedHalf(room),r=.119,cy=.14+r;
  const spine:Bearing[]=[[-half,cy,1,0]];
  for(const [x,y,nx,ny,keep] of BED_CUTS[room])if(fine||keep)spine.push([x*.001,y*.001,nx,ny]);
  // Crossing the centre cap only once avoids a sliver at the apex.
  for(let j=spine.length-2;j>=0;j--){
    const [x,y,nx,ny]=spine[j];spine.push([-x,y,-nx,ny]);
  }
  const steps=fine?20:7;
  for(const dir of [1,-1])for(let j=dir===1?1:0;j<=steps;j++){
    const a=-.5*Math.PI*((dir===1?0:1)+j/steps);
    const c=Math.cos(a),s=Math.sin(a);
    spine.push([dir*(half-r)+r*c,cy+r*s,-c,-s]);
  }
  spine[spine.length-1]=spine[0];
  return spine;
}

/** The same normal offsets drive the visible moulding and backing.
 * Use the full pattern for cut heights even when switching tessellation. */
export function crestHeight(room:Side,inset:number){
  const arc=shoulder(room,true).filter(([,y])=>y>=1.453).map(([x,y,nx,ny])=>[x+inset*nx,y+inset*ny]);
  return (x:number)=>{
    let a=0,b=arc.length-1;
    if(x<arc[a][0]||x>arc[b][0])throw Error('Upholstery outside headboard');
    while(b-a>1){const m=(a+b)>>1;if(arc[m][0]>x)b=m;else a=m;}
    return THREE.MathUtils.lerp(arc[a][1],arc[b][1],(x-arc[a][0])/(arc[b][0]-arc[a][0]));
  };
}

export function rearPanel(room:Side,fine:boolean){
  const line=shoulder(room,fine).slice(0,-1).map(([x,y,nx,ny])=>[x+.057*nx,y+.057*ny]);
  return casting(line,.052).translate(0,0,1.886);
}

const unit=(a:Corner,b:Corner)=>new THREE.Vector2(b[0]-a[0],b[1]-a[1]).normalize();
/** Sweep a rebated 57 mm die around the whole canopy with a separate
 * chased brass key. The back window stops against the same inside wall.
 * Grain follows the long member, including the rising reverse curve. */
export function brow(room:Side,part:'brow'|'key',fine:boolean){
  const line=shoulder(room,fine);
  const pattern:readonly Corner[]=BED_CUTS[part].filter(([, ,keep])=>fine||keep);
  const p:number[]=[],uv:number[]=[],n:number[]=[],faces:number[]=[];
  const l=pattern.length-1;
  let across=0;
  for(let j=0;j<l;j++){
    const u=unit(pattern[(j+l-1)%l],pattern[j]),v=unit(pattern[j],pattern[j+1]),w=unit(pattern[j+1],pattern[(j+2)%l]);
    const start=u.dot(v)>.88?u.add(v).normalize():v;
    const stop=w.dot(v)>.88?w.add(v).normalize():v;
    const step=.001*Math.hypot(pattern[j+1][0]-pattern[j][0],pattern[j+1][1]-pattern[j][1]);
    let run=0;
    for(let k=0;k<line.length;k++){
      const [x,y,nx,ny]=line[k];
      if(k)run+=Math.hypot(x-line[k-1][0],y-line[k-1][1]);
      for(let h=0;h<=1;h++){
        const [d,z]=pattern[j+h],t=h?stop:start;
        p.push(x+d*.001*nx,y+d*.001*ny,bedWall+z*.001);
        uv.push(run/1.8+.288,(across+step*h)/.18+.055);
        n.push(t.y*nx,t.y*ny,-t.x);
      }
      if(!k)continue;
      const a=p.length/3-4;
      faces.push(a,a+2,a+3,a,a+3,a+1);
    }
    across+=step;
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
  g.setIndex(faces);return g;
}

export function turnedFoot(part:'ankle'|'band',fine:boolean){
  const rows=BED_CUTS[part].filter(q=>fine||q[2]);
  const g=turn(rows.map(([x,y])=>[x*.001,y*.001]),fine?72:22);
  return g;
}

export function bedRails(part:'rail'|'footline',w:number,d:number,fine:boolean,seed:number){
  // Front face viewed from the foot of the bed. Every groove turns the
  // corner on the mitre. Height and setback are in mm on the drawing.
  const pattern:readonly Corner[]=part==='rail'?BED_CUTS.rail.filter(v=>fine||v[2]):
    [[14.9,3,1],[15.1,2.4,1],[17.4,2.4,1],[17.6,3,1]];
  const p:number[]=[],uv:number[]=[],n:number[]=[],faces:number[]=[];
  let distance=0;
  for(let j=0;j<pattern.length-1;j++){
    const l=j+1,a=pattern[j],b=pattern[l];
    const t=unit(a,b);
    const u=j?unit(pattern[j-1],a):t.clone(),v=l+1<pattern.length?unit(b,pattern[l+1]):t.clone();
    const length=.001*Math.hypot(a[0]-b[0],a[1]-b[1]);
    const k=p.length/3;
    for(const which of [0,1]){
      const [h,z]=pattern[j+which],offset=z*.001;
      const prev=which?v:u,slope=prev.dot(t)>.88?prev.add(t).normalize():t;
      for(const dir of [-1,1]){
        const x=dir*(w*.5-offset);
        p.push(x,.218+h*.001,offset-d/2);
        n.push(0,slope.y,-slope.x);
        uv.push(seed+x/1.8,(distance+length*which)/.18+.32*seed);
      }
    }
    faces.push(k,k+2,k+1,k+1,k+2,k+3);distance+=length;
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setIndex(faces);
  return g;
}
