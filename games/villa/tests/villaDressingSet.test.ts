import * as THREE from 'three';
import {describe,expect,it} from 'vitest';
import {brushStyles,dressingHair,ferruleCone,heldByCup,pencil} from '../src/villaVanityBrush.js';
import type {XYZ} from '../src/villaFittingGeometry.js';
import {FittedCaseBuilder} from '../src/villaCabinetDressings.js';
import {VILLA_MASTER_VANITY as desk} from '../src/villaBedroomLayout.js';
import {bureau,dresserStations} from '../src/villaVanityFinish.js';
import {crown,crownSupports} from '../src/villaVanityCrystal.js';
import {dressingSet,brushCup,carafe,creamLid,creamPot,scentCollar,stoneApron} from '../src/villaVanityObjects.js';
import {createVillaBedroom} from '../src/villaBedroom.js';
import {VillaCloseStock} from '../src/villaCloseStock.js';

// Check the edges of both actual indexed meshes. Nominal radii alone
// miss an oblique shaft cutting through a flat on the 12-sided cup.
function cuts(a:THREE.BufferGeometry,b:THREE.BufferGeometry,bearing?:number){
  const pa=a.getAttribute('position'),ia=a.index!;
  const pb=b.getAttribute('position'),ib=b.index!;
  const point=(j:number)=>new THREE.Vector3().fromBufferAttribute(pb,ib.getX(j));
  const tri=[];
  for(let j=0;j<ib.count;j+=3){
    const p=point(j),q=point(j+1),r=point(j+2);
    tri.push({p,q,r,lo:Math.min(p.y,q.y,r.y),hi:Math.max(p.y,q.y,r.y)});
  }
  const ray=new THREE.Ray(),hit=new THREE.Vector3(),end=hit.clone(),seen=new Set<number>();
  for(let i=0;i<ia.count;i+=3)for(let k=0;k<3;k++){
    const u=ia.getX(i+k),v=ia.getX(i+(k+1)%3);
    const id=Math.min(u,v)*pa.count+Math.max(u,v);
    if(seen.has(id))continue;
    seen.add(id);
    ray.origin.fromBufferAttribute(pa,u);end.fromBufferAttribute(pa,v);
    const lo=Math.min(ray.origin.y,end.y),hi=Math.max(ray.origin.y,end.y);
    const length=ray.direction.subVectors(end,ray.origin).length();
    ray.direction.normalize();
    for(const f of tri){
      if(f.lo>hi||f.hi<lo||!ray.intersectTriangle(f.p,f.q,f.r,false,hit))continue;
      if(bearing!==undefined&&Math.abs(hit.y-bearing)<1e-6)continue;
      const t=hit.distanceTo(ray.origin);
      if(t>1e-6&&t<length-1e-6)return hit.toArray();
    }
  }
  return null;
}
function clear(name:string,a:THREE.BufferGeometry,b:THREE.BufferGeometry,bearing?:number){
  expect(cuts(a,b,bearing),name).toBeNull();
  expect(cuts(b,a,bearing),name).toBeNull();
}

function surface(g:THREE.BufferGeometry){
  const p=g.getAttribute('position'),i=g.index!;
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone();
  let smallest=Infinity,volume=0;
  for(let k=0;k<i.count;k+=3){
    a.fromBufferAttribute(p,i.getX(k));
    b.fromBufferAttribute(p,i.getX(k+1));
    c.fromBufferAttribute(p,i.getX(k+2));
    smallest=Math.min(smallest,b.sub(a).cross(c.sub(a)).length());
    volume+=a.dot(b)/6;
  }
  g.computeBoundingBox();
  return {box:g.boundingBox!,volume,smallest,faces:i.count/3};
}

