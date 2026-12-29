import * as THREE from 'three';
import { describe,expect,it } from 'vitest';
import { bentYoke,fairGrip,type Section,type Crest } from '../src/villaBentTimber.js';
import { upright } from '../src/villaChairFrame.js';
import { chairTop } from '../src/villaChairCover.js';

const cad:Record<Crest,number>={spindle:2133.118,ladderLow:500.015,ladderMid:722.334,ladder:1611.054,desk:1807.018,reading:2737.614};
function inspect(g:THREE.BufferGeometry){
  const p=g.getAttribute('position'),uv=g.getAttribute('uv'),n=g.getAttribute('normal');
  const v=new THREE.Vector3(),u=v.clone(),w=v.clone(),cross=v.clone(),normal=v.clone();
  let cc=0,smallest=1,orientation=1,uStep=0,vStep=0;
  for(let j=0;j<(g.index?.count??p.count);j+=3){
    const a=g.index?.getX(j)??j,b=g.index?.getX(j+1)??j+1,c=g.index?.getX(j+2)??j+2;
    v.fromBufferAttribute(p,a);u.fromBufferAttribute(p,b);w.fromBufferAttribute(p,c);
    cc+=cross.crossVectors(u,w).dot(v);
    cross.crossVectors(u.sub(v),w.sub(v));
    smallest=Math.min(smallest,cross.length());
    cross.normalize();
    orientation=Math.min(orientation,cross.dot(normal.fromBufferAttribute(n,a).add(v.fromBufferAttribute(n,b)).add(u.fromBufferAttribute(n,c)).normalize()));
    for(const k of [b,c]){
      vStep=Math.max(vStep,Math.abs(uv.getY(a)-uv.getY(k)));
      uStep=Math.max(uStep,Math.abs(uv.getX(a)-uv.getX(k)));
    }
  }
  return {cc:cc*1e6/6,smallest,orientation,uStep,vStep};
}

