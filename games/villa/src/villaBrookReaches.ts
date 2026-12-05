import * as THREE from 'three';
import { villaBrookLandSurvey } from './villaDownlandRelief.js';
import { VILLA_BROOK_HOME as home, VILLA_BROOK_STATIONS as spine, brookIndex, type BrookStation } from './villaBrookSurvey.js';
import type { BrookRow } from './villaBrookLandscape.js';
import { villaExposedMeadowFinish } from './villaRollingDowns.js';
import { drift, earthFinish, sediment, smooth } from './villaRiparianGround.js';

type NearWater=THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
/** Per-sector shared indexed opaque terrain and a single transparent surface.
 * No new texture, uniform clock, reflection pass, visibility updater or per-
 * frame positions. Only the fine estate section carries fish/cobbles/bridge. */
export function addVillaBrookReaches(parent:THREE.Object3D,near:NearWater){
  const root=new THREE.Group();root.name='villa-regional-brook';parent.add(root);
  const land=villaBrookLandSurvey(),rows=land.map(s=>s?[...s.north.slice(0,-1),...s.bed,...s.south.slice(1)]:null);
  const earth=earthFinish('brook / alluvium and grazed valley');
  const nearFrame=near.geometry.getAttribute('waterSection'),wetMargin=new THREE.Color('#627958'),cutSoil=new THREE.Color('#635f4c'), grass=new THREE.Color(),shade=new THREE.Color(),grassNormal=new THREE.Vector3(),vertexNormal=new THREE.Vector3();
  const cut=land[0]!.north.length-1, bedCount=land[0]!.bed.length;
  const pigment=(s:BrookStation,p:BrookRow[number],j:number)=>{
    const side=p.z<s.z?-1:1,margin=(Math.abs(p.z-s.z)-s.halfWidth)/(side<0?s.north:s.south),turf=smooth((margin-.07-.55*drift(p.x*.51,p.z*.63))/.29);
    if(j>=cut&&j<cut+bedCount){
      const inside=side*s.bar,dry=smooth((p.y-s.level+.008)/.08),fines=drift(.12*p.x,.17*p.z),lodgement=Math.max(0,inside);
      // Pale gravel collects on the slip-off slope. The opposite scarp is
      // dark exposed soil, rooted almost to the ordinary water line; don't
      // outline every kilometre of run on BOTH sides with the same sand.
      const rooted=dry*smooth((margin+.23-.43*lodgement-.22*fines)/.31);
      const c=sediment(p.x,p.y,p.z,s.level,turf+(rooted-turf)*s.onset,lodgement);
      return c.lerp(cutSoil,s.onset*dry*(.25-.21*inside)*(1-rooted)).lerp(wetMargin,.46*s.onset*smooth((margin-.42)/.58));
    }
    const native= villaExposedMeadowFinish(p.x,p.z,grass,grassNormal),tie=1-smooth((p.y-native-.08)/.94);
    vertexNormal.lerp(grassNormal,tie).normalize();
    return shade.copy(wetMargin).multiplyScalar(.91+.13*drift(p.x*.09,p.z*.12)).lerp(grass,tie);
  };
  // Compute normals in the continuous survey, not from one-sided sector faces.
  function normal(i:number,j:number){const row=rows[i]!,a=rows[i-1]?.[j]??row[j]!,b=rows[i+1]?.[j]??row[j]!,p=row[Math.max(0,j-1)]!,q=row[Math.min(row.length-1,j+1)]!;
    const dz=(q.y-p.y)/(q.z-p.z),dx=(b.y-a.y-dz*(b.z-a.z))/(b.x-a.x),inv=1/Math.hypot(dx,1,dz);return [-dx*inv,inv,-dz*inv];}
  const finish=(g:THREE.BufferGeometry,m:THREE.Material,name:string)=>{g.computeBoundingBox();g.computeBoundingSphere();const mesh=new THREE.Mesh(g,m);mesh.name=name;mesh.matrixAutoUpdate=false;root.add(mesh);};
  const strip=(i:number,j:number,stride:number,index:number[])=>{if(!i||!j)return;const a=(i-1)*stride+j-1,b=a+stride;index.push(a,a+1,b,a+1,b+1,b);};
  function sector(start:number,end:number,tag:string){
    const pos:number[]=[],norm:number[]=[],rgb:number[]=[],ids:number[]=[];
    const water:number[]=[],uv:number[]=[],frame:number[]=[],depth:number[]=[],wetIds:number[]=[];
    for(let i=start;i<=end;i++){
      const s=spine[i]!,row=rows[i]!,bed=land[i]!.bed;
      for(let j=0;j<row.length;j++){
        const p=row[j]!;vertexNormal.fromArray(normal(i,j));const c=pigment(s,p,j);
        pos.push(p.x,p.y,p.z);norm.push(vertexNormal.x,vertexNormal.y,vertexNormal.z);rgb.push(c.r,c.g,c.b);strip(i-start,j,row.length,ids);
      }
      for(let j=3;j<=7;j++){
        const p=bed[j]!,across=p.z-s.z,d=across/s.halfWidth;
        const nearEnd=i===home.start?0:i===home.end?nearFrame.count-2:-1;
        const lee=nearEnd<0?0:((1-d)*nearFrame.getW(nearEnd)+(1+d)*nearFrame.getW(nearEnd+1))/2;
        water.push(s.x,s.level,p.z);uv.push(s.arc+s.tz*across,s.tx*across);frame.push(s.tx,s.tz,d,lee);
        depth.push(Math.max(0,s.level-p.y));strip(i-start,j-3,5,wetIds);
      }
    }
    const attr=(values:number[],size:number)=>new THREE.Float32BufferAttribute(values,size);
    const g=new THREE.BufferGeometry();g.setAttribute('position',attr(pos,3));g.setAttribute('normal',attr(norm,3));g.setAttribute('color',attr(rgb,3));g.setIndex(ids);finish(g,earth,`brook/valley-${tag}`);
    const w=new THREE.BufferGeometry();w.setAttribute('position',attr(water,3));w.setAttribute('uv',attr(uv,2));w.setAttribute('waterSection',attr(frame,4));w.setAttribute('brookDepth',attr(depth,1));w.setIndex(wetIds);w.computeVertexNormals();finish(w,near.material,`brook/water-${tag}`);
  }
  const stationAt=(x:number)=>{const i=brookIndex(x);return spine[i]!.x===x?i:i+1;};
  for(const [prefix,posts] of [['up',[spine[0]!.x,-4200,-1300,-344,spine[home.start]!.x]],['down',[spine[home.end]!.x,331,767,1352,2280,4800,spine[spine.length-1]!.x]]] as const){
    for(let i=1;i<posts.length;i++)sector(stationAt(posts[i-1]!),stationAt(posts[i]!),`${prefix}-${i}`);
  }
  return root;
}
