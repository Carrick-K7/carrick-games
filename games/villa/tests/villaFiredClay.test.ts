import * as THREE from 'three';
import { afterEach,expect,it,vi } from 'vitest';
import { celadonTile, loadCeladon, wetWallPanel } from '../src/villaCeladon.js';
import { VILLA_CELADON } from '../src/villaCeladonData.js';

import {fitRoomLining,roomFinishes} from '../src/villaRoomLining.js';
import {VillaModelBuilder} from '../src/villaModel.js';
import {VILLA_BLOCKS} from '../src/villaWorld.js';

function survey(inspect:(root:THREE.Group,m:ReturnType<typeof roomFinishes>)=>void){
  const b=new VillaModelBuilder(new THREE.Scene(),'linings'),m=roomFinishes();
  fitRoomLining(b,m);b.finish();b.root.updateMatrixWorld(true);
  try{inspect(b.root,m);}
  finally{
    const stock=new Set<THREE.MeshStandardMaterial>([...Object.values(m.floor),m.wall,m.reveals,m.rail,m.tile,m.board,m.ceiling,m.ceramicJoint]);
    b.root.traverse(o=>{
      if(o instanceof THREE.Mesh){stock.add(o.material);o.geometry.dispose();}
    });
    for(const material of stock){
      material.map?.dispose();material.normalMap?.dispose();material.dispose();
    }
  }
}

it('beds four brass rings on the actual plaster returns with a clear opening for the tilted key',()=>{
  survey(root=>{
    for(const [x,y,z,nx,nz]of [[-1.77,1.275,8.89,0,-1],[-14.73,1.13,-9.11,0,-1],[-4.11,4.73,4.05,-1,0],[23.23,4.73,-8.89,0,1]] as const){
      const wall=VILLA_BLOCKS.find(v=>v.material==='plaster'&&Math.abs(x-v.x)<v.w/2+1e-5&&Math.abs(z-v.z)<v.d/2+1e-5&&Math.abs(y-v.y)<v.h/2);
      expect(wall).toBeDefined();
      expect(nx?(wall!.x+nx*wall!.w/2):(wall!.z+nz*wall!.d/2)).toBeCloseTo(nx?x:z,5);
      const read=(u:number,v:number)=>{
        const ray=new THREE.Raycaster(new THREE.Vector3(x+.07*nx+u*nz,y+v,z+.07*nz-u*nx),new THREE.Vector3(-nx,0,-nz),0,.071);
        const hit=ray.intersectObject(root,true)[0]!;
        return {mat:(hit.object as THREE.Mesh).material.name,depth:.07-hit.distance};
      };
      for(const u of [-.037,.037])for(const v of [-.032,.032]){
        const ring=read(u,v);
        expect(ring.mat).toBe('inside / satin architrave brass');
        expect(ring.depth).toBeCloseTo(.00545,5);
      }
      expect(read(.0264,.0001).mat).toBe('inside / plate shadow');
      const high=read(.002,.017),low=read(.002,-.019);
      expect(high.mat).toBe('inside / ivory porcelain rocker');
      expect(low.mat).toBe(high.mat);
      expect(low.depth-high.depth).toBeCloseTo(Math.tan(Math.PI/45)*.036,5);
      expect(high.depth).toBeGreaterThan(.008);
      expect(low.depth).toBeLessThan(.01235);
    }
  });
});

it('joins the whole width of both cap mitres, without a second exposed end face at either elbow',()=>{
  survey((root,m)=>{
    const mesh=root.children.find(o=>o instanceof THREE.Mesh&&o.material===m.rail)!;
    for(const [x,y,z] of [[-24.088,1.173,8.878],[17.122,4.773,8.878]]){
      for(const d of [.009,.022,.031])for(const e of [-.00005,.00005]){
        const ray=new THREE.Raycaster(new THREE.Vector3(x+d+e,y+.015,z-d),new THREE.Vector3(0,-1,0),0,.028);
        const hits=ray.intersectObject(mesh,false);
        expect(hits).toHaveLength(1);
        expect(hits[0]!.point.y).toBeCloseTo(y,5);
      }
    }
  });
});

