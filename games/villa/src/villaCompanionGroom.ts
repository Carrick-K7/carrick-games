import type { MeshStandardMaterial } from 'three';

// A single opaque material covers all seven companions and their accessories.
// The two region codes stay constant per triangle. Eyes have their own
// continuous corneal coordinates inside the existing head batch.
const shared = `
varying vec4 vPetMark;
varying vec3 vPetBind;
varying vec3 vPetView;
`;
const finish = `
float animal = vPetMark.x, coatRegion = vPetMark.y;
vec3 p = vPetBind;
float lateral = abs(p.x);
bool teddy = animal>4.5;
bool avian = animal>3.5 && animal<4.5;
float petLight = 0.;
float noseWet = 0.;
float nap = 0.;
bool cornea = coatRegion > 5.5;
if (cornea) {
  vec2 iris = vPetMark.zw;
  if(animal<2.5||teddy)iris.x+=sign(p.x)*.074;
  float r = length(iris * vec2(.98,avian?1.:1.10));
  float angle = atan(iris.y,iris.x + .0001);
  float rim = smoothstep(.66,.91,r);
  float line = .07*sin(angle*28.+r*13.) + .035*sin(angle*54.-r*9.);
  // The pupil sits behind an amber or a green iris with a dark limbus.
  bool kitten = animal > 1.5 && animal < 2.5;
  vec3 colour = kitten ? vec3(.28,.39,.116) : animal < 1.5 ? vec3(.25,.095,.026) : vec3(.31,.16,.054);
  colour *= (.95 + line - .49*iris.y) * (1.-.87*rim);
  float size = kitten ? .574 : teddy ? .718 : avian ? .709 : .645;
  float pupil = length((iris - vec2(0.,.035))*vec2(kitten ? 1.58 : 1.,.95));
  vec3 lens = mix(vec3(.011,.008,.008),colour,smoothstep(size-.032,size+.035,pupil));
  lens *= 1. - .58 * smoothstep(.12,.76,iris.y);
  float maskEye = 1.-smoothstep(.83,1.,r);
  if(avian){
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,.73,.50),1.-smoothstep(1.,1.18,r));
    lens=mix(lens,vec3(.019,.012,.008),smoothstep(.81,.90,r));
  }
  diffuseColor.rgb = mix(diffuseColor.rgb,lens,maskEye);
  // Two broad light sources in the cornea slide as the visitor turns.
  vec2 offset = iris - .28*vPetView.xy;
  vec2 spot = (offset-vec2(-.235,.285))*vec2(.92,1.08);
  float sky = (1.-smoothstep(.23,.70,abs(offset.y-.35)))*smoothstep(-.05,.48,offset.y);
  petLight = maskEye*(.085*sky + .88*(1.-smoothstep(.112,.194,length(spot)))
    + .41*(1.-smoothstep(.032,.103,length(offset-vec2(.130,.185)))));
} else if (animal > .5) {
  if (vMapUv.x < .5) {
    // Reuse the guard hair tile at two physical scales. The atlas seam is
    // mirrored; explicit gradients carry the true footprint through the fold.
    vec2 furUV = vMapUv * vec2(2.,1.);
    vec2 q = furUV * vec2(4.1,3.4);
    q.x += .045*sin(7.*q.y+3.*q.x) + .028*sin(16.*q.y+q.x);
    vec2 r = q * vec2(1.86,1.57) + vec2(.169,.218);
    vec2 scale = vec2(.455,.90);
    vec2 tu = vec2(.019,.033) + abs(fract(q*.5)*2.-1.)*scale;
    vec2 tv = vec2(.019,.033) + abs(fract(r*.5)*2.-1.)*scale;
    float coarse = textureGrad(map,tu,dFdx(q)*scale,dFdy(q)*scale).r-.853;
    float fine = textureGrad(map,tv,dFdx(r)*scale,dFdy(r)*scale).r-.853;
    nap = clamp(1.31*coarse + 1.02*fine,-.39,.33);
    if(teddy) {
      // Apricot curls turn in small rosettes. Sample the bind-space
      // coat, never the screen. Fade before a loop becomes subpixel.
      vec3 k=p*296.;
      float coarseCurl=sin(k.y+1.36*sin(k.x)+.64*cos(k.z))+
        cos(k.x+1.86*sin(k.z-.45*k.y))+sin(k.z+1.56*cos(k.y-.48*k.x));
      float curl=sin(2.3*coarseCurl+k.y*.72)+.52*cos(1.8*k.z+1.14*k.x+coarseCurl);
      float lod=1.-smoothstep(.29,1.32,length(fwidth(k)));
      nap=clamp(.8*nap+lod*(.174*curl+.084*coarseCurl),-.48,.45);
      if(abs(coatRegion-2.)<.25){
        float orbit=length(vec2(lateral-.055,p.y-.026));
        diffuseColor.rgb*=1.-.63*(1.-smoothstep(.014,.040,orbit))*smoothstep(.024,.068,p.z);
      }
    }
    float stroke = p.y+.002*nap;
    if (abs(coatRegion-2.)<.25 && animal < 3.5) {
      float front = smoothstep(.02,.073,p.z);
      float chin = smoothstep(.068,.112,p.z)*(1.-smoothstep(-.015,.023,stroke));
      float orbital = length(vec2(lateral-.054,stroke-.024)*vec2(1.,1.18));
      float shadow = (1.-smoothstep(.014,.034,orbital))*front;
      if(animal<2.5)diffuseColor.rgb *= 1.-.64*shadow;
      if (animal < 1.5) {
        // Border collie. Irregular narrow blaze up to the crown.
        float blaze = 1.-smoothstep(.003,.015,lateral - .032*smoothstep(.063,.134,p.z)+nap*.007);
        float gold = smoothstep(.032,.066,lateral)*smoothstep(-.048,.009,stroke);
        diffuseColor.rgb *= mix(vec3(1.),vec3(.63,.68,.72),gold);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.94,.93,.89),.76*front*blaze);
        float spot=length(vec2((lateral-.057)*.74,stroke-.052+.21*(lateral-.058)));
        diffuseColor.rgb *= 1.+.46*front*(1.-smoothstep(.003,.015,spot));
      } else if (animal < 2.5) {
        // A forked M from the brow to the crown, and a pair of cheek stripes.
        float m = lateral - .025 - .46*abs(stroke-.067) + .004*sin(stroke*95.) + .009*nap;
        float brow = min(abs(m),abs(lateral-.006-.13*(stroke-.066)));
        float forehead = (1.-smoothstep(.001,.008,brow))*smoothstep(.041,.063,stroke);
        float cheek = stroke-.28*lateral+.034-.22*(p.z-.048)+.008*nap;
        float bars = (1.-smoothstep(.001,.008,min(abs(cheek),abs(cheek+.021))))*smoothstep(.049,.080,lateral);
        diffuseColor.rgb *= 1.-.67*max(forehead*front,bars*smoothstep(-.026,.022,p.z));
      }
      float pores=length(fract(vec2(lateral*99.,(stroke+.17*lateral)*134.))-.5);
      diffuseColor.rgb *= 1.-.52*(1.-smoothstep(.045,.19,pores))*chin*smoothstep(.018,.034,lateral);
    }
    if (abs(animal-2.)<.25 && abs(coatRegion-1.)<.25) {
      float bar = 3.141593*(p.z*17.6 + .17*sin(p.y*40.) + .13*sin(lateral*62.-p.y*16.) + nap*.16);
      diffuseColor.rgb *= 1.-.51*(1.-smoothstep(.04,.66,abs(sin(bar))))*smoothstep(.18,.28,p.y)*(1.-smoothstep(.022,.125,p.z));
    }
    if(avian && abs(coatRegion-2.)<.25){
      // Narrow lifted feather margins radiate from the cere to the cheek.
      float cheek=length(vec2(.78*(p.z-.036),p.y+.011));
      float gold=1.-smoothstep(.008,.034,cheek+.004*nap);
      vec3 malar=diffuseColor.b>diffuseColor.r*.78?vec3(.965,.94,.842):vec3(.98,.358,.089);
      diffuseColor.rgb=mix(diffuseColor.rgb,malar,.64*gold*smoothstep(.024,.067,lateral));
      float u=p.z+.42*lateral;
      float wave=p.y+.003*sin(u*86.)+.29*u+.002*nap;
      float lobe=smoothstep(.024,.067,lateral)*smoothstep(-.017,.042,p.z);
      float plume=smoothstep(.25,.78,cos(435.*wave+1.4*sin(73.*u)));
      diffuseColor.rgb*=1.-.19*lobe*plume*(1.-smoothstep(.002,.032,p.y));
    }
    if(animal<3.5 && abs(coatRegion-4.)<.25){
      diffuseColor.rgb*=1.-.16*smoothstep(.075,.163,p.y)*(1.-smoothstep(.202,.241,p.y));
    }
    if (abs(coatRegion-4.)<.25 && p.y<.028) {
      float pad = smoothstep(.55,.89,-vPawNormal);
      diffuseColor.rgb=mix(diffuseColor.rgb,animal<1.5 ? vec3(.067,.037,.025) : vec3(.38,.154,.131),pad);
    }
    diffuseColor.rgb *= 1.+nap;
  } else if (vMapUv.y<.868 && avian) {
    vec2 a = (vMapUv-vec2(.754,.435))*vec2(2.2,1.2);
    float vane = sin(269.*a.y-69.*abs(a.x)+2.7*sin(9.*a.y));
    diffuseColor.rgb *= 1.+.093*vane+.125*(1.-smoothstep(.0,.033,abs(a.x)));
  } else if (abs(coatRegion-2.)<.25 && p.z>.103 && vMapUv.x>.84) {
    noseWet=1.;
    float leather=.82 + .18*sin(p.x*2340.)*sin(p.y*2640.);
    diffuseColor.rgb*=leather;
  }
}
`;
// Index-safe. Every varying is derived from welded vertex attributes,
// camera and object matrices. Never derive a detail from gl_VertexID.
export const compileCoats:MeshStandardMaterial['onBeforeCompile']=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\n'+shared+`#ifndef USE_UV1
        attribute vec2 uv1;
        #endif
        varying float vPawNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 region=floor(uv1*.25+.5);
        vPetMark=vec4(region,uv1-region*4.);
        vPetBind=position;
        vPawNormal=normal.y;
        vPetView=normalize(cameraPosition-(modelMatrix*vec4(position,1.)).xyz)*mat3(modelMatrix);`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', '#include <common>\n'+shared+'varying float vPawNormal;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n'+finish)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        if(cornea)roughnessFactor=.38;
        if(noseWet>.5)roughnessFactor=.295;`)
      .replace('#include <opaque_fragment>', `
        outgoingLight += vec3(.94,.965,1.)*petLight * clamp(.35+length(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse)*.23,.33,1.);
        outgoingLight += diffuseColor.rgb*.18*abs(nap)*(1.-abs(dot(normal,normalize(vViewPosition))));
        #include <opaque_fragment>`);
};

export function dressCoats(material:MeshStandardMaterial) {
  material.onBeforeCompile=compileCoats;
  material.customProgramCacheKey=()=>'villa-pet-portrait-1';
}
