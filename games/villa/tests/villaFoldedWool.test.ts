import { support,cache } from './villaSupportingFaces.js';
import { board } from '../src/villaFurnitureForms.js';
import { expect,it } from 'vitest';
import * as THREE from 'three';
import { WOOL_LOOM } from '../src/villaThrowCut.js';
import { tailoredPad,chaiseThrow } from '../src/villaUpholsterySeats.js';
import { sittingRoomCards } from '../src/villaSeatCharts.js';
import { dress } from '../src/villaUpholsteryFinish.js';
import { checkSection } from './villaTextileSection.js';

const make=()=>tailoredPad(.9035,2.06,.235,'chaise',.21,.65);
const {across:n,along:m,toe,bend}=WOOL_LOOM;
const face=n*m;
it('closes the rolled hem and holds every loaded station while three scales of fold hang free',()=>{
  const pad=make(),wool=chaiseThrow(.925,pad);
  try{
    checkSection(wool);
    const q=wool.getAttribute('position'), point=(i:number)=>new THREE.Vector3().fromBufferAttribute(q,i);
    const faces=wool.index!,edges=new Set<number>();
    const directed=(a:number,b:number)=>a*q.count+b;
    let duplicate=false;
    for(let t=0;t<faces.count;t+=3)for(let k=0;k<3;k++){
      const a=faces.getX(t+k),b=faces.getX(t+(k+1)%3);
      const key=directed(a,b);
      if(edges.has(key))duplicate=true;
      edges.add(key);
    }
    let open=0;
    for(const key of edges)if(!edges.has(directed(key%q.count,Math.floor(key/q.count))))open++;
    expect(duplicate).toBe(false);expect(open).toBe(0);

    // Project against the original pad only. A vertex on a face
    // boundary can belong to either triangle, or both.
    const support=pad.getAttribute('position'),tri=pad.index!;
    const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),hit=a.clone();
    const ray=new THREE.Ray(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
    const lobes:number[]=[],curls:number[]=[],gathers:number[]=[],weight:number[]=[];
    let least=1,highest=0,count=0;
    for(let i=0;i<n;i++){
      let peak=0;
      for(let j=toe;j<m;j++){
        const k=n*j+i,under=point(k+face);
        ray.origin.copy(under);ray.origin.y=.4;
        let gap=Infinity;
        for(let t=0;t<3*60;t+=3){
          a.fromBufferAttribute(support,tri.getX(t));
          b.fromBufferAttribute(support,tri.getX(t+1));
          c.fromBufferAttribute(support,tri.getX(t+2));
          if(ray.intersectTriangle(a,b,c,false,hit))gap=Math.min(gap,under.y-hit.y);
        }
        // Float32 points interpolated along the four boundary lines
        // can fall a few nanometres off the edge of the physical seat.
        if(!Number.isFinite(gap)&&(!i||i===n-1||j===toe||j===m-1))continue;
        least=Math.min(least,gap);
        highest=Math.max(highest,gap);count++;
        if(j<toe+2*WOOL_LOOM.div)weight.push(gap);
        peak=Math.max(peak,gap);
      }
      lobes.push(peak);
      const line=point(n*(toe-bend)+i+face);
      gathers.push(line.z-point(i+face).z);
      curls.push(point(n+i+face).distanceTo(point(n+i))-point(4*n+i+face).distanceTo(point(4*n+i)));
    }
    const range=(a:number[])=>Math.max(...a)-Math.min(...a);
    if(process.env.VILLA_CLOTH_REPORT)console.info({count,least,highest,load:Math.max(...weight),
      rolled:[Math.min(...curls),Math.max(...curls)],main:range(lobes),tucks:range(gathers)});
    expect(count).toBeGreaterThan(1000);
    expect(least).toBeGreaterThan(.00199);
    expect(highest).toBeLessThan(.028);
    expect(Math.max(...weight)).toBeLessThan(.006);
    expect(range(lobes)).toBeGreaterThan(.008);
    expect(range(gathers)).toBeGreaterThan(.027);
    expect(Math.min(...curls)).toBeGreaterThan(.0014);
  }finally{wool.dispose();pad.dispose();}
});

it('unwraps the four return bands by seam length without overwriting the contact sheet',()=>{
  const pad=make(),g=chaiseThrow(.925,pad);
  const {bands,edges}=g.userData.villaRolledEdge;
  const sewn=sittingRoomCards('sofa-living')(dress(g,'throw',0xffffff,true),'throw');
  try{
    const a=sewn.getAttribute('uv2'),c=sewn.getAttribute('uv3'),p=sewn.getAttribute('position');
    const run=edges*6,first=p.count-bands*run;
    const front=(n-1)*(m-1)*6;
    expect(first).toBe(2*front);
    let charted=0,wrong=0,worst=0,shift=0;
    for(let i=0;i<c.count;i++){
      const u=c.getX(i),v=c.getY(i);
      if(u>0&&v>0)charted++;
      if(i<front?(u<.75||u>.875||v<.875||v>1):(u!==-1||v!==-1))wrong++;
    }
    const distance=(i:number,j:number)=>Math.hypot(p.getX(i)-p.getX(j),p.getY(i)-p.getY(j),p.getZ(i)-p.getZ(j));
    const span=(i:number,j:number)=>Math.hypot(a.getX(i)-a.getX(j),a.getY(i)-a.getY(j));
    for(let i=first;i<p.count;i+=6){
      worst=Math.max(worst,Math.abs(span(i,i+5)-distance(i,i+5)),Math.abs(span(i+1,i+2)-distance(i+1,i+2)));
      if(i>=first+run)shift=Math.max(shift,span(i,i-run+5),span(i+1,i-run+2));
    }
    expect(shift).toBe(0);
    expect(worst).toBeLessThan(2e-7);
    expect(wrong).toBe(0);
    expect(charted).toBe(front);
    expect(bands).toBe(4);
    expect(edges).toBe(206);
  }finally{sewn.dispose();pad.dispose();}
});

it('separates the drape from the actual wood toe on both halves, across whole pairs of triangles',()=>{
  const pitch=.925,pad=make(),cover=chaiseThrow(pitch,pad);
  const plinth=board(pitch+.02,1.25,.19,.10).translate(0,.357-.559,-1.04+.66);
  try{
    const crown=support(cache(pad),cover,0),base=support(cache(plinth),cover,0);
    for(const r of crown)expect(-r.dy).toBeCloseTo(.002,6);
    for(const r of base){
      expect(-r.dy).toBeGreaterThan(.005);
      expect(-r.dy).toBeLessThan(.03);
    }
  }finally{cover.dispose();pad.dispose();plinth.dispose();}
});