it('preserves the developed oak chart on the individual reeds and the four master bed beads',()=>{
  survey((root,m)=>{
    const mesh=root.children.find(o=>o instanceof THREE.Mesh&&o.material===m.board) as THREE.Mesh;
    const g=mesh.geometry,uv=g.getAttribute('uv'),p=g.getAttribute('position');
    let min=Infinity,profiles=0;
    for(let i=0;i<p.count;i+=3){
      const area=(uv.getX(i+1)-uv.getX(i))*(uv.getY(i+2)-uv.getY(i))-
        (uv.getY(i+1)-uv.getY(i))*(uv.getX(i+2)-uv.getX(i));
      min=Math.min(min,Math.abs(area));
      if(p.getZ(i)>.126&&p.getZ(i)<.14&&p.getY(i)>4.894)profiles++;
    }
    expect(min).toBeGreaterThan(1e-9);
    expect(profiles).toBeGreaterThan(60);
  });
});
it('presses the joint bed to a measured recess on all three installed runs, including the east return',()=>{
  survey((root,m)=>{
    const faces=root.children.filter(o=>o instanceof THREE.Mesh&&[m.tile,m.ceramicJoint].includes(o.material));
    const fixtures=root.children.filter(o=>o instanceof THREE.Mesh&&o.material.name.startsWith('inside / ')) as THREE.Mesh[];
    const edges=new Set(fixtures.map(o=>o.material as THREE.MeshStandardMaterial));
    expect(edges.size).toBe(3);
    for(const mat of edges){
      const shader={...THREE.ShaderLib.standard,uniforms:{}} as Parameters<THREE.Material['onBeforeCompile']>[0];
      mat.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
      expect(shader.vertexShader).toContain('centroid out');
      expect(shader.fragmentShader).toContain('centroid in');
    }
    for(const [x,z,w,dx,dz] of [[12.5,-8.883,8.75,0,1],[16.885,-6.71,4.3,-1,0],[-8.47,-8.882,8.79,0,1]]){
      const n=Math.round(w/.24);
      const pick=(u:number)=>{
        const start=new THREE.Vector3(x+dx*.03+dz*u,3.804,z+dz*.03-dx*u);
        const ray=new THREE.Raycaster(start,new THREE.Vector3(-dx,0,-dz),0,.032);
        const hit=ray.intersectObjects(faces,false)[0]!;
        return {mat:(hit.object as THREE.Mesh).material,depth:.03-hit.distance};
      };
      for(const index of [1,Math.floor(n/2),n-1]){
        const u=w*(index/n-.5),joint=pick(u);
        expect(joint.mat===m.ceramicJoint).toBe(true);
        expect(joint.depth).toBeCloseTo(.00955,5);
        for(const dir of [-1,1]){
          const body=pick(u+dir*.012);
          expect(body.mat===m.tile).toBe(true);
          expect(body.depth-joint.depth).toBeGreaterThan(.00174);
          expect(body.depth-joint.depth).toBeLessThan(.00296);
        }
      }
    }
  });
});

afterEach(()=>vi.unstubAllGlobals());

