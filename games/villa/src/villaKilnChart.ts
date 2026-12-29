import * as THREE from 'three';

// The kiln is 1.78 metres across inside. Separate receives for each split,
// sawn cut, wall, lining and clinker. No overlap at the longitudinal seam.
export const KILN_WIDTH = 4096;
type Cut = readonly [number,number,number,number];
export const hearthCuts: readonly Cut[] = [
  [0,0,2144,1056],[0,1056,2144,960],[0,2016,2144,976],
  ...Array.from({length:6},(_,i):Cut=>[2304+384*(i%3),2992+512*Math.floor(i/3),384,512]),
  [0,2992,2304,1104],
  [2144,1190,976,980],[3120,1190,976,980],
  [2144,0,1952,1190],[2144,2170,1952,822],
  ...Array.from({length:80},(_,i):Cut=>[3456+80*(i%8),2992+110*Math.floor(i/8),80,110]),
];

export function stamp(out:number[],id:number,u:number,v:number){
  const [x,y,w,h]=hearthCuts[id];
  const pad=id>=14?5:id>=3&&id<=8?16:24;
  out.push((x+pad+(w-2*pad)*u)/KILN_WIDTH,(y+pad+(h-2*pad)*v)/KILN_WIDTH);
}

export function stampLining(g:THREE.BufferGeometry,chart:number){
  const p=g.getAttribute('position');
  const uv:number[]=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const u=chart===12?.5+x/1.875:chart===13?
      Math.atan2(Math.max(0,y-.941)/.347,x/.89)/Math.PI:(z+.23)/.902;
    const v=chart===13?(z+.23)/.902:(y-.18)/(chart===12?1.16:.80);
    stamp(uv,chart,u,v);
  }
  return g.setAttribute('uv2',new THREE.Float32BufferAttribute(uv,2));
}