for(const fine of [false,true]){
  const label=fine?'close':'room';
  describe('dressing table, '+label,()=>{
    it('closes the separate glass body, liquid, stopper, ferrule and porcelain',()=>{
      const results=Object.entries({...carafe(fine),collar:scentCollar(fine),
        pot:creamPot(fine),lid:creamLid(fine),top:stoneApron(3.2,.82,fine)});
      for(const [name,g]of results){
        const {box,volume,smallest}=surface(g);
        if(process.env.DRESSING_STUDY)console.log(name,volume*1e6,box.min.y,box.max.y,smallest);
        expect(volume,name).toBeGreaterThan(0);
        expect(smallest,name).toBeGreaterThan(1e-13);
      }
    });
    it('clears the facets of the flacon, its scent, brass band and the actual cup bore',()=>{
      const {shell,perfume,cap}=carafe(fine);
      clear('scent inside glass',perfume,shell);
      clear('stopper inside neck',cap,shell);
      clear('band bears only on the shoulder',scentCollar(fine),shell,.093);
      const cup=brushCup(fine);
      for(const [j,style]of brushStyles.entries())clear('shaft '+j,pencil(style,fine),cup);
    });
    it('locates five graduated shafts between the bore and its floor',()=>{
      const contacts:number[]=[];
      for(const style of brushStyles){
        const [length]=style;
        const p=pencil(style,fine),stand=heldByCup(style);
        const {box}=surface(p);
        expect(box.min.y).toBeCloseTo(.014,6);
        const low=new THREE.Vector3(0,.098,0).applyMatrix4(stand);
        const high=new THREE.Vector3(0,length-.038,0).applyMatrix4(stand);
        const center=low.clone().lerp(high,(.111-low.y)/(high.y-low.y));
        const r=.0053+.0002*(.111-low.y)/(high.y-low.y);
        const gap=.0378-Math.hypot(center.x,center.z)-r/stand.elements[5];
        contacts.push(gap);
        expect(gap).toBeGreaterThan(.00019);
        expect(gap).toBeLessThan(.00085);
      }
      if(process.env.DRESSING_STUDY)console.log('lip',contacts);
    });
    it('separates the brush heads and preserves a tapered, shaded cut',()=>{
      const range=new Map<number,THREE.Box3>();
      let locks=0;
      for(const [j,style]of brushStyles.entries()){
        const bristles=dressingHair(style,fine);
        for(const g of [pencil(style,fine),ferruleCone(style,fine),bristles]){
          const {box,volume,smallest}=surface(g);
          if(process.env.DRESSING_STUDY)console.log(j,volume*1e6,smallest);
          expect(volume).toBeGreaterThan(0);
          expect(smallest).toBeGreaterThan(1e-13);
          if(g===bristles)range.set(j,box);
        }
        const colour=bristles.getAttribute('color');
        expect(colour.count).toBe(bristles.getAttribute('position').count);
        const red=Array.from({length:colour.count},(_,i)=>colour.getX(i));
        expect(Math.max(...red)-Math.min(...red)).toBeGreaterThan(.19);
        locks+=(colour.count-(fine?80*9:10*5)-2)/18;
      }
      for(let j=0;j<5;j++)for(let k=j+1;k<5;k++){
        if(process.env.DRESSING_STUDY)console.log('touch',j,k,range.get(j)!.intersectsBox(range.get(k)!));
        expect(range.get(j)!.intersectsBox(range.get(k)!)).toBe(false);
      }
      expect(locks).toBe(fine?brushStyles.reduce((sum,[,,a,b])=>sum+Math.round(205+4150*(a+b)),0):0);
    });
  });
}

it('preserves the sloped hair envelope on both axes of all five brushes',()=>{
  for(const style of brushStyles){
    const regular=dressingHair(style,false),close=dressingHair(style,true);
    const a=surface(regular).box,b=surface(close).box;
    for(const axis of ['x','y','z'] as const){
      expect(Math.abs(a.max[axis]-b.max[axis])).toBeLessThan(.0036);
      expect(Math.abs(a.min[axis]-b.min[axis])).toBeLessThan(.0036);
    }
    regular.dispose();close.dispose();
  }
});

it('substitutes only the still life in its own room and leaves the mirror and stool alone',()=>{
  const root=new THREE.Group(),stock=new VillaCloseStock();
  const result=createVillaBedroom(root,stock);
  stock.finish();
  const initial=result.vanity.geometry;
  const camera=new THREE.PerspectiveCamera(58,16/9,.01,100);
  camera.position.set(-22.3,5,1.8);
  const totals:number[]=[];
  stock.withFine(parts=>{
    expect(result.vanity.geometry).not.toBe(initial);
    expect(parts.every(x=>x.mesh.geometry===x.near)).toBe(true);
    const count=(g:THREE.BufferGeometry)=>(g.index?.count??g.getAttribute('position').count)/3;
    for(const key of ['near','distant'] as const)
      totals.push(parts.reduce((n,item)=>n+count(item[key]),0));
    if(process.env.DRESSING_STUDY)console.log(parts.length,'merged surfaces',totals);
    expect(parts.length).toBe(7);
  },camera,1080);
  expect(totals[0]).toBeGreaterThan(totals[1]);
  expect(result.vanity.geometry).toBe(initial);
  camera.position.set(-18.3,5.1,6.6);
  stock.withFine(parts=>expect(parts.length).toBe(0),camera,1080);
});

