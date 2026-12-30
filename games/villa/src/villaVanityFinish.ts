import * as THREE from 'three';
import {VILLA_MASTER_VANITY as desk} from './villaBedroomLayout.js';

// Measured from the centre of the slab, except for small objects which
// share the tray's X origin. The geometry and its receiving surfaces
// consume the same stops. Dimensions in metres.
export const bureau={
  plate:.07, combZ:-.134, combYaw:.142, holder:-.13,
  scent:[-.18,.035], tube:[.08,.11], lid:[.023,.084],
  jars:[[-.065,.091,1],[.008,-.003,.833]],
  rings:[[.158,.012,.022],[.188,-.034,.015]]
} as const;

export const dresserStations=(width:number)=>({tray:-width/2+.48,cup:width/2-.25});

const f=(n:number)=>n.toFixed(7);
const point=([x,z]:readonly number[])=>'vec2('+f(x)+','+f(z)+')';

const bench=dresserStations(desk.width);
const shelf=`
  if(abs(vDresser.y)<.0008 && vDresser.w>.25){
    vec2 q=vDresser.xz;
    // The low heel of the tray has a rounded rectangular plan, rather
    // than a solid rectangular skirt. Shade under the returned lip too.
    vec2 t=abs(q-${point([bench.tray,bureau.plate])})/vec2(.216,.104);
    float plateEdge=pow(dot(t*t,t*t),.25);
    float plate=1.-smoothstep(.96,1.31,plateEdge);
    vec2 holder=q-${point([bench.cup,bureau.holder])};
    float cup=1.-smoothstep(.031,.060,length(holder));
    float powder=1.-smoothstep(.071,.108,length(q-${point([desk.width*.5-.62,.1])}));
    vec2 c=q-${point([bench.cup-.3,bureau.combZ])};
    vec2 axis=${point([Math.cos(bureau.combYaw),Math.sin(bureau.combYaw)])};
    c=mat2(axis,vec2(-axis.y,axis.x))*c;
    float spine=length(max(abs(c)-vec2(.090,.004),vec2(0.)));
    float comb=1.-smoothstep(.005,.012,spine);
    if(abs(c.x)<.099 && c.y>0. && c.y<.055){
      // The two pitches meet at the same tooth as on the comb itself.
      float fine=step(.005,c.x);
      float stepX=mix(.006,.00365,fine);
      float first=mix(-.088,.008,fine);
      float j=clamp(floor((c.x-first)/stepX+.5),0.,mix(15.,22.,fine));
      float x=first+j*stepX;
      float lengthZ=.046-.0063*pow(abs(x)/.09,4.);
      float u=clamp((c.y-.003)/(lengthZ-.003),0.,1.);
      float space=length(vec2(c.x-x,max(c.y-lengthZ,0.)));
      float width=mix(.00179,.00113,fine)*(1.-.58*u);
      float tooth=1.-smoothstep(.0001,width+.0024+.6*pixel,space);
      comb=max(comb,tooth*.69/(1.+pixel*360.));
    }
    shade=max(.41*plate,max(.51*cup,max(.48*powder,.52*comb)));
  }`;

const glaze=`
  vec2 q=vDresser.xz-vec2(${f(bench.tray)},0.);
  // Only the level, upward-facing liner is a receiver. No shadow
  // imprinted on the underside, outside lip or the pots themselves.
  if(abs(vDresser.y-.014)<.0009 && vDresser.w>.55 && abs(q.x)<.25){
    vec2 s=abs(q-${point(bureau.scent)})/vec2(.034,.021);
    float foot=pow(dot(s*s,s*s),.25);
    // The thick, clear heel lets some of the liner shine through.
    shade=.26*(1.-smoothstep(.94,1.55,foot))+.11*(1.-smoothstep(.0,.20,abs(foot-.9)));
    ${bureau.jars.map(([x,z,scale])=>
      'shade=max(shade,.62*(1.-smoothstep(.029,.053,length(q-'+point([x,z])+')/'+f(scale)+')));').join('\n    ')}
    float caseD=min(length(q-${point(bureau.tube)}),length(q-${point(bureau.lid)}));
    shade=max(shade,.66*(1.-smoothstep(.009,.020,caseD)));
    ${bureau.rings.map(([x,z,r])=>
      'shade=max(shade,.60*(1.-smoothstep(.00125,.005+.5*pixel,abs(length(q-'+
        point([x,z+bureau.plate])+')-'+f(r)+')))/(1.+pixel*180.));').join('\n    ')}
  }
  // Reflect less light inside the handle well and under the overhang
  // of the brass closures. Keep the small polished top edges bright.
  if(vDresser.x>0.){
    float bore=length(vDresser.xz-${point([bench.cup,bureau.holder])});
    float deep=1.-smoothstep(.027,.121,vDresser.y);
    shade=max(.56*deep*(1.-smoothstep(.0375,.0394,bore)),.40*(1.-smoothstep(.001,.009,vDresser.y)));
  }
  ${bureau.jars.map(([x,z,scale])=>`
  if(length(q-${point([x,z])})<.036*${f(scale)}){
    float wall=(vDresser.y-.014)/${f(scale)};
    shade=max(shade,.45*smoothstep(.022,.037,wall));
    shade=max(shade,.31*(1.-smoothstep(.0,.007,wall)));
  }`).join('')}`;

