import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { VillaCloseStock } from './villaCloseStock.js';
import { chartMillStock } from './villaMillFinish.js';
import { chartBrass } from './villaFurnitureFinish.js';
import { lampMetal, type HouseLamp, type LampFinish } from './villaLampFoundry.js';
import type { FurnitureKit } from './villaFurnitureForms.js';
import type { createVillaLinenShades } from './villaLinenShades.js';

type Finish=Exclude<LampFinish,'porcelain'>;
type Cut=THREE.BufferGeometry;
type Room={stock:VillaCloseStock,sites:THREE.Box3[],parts:Map<Finish,[Cut[],Cut[]]>};
type Chart=ReturnType<typeof createVillaLinenShades>;
type Install=(room:Cut,near:Cut)=>void;

// Slip follows the turns and the shoulder of the celadon base. Use the
// same certified, linear glaze channels as the vases, through one material.
function blueGreen(clay:Cut,dye:number){
  const p=clay.getAttribute('position'),uv=clay.getAttribute('uv');
  const rgb:number[]=[],thickness:number[]=[];
  const celadon=new THREE.Color(dye),milk=new THREE.Color(0xcbded2),foot=new THREE.Color(0x8f6444);
  const arc=new THREE.Color();
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),v=uv.getY(i);
    const depth=THREE.MathUtils.smoothstep(y,.025,.037);
    const r=Math.hypot(p.getX(i),p.getZ(i));
    const edge=THREE.MathUtils.smoothstep(y,.178,.253);
    arc.copy(foot).lerp(celadon,depth).lerp(milk,.45*edge);
    arc.multiplyScalar(.96+.04*Math.cos(42*r+.44*Math.sin(310*y)));
    rgb.push(arc.r,arc.g,arc.b);
    thickness.push(depth*(.968-.11*edge));
    uv.setXY(i,2*uv.getX(i),2.46*v);
  }
  clay.setAttribute('slipHeight',new THREE.Float32BufferAttribute(thickness,1));
  clay.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
}

// A single enamel formulation, white on the inside, dark green outside.
function porcelainCoat(g:Cut,lining:boolean){
  const p=g.getAttribute('position'),color=new THREE.Color(lining?0xeee8d7:0x456763);
  const pigment=new Float32Array(p.count*3);
  for(let j=0;j<p.count;j++)color.toArray(pigment,3*j);
  g.setAttribute('color',new THREE.BufferAttribute(pigment,3));
}

/** An independent pair of profiles per room. The switches all share the
 * one lamp circuit material with neutral linen. Real lamp centres and
 * their opaque bulbs are kept in the original furnishing batches. */
export function lampWorkshop(root:THREE.Object3D,close:VillaCloseStock,m:FurnitureKit['m'],chart:Chart){
  const rooms=new Map<string,Room>();
  const enamel=new THREE.MeshPhysicalMaterial({name:'lamp/reeded-green',roughness:.375,metalness:.13,
    vertexColors:true,clearcoat:.73,clearcoatRoughness:.181});
  function place(frame:THREE.Matrix4,room:string,style:HouseLamp,tall:boolean,
                 salon:Install) {
    if(!rooms.has(room)){
      const sites:THREE.Box3[]=[];
      rooms.set(room,{sites,stock:new VillaCloseStock(sites,.0059),parts:new Map()});
    }
    const cell=rooms.get(room)!;
    const axis=new THREE.Vector3().setFromMatrixPosition(frame);
    const seed=Math.cos(axis.x*71+axis.z*3.64);
    const phase=.39*seed;
    const lift=room==='guest'&&style==='standard'?.027:0;
    const cuts:Cut[]=[];
    const bounds=new THREE.Box3();
    for(const level of [0,1] as const){
      let board=0;
      lampMetal((tone,g)=>{
        const key:Finish=tone==='porcelain'?'enamel':tone;
        if(key==='linen'&&room==='living'){
          // The historic salon batch consumes triangle soup. Unroll its
          // measured transmission with the same index as the two hems.
          // Other rooms keep shared vertices throughout both assemblies.
          const fabric=g.toNonIndexed(),source:Float32Array=g.userData.villaShadeFalloff;
          const beam=new Float32Array(g.index!.count);
          for(let i=0;i<beam.length;i++)beam[i]=source[g.index!.getX(i)];
          fabric.userData.villaShadeFalloff=beam;
          cuts.push(fabric);g.dispose();return;
        }
        if(lift){
          const p=g.getAttribute('position');
          for(let j=0;j<p.count;j++){
            const y=p.getY(j);
            p.setY(j,y+lift*(1-THREE.MathUtils.smoothstep(y,.274,1.13)));
          }
        }
        if(key==='walnut'||key==='oak')chartMillStock(g,key,true,Math.round(seed*541)+board++);
        if(key==='brass')chartBrass(g);
        if(key==='enamel')porcelainCoat(g,tone==='porcelain');
        if(key==='ceramic')blueGreen(g,room==='massage'?0x93a090:room==='master'?0x527b85:0x73918d);
        if(key==='linen')chart.chart(g,room);
        g.applyMatrix4(frame);
        if(level){g.computeBoundingBox();bounds.union(g.boundingBox!);}
        if(!cell.parts.has(key))cell.parts.set(key,[[],[]]);
        cell.parts.get(key)![level].push(g);
      },tall,style,!!level,phase);
    }
    if(cuts.length){
      if(cuts.length!==2)throw Error('Missing salon shade');
      salon(cuts[0],cuts[1]);
    }
    cell.sites.push(bounds);
  }
  function finish(glaze:THREE.MeshPhysicalMaterial,measure:(g:Cut)=>void){
    // Only hardware surrounding the bulb should be screened. The rest
    // of the house shares the original satin material and room light.
    const brass=m.brass.clone(),black=m.black.clone(),oak=m.oak.clone(),walnut=m.walnut.clone();
    for(const finish of [brass,black,enamel,oak,walnut])finish.userData.villaCoveredLamp=true;
    const material={...m,brass,black,oak,walnut,cord:m.dark,ceramic:glaze,enamel};
    for(const [room,cell] of rooms) {
      for(const [tone,pair] of cell.parts){
        const [regular,fine]=pair.map((pieces,j)=>{
          if(j===0)for(const p of pieces)measure(p);
          const item=mergeGeometries(pieces,false);
          if(!item)throw Error('Incompatible surfaces in the '+room+' lamps, '+tone);
          for(const p of pieces)p.dispose();
          pieces.length=0;
          item.userData.villaRigidBatch=true;
          item.computeBoundingBox();
          item.computeBoundingSphere();
          return item;
        });
        const mesh=new THREE.Mesh(regular,material[tone]);
        mesh.name='lighting/'+room+'-'+tone;
        mesh.castShadow=mesh.receiveShadow=true;
        root.add(mesh);
        cell.stock.variant(mesh,fine);
      }
      close.include(cell.stock);
      cell.parts.clear();
    }
    rooms.clear();
  }
  return {place,finish};
}
