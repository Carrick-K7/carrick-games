import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { PRESS_HEIGHT, PRESS_PALETTE, PRESS_PLATES, PRESS_WIDTH } from './villaLandingLibraryAtlasData.js';
import type { LandingShelf } from './villaLandingLibraryData.js';

export type PressTile = readonly [x0: number, y0: number, x1: number, y1: number];
export const jacketTile = (n: number): PressTile => [144*(n%5)+2, 256*Math.floor(n/5)+2, 144*(n%5)+142, 256*Math.floor(n/5)+254];
export const titleTile = (edition: number): PressTile => [720+(edition%5)*48+2, 256*Math.floor(edition/5)+2, 720+(edition%5)*48+46, 256*Math.floor(edition/5)+202];
export const partTile = (part: number): PressTile => [960+(part%3)*48+2, 50*Math.floor(part/3)+2, 960+(part%3)*48+46, 50*Math.floor(part/3)+48];
const bookmark: PressTile = [1109,233,1195,251];
export const ticketTile = (row: number): PressTile => [1109, row*256+7, 1195, row*256+50];
const paper: PressTile = [1109, 62, 1194, 229];
export function pressUV(t: PressTile, u: number, v: number): [number,number] {
  // The packed DataTexture's first scanline is V=0. Keep every tile upright and its own gutter inside the mip chain.
  return [(t[0]+(t[2]-t[0])*u)/PRESS_WIDTH, (t[3]+(t[1]-t[3])*v)/PRESS_HEIGHT];
}
export function landingPressMap() {
  const bytes=(str:string)=>Uint8Array.from(atob(str),c=>c.charCodeAt(0));
  const plate=unzlibSync(bytes(PRESS_PLATES)), inks=bytes(PRESS_PALETTE), rgba=new Uint8Array(4*PRESS_WIDTH*PRESS_HEIGHT);
  if(plate.length!==PRESS_WIDTH*PRESS_HEIGHT)throw new Error('Incomplete landing library impressions');
  for(let i=0;i<plate.length;i++){const k=plate[i]!*3,j=i*4;rgba[j]=inks[k]!;rgba[j+1]=inks[k+1]!;rgba[j+2]=inks[k+2]!;rgba[j+3]=255;}
  const map=new THREE.DataTexture(rgba,PRESS_WIDTH,PRESS_HEIGHT); map.name='landing-library/house-impressions';
  map.colorSpace=THREE.SRGBColorSpace;map.flipY=false;map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;map.anisotropy=4;map.needsUpdate=true;return map;
}
export function ticketFace(w: number, h: number, tile: PressTile) {
  const g=new THREE.PlaneGeometry(w,h), uv=g.getAttribute('uv');
  for(let i=0;i<uv.count;i++)uv.setXY(i,...pressUV(tile,uv.getX(i),uv.getY(i)));
  return g;
}

export function blockPrintedBookmark(){
  const g=new THREE.BoxGeometry(.137,.0009,.025),uv=g.getAttribute('uv'),p=g.getAttribute('position'),n=g.getAttribute('normal');
  for(let i=0;i<p.count;i++)uv.setXY(i,...pressUV(n.getY(i)>.95?bookmark:paper,.5+p.getX(i)/.137,.5-p.getZ(i)/.025));
  return g;
}

export interface Binding {
  edition:number; spine:number; deck:number; x:number; z:number; w:number; h:number; t:number; face:boolean; stack?:number;
}
/** Seven privately bound Tang poetic forms do not claim a seven-volume original edition.
 * Fabre's complete ten series progress down the shorter cabinet; each has its own stamped part. */
export function shelfBindings(s: LandingShelf): Binding[] {
  const isVerse=s.id==='landing-shelf-verse', off=isVerse?0:5, sp=isVerse?0:15;
  const editions:Binding[]=[{edition:off,spine:sp,deck:2,x:s.faceX,z:.108,w:isVerse?.226:.211,h:isVerse?.307:.295,t:.041,face:true}];
  const run = (deck:number, start:number, order:readonly (readonly [number,number,number,number,number])[]) => {
    let edge=start;
    for(const [edition,part,w,h,t] of order){
      // Three slightly different shelving depths. The sewn spines are all towards the visitor, not the lining.
      const v=s.depth/2-.026-w/2-.004*(part%3);
      editions.push({edition:off+edition,spine:sp+part,deck,x:edge+t/2,z:v,w,h,t,face:false});edge+=t+.0012;
    }
  };
  const stack=(deck:number,x:number,z:number,edition:number,first:number,w:number,h:number,t:number)=>{
    for(const j of [0,1])editions.push({edition:off+edition,spine:sp+first+j,deck,x:x+j*.009,z:z-j*.007,w,h,t,face:false,stack:j*t});
  };
  if(isVerse){
    run(2,-.505,[[2,10,.179,.267,.043],[2,11,.179,.267,.043],[3,12,.174,.251,.047],[1,7,.204,.299,.055],[1,8,.204,.299,.055],[1,9,.204,.299,.055]]);
    run(1,-.035,[[0,1,.196,.268,.035],[0,2,.196,.268,.039],[0,3,.196,.268,.042],[0,4,.196,.268,.033],[0,5,.196,.268,.037],[0,6,.196,.268,.032]]);
    stack(0,.171,.055,4,13,.193,.287,.041);
  }else{
    run(2,.096,[[2,11,.193,.288,.056],[3,12,.170,.246,.043],[4,13,.186,.274,.052],[4,14,.186,.274,.052]]);
    run(1,-.344,Array.from({length:4},(_,i)=>[1,i+1,.185,.226,.047] as const));
    stack(1,.202,.039,1,5,.185,.226,.047);
    run(0,-.359,Array.from({length:4},(_,i)=>[1,i+7,.185,.226,.047] as const));
  }
  return editions;
}

