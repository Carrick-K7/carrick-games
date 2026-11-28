import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createVillaPeripheralLandscape, VILLA_ALPINE_FOOTHILLS_BUDGET } from '../src/villaAlpineFoothills.js';
import { addVillaDistantRidges } from '../src/villaDistantRidges.js';
import { ALPINE_LAKE_Y, villaLakeSections } from '../src/villaAlpineLake.js';
import { ALPINE_ROAD, VillaAlpineRoad } from '../src/villaAlpineRoad.js';
import { createVillaEstateFence } from '../src/villaTerrainModel.js';

type Surface = THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
const meshes = (r: THREE.Object3D) => { const out: Surface[]=[]; r.traverse(o=>{if(o instanceof THREE.Mesh) out.push(o);}); return out; };
function release(root: THREE.Object3D) {
  const mats=new Set<THREE.MeshStandardMaterial>(), maps=new Set<THREE.Texture>();
  for(const m of meshes(root)){ m.geometry.dispose(); mats.add(m.material); if(m.material.map) maps.add(m.material.map); }
  for(const t of maps)t.dispose(); for(const m of mats)m.dispose(); root.clear();
}
const down = (x:number,z:number) => new THREE.Raycaster(new THREE.Vector3(x,115,z),new THREE.Vector3(0,-1,0));
function eachTriangle(g: THREE.BufferGeometry, visit:(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,i:number,j:number,k:number)=>void) {
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(), index=g.index!, p=g.getAttribute('position');
  for(let n=0;n<index.count;n+=3){const i=index.getX(n),j=index.getX(n+1),k=index.getX(n+2);visit(a.fromBufferAttribute(p,i),b.fromBufferAttribute(p,j),c.fromBufferAttribute(p,k),i,j,k);}
}
/** SAT on the footprint, not a vertex-only test that would permit a triangle across a site corner. */
function enters(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,x0:number,x1:number,z0:number,z1:number) {
  if(Math.max(a.x,b.x,c.x)<=x0 || Math.min(a.x,b.x,c.x)>=x1 || Math.max(a.z,b.z,c.z)<=z0 || Math.min(a.z,b.z,c.z)>=z1)return false;
  for(const [p,q] of [[a,b],[b,c],[c,a]]){
    const nx=q.z-p.z,nz=p.x-q.x, pa=nx*a.x+nz*a.z,pb=nx*b.x+nz*b.z,pc=nx*c.x+nz*c.z;
    const rx=nx*(nx>0?x0:x1),rz=nz*(nz>0?z0:z1), sx=nx*(nx>0?x1:x0),sz=nz*(nz>0?z1:z0);
    if(Math.max(pa,pb,pc)<rx+rz || Math.min(pa,pb,pc)>sx+sz)return false;
  }
  return true;
}

