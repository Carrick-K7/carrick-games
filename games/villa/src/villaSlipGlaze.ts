import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { moonJar } from './villaMoonJar.js';
import { VILLA_MOON_PLATE } from './villaMoonPlate.js';
import { villaPlate, deliverVillaPlates } from './villaPlates.js';
import { installSurfaceFinish } from './villaSurfaceBounds.js';
import { VillaCloseStock } from './villaCloseStock.js';
import { finishTexture } from './villaWeatheredFinish.js';

// All modulation follows the wheel and the arc length of the fired section.
// No image-based alpha. The stem well goes dark below the visible inner lip.
const mineral=`
  vec4 slip = texture2D(normalMap,vNormalMapUv);
  bool waterLine=vSlipHeight>1.5;
  float cover=waterLine?0.:abs(vSlipHeight);
  float iron=slip.g*cover;
  float warm=slip.r-.47;
  vec3 oxide=mix(vec3(.014,.051,.086),vec3(.081,.137,.113),.54+.44*warm);
  vec3 wash=diffuseColor.rgb*(1.+.75*warm*cover);
  float freckles=smoothstep(.64,.90,iron);
  float lip=smoothstep(.47,.84,slip.r);
  diffuseColor.rgb=mix(wash,oxide,.72*iron);
  diffuseColor.rgb+=vec3(.032,.041,.038)*lip*cover;
  diffuseColor.rgb*=1.-.36*freckles;
  vec2 u=vec2(1./2048.,0.);
  vec2 a=vec2(texture2D(normalMap,vNormalMapUv-u).a-texture2D(normalMap,vNormalMapUv+u).a,
              texture2D(normalMap,vNormalMapUv-u.yx).a-texture2D(normalMap,vNormalMapUv+u.yx).a);
  normal=normalize(tbn*vec3(a*(.47+.14*cover),1.));
  roughnessFactor=mix(.81,.214+.327*slip.b+.107*freckles,cover);
  if(waterLine){
    normal=normalize(tbn*vec3(.007*a,1.));
    // An open sky reflection in the centre gives way to the
    // occluded well, then picks up the curved contact line.
    float well=length(vNormalMapUv);
    float rim=smoothstep(.375,.401,well);
    diffuseColor.rgb=vColor.rgb*(1.76-.86*smoothstep(.13,.39,well)+1.3*rim);
    roughnessFactor=.118;
  }
`;
const varnish=`
  #ifdef USE_CLEARCOAT
    material.clearcoat*=waterLine?.81:cover;
    material.clearcoatRoughness=clamp(.096+.14*slip.b+.12*freckles+geometryRoughness,.097,.79);
  #endif
`;

export function firedPorcelain(){
  const m=new THREE.MeshPhysicalMaterial({name:'salon/cobalt-and-ash',vertexColors:true,
    roughness:.352,clearcoat:.78,clearcoatRoughness:.164,ior:1.49});
  m.normalMap=finishTexture('salon/cobalt-proof',1,1,new Uint8Array([120,0,108,128]),false);
  installSurfaceFinish(m,s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>',
      '#include <common>\nattribute float slipHeight;varying float vSlipHeight;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvSlipHeight=slipHeight;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vSlipHeight;')
      .replace('#include <normal_fragment_maps>',mineral)
      .replace('#include <clearcoat_normal_fragment_maps>',
        '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal=normal;\n#endif')
      .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n'+varnish);
  });
  m.customProgramCacheKey=()=>'villa-moon-jar-v1';
  return m;
}
export function loadSlip(material:THREE.MeshPhysicalMaterial,resolve:(url:string)=>string,redraw:()=>void){
  const neutral=material.normalMap!;
  return deliverVillaPlates(VILLA_MOON_PLATE,resolve,({slip})=>{
    if(material.normalMap!==neutral)return false;
    material.normalMap=villaPlate(slip,'salon/wheel-swirls',true);
    neutral.dispose();
    return true;
  },redraw);
}

// The inner profile at y=129 to 131 mm returns behind the upturned edge
// of the fill. The last half-millimetre of the meniscus is hidden by clay.
export function stillWater(size:number,near:boolean) {
  const n=near?128:40;
  const g=new THREE.BufferGeometry(),xyz:number[]=[0,.129*size,0],index:number[]=[];
  const uv:number[]=[0,0];
  const rows=[[31,129],[40,129],[42.8,129.13],[43.56,129.49],[44.7,131.09]];
  rows.forEach(([r,h],j)=>{
    for(let i=0;i<n;i++){
      const a=i*Math.PI*2/n,x=r*Math.cos(a),z=-r*Math.sin(a);
      xyz.push(x*.001*size,h*.001*size,z*.001*size);
      uv.push(x*.009,z*.009);
      const l=j*n+1+i,b=j*n+1+(i+1)%n;
      if(j)index.push(l-n,l,b,l-n,b,b-n);else index.push(0,l,b);
    }
  });
  const count=xyz.length/3,dye=new Float32Array(xyz.length);
  for(let i=0;i<count;i++)dye.set([.014,.041,.038],3*i);
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.BufferAttribute(dye,3));
  g.setAttribute('slipHeight',new THREE.Float32BufferAttribute(new Float32Array(count).fill(2),1));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function thrownVessels(root:THREE.Object3D,stock:VillaCloseStock) {
  const jars: {id:number; size:number; frame:THREE.Matrix4}[]=[];
  function add(frame:THREE.Matrix4,size:number) {
    const id=jars.length;
    jars.push({id,size,frame:frame.clone()});
    return id;
  }
  function finish() {
    if(jars.length!==3)throw Error('Incomplete set of three flowering boughs');
    const sites: THREE.Box3[]=[];
    const group=new VillaCloseStock(sites,.0032);
    const clay=firedPorcelain();
    function fire(fine:boolean){
      const parts=jars.flatMap(({id,size,frame})=>{
        const g=moonJar(id,size,fine).applyMatrix4(frame);
        if(fine){g.computeBoundingBox();sites.push(g.boundingBox!.clone());}
        return [g,stillWater(size,fine).applyMatrix4(frame)];
      });
      const g=mergeGeometries(parts,false);
      for(const part of parts)part.dispose();
      g.userData.villaRigidBatch=true;
      g.computeBoundingBox();
      return g;
    }
    const mesh=new THREE.Mesh(fire(false),clay);
    mesh.name='salon/thrown-porcelain';
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    group.variant(mesh,fire(true));
    stock.include(group);
    stock.enclose(mesh,sites);
    return clay;
  }
  return {add,finish};
}
