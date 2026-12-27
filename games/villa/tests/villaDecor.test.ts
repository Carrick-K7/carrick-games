import { roadSurfaceScan } from './villaRoadSurfaceScan';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { furnishVilla } from '../src/villaFurnishings';
import { DECOR_SUPPORTS, decorWorldPoint } from '../src/villaDecorLayout';
import { DECOR_ART } from '../src/villaDecorArt';
import { beginDecor, chooseDecor, collectDecor, createVillaDecor, DECOR_STORAGE, endDecor, fitsDecor,
  moveDecor, selectDecorSite, selectedDecor, turnDecor, undoDecor } from '../src/villaDecor';
import { createVillaDecorScene, decorPointAt, decorView, pickDecor } from '../src/villaDecorScene';
import { silverInSight } from '../src/villaDecorSilver';
import { VILLA_WALL_COLLIDERS } from '../src/villaWorld';

const memory=new Map<string,string>();
beforeEach(()=>{
  memory.clear();
  vi.stubGlobal('window',{localStorage:{
    getItem:(key:string)=>memory.get(key)??null,
    setItem:(key:string,value:string)=>memory.set(key,value),
  }});
});
afterEach(()=>vi.unstubAllGlobals());

describe('Placing keepsakes with a reversible room preview',()=>{
  it('has no unsupported or overlapping default placements and can show every piece',()=>{
    const d=createVillaDecor();
    expect(d.items.length).toBe(12);
    d.items.forEach((p,i)=>expect(fitsDecor(d.items,p,i),p.site).toBe(true));
    for(const a of DECOR_ART){
      d.items=[];
      beginDecor(d,a.mount==='wall'?'gallery-e':'mantel-east');
      expect(chooseDecor(d,a.id),a.id).toBe(true);
      expect(selectedDecor(d)?.art).toBe(a.id);
      endDecor(d,false);
    }
  });
  it('does not commit previews, including cross-room edits, on Escape',()=>{
    const d=createVillaDecor(),original=d.items;
    expect(beginDecor(d,'mantel-west')).toBe(true);
    expect(chooseDecor(d,'cosmos')).toBe(true);
    expect(beginDecor(d,'primary')).toBe(false);
    expect(selectDecorSite(d,'guest')).toBe(true);
    expect(collectDecor(d)).toBe(true);
    expect(undoDecor(d)).toBe(true);
    expect(selectedDecor(d)?.art).toBe('cosmos');
    expect(undoDecor(d)).toBe(true);
    expect(d.edit?.site).toBe('mantel-west');
    expect(selectedDecor(d)?.art).toBe('quince');
    expect(turnDecor(d,-15)).toBe(true);
    expect(memory.size).toBe(0);
    endDecor(d,false);
    expect(d.items).toBe(original);
    expect(memory.size).toBe(0);
  });
  it('uses rotated dimensions, rejects swaps across mount types and holds the last clear pose',()=>{
    const d=createVillaDecor();
    beginDecor(d,'mantel-east');
    const before=selectedDecor(d)!;
    expect(moveDecor(d,.07,0)).toBe(false);
    expect(selectedDecor(d)).toBe(before);
    expect(moveDecor(d,-21,.7)).toBe(true);
    expect(selectedDecor(d)!.u).toBeGreaterThan(-.33);
    expect(chooseDecor(d,'print-grove')).toBe(false);
    selectDecorSite(d,'linen');
    expect(chooseDecor(d,'quince')).toBe(false);
    expect(chooseDecor(d,'portrait-cat')).toBe(true);
    expect(turnDecor(d,-30)).toBe(true);
    expect(selectedDecor(d)?.turn).toBe(330);
    selectDecorSite(d,'gallery-mid');
    expect(turnDecor(d,15)).toBe(false);
    expect(chooseDecor(d,'heron')).toBe(false);
    expect(moveDecor(d,0,.23)).toBe(true);
    expect(endDecor(d,true)).toBe(true);
    expect([...memory.keys()]).toEqual([DECOR_STORAGE]);
    expect(createVillaDecor().items).toEqual(d.items);
  });
  it('accepts an empty home and drops only invalid positions from a mixed save',()=>{
    memory.set(DECOR_STORAGE,JSON.stringify({v:1,items:[]}));
    const d=createVillaDecor();
    expect(d.items).toEqual([]);
    beginDecor(d,'mantel-east');
    for(const art of ['portrait-cat','portrait-dog','jade'] as const){
      selectDecorSite(d,'mantel-east',-1);
      expect(chooseDecor(d,art)).toBe(true);
    }
    const p=d.items[0];
    memory.set(DECOR_STORAGE,JSON.stringify({v:1,items:[null,{},...d.items,p,{...p,u:3},{...p,art:'bad'},{...p,site:'toString'}]}));
    expect(createVillaDecor().items).toEqual(d.items);
    vi.stubGlobal('window',{get localStorage(){throw new Error('storage unavailable');}});
    expect(endDecor(d,true)).toBe(false);
    expect(d.items.length).toBe(3);
    expect(d.edit).toBeNull();
  });
  it('limits the moving reflection to the right pane without copying the drawing',()=>{
    const world=new THREE.Scene(),d=createVillaDecor(),update=createVillaDecorScene(world,()=>{});
    d.items=[{site:'linen',art:'cosmos',u:0,v:0,turn:0}];
    const eye={x:-8.6,y:5.25,z:-7.88};
    update(d,eye);
    const glass=world.getObjectByName('collection/silver/linen') as THREE.Mesh;
    const art=world.getObjectByName('decor/cosmos/object') as THREE.Mesh;
    expect(glass.visible).toBe(true);
    expect(glass.geometry).toBe(art.geometry);
    expect(glass.castShadow).toBe(false);
    expect(glass.material).not.toBe(art.material);
    const face={z:-8.797,x:-8,y:5.56,n:1,w:4.033,h:1.213,r:.051} as const;
    expect(silverInSight(face,eye,art.getWorldPosition(new THREE.Vector3()),.2)).toBe(true);
    for(const away of [{y:1.65},{z:-8.82},{x:-11.94},{z:2}]){
      update(d,{...eye,...away});
      expect(glass.visible).toBe(false);
    }
    beginDecor(d,'linen');moveDecor(d,.005,.003);update(d,eye);
    [-7.805,4.3422,-.603].forEach((value,i)=>expect(glass.position.getComponent(i)).toBeCloseTo(value,6));
    expect(glass.visible).toBe(true);
    collectDecor(d);update(d,eye);
    expect(glass.visible).toBe(false);
    undoDecor(d);update(d,eye);expect(glass.visible).toBe(true);
    expect(world.getObjectByName('collection/silver/linen')).toBe(glass);
  });
  it('undoes one continuous drag as one change and reuses its meshes across edits',()=>{
    const d=createVillaDecor(),world=new THREE.Scene(),wire=vi.fn(),update=createVillaDecorScene(world,wire);
    d.items=[];
    beginDecor(d,'mantel-east');chooseDecor(d,'loop');
    const snapshot=d.items;
    update(d);
    const calls=wire.mock.calls.length,object=world.getObjectByName('decor/loop')!;
    expect(calls).toBeGreaterThan(0);
    for(let n=1;n<=30;n++){moveDecor(d,.004*n,.001*n,n===1);update(d);}
    expect(undoDecor(d)).toBe(true);
    expect(d.items).toEqual(snapshot);
    expect(collectDecor(d)).toBe(true);
    update(d);expect(object.visible).toBe(false);
    chooseDecor(d,'loop');update(d);
    expect(object.visible).toBe(true);
    expect(wire).toHaveBeenCalledTimes(calls);
  });
});