describe('Villa tree-free glacial valley and public shore road',()=>{
  const root=new THREE.Group(), fence=new THREE.Group(); let regions:ReturnType<typeof createVillaPeripheralLandscape>, valley:Surface[], hill:Surface;
  beforeAll(()=>{regions=createVillaPeripheralLandscape(root);valley=meshes(regions.root);hill=addVillaDistantRidges(root,11,52) as Surface;root.updateMatrixWorld(true);
    createVillaEstateFence(fence,new THREE.MeshStandardMaterial());fence.updateMatrixWorld(true);});
  afterAll(()=>{release(root);release(fence);});
  it('keeps every triangle out of gameplay and the full airfield, with finite, cullable, individually bounded sectors',()=>{
    expect(regions.root.name).toBe('villa-alpine-foothills');expect(regions.colliders).toEqual([]);
    expect(valley.map(m=>m.name).sort()).toEqual(['alpine/east','alpine/north','alpine/south','alpine/west']);
    expect(valley.length).toBeLessThanOrEqual(VILLA_ALPINE_FOOTHILLS_BUDGET.maxMeshes);
    const count=valley.reduce((n,m)=>n+m.geometry.index!.count/3,0);
    if(process.env.VILLA_ALPINE_PROFILE)console.info('Alpine surfaces:',Object.fromEntries([...valley,hill].map(m=>[m.name,m.geometry.index!.count/3])));
    expect(count).toBeLessThanOrEqual(VILLA_ALPINE_FOOTHILLS_BUDGET.maxTriangles);
    const tris = count+hill.geometry.index!.count/3; expect(tris).toBeLessThan(30000);
    for(const m of [...valley,hill]){
      const g=m.geometry, p=g.getAttribute('position');expect(g.index?.array).toBeInstanceOf(Uint16Array);
      for(const attr of Object.values(g.attributes))expect(attr.count===p.count && Array.from(attr.array).every(Number.isFinite)).toBe(true);
      expect(m.frustumCulled && !m.castShadow && !m.receiveShadow).toBe(true);expect(g.userData.villaRigidBatch).toBe(true);
      expect(g.boundingBox!.min.y).toBeLessThan(-1.14);expect(g.boundingSphere!.radius).toBeGreaterThan(10);
      let first:string|undefined;eachTriangle(g,(a,b,c)=>{if(!first && (enters(a,b,c,-42,64,-60,164) || enters(a,b,c,75,170,-74,96)))first=JSON.stringify([a.toArray(),b.toArray(),c.toArray()]);});
      expect(first,m.name+' entire surface clears both sites').toBeUndefined();
    }
    // Preserve real per-axis submission bounds, not four copies of a 360° shell.
    expect(valley.find(m=>m.name.endsWith('east'))!.geometry.boundingBox!.min.x).toBeGreaterThan(100);
    expect(valley.find(m=>m.name.endsWith('west'))!.geometry.boundingBox!.max.x).toBeLessThan(-42);
    expect(valley.find(m=>m.name.endsWith('north'))!.geometry.boundingBox!.max.z).toBeLessThan(-60);
    expect(valley.find(m=>m.name.endsWith('south'))!.geometry.boundingBox!.min.z).toBeGreaterThan(152);
  });
  it('presents a continuous, variable peak-and-pass skyline in every compass sector',()=>{
    const origin=new THREE.Vector3(11,3,52), ray=new THREE.Raycaster(), elevations:number[]=[];
    for(let a=0;a<360;a+=4){const heading=(a-45)*Math.PI/180;let lo=0, hi=58;
      for(let j=0;j<8;j++){
        const d=(lo+hi)/2;ray.set(origin,new THREE.Vector3(Math.cos(heading),Math.tan(d*Math.PI/180),Math.sin(heading)).normalize());
        if(ray.intersectObject(hill).length)lo=d;else hi=d;
      }
      elevations.push(lo);
    }
    for(let sector=0;sector<4;sector++){
      const s=elevations.slice(Math.ceil(22.5*sector),Math.ceil(22.5*(sector+1)));
      expect(Math.min(...s),'no flat gap').toBeGreaterThan(2.4);
      expect(Math.max(...s)-Math.min(...s),'open passes alongside peaks').toBeGreaterThan(7.5);
      expect(Math.max(...s)).toBeGreaterThan(13.2);
    }
  });
  it('exposes tall rocky ribs even above sheltered snowfields; accumulation responds to face and elevation',()=>{
    const g=hill.geometry,c=g.getAttribute('color'),n=new THREE.Vector3(),v=new THREE.Vector3();
    const areas={ low:[0,0], high:[0,0], gentle:[0,0], steep:[0,0] };let lowSnow=Infinity,highRock=-Infinity;
    const snow=(i:number)=>c.getZ(i)>.53 && c.getY(i)>.36;
    eachTriangle(g,(a,b,d,i,j,k)=>{
      const ice=snow(i);if(ice!==snow(j)||ice!==snow(k))return;
      n.subVectors(b,a).cross(v.subVectors(d,a));const area=n.length()/2;if(area<.01)return;n.normalize();
      const y=(a.y+b.y+d.y)/3;if(ice)lowSnow=Math.min(lowSnow,y);else highRock=Math.max(highRock,y);
      if(y<17)areas.low[+ice]+=area; if(y>46)areas.high[+ice]+=area;
      if(y>27 && y<49){if(n.y>.62)areas.gentle[+ice]+=area;if(n.y<.36)areas.steep[+ice]+=area;}
    });
    const fraction=(a:number[])=>a[1]/(a[0]+a[1]);
    expect(lowSnow).toBeLessThan(29);expect(highRock).toBeGreaterThan(47);
    expect(fraction(areas.high)).toBeGreaterThan(.27);expect(fraction(areas.low)).toBeLessThan(.14);
    expect(fraction(areas.gentle)-fraction(areas.steep),'shelves retain more snow than cliffs at the SAME elevations').toBeGreaterThan(.14);
  });
  it('closes both banks on the same level waterline with an elongated lake, eroded points and two widening reaches',()=>{
    const lake=valley.find(m=>m.name==='alpine/west')!, rows=villaLakeSections(), p=lake.geometry.getAttribute('position');
    const ends=rows[rows.length-1].z-rows[0].z,widths=rows.map(r=>r.near-r.far);expect(ends).toBeGreaterThan(136);expect(Math.max(...widths)).toBeGreaterThan(51);expect(ends/Math.max(...widths)).toBeGreaterThan(2.2);
    expect(rows[0].near).toBe(rows[0].far);expect(rows[rows.length-1].near).toBe(rows[rows.length-1].far);
    expect(rows.some(r=>r.z>-7 && r.z<9 && r.near> -45)).toBe(true);
    const edgePoints = new Map<string,number>(),key=(x:number,z:number)=>`${Math.fround(x)},${Math.fround(z)}`;
    for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-ALPINE_LAKE_Y)<1e-6){const k=key(p.getX(i),p.getZ(i));edgePoints.set(k,(edgePoints.get(k)??0)+1);}
    for(const r of rows)for(const x of [r.near,r.far])expect(edgePoints.get(key(x,r.z)),`water and strand at ${x},${r.z}`).toBeGreaterThanOrEqual(2);
    for(let i=4;i<rows.length-5;i+=5){const a=rows[i],b=rows[i+1],z=(a.z+b.z)/2;
      // The viaduct deliberately covers part of the south inlet; sample the actual level water returned below it.
      for(const x of [(a.near+b.near)/2-.33,(a.far+b.far)/2+.33,(a.near+a.far+b.near+b.far)/4]) {
        expect(down(x,z).intersectObject(lake).some(h=>Math.abs(h.point.y-ALPINE_LAKE_Y)<1e-5)).toBe(true);
      }
      if(z>51)continue;
      for(const x of [(a.near+b.near)/2+.29,(a.far+b.far)/2-.29]){
        const y=down(x,z).intersectObject(lake)[0]!.point.y;expect(y).toBeGreaterThan(ALPINE_LAKE_Y+.008);expect(y,`dry beach ${x},${z}`).toBeLessThan(ALPINE_LAKE_Y+.48);
      }
    }
  });
  it('actually sees degrees of lake above the real west palings at standing, upstairs-window and terrace eyes',()=>{
    const west=valley.find(m=>m.name==='alpine/west')!;
    for(const [x,y,z,minimum] of [[-37.5,1.65,-13,5.0],[-38.7,1.65,7.3,8],[-24.5,5.25,3.2,7],[-21,8.85,3.2,10]]){
      let degrees=0;
      for(let a=.5;a<=33;a+=.45){
        const d=a*Math.PI/180,ray=new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(-Math.cos(d),-Math.sin(d),0));
        const first=ray.intersectObjects([west,fence])[0]; if(first && first.object===west && Math.abs(first.point.y-ALPINE_LAKE_Y)<.018)degrees+=.45;
      }
      expect(degrees,`wet visible vertical angle from ${x},${y},${z}`).toBeGreaterThan(minimum);
    }
  });
  it('lays uninterrupted crowned asphalt, inset edge lines, regular dash/gap spacing and safe shoulders through opposing curves',()=>{
    const road=new VillaAlpineRoad(), lanes=valley.filter(m=>m.name==='alpine/west'||m.name==='alpine/south');
    let grade=0,left=0,right=0;for(let i=1;i<road.stations.length;i++){
      const a=road.stations[i-1],b=road.stations[i];grade=Math.max(grade,Math.abs(a.y-b.y)/(b.s-a.s));
      const angle=Math.atan2(a.nx*b.nz-a.nz*b.nx,a.nx*b.nx+a.nz*b.nz);if(angle<0)left-=angle;else right+=angle;
    }
    expect(grade).toBeLessThan(.1);expect(left).toBeGreaterThan(1.6);expect(right).toBeGreaterThan(1.35);
    expect(ALPINE_ROAD.shoulder-ALPINE_ROAD.halfAsphalt).toBeGreaterThan(.7);
    for(let s=road.bridgeStart-44;s<road.southTurn+155;s+=3.671){
      const p=road.at(s);
      for(const offset of [-3.20,-1.4,0,1.4,3.20]){
        const x=p.x+offset*p.nx,z=p.z+offset*p.nz,h=down(x,z).intersectObjects(lanes)[0];expect(h,'continuous public paving').toBeDefined();
        expect(Math.abs(h!.point.y-(p.y-.018*Math.abs(offset)))).toBeLessThan(.034);
        const c=(h!.object as Surface).geometry.getAttribute('color'),v=h!.face!.a;
        if(Math.abs(offset)>3)expect(c.getY(v)).toBeGreaterThan(.5); // line is inset from actual asphalt and gravel
        else if(offset!==0)expect(c.getY(v)).toBeLessThan(.17);
        else if(Math.min(s%9,Math.abs(s%9-3.8),9-s%9)>.19)expect(c.getY(v)>.44).toBe(s%9<3.8);
      }
    }
  });
  it('owns the fixed opaque finish and genuinely different metric rock/water charts without sharing disposable instances',()=>{
    const second=new THREE.Group();createVillaPeripheralLandscape(second);
    try {
      const m=valley[0].material, other=meshes(second)[0].material;
      expect(valley.every(r=>r.material===m)).toBe(true);expect(m).not.toBe(other);expect(m.map).not.toBe(other.map);
      for(const mat of [hill.material,m,other]){
        expect(mat.fog && mat.depthWrite && mat.vertexColors && !mat.transparent && !mat.alphaTest).toBe(true);expect(mat.side).toBe(THREE.FrontSide);
        expect(mat.onBeforeCompile).toBe(THREE.Material.prototype.onBeforeCompile);
        const map=mat.map as THREE.DataTexture;expect(map.image.data.byteLength).toBe(128*128*4);expect(map.generateMipmaps).toBe(true);expect(map.wrapS).toBe(THREE.RepeatWrapping);
      }
      const west=valley.find(m=>m.name==='alpine/west')!,g=west.geometry,uv=g.getAttribute('uv'),p=g.getAttribute('position');
      const variations=new Set<number>();let directions=0;eachTriangle(g,(a,b,c,i,j,k)=>{
        if(Math.max(...[a,b,c].map(v=>Math.abs(v.y-ALPINE_LAKE_Y)))>.0001)return;
        for(const [u,v] of [[i,j],[j,k],[k,i]]){
          const dx=p.getX(v)-p.getX(u),dz=p.getZ(v)-p.getZ(u);if(Math.abs(dx)>1 && Math.abs(dz)<.01){directions++;variations.add(Math.round(1000*(uv.getY(v)-uv.getY(u))/dx));}
        }
      });expect(directions).toBeGreaterThan(650);expect(variations.size).toBeGreaterThan(2);
      let ours=0,theirs=0;m.map!.addEventListener('dispose',()=>ours++);other.map!.addEventListener('dispose',()=>theirs++);release(second);expect(theirs).toBe(1);expect(ours).toBe(0);
    } finally {release(second);}
  });
});
