import { loft, rectRing, type Point, type Ring } from './villaFurnitureForms.js';
import { YOKES } from './villaYokeProfiles.js';

export type Axis='x'|'y'|'z';
export type Section=readonly [x:number,y:number,z:number,w:number,d:number,r:number];

/** A bent blank has two continuous directions. Unroll the neutral line
 * longitudinally. Split the last facet of each section at its seam so no
 * triangle interpolates across the entire circumference in one arris. */
export function steamCut(axis:Axis,stations:readonly Section[],corners:number,seed:number){
  const rings:Ring[]=[],lengths:number[]=[],girths:number[][]=[];
  let arc=0;
  for(const [i,section] of stations.entries()){
    const [x,y,z,w,d,r]=section;
    const loop=rectRing(w,d,r,0,0,0,corners);
    const ring:Ring=loop.map(([a,,b]):Point=>
      axis==='x'?[x,y-a,z+b]:axis==='y'?[x+a,y,z+b]:[x+a,y-b,z]);
    const around=[0];
    for(let j=0;j<loop.length;j++){
      const p=loop[j],q=loop[(j+1)%loop.length];
      around.push(around[j]+Math.hypot(q[0]-p[0],q[2]-p[2]));
    }
    if(i){
      const prev=stations[i-1];
      arc+=Math.hypot(x-prev[0],y-prev[1],z-prev[2]);
    }
    lengths.push(arc);girths.push(around);rings.push(ring);
  }
  const skin=loft(rings);
  const index=skin.index!,cut=skin.toNonIndexed(),uv=cut.getAttribute('uv');
  const n=rings[0].length,bands=(rings.length-1)*n*6;
  for(let j=0;j<bands;j++){
    const id=index.getX(j),row=Math.floor(id/n),pt=id%n;
    const wrap=pt===0&&Math.floor(j/6)%n===n-1;
    uv.setXY(j,seed+lengths[row]/1.8,.47*seed+girths[row][wrap?n:pt]/.18);
  }
  for(let j=bands;j<uv.count;j++){
    uv.setXY(j,seed+(uv.getX(j)-.5)/.36,seed+(uv.getY(j)-.5)/.18);
  }
  skin.dispose();
  cut.userData.villaFinishCharted=true;
  return cut;
}

export type Crest=keyof typeof YOKES;
export function bentYoke(shape:Crest,close:boolean,seed:number){
  const rails:readonly Section[]=YOKES[shape];
  const stations:Section[]=[];
  for(const [i,[x,y,z,h,d,r]] of rails.entries()){
    if(!close && i!==0 && i!==50 && i!==2 && i!==48 && (i<5||i>45||(i-5)%4!==0))continue;
    stations.push([x*.001,y*.001,z*.001,h*.001,d*.001,r*.001]);
  }
  return steamCut('x',stations,close?5:2,seed);
}

/** Fair a measured rail in the direction in which it was bent. Slopes
 * use the physical separation of stations. Clamp a reversal to zero so
 * the grip never overshoots its tenon or narrows past the edge radius. */
export function fairGrip(stations:readonly Section[],axis:1|2,fine=true){
  const count=stations.length;
  const steps:Section[]=[];
  const delta=(i:number)=>stations[i+1][axis]-stations[i][axis];
  const slope=(i:number,key:number)=>(stations[i+1][key]-stations[i][key])/delta(i);
  const tangent=(i:number,key:number)=>{
    if(i===0)return slope(0,key);
    if(i===count-1)return slope(count-2,key);
    const a=slope(i-1,key),b=slope(i,key);
    if(a*b<=0)return 0;
    const l=2*delta(i)+delta(i-1),r=delta(i)+2*delta(i-1);
    return (l+r)/(l/a+r/b);
  };
  for(let i=0;i<count-1;i++){
    const length=delta(i);
    if(length<=0)throw Error('Non-monotone grip section');
    const n=fine?Math.max(3,Math.ceil(length/.014)):Math.ceil(length/.042);
    steps.push(stations[i]);
    for(let j=1;j<n;j++){
      const u=j/n,v=1-u;
      const at=(k:number)=>v*v*((1+2*u)*stations[i][k]+u*length*tangent(i,k))+
        u*u*((1+2*v)*stations[i+1][k]-v*length*tangent(i+1,k));
      steps.push([at(0),at(1),at(2),at(3),at(4),at(5)]);
    }
  }
  steps.push(stations[count-1]);
  return steps;
}