// One existing pigment draw holds the wax, the satin powder compact and
// the lacquered cap. Separate their gloss and absorption before lighting.
const pigments=`
  vec2 uvB=vDresser.xz-vec2(${f(bench.tray)},0.);
  float enamelPixel=max(fwidth(vDresser.x),fwidth(vDresser.z));
  if(vDresser.x>0.){
    roughnessFactor=.84;
    diffuseColor.rgb*=vec3(.97,1.08,1.01);
  }else if(length(uvB-${point(bureau.tube)})<.008){
    roughnessFactor=.426;
    diffuseColor.rgb*=vec3(.94,.46,.53);
  }else if(length(uvB-${point(bureau.lid)})<.013){
    float inner=1.-smoothstep(.00945,.010,length(uvB-${point(bureau.lid)}));
    float well=inner*(1.-smoothstep(.016,.054,vDresser.y));
    roughnessFactor=.189;
    diffuseColor.rgb*=vec3(.64,.38,.41)*(1.-.64*well);
  }else{
    // Two enamel discs over the metal lids. Arc and radial pitches
    // are physical, with a smooth fade before the engraving aliases.
    bool small=uvB.y<.04;
    vec2 p=small?(uvB-${point(bureau.jars[1])})/${f(bureau.jars[1][2])}:uvB-${point(bureau.jars[0])};
    float r=length(p);
    float petals=cos(14.*atan(p.y,p.x+.0000001));
    float cycle=6.283185307*(r/.00121+.56*petals);
    float zone=smoothstep(.0023,.006,r)*(1.-smoothstep(.021,.022,r));
    float line=zone*(1.-smoothstep(.00018,.00061,enamelPixel))*(.5+.5*cos(cycle));
    float rim=smoothstep(.022,.02235,r)*(1.-smoothstep(.02285,.0232,r));
    roughnessFactor=.249-.088*line-.064*rim;
    vec3 enamel=small ? vec3(.193,.89,.654) : vec3(.926,.68,.60);
    diffuseColor.rgb*=mix(enamel*(1.-.22*line),vec3(1.,1.6,.42),rim*.58);
  }`;

export function finishBureau(stone:THREE.MeshStandardMaterial,porcelain:THREE.MeshStandardMaterial,rose:THREE.MeshStandardMaterial){
  const datum=new THREE.Vector3(desk.x,desk.y+desk.height,desk.z);
  for(const [mat,role] of [[stone,'stone'],[porcelain,'glaze'],[rose,'tint']] as const){
    const prev=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey();
    mat.onBeforeCompile=(shader,renderer)=>{
      prev(shader,renderer);
      shader.uniforms.bureauTop={value:datum};
      shader.vertexShader='uniform vec3 bureauTop; varying vec4 vDresser;\n'+shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vDresser=vec4(position-bureauTop,normal.y);');
      shader.fragmentShader='varying vec4 vDresser;\n'+shader.fragmentShader;
      if(role==='tint'){
        shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\n'+pigments);
        return;
      }
      shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        {
          float shade=0.;
          float pixel=max(fwidth(vDresser.x),fwidth(vDresser.z));
          ${role==='stone'?shelf:glaze}
          reflectedLight.indirectDiffuse*=1.-shade;
          reflectedLight.indirectSpecular*=1.-.87*shade;
          reflectedLight.directDiffuse*=1.-.43*shade;
        }`);
    };
    mat.customProgramCacheKey=()=>key+'|villa-dresser-'+role+'-1';
  }
}