it('fires every shoulder from behind the bed to a tangent crown without degenerate charts or reversed normals',()=>{
  let count=0,triangles=0,minUv=Infinity,minFacing=Infinity,maxLength=0;
  for(const [w,h,run] of [[8.75,2.46,0],[4.3,2.46,1],[8.79,1.42,2]] as const){
    const g=wetWallPanel(w,h,run),idx=g.index!,p=g.getAttribute('position');
    const uv=g.getAttribute('uv'),n=g.getAttribute('normal');
    const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),face=a.clone(),direction=a.clone();
    const xy=new Set<string>();
    for(let i=0;i<p.count;i++){
      maxLength=Math.max(maxLength,Math.abs(1-a.fromBufferAttribute(n,i).lengthSq()));
      if(n.getZ(i)===1&&i%217===216)xy.add(uv.getX(i)+'/'+uv.getY(i));
    }
    expect(xy.size).toBe(Math.round(w/.24)*Math.round(h/.39));count+=xy.size;
    triangles+=idx.count/3;
    for(let i=0;i<idx.count;i+=3){
      const ia=idx.getX(i),ib=idx.getX(i+1),ic=idx.getX(i+2);
      a.fromBufferAttribute(p,ia);b.fromBufferAttribute(p,ib);c.fromBufferAttribute(p,ic);
      face.crossVectors(b.sub(a),c.sub(a)).normalize();
      direction.fromBufferAttribute(n,ia).add(a.fromBufferAttribute(n,ib)).add(c.fromBufferAttribute(n,ic)).normalize();
      minFacing=Math.min(minFacing,face.dot(direction));
      const area=(uv.getX(ib)-uv.getX(ia))*(uv.getY(ic)-uv.getY(ia))-(uv.getY(ib)-uv.getY(ia))*(uv.getX(ic)-uv.getX(ia));
      minUv=Math.min(minUv,area);
    }
    g.dispose();
  }
  expect(count).toBe(472);
  expect(triangles).toBe(472*408);
  expect(maxLength).toBeLessThan(1e-6);
  expect(minFacing).toBeGreaterThan(.964);
  expect(minUv).toBeGreaterThan(1e-9);
});

it('opens each joint, rolls the corner and buries the foot behind the mineral backing',()=>{
  const g=wetWallPanel(1.20,1.17),m=celadonTile(),mesh=new THREE.Mesh(g,m);
  const z=(u:number,v=.18)=>new THREE.Raycaster(new THREE.Vector3(-.36+u,v,.05),new THREE.Vector3(0,0,-1))
    .intersectObject(mesh,false)[0]?.point.z;
  try{
    for(const i of [-.00169,0,.00169])expect(z(i)).toBeUndefined();
    expect(z(.00173)!).toBeLessThan(0);
    expect(z(.0029,.0029)).toBeUndefined();
    expect(z(.005,.005)!).toBeGreaterThan(.004);
    const heights=[.0018,.0025,.0032,.004,.005,.0063].map(x=>z(x)!);
    for(let i=1;i<heights.length;i++)expect(heights[i]!).toBeGreaterThan(heights[i-1]!);
    expect(z(.011)!).toBeCloseTo(z(.0063)!,5);
  }finally{g.dispose();m.map!.dispose();m.normalMap!.dispose();m.dispose();}
});

for(const failed of [false,true])it('keeps one colour/slip pair through '+(failed?'a short stream':'a full delivery'),async()=>{
  const m=celadonTile(),onReady=vi.fn(),close=vi.fn(),disposed=vi.fn();
  const a=m.map,b=m.normalMap;
  for(const texture of [a,b])texture!.addEventListener('dispose',disposed);
  vi.stubGlobal('createImageBitmap',async()=>({width:2048,height:2048,close}));
  vi.stubGlobal('fetch',async(url:string)=>{
    const {grain,relief}=VILLA_CELADON;
    const file=url===grain.path?grain:relief;
    return {ok:true,blob:async()=>({size:file.bytes-(failed&&file===relief?1:0)})};
  });
  const stock=loadCeladon(m,x=>x,onReady);
  try{
    expect(await stock.ready).toEqual({grain:'decoded',relief:failed?'failed':'decoded'});
    expect(m.map===a).toBe(failed);expect(m.normalMap===b).toBe(failed);
    expect(onReady).toHaveBeenCalledTimes(failed?0:1);
    expect(disposed).toHaveBeenCalledTimes(failed?0:2);
    expect(m.map!.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(m.normalMap!.colorSpace).toBe(THREE.NoColorSpace);
    expect(m.normalMap!.userData.villaRelief).toBe('glaze');
    expect(m.normalScale.toArray()).toEqual([1,1]);
    expect(m.customProgramCacheKey()).toContain('|centroid');
  }finally{stock.dispose();stock.dispose();m.map!.dispose();m.normalMap!.dispose();m.dispose();}
  expect(close).toHaveBeenCalledTimes(failed?1:2);
});
