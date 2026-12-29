import * as THREE from 'three';
import { finishTexture } from './villaWeatheredFinish.js';
import { VILLA_FIRE_TRANSFER } from './villaKilnPlate.js';
import { VILLA_EMBER_PLATE } from './villaEmberPlate.js';
import { villaPlate, deliverVillaPlates } from './villaPlates.js';
import { installSurfaceFinish } from './villaSurfaceBounds.js';

const lookup=`
  vec3 villaKiln = vec3(1.,1.,0.);
  float storedSplit=0.;
  #ifdef USE_AOMAP
    storedSplit=step(15.5,vNormalMapUv.y);
    float span=4096.*max(length(dFdx(vAoMapUv)),length(dFdy(vAoMapUv)));
    // The separate clinker charts have a smaller guard. At long distances
    // blend back to the unoccluded room before filters reach another cut.
    float margin=storedSplit<.5 && vAoMapUv.x>=.84375 && vAoMapUv.y>=.73046875 ? 4. : 15.;
    float apply=1.-smoothstep(.45*margin,margin,span);
    vec4 shelter=texture2D(aoMap,vAoMapUv);
    vec3 response=mix(shelter.rgb,vec3(shelter.a,0.,0.),storedSplit);
    villaKiln=mix(villaKiln,response,apply);
  #endif
`;
const bounced=`
  reflectedLight.indirectDiffuse *= .215+.785*villaKiln.r;
  reflectedLight.indirectSpecular *= .167+.833*villaKiln.r;
  // Radiant char lights the underside of a billet while shielding the ash.
  // Exposure to another warm surface is independent of direct flame light.
  reflectedLight.indirectDiffuse += vec3(.186,.044,.008)*villaKiln.b*
    villaFire.y*(.151+diffuseColor.rgb)*(.89+.11*sin(villaFire.x*43.));
`;
/** After wiring the house sun the point light loop is available. Attenuate
 * this one moving light only, preserving daylight and the room lamps. */
export function hearthPenumbra(source:string){
  const mark='getPointLightInfo( pointLight, geometryPosition, directLight );';
  return source.split(mark).join(mark+`{
    vec3 fromHotspot=pointLight.position*mat3(viewMatrix)+cameraPosition-vec3(villaFire.w,.69,.62);
    if(dot(fromHotspot,fromHotspot)<.0064)directLight.color *= .046+.793*villaKiln.g;
  }`);
}

