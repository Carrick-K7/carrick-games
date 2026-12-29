import * as THREE from 'three';
import { finishTexture } from './villaWeatheredFinish.js';
import { VILLA_SALON_PLATE } from './villaSalonPlate.js';
import { villaPlate, deliverVillaPlates } from './villaPlates.js';
import { installSurfaceFinish } from './villaSurfaceBounds.js';
import { coverCastEdges } from './villaFinishAtlas.js';

// UV0 locates the dyed cut. UV1 carries the original yarn and category.
// UV2 is in uninterrupted metres on the bolt. Each colour channel in the
// linear plate is a different relief. Even the last mip keeps them apart.
const span=.256;
const needle=`
#if defined(USE_NORMALMAP_TANGENTSPACE) && defined(USE_BUMPMAP)
  vec3 baseFibre=perturbNormalArb(-vViewPosition,normal,dHdxy_fwd(),faceDirection);
  vec2 point=vNormalMapUv;
  vec4 distances=abs(vec4(0.,1.,2.,3.)-floor(4.*vBumpMapUv.y));
  vec4 cut=1.-step(vec4(.5),distances);
  vec2 dx=vec2(1./2048.,0.),dy=dx.yx;
  // Centred derivatives, with the same mip and anisotropy as the dye
  // modulation. One source texel is .125 mm in each direction.
  vec4 fibre=texture2D(normalMap,point);
  float left=dot(cut,texture2D(normalMap,point-dx)-texture2D(normalMap,point+dx));
  float bottom=dot(cut,texture2D(normalMap,point-dy)-texture2D(normalMap,point+dy));
  float crest=dot(cut,fibre-vec4(128./255.));
  float depth=dot(cut,vec4(.345,.223,.219,.434));
  vec2 slope=vec2(left,bottom)*(4.*depth);
  float footprint=min(length(dFdx(point)),length(dFdy(point)))*2048.;
  // Leave the woven rug medallions and their bump response untouched.
  // At distance the existing broad grain takes over the fibre response.
  float amount=normalScale.x*step(.5,vMapUv.y)*(1.-smoothstep(6.,21.,footprint));
  float raised=dot(cut,vec4(.92,.53,.54,1.03));
  float finish=dot(cut,vec4(.855,.491,.858,.917));
  float sheen=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
  vec3 clothN=normalize(tbn*vec3(slope,1.));
  normal=amount>0.?normalize(mix(baseFibre,clothN,amount*.94)):baseFibre;
  // The raised grain bears the polish. A clipped pile picks up a softer rim.
  roughnessFactor=mix(roughnessFactor,clamp(finish-crest*(.174+.197*cut.y),.274,.974),amount*.84);
  diffuseColor.rgb*=1.+amount*(crest*raised+.143*cut.z*sheen);
  // The finite 112 by 56 dye panel is a single seven by six pattern.
  // Reconstruct the sewing path in cell units. Its tiny lockstitches
  // fade optically before the mattress-wide loft has faded.
  vec2 quiltUV=(vMapUv*vec2(768.,1024.)-vec2(8.,772.))/vec2(112.,56.);
  if(quiltUV.y>=-.00001&&quiltUV.y<=1.00001){
    vec2 cell=quiltUV*vec2(7.,6.);
    vec2 slip=vec2(.042*sin(1.74*cell.y+cell.x)+.029*cos(3.4*cell.x+1.5*cell.y),
                   .045*cos(2.83*cell.x+cell.y)+.021*sin(1.44*cell.x-2.4*cell.y));
    vec2 run=cell+slip;
    vec2 edge=abs(fract(run+.5)-.5);
    vec2 filterWidth=fwidth(run);
    vec2 join=1.-smoothstep(vec2(.00096),vec2(.00242)+filterWidth*.86,edge);
    vec2 knot=abs(fract(run.yx*vec2(96.,84.)+.5)-.5);
    vec2 stitch=join*(1.-smoothstep(vec2(.29),vec2(.45),knot));
    vec2 fade=1.-smoothstep(vec2(.0015),vec2(.0069),filterWidth);
    float line=max(stitch.x*fade.x,stitch.y*fade.y);
    float groove=1.-smoothstep(.002,.021,min(edge.x,edge.y));
    float closeDye=1.-smoothstep(.006,.048,max(filterWidth.x,filterWidth.y));
    // Light catches a round cotton thread laid into the narrow dent.
    float pin=(.00047*line-.00084*groove*closeDye)*normalScale.x;
    normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(pin),dFdy(pin)),faceDirection);
    float glint=smoothstep(.016,.14,min(edge.x,edge.y));
    roughnessFactor=clamp(roughnessFactor-amount*(.049*glint+.083*line),.31,.99);
    diffuseColor.rgb*=1.+amount*(.117*line-.112*groove*closeDye+.044*glint*sheen);
  }
#else
  #include <normal_fragment_maps>
#endif`;

const name='interior/basket-hide-velvet-twill';
export function loadUpholstery(material:THREE.MeshStandardMaterial,resolve:(path:string)=>string,redraw:()=>void){
  if(material.name!=='interior/sewn-textiles'||material.normalMap||!material.map||!material.bumpMap)
    throw Error('Missing or occupied dye and grain charts');
  const neutral=finishTexture(name,1,1,new Uint8Array([128,128,128,128]),false);
  neutral.channel=2;
  neutral.repeat.setScalar(1/span);
  material.normalMap=neutral;
  material.normalScale.setScalar(0);
  coverCastEdges(material);
  const previous=material.onBeforeCompile.bind(material),program=material.customProgramCacheKey();
  installSurfaceFinish(material,(s,r)=>{
    previous(s,r);
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',needle);
  });
  material.customProgramCacheKey=()=>program+'|four-bolts-v2-sateen';
  return deliverVillaPlates(VILLA_SALON_PLATE,resolve,({relief})=>{
    if(material.normalMap!==neutral)return false;
    const plate=villaPlate(relief,name,true);
    plate.channel=2;
    plate.repeat.setScalar(1/span);
    material.normalMap=plate;
    material.normalScale.setScalar(1);
    neutral.dispose();
    return true;
  },redraw);
}
