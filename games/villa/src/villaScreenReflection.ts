import * as THREE from 'three';

/** Registered once, using the same image, placement and power colour that the
 * corresponding physical display uses. No scene capture, readback or texture
 * upload. All image maps already carry their own filtered mip chains. */
export function panelImage(image:THREE.Texture, power:THREE.Color,
    x:number,y:number,z:number,width:number,height:number,yaw=0,offset=0) {
  const nx=Math.sin(yaw),nz=Math.cos(yaw);
  return {
    image, power,
    centre: new THREE.Vector3(x+offset*nx,y,z+offset*nz),
    face: new THREE.Vector4(nx,nz,width,height),
  };
}
export type PanelImage = ReturnType<typeof panelImage>;
type Sources = { cinema:PanelImage } | { main:PanelImage; side:PanelImage; television:PanelImage };
const registered=new WeakMap<THREE.Material,Sources>();
export function registerPanelImages(sources:Sources,receivers:THREE.Material[]) {
  for(const m of receivers)registered.set(m,sources);
}

const lightFromScreen = `
  varying vec3 vPanelPoint;
  void villaScreenLight(sampler2D artwork,vec3 centre,vec4 panel,vec3 power,vec3 N,vec3 R,
                        float grain,inout vec3 wash,inout vec3 shine) {
    vec3 fromPanel=vPanelPoint-centre;
    float depth=dot(fromPanel.xz,panel.xy);
    if(depth<=.003 || power.r<.01)return;
    vec2 right=vec2(panel.y,-panel.x);
    vec2 across=vec2(dot(fromPanel.xz,right),fromPanel.y);
    vec2 uv=.5+across/panel.zw;
    float area=panel.z*panel.w;
    float dist2=dot(fromPanel,fromPanel);
    // Projected area, with a finite upper bound as the receiver approaches
    // the source. Only a receiving face sees the front of the screen.
    float cosines=max(0.,dot(N,-fromPanel))*depth/max(.0001,dist2);
    if(cosines<=.0)return;
    float view=area/(area+PI*dist2);
    wash+=textureLod(artwork,clamp(uv*.52+.24,.08,.92),7.).rgb*power*(view*cosines);
    // Intersect the reflected sightline with the actual panel, not the image
    // plane of the player camera. The finite edge gets softer on fabric.
    float alignment=-dot(R.xz,panel.xy);
    if(alignment>.015) {
      vec2 hit=uv+(depth/alignment)*vec2(dot(R.xz,right),R.y)/panel.zw;
      float blur=.035+grain*grain*.62;
      vec2 edge=smoothstep(vec2(.5-blur),vec2(.5+blur),abs(hit-.5));
      float weight=(1.-edge.x)*(1.-edge.y)*min(1.,view/(blur*blur+.0001));
      if(weight>.002)shine+=textureLod(artwork,clamp(hit,.0,1.),2.+6.*grain).rgb*
        power*(weight*(1.-.62*grain));
    }
  }`;

const panelKeys=['main','side','television'] as const;
export function bindScreenReflection(m:THREE.MeshStandardMaterial) {
  const src=registered.get(m);
  if(!src)return;
  const cinema='cinema' in src;
  const panels=cinema?[src.cinema]:panelKeys.map(k=>src[k]);
  const prev=m.onBeforeCompile.bind(m), key=m.customProgramCacheKey();
  const uniforms=panels.map((_,i)=>`
    uniform sampler2D villaArtwork${i};
    uniform vec3 villaPanelCentre${i};
    uniform vec4 villaPanelFace${i};
    uniform vec3 villaPanelPower${i};`).join('');
  const call=(i:number)=>`villaScreenLight(villaArtwork${i},villaPanelCentre${i},villaPanelFace${i},villaPanelPower${i},
    facing,refl,material.roughness,wash,shine);`;
  // Bounds stop light crossing into the upstairs study, hall, or cinema wall.
  const bounds=cinema?'p.x>17.14 && p.x<28.08 && p.z> -17.71 && p.z< -9.13 && p.y<3.4':
    'p.y<3.34 && ((p.z>3.35 && p.z<5.75 && p.x>5.25 && p.x<8.8 && p.y>.735) || (p.z>5.76 && p.z<8.58 && p.x>11.32 && p.x<16.85))';
  m.onBeforeCompile=(s,renderer)=>{
    prev(s,renderer);
    panels.forEach(({image,power,centre,face},i)=>{
      s.uniforms['villaArtwork'+i]={value:image};
      s.uniforms['villaPanelPower'+i]={value:power};
      s.uniforms['villaPanelCentre'+i]={value:centre};
      s.uniforms['villaPanelFace'+i]={value:face};
    });
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vPanelPoint;')
      .replace('#include <project_vertex>','#include <project_vertex>\nvPanelPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+uniforms+lightFromScreen)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      {
        vec3 p=vPanelPoint;
        if(${bounds}) {
          vec3 wash=vec3(0.),shine=vec3(0.);
          vec3 facing=transformNormalByInverseViewMatrix(geometryNormal,viewMatrix);
          vec3 refl=transformDirectionByInverseViewMatrix(reflect(-geometryViewDir,geometryNormal),viewMatrix);
          ${cinema?call(0):`if(p.x<10.) { ${call(0)} ${call(1)} } else { ${call(2)} }`}
          reflectedLight.indirectDiffuse+=wash*material.diffuseContribution;
          reflectedLight.indirectSpecular+=shine*material.specularColorBlended;
        }
      }`);
  };
  m.customProgramCacheKey=()=>key+(cinema?'|inlet-projection':'|studio-panels');
  m.needsUpdate=true;
}