it('keeps glass behind and in front of the perfume in one transparent draw at both distances',()=>{
  const root=new THREE.Group(),stock=new VillaCloseStock();
  const {vanity}=createVillaBedroom(root,stock);
  const mat=vanity.material as THREE.MeshStandardMaterial;
  expect(mat.transparent&&mat.vertexColors&&!mat.depthWrite).toBe(true);
  expect(mat.metalness).toBe(0);
  function inspect(){
    const g=vanity.geometry,index=g.index!,mark=g.getAttribute('flacon'),tint=g.getAttribute('color');
    expect(mark.count).toEqual(g.getAttribute('position').count);
    const ids=new Set<number>(),runs:number[]=[];
    let level=-Infinity,base=Infinity;
    for(let i=0;i<index.count;i+=3){
      let layer=0;
      for(let k=0;k<3;k++){
        const j=index.getX(i+k),code=mark.getW(j);
        layer=Math.max(layer,code);
        if(code===2){
          ids.add(j);
          level=Math.max(level,mark.getY(j));base=Math.min(base,mark.getY(j));
          if(tint.getX(j)<=tint.getY(j)||tint.getY(j)<=tint.getZ(j))throw Error('Lost amber absorption');
        }
      }
      if(layer!==runs.at(-1))runs.push(layer);
    }
    expect(ids.size).toBeGreaterThan(60);
    expect(runs).toEqual([0,2,1,3]);
    expect(level).toBeCloseTo(.0618,6);
    expect(base).toBeCloseTo(.0115,6);
  }
  inspect();
  stock.withFine(inspect);
  inspect();
});

for(const fine of [false,true]){
  it('rests every tray object on the actual raised liner '+(fine?'close':'regular'),()=>{
    const {tray}=dresserStations(desk.width);
    const floor=desk.height+.014;
    const centers=[
      [...bureau.scent,.046],[...bureau.tube,.011],[...bureau.lid,.012],
      ...bureau.jars.map(([x,z,scale])=>[x,z,.035*scale]),
      ...bureau.rings.map(([x,z,r])=>[x,z+bureau.plate,r+.002])
    ];
    expect(centers).toHaveLength(7);
    for(let i=0;i<centers.length;i++){
      const [x,z,r]=centers[i];
      for(const [a,b,w] of centers.slice(0,i))
        expect(Math.hypot(a-x,b-z)-w-r).toBeGreaterThan(.009);
    }
    const material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide});
    const supports=centers.map(()=>[] as THREE.Vector3[]);
    let plate:THREE.Mesh|undefined;
    class Bench extends FittedCaseBuilder{
      override geometry(g:THREE.BufferGeometry,m:THREE.Material,pos:XYZ=[0,0,0],rot:XYZ=[0,0,0]){
        super.geometry(g,m,pos,rot);
        if(pos[0]===tray && pos[2]===bureau.plate && !plate){
          plate=new THREE.Mesh(g,material);
          return;
        }
        const j=centers.findIndex(([x,z])=>Math.hypot(tray+x-pos[0],z-pos[2])<1e-6);
        if(j<0)return;
        const a=g.getAttribute('position');
        for(let i=0;i<a.count;i++){
          const y=a.getY(i);
          if(y<floor-1e-6)throw Error('Entered tray at '+j);
          if(y>floor+1e-6)continue;
          supports[j].push(new THREE.Vector3(a.getX(i),y,a.getZ(i)));
        }
      }
    }
    const b=new Bench(new THREE.Group(),'Vanity bench');
    dressingSet(b,desk.width,{brass:material,porcelain:material,crystal:material,
      rose:material,charcoal:material,shadowOak:material},fine);
    expect(plate).toBeDefined();
    const down=new THREE.Vector3(0,-1,0),ray=new THREE.Raycaster();
    for(const [j,feet]of supports.entries()){
      expect(feet.length,'bearing '+j).toBeGreaterThanOrEqual(7);
      for(const foot of feet){
        ray.set(foot.clone().setY(floor+.04),down);
        const hit=ray.intersectObject(plate!,false)[0];
        if(!hit||Math.abs(hit.point.y-foot.y)>1e-6)throw Error('Lost seat '+j);
      }
    }
    material.dispose();
  });
}