/** In binding coordinates +Z is the illustrated front board, -X is the sewn spine. The
 * two boards overhang the paper at all three cut edges; the slightly hollow fore-edge is
 * made of two ruled faces. No coplanar label decals, doubled faces or rectangular book proxy. */
export function boundEdition({edition,spine,w,h,t}: Binding) {
  type V = [number,number,number];
  const pos:number[]=[],uv:number[]=[],norm:number[]=[],idx:number[]=[];
  const front=jacketTile(edition), lettering=titleTile(edition), part=partTile(spine), edge:PressTile=[front[0]+1,front[1]+90,front[0]+2,front[1]+93];
  const panel=(q:V[],tile:PressTile,out:V, u0=0,u1=1) => {
    const n=new THREE.Vector3(...q[1]!).sub(new THREE.Vector3(...q[0]!)).cross(new THREE.Vector3(...q[2]!).sub(new THREE.Vector3(...q[0]!))).normalize();
    const flip=n.dot(new THREE.Vector3(...out))<0, a=pos.length/3;if(flip)n.negate();
    for(const [i,p] of q.entries()){pos.push(...p);norm.push(n.x,n.y,n.z);uv.push(...pressUV(tile,i===0||i===3?u0:u1,i>=2?1:0));}
    idx.push(...(flip?[a,a+2,a+1,a,a+3,a+2]:[a,a+1,a+2,a,a+2,a+3]));
  };
  const fore=w/2, end=-w/2, thick=t/2, board=.0027, shoulder=end+.006;
  for(const side of [-1,1]){
    const z=side*thick, inner=side*(thick-board);
    for(const [zz,normal] of [[z,side],[inner,-side]])panel([[shoulder,0,zz!],[fore,0,zz!],[fore,h,zz!],[shoulder,h,zz!]],side===1&&normal===1?front:edge,[0,0,normal!]);
    panel([[fore,0,z],[fore,0,inner],[fore,h,inner],[fore,h,z]],edge,[1,0,0]);
    for(const y of [0,h])panel([[shoulder,y,inner],[fore,y,inner],[fore,y,z],[shoulder,y,z]],edge,[0,y?1:-1,0]);
  }
  // The flattened middle portion keeps letters undistorted. Narrow rolled shoulders merge into each board.
  const shell:[[number,number],...Array<[number,number]>]=[[shoulder,-thick],[end+.0015,-thick+.0025],[end,-thick+.006],[end,thick-.006],[end+.0015,thick-.0025],[shoulder,thick]];
  for(let i=1;i<shell.length;i++){
    const [x0,z0]=shell[i-1]!,[x1,z1]=shell[i]!;
    // The part stamp and title are two chart regions on one spine, never overlapping decals.
    const split=.20*h;for(const [low,high,tile] of [[0,split,part],[split,h,lettering]] as const)
      panel([[x0,low,z0],[x1,low,z1],[x1,high,z1],[x0,high,z0]],tile,[-1,0,0],.5+z0/t,.5+z1/t);
    for(const y of [0,h])panel([[x0,y,z0],[x1,y,z1],[x1+board,y,z1],[x0+board,y,z0]],edge,[0,y?1:-1,0]);
  }
  const bookT=thick-board-.0005, cut=fore-.0045, bound=end+.0061, head=h-.004, tail=.004;
  for(const [z0,z1,x0,x1] of [[-bookT,0,cut,cut-.0028],[0,bookT,cut-.0028,cut]]){
    panel([[x0!,tail,z0!],[x1!,tail,z1!],[x1!,head,z1!],[x0!,head,z0!]],paper,[1,0,0],.5+z0!/t,.5+z1!/t);
    for(const y of [tail,head])panel([[bound,y,z0!],[bound,y,z1!],[x1!,y,z1!],[x0!,y,z0!]],paper,[0,y===head?1:-1,0],.5+z0!/t,.5+z1!/t);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);return g;
}