const profile=`
#ifdef USE_NORMALMAP_TANGENTSPACE
  vec2 q = vNormalMapUv;
  // Select the material with a whole-number shift. The four materials
  // remain isolated in every mip, including when seen across the room.
  vec4 activeLayer = 1. - step(vec4(.5),abs(vec4(0.,1.,2.,3.)-mod(floor(q.y*.25),4.)));
  vec2 dx = vec2(1./2048.,0.);
  vec2 dy = dx.yx;
  vec4 height = texture2D(normalMap,q);
  float grain = dot(height,activeLayer);
  float crack = 1. - smoothstep(.147,.422,grain);
  vec2 bevel = vec2(
    dot(texture2D(normalMap,q-dx)-texture2D(normalMap,q+dx),activeLayer),
    dot(texture2D(normalMap,q-dy)-texture2D(normalMap,q+dy),activeLayer));
  float lift = dot(activeLayer,vec4(3.85,2.17,1.93,1.76)) * (1.-.27*storedSplit);
  normal=normalize(tbn*vec3(bevel*lift*normalScale.x,1.));
  float scorched = activeLayer.r*(1.-storedSplit);
  float ash = activeLayer.b;
  float charcoal = activeLayer.g;
  float shallow = min(1.,abs(grain-.5)*2.);
  float dust = smoothstep(.535,.865,grain);
  diffuseColor.rgb *= (1.-dot(activeLayer,vec4(.77,.46,.41,.31))*crack)*
    (1.+(grain-.5)*dot(activeLayer,vec4(1.46,.9,1.31,.68)));
  diffuseColor.rgb += (.051*scorched+.054*ash)*dust*dust;
  roughnessFactor = clamp(.886 - dust*(.22*scorched+.13*charcoal) + .055*shallow, .56, .977);
  // Rich brown under the lifted scales and a chalky edge over the cuts.
  // Retain the broad fluctuations of the illustrated stock at startup.
  vec3 charcoalInk=mix(vec3(.022,.016,.013),vec3(.077,.060,.047),grain);
  charcoalInk*=.35+.65*smoothstep(.122,.547,grain);
  charcoalInk+=dust*dust*vec3(.036,.034,.031);
  diffuseColor.rgb=mix(diffuseColor.rgb,charcoalInk*vColor.rgb,
    normalScale.x*scorched*.934);
  // The arc of a cut follows the pith of its own section. The dry
  // shoulder receives no radiation from inside the stone jamb.
  float sawn=activeLayer.g*storedSplit;
  // The little chips off the edge of a sawn face must not introduce a
  // spoke-shaped highlight from each chip all the way down to the pith.
  vec3 sawAxis=mat3(viewMatrix)*vec3(0.,0.,1.);
  vec3 sawNormal=dot(normal,sawAxis)<0.?-sawAxis:sawAxis;
  normal=normalize(mix(normal,sawNormal,.75*sawn));
  float cleft=smoothstep(.82,1.24,vColor.g);
  vec3 bark=mix(vec3(.071,.034,.017),vec3(.204,.117,.053),grain);
  vec3 pale=mix(vec3(.251,.104,.041),vec3(.794,.513,.258),grain);
  float fibres=.72+.28*smoothstep(.16,.64,grain);
  vec3 rawWood=mix(bark,pale,max(cleft*.80,sawn))*fibres;
  // Uneven sapwood, dark heart and medullary rays under the same cut.
  vec2 pith=fract(q)-vec2(.482,.537);
  float radius=length(pith);
  float rayFan=atan(pith.y,pith.x+.000001);
  float rayStripe=pow(.5+.5*cos(rayFan*126.+4.8*sin(13.*rayFan)+radius*12.),6.);
  rayStripe*=1.-smoothstep(.005,.022,fwidth(rayFan));
  float pore=height.r-.5;
  float growth=smoothstep(.049,.283,radius+.123*pore+.023*sin(5.*rayFan));
  vec3 endTint=mix(vec3(.535,.344,.242),vec3(1.06,.96,.88),growth);
  rawWood*=mix(vec3(1.),endTint*(1.+.16*rayStripe+.12*pore),sawn);
  rawWood*=vColor.r*(1.-.74*crack);
  diffuseColor.rgb=mix(diffuseColor.rgb,rawWood,storedSplit*.96);
  roughnessFactor=mix(roughnessFactor,.938-.104*grain-.073*sawn,storedSplit);
  // Dark smoke catches in the vault. Preserve the light edge around
  // the mouth and leave the windward side of the outer returns clean.
  vec3 location=cameraPosition-vViewPosition*mat3(viewMatrix);
  float roof=smoothstep(.59,1.36,location.y+.16*(grain-.5));
  float inside=1.-smoothstep(.073,.64,location.z);
  float plume=1.-smoothstep(.14,1.,abs(location.x-villaFire.w+.22*(grain-.5)));
  float smoke=activeLayer.a*min(.82,roof*inside*(.265+.556*plume));
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.175,.239,.29),smoke);
  // Charred outer flakes are much less reflective than sound wood.
  diffuseColor.rgb*=1.-.208*scorched;
  float opening=mix(1.-smoothstep(.012,.032,diffuseColor.r),crack,normalScale.x);
  float splitBand=(.029 + 1.72*opening)*scorched;
  float ashBed=ash*(.033+.69*crack);
  diffuseColor.rgb*=1.-.272*ash;
#else
  float splitBand = 0.;
  float ashBed = 0.;
#endif
`;
const glow=`
if (villaFire.y>0.) {
  vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
  p.x-=villaFire.w;
  float pulse=.75+.23*sin(21.*p.x+14.*p.z+villaFire.x*22.)
                 +.09*sin(50.*p.z-12.*p.x-villaFire.x*39.);
  float bright=smoothstep(-.24,.95,sin(19.*p.x+41.*p.y)+.62*cos(37.*p.z+9.*p.x));
  float bed=1.-smoothstep(.16,.65,length(vec2(.81*p.x,2.23*(p.z-.355))));
  float heat=(splitBand*(.20+.80*bright)+ashBed*bed)*pulse;
  outgoingLight += vec3(1.36,.16*heat+.036,.008*heat)*heat*villaFire.y;
}
`;

export function loadEmbers(m:THREE.MeshStandardMaterial,resolve:(path:string)=>string,redraw:()=>void){
  if(m.name!=='hearth/kinetic-embers'||m.normalMap||m.aoMap||!m.vertexColors)throw Error('Wrong kiln chart');
  const name='hearth/char-end-ash-kiln';
  const neutral=finishTexture(name,1,1,new Uint8Array([128,128,128,128]),false);
  neutral.channel=1;
  m.normalMap=neutral;
  m.normalScale.setScalar(0);
  const sky=finishTexture('hearth/visibility',1,1,new Uint8Array([255,255,0,255]),false);
  sky.channel=2;
  m.aoMap=sky;
  const previous=m.onBeforeCompile.bind(m), key=m.customProgramCacheKey();
  // bindHearthSurfaces installs the light uniform with the animated hearth.
  installSurfaceFinish(m,(shader,r)=>{
    previous(shader,r);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <normal_fragment_maps>',lookup+profile)
      .replace('#include <aomap_fragment>',bounced)
      .replace('#include <opaque_fragment>',glow+'\n#include <opaque_fragment>');
  });
  m.customProgramCacheKey=()=>key+'|firebed-v4';
  return deliverVillaPlates({...VILLA_EMBER_PLATE,...VILLA_FIRE_TRANSFER},resolve,({relief,shade})=>{
    if(m.normalMap!==neutral||m.aoMap!==sky)return false;
    const shadows=villaPlate(shade,'hearth/visibility',true);
    shadows.channel=2;
    shadows.wrapS=shadows.wrapT=THREE.ClampToEdgeWrapping;
    m.aoMap=shadows;
    sky.dispose();
    const plate=villaPlate(relief,name,true);
    plate.channel=1;
    m.normalMap=plate;
    m.normalScale.setScalar(1);
    neutral.dispose();
    return true;
  },redraw);
}
