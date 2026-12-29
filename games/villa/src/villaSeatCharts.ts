import { WOOL_LOOM } from './villaThrowCut.js';
import * as THREE from 'three';

// 40 upholstered pads, the front & reverse of 11 cases and the throw.
// The final 512-square tile stays clear. The ink and yarn charts repeat;
// this fourth chart never repeats, even where the warp returns on itself.
const cuts: Record<string, readonly [number,number,number,number]> = {
  // first pad, number of pads, first case side, case sides
  'sofa-living':         [0,8,40,4],
  'sofa-cinema-three':   [8,6,44,6],
  'sofa-cinema-double': [14,4,50,4],
  'sofa-master':        [18,4,54,2],
  'sofa-guest-lounge':  [22,6,56,2],
  'sofa-library-west':  [28,2,58,2],
  'sofa-library-bay':   [30,2,60,2],
  'sofa-library-east':  [32,2,62,0],
  'sofa-east-suite':    [34,6,62,0],
};

/** Unfold the crown plus four returns onto a square, reserving room
 * for more than 24 texels of dilation on all sides. The lower cap's
 * entire fan is buried in the seat frame and never reuses the front. */
export function crownChart(g:THREE.BufferGeometry,cols:number[],rows:number[],rim:number[]){
  const chart = new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count*2).fill(-1),2);
  for(let j=0;j<rows.length;j++)for(let i=0;i<cols.length;i++){
    chart.setXY(j*cols.length+i,.5+.306*cols[i],.5+.306*rows[j]);
  }
  for(const [layer,r] of [.306,.313,.324,.423,.451].entries()){
    for(let j=0;j<=rim.length;j++){
      const src=rim[j%rim.length], dst=rows.length*cols.length+layer*(rim.length+1)+j;
      chart.setXY(dst,.5+r*cols[src%cols.length],.5+r*rows[Math.floor(src/cols.length)]);
    }
  }
  g.setAttribute('uv3',chart);
}

/** Locate the physical pieces after expansion. Never interpolate between
 * the two sides of a case. Its thin return reads the front's edge. */
export function sittingRoomCards(site:string){
  const set=cuts[site];
  let pad=0,side=0;
  return function assign(g:THREE.BufferGeometry,kind:'pad'|'case'|'throw'){
    if(!set)return g;
    const [start,n,first,m]=set, chart=g.getAttribute('uv3');
    if(kind==='pad'&&pad>=n||kind==='case'&&side>=m)throw Error('Too many upholstered pieces at '+site);
    const card=kind==='pad'?start+pad++:kind==='throw'?62:first+side;
    if(kind==='case')side+=2;
    const {across,along}=WOOL_LOOM;
    const front=kind==='case'?24*18*6:(across-1)*(along-1)*6;
    for(let i=0;i<chart.count;i++){
      const x=chart.getX(i),y=chart.getY(i);
      if(x<0||(kind==='throw'&&i>=front)){chart.setXY(i,-1,-1);continue;}
      const id=card+Number(kind==='case'&&i>=front&&i<2*front);
      chart.setXY(i,((id%8)+x)/8,(Math.floor(id/8)+y)/8);
    }
    return g;
  };
}

export function caseChart(g:THREE.BufferGeometry){
  const a=g.getAttribute('uv').clone();
  for(let i=0;i<a.count;i++) a.setXY(i,.05+.9*a.getX(i),.05+.9*a.getY(i));
  g.setAttribute('uv3',a);
}