describe('Bent stock and upholstered dining seats',()=>{
  it('compares all six yokes to measured CAD volumes and checks contiguous grain on the rolled sections',()=>{
    for(const close of [false,true])for(const [label,reference]of Object.entries(cad)){
      const g=bentYoke(label as Crest,close,.23),r=inspect(g);
      if(process.env.VILLA_YOKE_STATS)console.log(label,close,r.cc,100*(r.cc/reference-1),r.orientation,r.uStep,r.vStep);
      expect(r.smallest).toBeGreaterThan(1e-10);
      expect(r.orientation).toBeGreaterThan(.1);
      expect(Math.abs(r.cc/reference-1)).toBeLessThan(close?.004:.025);
      expect(r.uStep).toBeLessThan(.23);
      expect(r.vStep).toBeLessThan(.85);
      g.dispose();
    }
  });
  for(const pattern of ['spindle','desk','reading','ladder','rush-stool'] as const){
    it('fits the '+pattern+' without any cushion passing through the stiles, apron or bent arms',()=>{
      const mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
      const floor=pattern==='reading'?.026:0;
      for(const close of [false,true]){
        const parts:THREE.Mesh[]=[];
        upright((_m,g,label)=>{
          const m=new THREE.Mesh(g,mat);
          m.name=label;
          g.computeBoundingBox();
          const r=inspect(g);
          if(process.env.VILLA_YOKE_STATS&&(!(r.orientation>0)||!(r.cc>0)))console.log(label,r);
          expect(r.smallest,label).toBeGreaterThan(1e-11);
          expect(r.orientation,label).toBeGreaterThan(0);
          if(label!=='drawbore'&&label!=='lock')expect(r.cc,label).toBeGreaterThan(0);
          parts.push(m);
        },pattern,close,floor,4.372);
        const get=(name:string)=>parts.filter(p=>p.name===name);
        const pad=get('seat')[0],b=pad.geometry.boundingBox!,top=chairTop(pattern);
        expect(get('glide')).toHaveLength(4);
        expect(get('shoe')).toHaveLength(4);
        expect(get('drawbore')).toHaveLength(4);
        for(const p of get('glide'))expect(p.geometry.boundingBox!.min.y).toBeCloseTo(floor,6);
        expect(get('pan')[0].geometry.boundingBox!.max.y).toBeCloseTo(top,6);
        expect(b.min.y).toBeCloseTo(top,6);
        expect(b.max.y).toBeGreaterThan(top+.06);
        expect(get('arm')).toHaveLength(pattern==='reading'?2:0);
        for(const p of parts.filter(m=>['stile','spindle','splat','elbow'].includes(m.name))){
          const pos=p.geometry.getAttribute('position');
          let clearance=1;
          for(let i=0;i<pos.count;i++){
            const y=pos.getY(i);
            if(y<top||y>b.max.y)continue;
            const point=new THREE.Vector3().fromBufferAttribute(pos,i),d=b.distanceToPoint(point);
            clearance=Math.min(clearance,d);
          }
          expect(clearance,p.name).toBeGreaterThan(.002);
        }
        const here=(tag:string,x:number,y:number,z:number)=>{
          // Each part is closed. From an interior point a generic ray
          // first meets an outward face, including for a tapered member.
          const dir=new THREE.Vector3(.419,.317,-.716).normalize();
          const cast=new THREE.Raycaster(new THREE.Vector3(x,y,z),dir,0,.9);
          const hit=cast.intersectObjects(get(tag),false)[0];
          return !!hit&&hit.face!.normal.dot(dir)>0;
        };
        const joined=(a:string,b:string,x:number,y:number,z:number)=>{
          expect(here(a,x,y,z),[a,b,x,y,z].join()).toBe(true);
          expect(here(b,x,y,z),[b,a,x,y,z].join()).toBe(true);
        };
        for(const s of [-1,1]){
          for(const side of [-1,1]){
            const x=s*(pattern==='rush-stool'?.168:.221),z=side*(pattern==='rush-stool'?.154:.218);
            const post=side>0&&pattern!=='rush-stool'?'stile':'post';
            joined('pan',post,x,top-.039,z);
            joined('end apron',post,x-.008*s,top-.073,z);
            joined('side apron',post,x,top-.073,z-.009*side);
            joined('drawbore',post,x+.018*s,top-.066,z+.001*side);
          }
          if(pattern==='rush-stool'){
            for(const side of [-1,1])joined('post','tread',s*.178,.269,side*.17);
            continue;
          }
          const y=pattern==='reading'?.873:pattern==='ladder'?.892:pattern==='desk'?.927:.882;
          joined(pattern,'stile',s*(.221+.053*(y-.442)),y,.218+.11*(y-.442));
          if(pattern==='ladder')for(const [tag,h] of [['ladderLow',.642],['ladderMid',.774]] as const){
            joined(tag,'stile',s*(.221+.053*(h-.442)),h,.218+.11*(h-.442));
          }else if(pattern==='desk'){
            joined('desk','splat',s*.122,.943,.317);
            joined('pan','splat',s*.127,.447,.228);
          }else{
            const arm=pattern==='reading';
            joined(pattern,'spindle',s*(arm?.166:.124),.914,arm?.310:.321);
            joined('pan','spindle',s*(arm?.121:.079),.448,.225);
            if(arm){
              joined('arm','elbow',s*.281,.695,-.116);
              joined('arm','stile',s*.239,.775,.249);
              joined('pan','elbow',s*.261,.441,-.171);
            }
          }
        }
        for(const p of parts)p.geometry.dispose();
      }
      mat.dispose();
    });
  }
});

it('fairs the grip without moving a shoulder or stepping beyond the measured tangent limits',()=>{
  const rail:Section[]=[
    [.277,.686,-.226,.045,.020,.008],[.277,.689,-.219,.060,.031,.012],
    [.279,.703,-.14,.066,.042,.016],[.282,.714,-.062,.061,.038,.014],
    [.276,.721,.078,.049,.037,.013],[.256,.751,.188,.043,.039,.011],[.238,.776,.255,.036,.045,.010]
  ];
  const rows=fairGrip(rail,2);
  expect(rows.length).toBeGreaterThan(33);
  for(let i=0;i<rail.length;i++){
    const a=rail[i];
    expect(rows).toContain(a);
    if(!i)continue;
    const b=rail[i-1];
    for(const r of rows.filter(p=>p[2]>b[2]&&p[2]<a[2])){
      for(let j=0;j<6;j++){
        expect(r[j]).toBeGreaterThanOrEqual(Math.min(a[j],b[j])-1e-10);
        expect(r[j]).toBeLessThanOrEqual(Math.max(a[j],b[j])+1e-10);
      }
    }
  }
  expect(()=>fairGrip(rail.slice().reverse(),2)).toThrow(/monotone/);
});
