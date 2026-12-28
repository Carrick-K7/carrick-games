import * as THREE from 'three';
import { millSection,type Section } from './villaArchitecturalStock.js';
import { VillaCloseStock } from './villaCloseStock.js';
import type { VillaModelBuilder } from './villaModel.js';

type Steel=THREE.MeshStandardMaterial;
export function canopyStock(d:{minX:number,maxX:number,minZ:number,maxZ:number}){
  return new VillaCloseStock([new THREE.Box3(
    new THREE.Vector3(d.minX,0,d.minZ),new THREE.Vector3(d.maxX,3.24,d.maxZ))]);
}

/** View a single front ply of each cut pane, from either the deck or
 * upstairs. Side faces retain the green colour of an exposed glass edge.
 * The screened dots are on the walking face only. Their projected area
 * tends to a constant below pixel resolution to avoid a travelling moiré. */
export function printedGlass(mat:Steel,deck:boolean){
  const prev=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey();
  mat.onBeforeCompile=(shader,renderer)=>{
    prev(shader,renderer);
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 vCutGlass;
      varying vec2 vEdge;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vCutGlass=vec3(position.xz,normal.y);
        vEdge=uv;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vCutGlass;
      varying vec2 vEdge;`)
      .replace('#include <opaque_fragment>',`
        if(!gl_FrontFacing)discard;
        ${deck?`
        if(abs(vCutGlass.z)<.02){
          outgoingLight=outgoingLight*vec3(.45,.83,.72);
          diffuseColor.a=.64;
        }else if(vCutGlass.z>.95){
          vec2 uv=vCutGlass.xy/.023;
          float w=max(fwidth(uv.x),fwidth(uv.y));
          uv.x+=.5*mod(floor(uv.y),2.);
          float r=length(fract(uv)-.5),aa=max(w*.50,.001);
          float dotMask=1.-smoothstep(.15-aa,.15+aa,r);
          dotMask=mix(dotMask,.07069,smoothstep(.20,.78,w));
          vec2 edge=min(vEdge,1.-vEdge);
          float dist=min(edge.x,edge.y);
          float soften=clamp(fwidth(dist)*.6,.0006,.03);
          float seal=1.-smoothstep(.003-soften,.003+soften,dist);
          dotMask*=smoothstep(.011-soften,.011+soften,dist);
          float f=pow(1.-clamp(abs(dot(geometryNormal,geometryViewDir)),0.,1.),5.);
          outgoingLight=mix(outgoingLight,vec3(.62,.62,.56)*(.22+outgoingLight*.76),dotMask*.82);
          outgoingLight=mix(outgoingLight,outgoingLight*vec3(.13,.19,.18),seal);
          diffuseColor.a=clamp(.171+.42*dotMask+.46*f+.42*seal,.14,.82);
        }
        `:''}
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey=()=>key+(deck?'|deck-enamel-v2':'|sky-ply-v1');
}

type Point=[number,number,number];
// Ends follow the bevel of the actual bearer. Cut panels have their own
// perimeter and are never drawn twice over the same patch of grass.
export function ply(x0:number,x1:number,z0:number,z1:number,y0:number,y1:number,t:number,deck:boolean){
  const p:number[]=[],tex:number[]=[];
  const face=(a:Point,b:Point,c:Point,d:Point,u:number)=>{
    p.push(...a,...b,...c,...a,...c,...d);
    tex.push(u,0,u+1,0,u+1,1,u,0,u+1,1,u,1);
  };
  const low:Point[]=[[x0,y0,z0],[x1,y1,z0],[x1,y1,z1],[x0,y0,z1]];
  const high=low.map(([x,y,z]):Point=>[x,y+t,z]);
  face(low[0]!,low[1]!,low[2]!,low[3]!,deck?0:3);
  face(high[3]!,high[2]!,high[1]!,high[0]!,deck?0:3);
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    face(low[i]!,high[i]!,high[j]!,low[j]!,9);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  g.computeVertexNormals();
  return g;
}

function style(g:THREE.BufferGeometry,tone:number){
  const n=g.getAttribute('position').count,colour=new Float32Array(n*3);
  for(let i=0;i<n;i++)colour.set([tone,tone>.5?tone:tone*1.06,tone>.5?tone:tone*1.10],3*i);
  g.setAttribute('color',new THREE.BufferAttribute(colour,3));
  return g;
}
export const frameTone=(g:THREE.BufferGeometry)=>style(g,1);

const upright:Section=[[-.041,-.037],[-.04,-.039],[-.036,-.041],[-.027,-.041],[-.025,-.039],
  [-.023,-.041],[.023,-.041],[.025,-.039],[.027,-.041],[.036,-.041],[.04,-.039],[.041,-.037],
  [.041,.037],[.04,.039],[.036,.041],[.027,.041],[.025,.039],[.023,.041],[-.023,.041],[-.025,.039],
  [-.027,.041],[-.036,.041],[-.04,.039],[-.041,.037]];
const collar=(size:number,k:number):Section=>[[-size,-size+k],[-size+k,-size],[size-k,-size],[size,-size+k],
  [size,size-k],[size-k,size],[-size+k,size],[-size,size-k]];

export function postFoot(b:VillaModelBuilder,s:Steel,x:number,z:number,base:number,h:number,fall:number,deck:number,close:boolean){
  function fit(section:Section,from:number,to:number,tint:number,raking=false){
    const g=millSection('y',to-from,section),p=g.getAttribute('position'),uv=g.getAttribute('uv');
    for(let i=0;i<p.count;i++){
      const a=p.getX(i);
      if(raking||(p.getY(i)>0&&to===h))p.setY(i,p.getY(i)+a*fall);
      uv.setXY(i,uv.getX(i)*2.5/1.6,uv.getY(i)*2.5/.256);
    }
    g.computeVertexNormals();
    b.geometry(style(g,tint),s,[x,(to+from)/2,z]);
  }
  fit(close?upright:collar(.041,.004),base,h,1);
  if(!close)return;
  fit(collar(.0448,.0042),deck-.001,deck+.107,.72);
  fit(collar(.0433,.003),deck+.107,deck+.111,.16);
  fit(collar(.0445,.004),deck+.111,deck+.117,1.45);
  fit(collar(.0445,.004),h-.042,h-.038,1.48,true);
  fit(collar(.0433,.003),h-.038,h-.035,.18,true);
  fit(collar(.0449,.004),h-.035,h,.69,true);
}

/** Pressure rails have separate raised lips, dark silicone beds and
 * a sheltered return under the joint. Keep the seal on the top and
 * bottom of the glass stack without a flat depth-writing overlay. */
const cap:Section=[[-.019,-.003],[-.019,.002],[-.017,.004],[-.014,.004],[-.012,.005],
 [-.010,.006],[.010,.006],[.012,.005],[.014,.004],[.017,.004],[.019,.002],[.019,-.003]];
const cushion:Section=[[-.022,-.002],[-.021,.001],[.021,.001],[.022,-.002],[.002,-.002],[.002,-.025],[-.002,-.025],[-.002,-.002]];
const seam:Section=[[-.003,-.023],[-.003,-.002],[-.002,-.0014],[.002,-.0014],[.003,-.002],[.003,-.023]];

export function glassJoint(b:VillaModelBuilder,s:Steel,x:number,z:number,y:number,
                            axis:'x'|'z',length:number,slope:number,roof:boolean,close:boolean){
  function seal(shape:Section,tone:number,dy:number){
    const g=millSection(axis,length,shape);
    const uv=g.getAttribute('uv'),p=g.getAttribute('position');
    for(let i=0;i<p.count;i++){
      p.setY(i,p.getY(i)+slope*p.getX(i));
      uv.setXY(i,uv.getX(i)*2.5/1.6,uv.getY(i)*2.5/.256);
    }
    g.computeVertexNormals();
    b.geometry(style(g,tone),s,[x,y+dy,z]);
  }
  if(roof){
    if(close)seal(cushion,.145,0);
    seal(close?cap:[[-.019,-.001],[-.016,.005],[.016,.005],[.019,-.001]],1.34,close?.002:.0007);
  }else seal(seam,.23,0);
}

/** Each extrusion is one profile, including the radiused arrises and
 * a narrow twin shadow line. The post sits on the unbroken centre web. */
export function bearer(b:VillaModelBuilder,s:Steel,x:number,z:number,height:number,axis:'x'|'z',
                       length:number,half:number,depth:number,fall:number){
  const a=half;
  const edge:Section=[
    [a-.014,0],[a-.0125,-.0016],[a-.0095,-.0016],[a-.008,0],
    [a-.004,0],[a-.002,-.00055],[a-.0005,-.002],[a,-.004],
    [a,-.011],[a-.0015,-.012],[a-.0015,-.015],[a,-.016],
    [a,.015-depth],[a-.002,.014-depth],[a-.002,.011-depth],[a,.010-depth],
    [a,.004-depth],[a-.0005,.002-depth],[a-.002,.00055-depth],[a-.004,-depth],
    [a-.008,-depth],[a-.0095,.0014-depth],[a-.0125,.0014-depth],[a-.014,-depth],
  ];
  const form=millSection(axis,length,[...edge,...[...edge].reverse().map(([u,v])=>[-u,v] as const)]);
  const p=form.getAttribute('position'),uv=form.getAttribute('uv');
  for(let i=0;i<p.count;i++){
    p.setY(i,p.getY(i)+fall*p.getX(i));
    uv.setXY(i,uv.getX(i)*2.5/1.6,uv.getY(i)*2.5/.256);
  }
  form.computeVertexNormals();
  b.geometry(style(form,1),s,[x,height,z]);
}