describe('Support geometry and camera',()=>{
  it('selects the right piece above a table and follows its foot across a drag',()=>{
    const d=createVillaDecor();
    for(const [index,p] of d.items.entries()){
      const site=DECOR_SUPPORTS.find(s=>s.id===p.site)!;
      if(!d.edit)beginDecor(d,site.id);
      selectDecorSite(d,site.id,-1);
      const art=DECOR_ART.find(a=>a.id===p.art)!;
      for(const [width,height] of [[390,844],[844,390],[1366,768]]){
        const v=decorView(site,width,height),cam=new THREE.PerspectiveCamera(v.fov,width/height,.015,12);
        cam.position.set(v.x,v.y+v.eyeHeight!,v.z);cam.rotation.set(v.pitch,v.yaw,0,'YXZ');cam.updateMatrixWorld(true);
        const a=decorWorldPoint(site,p.u,p.v,site.mount==='wall'?.02:art.height*.86);
        const q=new THREE.Vector3(a.x,a.y,a.z).project(cam);
        const x=width*(q.x+1)/2,y=height*(1-q.y)/2;
        const hit=pickDecor(d,width,height,x,y);
        expect(hit?.index,p.art).toBe(index);
        const b=decorPointAt(site,width,height,x+hit!.dx,y+hit!.dy)!;
        expect(b.u).toBeCloseTo(p.u,5);
        expect(b.v).toBeCloseTo(p.v,5);
      }
    }
  });
  it('locates touches by inverse perspective on every support across aspect ratios',()=>{
    for(const site of DECOR_SUPPORTS)for(const [width,height] of [[390,844],[844,390],[1366,768]]){
      const v=decorView(site,width,height),cam=new THREE.PerspectiveCamera(v.fov,width/height,.015,12);
      cam.position.set(v.x,v.y+v.eyeHeight!,v.z);
      cam.rotation.set(v.pitch,v.yaw,0,'YXZ');cam.updateMatrixWorld(true);
      for(const u of [-.35,0,.35])for(const k of [-.38,0,.38]){
        const x=u*site.width,y=k*site.span,p=decorWorldPoint(site,x,y);
        const q=new THREE.Vector3(p.x,p.y,p.z).project(cam);
        const hit=decorPointAt(site,width,height,(q.x+1)*width/2,(1-q.y)*height/2)!;
        expect(hit.u).toBeCloseTo(x,6);expect(hit.v).toBeCloseTo(y,6);
        expect(Math.abs(q.x),site.id+' horizontal').toBeLessThan(.99);
        expect(Math.abs(q.y),site.id+' vertical').toBeLessThan(.99);
      }
    }
  });
  it('surveys all nine points against the furnished house and checks the viewing ray',()=>{
    const paint=new Proxy({},{get:(_,key)=>key==='createLinearGradient'?()=>({addColorStop(){}}):()=>undefined,set:()=>true});
    vi.stubGlobal('document',{createElement:()=>({getContext:()=>paint})});
    const world=new THREE.Scene();
    furnishVilla(world);world.updateMatrixWorld(true);
    const objects:THREE.Mesh[]=[];
    world.traverseVisible(m=>{if(m instanceof THREE.Mesh)objects.push(m);});
    // Furniture is batched by material across many rooms. Use the same
    // triangle bounds as the road sight tests on these static world matrices.
    const scan=roadSurfaceScan(objects);
    try {
      for(const s of DECOR_SUPPORTS){
        const wall=s.mount==='wall',up=wall?new THREE.Vector3(0,0,Math.cos(s.yaw)):new THREE.Vector3(0,1,0);
        const pose=decorView(s,1280,800),eye=new THREE.Vector3(pose.x,pose.y+pose.eyeHeight!,pose.z);
        for(const u of [-.49,0,.49])for(const v of [-.49,0,.49]){
          const p=decorWorldPoint(s,s.width*u,s.span*v),a=new THREE.Vector3(p.x,p.y,p.z),description=s.id+' '+u+' '+v;
          const hit=scan.cast(a.clone().addScaledVector(up,s.clearance),up.clone().negate(),s.clearance+.045,0)[0];
          if(wall){
            const behind=VILLA_WALL_COLLIDERS.some(b=>a.x>=b.minX&&a.x<=b.maxX&&a.y>=b.minY&&a.y<=b.maxY&&
              Math.abs(a.z-(up.z>0?b.maxZ:b.minZ))<.02);
            expect(behind,description).toBe(true);
            if(hit)expect(hit.distance,description).toBeGreaterThan(s.clearance-.002);
          }else{
            expect(hit,description).toBeDefined();
            expect(Math.abs(hit.distance-s.clearance),description).toBeLessThan(.001);
          }
          const q=a.clone().addScaledVector(up,.014).sub(eye);
          const far=q.length()-.015;
          expect(scan.cast(eye,q.normalize(),far,0).length,description).toBe(0);
        }
      }
    } finally { scan.dispose(); }
  },30000);
});
