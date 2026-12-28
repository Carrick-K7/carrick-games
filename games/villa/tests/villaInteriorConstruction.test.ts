import * as THREE from 'three';
import {describe,it,expect,afterEach,vi} from 'vitest';
import {cutInteriorFloor,villaFloorTrade} from '../src/villaInteriorFlooring.js';
import {wetWallPanel,faceInteriorWalls,roomFinishes,roomTint,VILLA_CEILING_DROP} from '../src/villaRoomLining.js';
import {chartMillStock,bindMillMaterial,insideOccupiedFabric} from '../src/villaMillFinish.js';
import {interiorSwatches,bindRoomSurfaces,ROOM_FINISH_DATA,ROOM_NORMAL_SCALE} from '../src/villaInteriorSurfaces.js';
import {VILLA_INTERIOR_SWATCHES,VILLA_INTERIOR_SWATCH_NORMALS} from '../src/villaInteriorSwatchData.js';
import {VillaModelBuilder} from '../src/villaModel.js';
import {VILLA_BLOCKS} from '../src/villaWorld.js';
import {createVillaEnvelope,type VillaSurfaces} from '../src/villaEnvelope.js';

const hit=(o:THREE.Object3D,p:number[],d:number[],far=4)=>new THREE.Raycaster(new THREE.Vector3(...p),new THREE.Vector3(...d),0,far).intersectObject(o,true)[0];
afterEach(()=>vi.unstubAllGlobals());
describe('indoor material construction, not a replacement render',()=>{
  it('mitres two pieces of oak in opposing fibre directions at a real open joint',()=>{
    const m=new THREE.MeshStandardMaterial(), gs=cutInteriorFloor({x:-16.1,z:2,w:4,d:3},0),o=new THREE.Mesh(gs[0]!.geometry,m);
    try {
      expect(gs.map(g=>g.trade)).toEqual(['parquet']);
      const spine=-20*.805,x=spine,z=2.15,tex=(u:number,v:number)=>hit(o,[u,.12,v],[0,-1,0],.16)?.uv;
      expect(tex(x,z)).toBeUndefined();
      const centre = hit(o,[x+.023,.12,z],[0,-1,0],.16)!;
      expect(centre.point.y).toBeCloseTo(0,14); // intersection arithmetic, even on a perfectly flat triangle
      const pos = gs[0].geometry.getAttribute('position');
      const {a:ia,b:ib,c:ic} = centre.face!;
      expect([ia,ib,ic].map(i=>pos.getY(i))).toEqual([0,0,0]);
      for (const side of [-1,1]) {
        const shoulder = hit(o,[x+side*.00131,.12,z],[0,-1,0],.16)!;
        expect(shoulder.point.y).toBeCloseTo(-.0002952,5);
        expect(shoulder.face!.normal.y).toBeGreaterThan(.8);
        expect(shoulder.face!.normal.x*side).toBeLessThan(-.5);
      }
      const du0=tex(x-.035,z+.002)!.x-tex(x-.035,z)!.x, du1=tex(x+.035,z+.002)!.x-tex(x+.035,z)!.x;
      expect(du0*du1).toBeLessThan(0);expect(Math.abs(du1)).toBeCloseTo(.002*Math.SQRT1_2/1.80,6);
      const a=gs[0]!.geometry.getAttribute('color');expect(new Set(Array.from({length:a.count},(_,i)=>a.getX(i))).size).toBeGreaterThan(20);
    } finally{gs.forEach(({geometry})=>geometry.dispose());m.dispose();}
  });
  it('keeps cropped boards continuous while rounding only the real arrises',()=>{
    for (const [cx,z,trade] of [[-16.1,2.15,'parquet'],[-9.5,-6.37,'terrazzo'],[.9,5.17,'plank']] as const) {
      const material = new THREE.MeshBasicMaterial();
      const sample=(x:number,w:number)=>{
        const parts = cutInteriorFloor({x,z,w,d:1},0);
        expect(parts.map(p=>p.trade)).toEqual([trade]);
        return new THREE.Mesh(parts[0].geometry,material);
      };
      const whole=sample(cx,1.2), left=sample(cx-.3,.6), right=sample(cx+.3,.6);
      try {
        for (const sign of [-1,1]) for (let j=-45;j<=45;j++) {
          const o=[cx+sign*.00016,.12,z+.01*j];
          const a=hit(whole,o,[0,-1,0],.16), b=hit(sign<0?left:right,o,[0,-1,0],.16);
          expect(!!a).toBe(!!b);
          if (a && b) {
            expect(Math.abs(a.point.y-b.point.y)).toBeLessThan(.000004);
            expect(a.uv!.distanceTo(b.uv!)).toBeLessThan(.00003);
          }
        }
      } finally {
        for (const m of [whole,left,right]) m.geometry.dispose();
        material.dispose();
      }
    }
  });
  it('cuts the dry/wet transition into one support, with no second wooden face under a tile or across the east stair opening',()=>{
    const b={x:-10.6,z:-4.6,w:2,d:2},gs=cutInteriorFloor(b,0),mat=new THREE.MeshStandardMaterial(),o=new THREE.Group();
    try{for(const {trade,geometry} of gs){const mesh=new THREE.Mesh(geometry,mat);mesh.name=trade;o.add(mesh);}
      expect(hit(o,[-10.5,.2,-5.10],[0,-1,0])!.object.name).toBe('terrazzo');expect(hit(o,[-10.5,.2,-4.13],[0,-1,0])!.object.name).toBe('parquet');
      expect(hit(o,[-10.5,.2,-5.10],[0,-1,0])!.point.y).toBe(0);expect(villaFloorTrade(11,-13,0)).toBe('rubber');expect(villaFloorTrade(22,-15,0)).toBe('wool');
      const hole=VILLA_BLOCKS.filter(v=>v.assembly==='storey-slab'&&v.y<4).every(v=>!(.2>v.x-v.w/2&&.2<v.x+v.w/2&&-3>v.z-v.d/2&&-3<v.z+v.d/2));expect(hole).toBe(true);
    }finally{gs.forEach(({geometry})=>geometry.dispose());mat.dispose();}
  });
  it('shapes each ceramic shoulder against the recessed bed without an extra skin across grout',()=>{
    const g=wetWallPanel(1.2,1.17),m=new THREE.MeshStandardMaterial(),o=new THREE.Mesh(g,m);
    try{const depth=(x:number)=>hit(o,[x,.2,.1],[0,0,-1],.15)?.point.z;expect(depth(-.36)).toBeUndefined();expect(depth(-.36+.0026)!).toBeGreaterThan(.002);expect(depth(-.36+.0026)!).toBeLessThan(depth(-.36+.018)!-.001);}
    finally{g.dispose();m.dispose();}
  });
  it('assigns just the occupied side of the exact existing plaster block, leaving the garden side untouched',()=>{
    const root=new THREE.Scene(),b=new VillaModelBuilder(root,'test envelope'),f=roomFinishes(),outside=new THREE.MeshStandardMaterial();
    const v=VILLA_BLOCKS.find(v=>v.material==='plaster'&&v.z===9&&v.w>.05&&v.h>3&&v.x < -12)!;faceInteriorWalls(b,v,f,outside);b.finish();
    try{expect((hit(root,[v.x,1,9.7],[0,0,-1],1)!.object as THREE.Mesh).material).toBe(outside);expect((hit(root,[v.x,1,8],[0,0,1],1.3)!.object as THREE.Mesh).material).toBe(f.wall);}
    finally{root.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});for(const m of new Set([...Object.values(f.floor),f.wall,f.ceiling,f.rail,f.tile,f.ceramicJoint,f.reveals,f.board,outside])){m.map?.dispose();m.dispose();}}
  });
  it('charts face grain once at metric gauge, distinguishes sawn ends, and preserves original roof UVs',()=>{
    const g=new THREE.BoxGeometry(1.5,.09,.28),o=g.clone();const original=new Float32Array(o.getAttribute('uv').array);
    try{chartMillStock(g,'oak',true,13);chartMillStock(o,'oak',false,4);const flag=g.getAttribute('uv1'),uv=g.getAttribute('uv'),p=g.getAttribute('position'),n=g.getAttribute('normal');
      const top=Array.from({length:p.count},(_,i)=>i).filter(i=>n.getY(i)>.9);const i=top[0]!,j=top.find(k=>Math.abs(p.getX(k)-p.getX(i))>1)!;
      expect(Math.abs(uv.getX(i)-uv.getX(j))).toBeCloseTo(1.5/1.8,5);expect(flag.getX(i)).toBeGreaterThan(.8);
      expect(Array.from({length:flag.count},(_,i)=>flag.getY(i)).filter(v=>v===1)).toHaveLength(8);expect(o.getAttribute('uv').array).toEqual(original);expect(o.getAttribute('uv1').getX(0)).toBe(-1);
      expect(insideOccupiedFabric(1,7.21,-3)).toBe(false);expect(insideOccupiedFabric(-35,0,4)).toBe(false);expect(insideOccupiedFabric(34,.8,-6)).toBe(true);
    }finally{g.dispose();o.dispose();}
  });
  it('uses target-size fallbacks, local-only decoded samples, failure and cancelled callbacks on the original texture only',async()=>{
    const imgs:Img[]=[];class Img{naturalWidth=0;naturalHeight=0;decoding='';onload:(()=>void)|null=null;onerror:(()=>void)|null=null;set src(url:string){expect(Object.values(VILLA_INTERIOR_SWATCHES)).toContain(url);imgs.push(this);}}
    const ctx={fillRect:vi.fn(),drawImage:vi.fn()};vi.stubGlobal('Image',Img);vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});const cb=vi.fn(),s=interiorSwatches(cb);const allocated=Object.values(s.maps),events=allocated.map(t=>{const f=vi.fn();t.addEventListener('dispose',f);return f;});
    const [o,t,p]=imgs;[o!.naturalWidth,o!.naturalHeight]=ROOM_FINISH_DATA.oak;o!.onload!();t!.naturalWidth=t!.naturalHeight=1;t!.onload!();const late=p!.onload!;s.dispose();s.dispose();late();
    expect(await s.ready).toEqual({oak:'decoded',limestone:'failed',plaster:'cancelled'});expect(cb).toHaveBeenCalledTimes(1);expect(ctx.drawImage).toHaveBeenCalledTimes(1);events.forEach(f=>expect(f).toHaveBeenCalledTimes(1));
    const mat=new THREE.MeshStandardMaterial();bindMillMaterial(mat,s.maps.oak,'oak');expect(mat.customProgramCacheKey()).toContain('domestic-workpiece');mat.dispose();
  });
  it('never allocates a normal map on the software path and binds a linear relief map on the hardware path',()=>{
    const urls:string[]=[];const fills:string[]=[];
    class Img{naturalWidth=0;naturalHeight=0;decoding='';onload:(()=>void)|null=null;onerror:(()=>void)|null=null;set src(url:string){urls.push(url);}}
    class Ctx{fillStyle='';fillRect(_x:number,_y:number,_w:number,_h:number){fills.push(this.fillStyle);}drawImage=vi.fn();}
    const ctx=new Ctx();vi.stubGlobal('Image',Img);vi.stubGlobal('document',{createElement:()=>({width:0,height:0,getContext:()=>ctx})});
    const cb=vi.fn();
    // The software rasterizer must not request, allocate, upload or bind a relief map.
    const software=interiorSwatches(cb,p=>p,{normals:false});
    expect(urls).toEqual(Object.values(VILLA_INTERIOR_SWATCHES));
    expect(software.normalMaps).toBeNull();
    const scene=new THREE.Scene(),mat=new THREE.MeshStandardMaterial();
    mat.userData.villaInteriorFinish='oak';scene.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),mat));
    bindRoomSurfaces(scene,software.maps,software.normalMaps);
    expect(mat.normalMap).toBeNull();
    expect(mat.map).toBe(software.maps.oak);
    expect(fills).not.toContain('rgb(128,128,255)');
    software.dispose();
    // The hardware path loads the relief maps, keeps them linear and binds them.
    const requested=urls.length;
    const hardware=interiorSwatches(cb,p=>p,{normals:true});
    expect(urls.slice(requested)).toEqual([...Object.values(VILLA_INTERIOR_SWATCHES),...Object.values(VILLA_INTERIOR_SWATCH_NORMALS)]);
    expect(hardware.normalMaps).not.toBeNull();
    expect(hardware.normalMaps!.oak.colorSpace).toBe(THREE.NoColorSpace);
    expect(hardware.normalMaps!.oak.wrapS).toBe(THREE.RepeatWrapping);
    const relief=new THREE.MeshStandardMaterial();relief.userData.villaInteriorFinish='oak';
    const reliefScene=new THREE.Scene();reliefScene.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),relief));
    bindRoomSurfaces(reliefScene,hardware.maps,hardware.normalMaps);
    expect(relief.normalMap).toBe(hardware.normalMaps!.oak);
    expect(relief.normalScale.x).toBeCloseTo(ROOM_NORMAL_SCALE.oak,6);
    expect(relief.normalScale.y).toBeCloseTo(ROOM_NORMAL_SCALE.oak,6);
    expect(fills).toContain('rgb(128,128,255)'); // a flat, identity normal until the map decodes
    hardware.dispose();
  });

  it('hangs a real ceiling over every room: a dropped soffit, a moulded cornice and a panelled dado',()=>{
    const scene=new THREE.Scene();
    const materials=Object.fromEntries(['oak','stone','plaster','glass','bronze','roof'].map(k=>[k,new THREE.MeshStandardMaterial({name:k,transparent:k==='glass'})])) as VillaSurfaces;
    const shell=createVillaEnvelope(scene,materials);
    const meshOf=(name:string)=>{const found:THREE.Mesh[]=[];shell.traverse(o=>{if(o instanceof THREE.Mesh&&(o.material as THREE.MeshStandardMaterial).name===name)found.push(o);});return found;};
    const ceiling=meshOf('inside/chalk-soffit')[0]!,boards=meshOf('inside/limed-oak-wall')[0]!,caps=meshOf('inside/waxed-ash')[0]!,walls=meshOf('inside/lime-finish')[0]!;
    const colour=(mesh:THREE.Mesh,tint:readonly number[])=>{
      const c=mesh.geometry.getAttribute('color');let best=Infinity;
      for(let i=0;i<c.count;i++)best=Math.min(best,Math.max(Math.abs(c.getX(i)-tint[0]!),Math.abs(c.getY(i)-tint[1]!),Math.abs(c.getZ(i)-tint[2]!)));
      return best;
    };
    try{
      // Plain interior surfaces: one side, no emission, no cut-out.
      for(const m of [ceiling,boards,caps,walls]){
        expect(m.material.side).toBe(THREE.FrontSide);
        expect(m.material.emissive.getHex()).toBe(0);
        expect(m.material.alphaTest).toBe(0);
        expect(m.material.transparent).toBe(false);
      }
      // The role is unchanged: plaster still binds one swatch on wall and ceiling.
      expect(ceiling.material.userData.villaInteriorFinish).toBe('plaster');
      expect(walls.material.userData.villaInteriorFinish).toBe('plaster');
      // The soffit hangs a real drop below the slab instead of meeting it flush.
      expect(VILLA_CEILING_DROP).toBeGreaterThanOrEqual(.06);
      expect(VILLA_CEILING_DROP).toBeLessThanOrEqual(.10);
      const ground=hit(shell,[-8,1.6,4],[0,1,0],3)!;
      expect(ground.object).toBe(ceiling);
      expect(ground.point.y).toBeCloseTo(3.4-VILLA_CEILING_DROP,2);
      const upper=hit(shell,[12.5,5.2,-13.6],[0,1,0],3)!;
      expect(upper.object).toBe(ceiling);
      expect(upper.point.y).toBeCloseTo(7-VILLA_CEILING_DROP,2);
      // A moulded cornice closes the wall head: the band over the wall sits just
      // under the soffit, and the plain ceiling resumes beyond its projection.
      const cornice=hit(shell,[-2,1.6,-18.05],[0,1,0],3)!;
      expect(cornice.object).toBe(ceiling);
      expect(cornice.point.y).toBeLessThan(3.4-VILLA_CEILING_DROP);
      expect(cornice.point.y).toBeGreaterThan(3.4-VILLA_CEILING_DROP-.01);
      const soffit=hit(shell,[-2,1.6,-17.5],[0,1,0],3)!;
      expect(soffit.object).toBe(ceiling);
      expect(soffit.point.y).toBeCloseTo(3.4-VILLA_CEILING_DROP,2);
      // The dado is panelled timber with a planted cap rail, not a painted stripe,
      // and it never crosses an opening: the pool-garden door on the west wall
      // stands clear, so the wainscot lives on the returns beside it.
      expect(hit(shell,[-23.5,.6,3.9],[-1,0,0],1.2)).toBeUndefined();
      const panel=hit(shell,[-23.63,.6,8.0],[0,0,1],1.2)!;
      expect(panel.object).toBe(boards);
      expect(panel.point.z).toBeGreaterThan(8.84);
      expect(panel.point.z).toBeLessThan(8.88);
      const cap=hit(shell,[-23.63,1.15,8.0],[0,0,1],1.2)!;
      expect(cap.object).toBe(caps);
      expect(cap.point.z).toBeGreaterThan(8.82);
      expect(cap.point.z).toBeLessThan(8.86);
      // The dining room reads its own dado from the dining side of the wall.
      const dining=hit(shell,[-11.5,.6,-7.9],[0,0,-1],1.2)!;
      expect(dining.object).toBe(boards);
      expect(dining.point.z).toBeGreaterThan(-8.88);
      expect(dining.point.z).toBeLessThan(-8.84);
      const diningCap=hit(shell,[-11.5,1.15,-7.9],[0,0,-1],1.2)!;
      expect(diningCap.object).toBe(caps);
      // Every room keeps its own paint: one role, many vertex tints, zero bytes.
      const living=roomTint(-24.05,1.7,3.9,'wall');
      expect(colour(walls,[living[0],living[1]*.99,living[2]*.974])).toBeLessThan(1e-6);
      expect(colour(walls,[.43,.46,.45])).toBeLessThan(1e-6);
      const livingCeiling=roomTint(-8,3.3,4,'ceiling');
      const ensuiteCeiling=roomTint(-10,6.9,-12,'ceiling');
      expect(colour(ceiling,livingCeiling)).toBeLessThan(1e-6);
      expect(colour(ceiling,ensuiteCeiling)).toBeLessThan(1e-6);
      expect(livingCeiling[0]).not.toBeCloseTo(ensuiteCeiling[0],3);
    }finally{
      scene.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
      for(const m of new Set(Object.values(materials)))m.dispose();
      scene.clear();
    }
  });

  it('leaves the room usable when a relief map fails to decode',async()=>{
    const imgs:Img[]=[];
    class Img{naturalWidth=0;naturalHeight=0;decoding='';onload:(()=>void)|null=null;onerror:(()=>void)|null=null;set src(url:string){imgs.push(this);}}
    class Ctx{fillStyle='';fillRect(_x:number,_y:number,_w:number,_h:number){}drawImage=vi.fn();}
    const ctx=new Ctx();vi.stubGlobal('Image',Img);vi.stubGlobal('document',{createElement:()=>({width:0,height:0,getContext:()=>ctx})});
    const cb=vi.fn(),s=interiorSwatches(cb,p=>p,{normals:true});
    const [oak,limestone,plaster]=imgs;
    [oak!.naturalWidth,oak!.naturalHeight]=ROOM_FINISH_DATA.oak;oak!.onload!();
    [limestone!.naturalWidth,limestone!.naturalHeight]=ROOM_FINISH_DATA.limestone;limestone!.onload!();
    [plaster!.naturalWidth,plaster!.naturalHeight]=ROOM_FINISH_DATA.plaster;plaster!.onload!();
    for(const img of imgs.slice(3))img.onerror!();
    expect(await s.ready).toEqual({oak:'decoded',limestone:'decoded',plaster:'decoded','oak-normal':'failed','limestone-normal':'failed','plaster-normal':'failed'});
    const mat=new THREE.MeshStandardMaterial();mat.userData.villaInteriorFinish='plaster';
    const scene=new THREE.Scene();scene.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),mat));
    bindRoomSurfaces(scene,s.maps,s.normalMaps);
    // The failed map keeps its flat fallback: the room still renders, unchanged.
    expect(mat.normalMap).toBe(s.normalMaps!.plaster);
    expect((mat.normalMap!.image as HTMLCanvasElement).width).toBe(128);
    expect(ctx.drawImage).toHaveBeenCalledTimes(3);
    s.dispose();
  });
});
