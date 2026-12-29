import * as THREE from 'three';
import {describe,it,expect} from 'vitest';
import {bedLayer} from '../src/villaBeddingDrape.js';
import {bearing,tickingGap} from '../src/villaDeepMattress.js';
import {fitted} from '../src/villaDownCut.js';

describe('Stitched goose down',()=>{
  for(const guest of [false,true])for(const fine of [false,true]){
    const width=guest?2.10:2.55,qty=guest?6:7;
    it('maintains '+qty+' by six separate crowns down to the mattress at '+(fine?'close':'room')+' distance',()=>{
      const g=bedLayer(width,'quilt',guest,fine);
      const {columns,whole}=fitted(guest,fine);
      const count=columns.length*whole.length;
      const layers=Array.from({length:qty*6},()=>({cap:0,seam:1}));
      const pos=g.getAttribute('position'),map=g.getAttribute('uv1'),index=g.index!;
      expect(pos.count).toBe(2*count);
      const v=new THREE.Vector3(),p=v.clone(),q=v.clone(),r=v.clone();
      let thin=1,recess=0,peak=0;
      const compress:number[]=[],seats:number[]=[],skirts:number[]=[];
      let missing:number[]=[];
      for(let i=0;i<count;i++){
        p.fromBufferAttribute(pos,i);q.fromBufferAttribute(pos,i+count);
        const h=p.distanceTo(q);
        const x=map.getX(i)*7,y=map.getY(i)*6;
        const rank=Math.max(0,Math.min(qty-1,Math.floor(x)))+qty*Math.min(5,Math.floor(y));
        const edge=Math.min(Math.abs(x-Math.round(x)),Math.abs(y-Math.round(y)));
        if(edge>.247)layers[rank].cap=Math.max(layers[rank].cap,h);
        if(edge<.076)layers[rank].seam=Math.min(layers[rank].seam,h);
        thin=Math.min(thin,h);
      }
      // Probe the *interiors* of the placed triangles as well as their
      // vertices. A thin contact offset at a vertex can hide clipping
      // halfway around a shoulder or in the circular return at the foot.
      const read=(a:THREE.Vector3,i:number)=>a.fromBufferAttribute(pos,index.getX(i));
      for(let i=0;i<index.count;i+=3){
        if(index.getX(i)<count||index.getX(i+1)<count||index.getX(i+2)<count)continue;
        read(p,i);read(q,i+1);read(r,i+2);
        for(const [u,t]of [[1,0],[.5,.5],[.5,0],[0,.5],[.33,.33],[.214,.641]]){
          v.copy(p).multiplyScalar(u).addScaledVector(q,t).addScaledVector(r,1-u-t);
          const gap=tickingGap(v.x,v.y,v.z,width,guest);
          if(gap<recess){recess=gap;missing=[i,...v.toArray()];}
          peak=Math.max(peak,gap);compress.push(gap);
          if(Math.abs(v.x)<width*.40&&v.z>-1.43)seats.push(v.y-bearing(v.x,v.z,width,guest));
          if(v.y<.728&&v.y>.657)skirts.push(gap);
        }
      }
      const relief=layers.map(s=>s.cap-s.seam);
      const by=(a:number,b:number)=>a-b;
      compress.sort(by);skirts.sort(by);seats.sort(by);
      if(process.env.DUVET_STUDY)console.log('baffles',guest,fine,count,thin,recess,peak,Math.min(...relief),
        JSON.stringify(missing),'crown',seats[0],seats.at(-1),'side',skirts[0],skirts.at(-1),'bite',compress.filter(n=>n<-.0002).length);
      expect(thin).toBeGreaterThan(.011);
      expect(Math.min(...relief)).toBeGreaterThan(.012);
      expect(seats[0]).toBeGreaterThan(.00015);
      expect(seats.at(-1)).toBeLessThan(.0032);
      expect(skirts.length).toBeGreaterThan(180);
      expect(skirts.at(-1)).toBeLessThan(.009);
      expect(recess).toBeGreaterThan(-.00005);
      g.dispose();
    });
  }
});