it('fits both cuts of the clear crown inside the same optical planes',()=>{
  const sides=crownSupports(),roof=crown.bands.at(-1)![1];
  const cuts=sides.flatMap(p=>[p,new THREE.Vector4(-p.x,p.y,-p.z,p.w)]);
  cuts.push(new THREE.Vector4(0,1,0,roof),new THREE.Vector4(0,-1,0,-crown.bands[0][1]));
  expect(cuts).toHaveLength(122);
  for(const plane of cuts)expect(Math.hypot(plane.x,plane.y,plane.z)).toBeCloseTo(1,6);
  for(const fine of [true,false]){
    const g=carafe(fine).cap,attr=g.getAttribute('position'),ids=g.index!;
    const at=(k:number)=>new THREE.Vector3().fromBufferAttribute(attr,ids.getX(k));
    let probes=0,outer=0,inner=0;
    for(let j=0;j<ids.count;j+=3){
      const a=at(j),b=at(j+1),c=at(j+2);
      if(Math.min(a.y,b.y,c.y)<crown.bands[0][1]-.000001)continue;
      for(const p of [a,b,c,a.clone().lerp(b,.5),b.clone().lerp(c,.5),c.clone().lerp(a,.5),
                      a.clone().add(b).add(c).multiplyScalar(1/3)]){
        let space=Infinity;
        for(const n of cuts)space=Math.min(space,n.w-p.x*n.x-p.y*n.y-p.z*n.z);
        probes++;outer=Math.max(outer,-space);inner=Math.max(inner,space);
      }
    }
    if(process.env.DRESSING_STUDY)console.log('glass profiles',fine,probes,outer,inner);
    expect(probes).toBe((fine?24:8)*11*7);
    expect(outer).toBeLessThan(1e-7);
    expect(inner).toBeLessThan(fine?.00015:.0025);
    g.dispose();
  }
});

it('cuts 60 flutes in the grip without moving either lip of the lid',()=>{
  const g=creamLid(true),p=g.getAttribute('position'),n=g.getAttribute('normal');
  for(const y of [.03772,.03834,.04361,.04423]){
    const points=[];
    for(let i=0;i<p.count;i++){
      if(Math.abs(p.getY(i)-y)>.000001)continue;
      points.push(Math.hypot(p.getX(i),p.getZ(i)));
      if(Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)>1e-5)throw Error('Broken flute normal');
    }
    expect(points).toHaveLength(241);
    const grip=y>.038&&y<.044;
    expect(Math.min(...points)).toBeCloseTo(grip?.03467:.035,6);
    expect(Math.max(...points)).toBeCloseTo(.035,6);
    expect(points.slice(0,-1).filter(r=>r<.03468)).toHaveLength(grip?60:0);
  }
  g.dispose();
});

it('roots fine tufts across the whole cut and filters the dye at viewing distance',()=>{
  const root=new THREE.Group();
  createVillaBedroom(root,new VillaCloseStock());
  const materials=new Set<THREE.MeshStandardMaterial>();
  root.traverse(part=>{
    if(part instanceof THREE.Mesh&&part.material?.map?.name==='Vanity / cut pile')materials.add(part.material);
  });
  expect(materials.size).toBe(1);
  const finish=[...materials][0];
  expect(finish.vertexColors).toBe(true);
  const map=finish.map;
  if(!(map instanceof THREE.DataTexture))throw Error('Missing cut pile');
  expect(map.image.width).toBe(256);
  expect(map.image.height).toBe(256);
  expect(map.colorSpace).toBe(THREE.LinearSRGBColorSpace);
  expect(map.wrapS===map.wrapT&&map.wrapS===THREE.RepeatWrapping).toBe(true);
  expect(map.generateMipmaps&&map.minFilter===THREE.LinearMipmapLinearFilter).toBe(true);
  for(const style of brushStyles){
    const [,,a,b,,phase]=style;
    const g=dressingHair(style,true);
    const uv=g.getAttribute('uv'),normal=g.getAttribute('normal');
    const n=new THREE.Vector3();
    let total=0,inner=0,rim=0;
    const zones=new Set<number>();
    // Each closed lock has two poles and four rings of four vertices.
    for(let i=80*9+2;i<uv.count;i+=18){
      const tip=i+17;
      const u=(uv.getX(tip)-phase)*.04096/a,v=(uv.getY(tip)-phase*.616)*.04096/b;
      const distance=Math.hypot(u,v);
      if(distance<.55){
        inner++;
        zones.add(Number(u>0)+2*Number(v>0));
      }
      if(distance>.95)rim++;
      total++;
      for(let k=i;k<=tip;k++){
        if(uv.getX(k)!==uv.getX(tip)||uv.getY(k)!==uv.getY(tip))throw Error('Broken fibre dye');
        const length=n.fromBufferAttribute(normal,k).length();
        if(!(Math.abs(length-1)<1e-5))throw Error('Invalid pile normal');
      }
    }
    expect(zones.size).toBe(4);
    expect(inner/total).toBeGreaterThan(.18);
    expect(rim/total).toBeGreaterThan(.23);
    g.dispose();
  }
});
