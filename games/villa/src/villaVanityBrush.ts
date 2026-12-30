import * as THREE from 'three';
import { turn } from './villaFurnitureForms.js';
import type { FittedCaseBuilder } from './villaCabinetDressings.js';

// Sampling one cross-section along each fibre keeps fine streaks aligned
// through the flare. On the crown it reads as a field of separate ends.
// One texel represents 0.16 mm at the tip, irrespective of brush width.
const period=.04096;
export function brushNap(){
  const side=256,pixels=new Uint8Array(side*side*4);
  let seed=0x413fbfe2;
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const clumps=Array.from({length:32*32},random);
  const cell=(u:number,v:number)=>clumps[(v&31)*32+(u&31)];
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const i=(y*side+x)*4;
    const u=x>>3,v=y>>3,ax=(x&7)/8,ay=(y&7)/8;
    const mix=THREE.MathUtils.lerp;
    const bundle=mix(mix(cell(u,v),cell(u+1,v),ax),mix(cell(u,v+1),cell(u+1,v+1),ax),ay)-.5;
    const grain=random();
    const density=Math.round(217-116*grain**3+19*bundle+16*(random()-.5));
    pixels[i]=density+2;pixels[i+1]=density;pixels[i+2]=density-3;pixels[i+3]=255;
  }
  const map=new THREE.DataTexture(pixels,side,side);
  map.name='Vanity / cut pile';
  map.colorSpace=THREE.LinearSRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;
  map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;
  map.anisotropy=8;map.needsUpdate=true;
  return map;
}

// Length to the top of the ferrule, height of the hair, radii of the
// upper fan, broad-side slope and angular position in the cup. Metres.
export const brushStyles=[
  [.167,.041,.021,.018,.11,-.45],
  [.184,.030,.015,.011,.34,.74],
  [.160,.020,.0082,.0045,.08,2.10],
  [.176,.016,.0064,.0031,-.23,3.26],
  [.158,.026,.024,.0045,.17,4.64]
] as const;
type Style=typeof brushStyles[number];

export function heldByCup(style:Style){
  const angle=style[5],x=Math.cos(angle),z=Math.sin(angle);
  const base=.0138,lim=.03819,run=.112-.014;
  const inclination=Math.atan2(lim-.0059-base,run);
  const frame=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(z,0,-x),inclination);
  frame.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),-angle+.17));
  return new THREE.Matrix4().makeRotationFromQuaternion(frame).setPosition(x*base,.014,z*base);
}

export function pencil(style:Style,fine:boolean){
  const [length]=style;
  const body=turn(fine?[[0,0],[.0014,.00029],[.0026,.0012],[.00335,.0031],
    [.0038,.022],[.00426,.051],[.0053,.098],[.0055,length-.038],
    [.0057,length-.036],[.0051,length-.035],[.0049,length-.026],[0,length-.026]]:
    [[0,0],[.00335,.0031],[.0053,.098],[.0055,length-.038],[.0049,length-.026],[0,length-.026]],fine?32:6);
  return body.applyMatrix4(heldByCup(style));
}

export function ferruleCone(style:Style,fine:boolean){
  const [length,,a,b]=style;
  const g=turn(fine?[[0,-.036],[.0057,-.036],[.006,-.035],[.006,-.033],
    [.0055,-.0325],[.0061,-.0318],[.006,-.0307],[.0056,-.0301],
    [.006,-.0294],[.0062,-.028],[.00645,-.017],[.0066,-.007],[.0067,-.001],
    [.00667,-.00024],[.00615,0],[.00585,-.00041],[.00585,-.0048],[0,-.0048]]:
    [[0,-.036],[.006,-.036],[.0062,-.028],[.0067,-.001],[.00615,0],[.00585,-.0048],[0,-.0048]],fine?40:6);
  const p=g.getAttribute('position');
  for(let j=0;j<p.count;j++){
    const y=p.getY(j),t=THREE.MathUtils.smoothstep(y,-.028,-.003);
    p.setXYZ(j,p.getX(j)*THREE.MathUtils.lerp(1,neck(a),t),y+length,
      p.getZ(j)*THREE.MathUtils.lerp(1,throat(b),t));
  }
  g.computeVertexNormals();
  return g.applyMatrix4(heldByCup(style));
}
const neck=(x:number)=>.65+Math.min(.91,30*x);
const throat=(z:number)=>.263+Math.min(1.06,55*z);

/** A continuous undercoat and separately tapered locks. The broad face
 * of the fan opens faster than the narrow face, with a different line
 * on the angled contour, detail, and powder brushes. No alpha cards. */
export function dressingHair(style:Style,fine:boolean){
  const [length,high,a,b,slope,phase]=style;
  const x0=.00594*neck(a),z0=.00594*throat(b);
  const pos:number[]=[],colour:number[]=[],ids:number[]=[];
  const shade=new THREE.Color('#44332e'),cream=new THREE.Color('#cba587');
  const chart:number[]=[],nap:number[]=[];
  const add=(x:number,y:number,z:number,light:number,u=0,v=0,lift=0)=>{
    const i=pos.length/3;
    pos.push(x,y+length,z);
    chart.push(u*a/period+phase,v*b/period+phase*.616);
    nap.push(lift);
    const c=shade.clone().lerp(cream,light).multiplyScalar(1.35);
    colour.push(c.r,c.g,c.b);
    return i;
  };
  const join=(below:number[],above:number[])=>{
    const count=Math.max(below.length,above.length);
    for(let j=0;j<count;j++){
      const i=(j+1)%count;
      const p=below[j%below.length],s=above[i%above.length];
      if(below.length>1)ids.push(p,below[i],s);
      if(above.length>1)ids.push(p,s,above[j]);
    }
  };
  const mix=THREE.MathUtils.lerp;
  const lean=a*(b/a<.4?.055:.095);
  const tip=(u:number,v:number)=>high*(1-.207*(u*u+v*v)+slope*u*.54);
  const line=(s:number)=>s*(1.29-.29*s);
  const count=fine?80:10;
  let edge=[add(0,-.0036,0,0)];
  // The room profile follows the fan of tips, including the locks
  // that rise slightly above the continuous undercoat. Keep the centre
  // and the shoulder distinct in both the flat and the round brushes.
  const outline=fine?[[-.08,.85],[0,.972],[.23,.96],[.5,.968],[.736,.982],[.92,.969],
      [.981,.75],[.992,.45],[.998,.165]]:[[0,.972],[.52,.972],[.926,1.005],[1.022,.932],[1.014,.565]];
  // The undercoat is compact at the throat. Pigment follows the length
  // of the fibres on the sides but breaks up across the crown. A single
  // angular colour ramp here would converge to a star at the centre.
  const fleck=(u:number,v:number)=>.048*Math.sin(phase+13*u+8*v)
    +.035*Math.sin(17*v-9*u+phase*4)+.019*Math.sin(45*v+32*u);
  for(const [s,size]of outline){
    const ring=Array.from({length:count},(_,j)=>{
      const angle=-Math.PI*2*j/count;
      const u=Math.cos(angle)*size,v=Math.sin(angle)*size;
      const crown=THREE.MathUtils.smoothstep(s,.75,1);
      const pile=fleck(u,v);
      const dye=.41+.16*crown+pile+.086*(1-crown)*Math.sin(phase+j*91.41);
      const height=s<0?-.0027:s*tip(u,v)*(1+.066*pile*crown);
      return add(lean*s*s+u*mix(x0,a,line(Math.max(s,0))),height,
        v*mix(z0,b,line(Math.max(s,0))),dye*Math.max(s,0)**1.66,u,v);
    });
    join(edge,ring);edge=ring;
  }
  join(edge,[add(lean,high,0,.57+fleck(0,0))]);
  if(fine){
    const hairs=Math.round(205+4150*(a+b));
    for(let i=0;i<hairs;i++){
      // Split the bundle between loose guard hairs and shorter, densely
      // rooted tufts. Break up the rings without changing across reloads.
      const outer=i%3===0;
      const theta=phase+i*2.39996323+.059*Math.sin(i*41.54+phase);
      const radius=outer?.905+.113*Math.sqrt((i+.5)/hairs):
        .967*Math.sqrt((i+.5)/hairs);
      const u=Math.cos(theta)*radius,v=Math.sin(theta)*radius;
      const grain=fleck(u,v);
      const waviness=.022*Math.sin(i*431.402)+.018*Math.sin(i*15.843)+.095*grain;
      const extension=outer?1.011+waviness*.86:1.015+waviness*.335;
      const h=tip(u,v)*extension;
      const tone=.55+grain+.191*Math.sin(i*1.451+.393)+.091*Math.cos(i*4.91+phase);
      const rx=(.000129+.000112*a/.021)*(1+.22*Math.sin(i*2.84));
      const root=(s:number)=>{
        const bend=grain*.0052+.00037*Math.sin(i*7.903+phase);
        const swirl=bend*s*s;
        return [u*mix(x0*.941,a,line(s))+lean*s*s+swirl,h*s,
          v*mix(z0*.941,b,line(s))+swirl*.698] as const;
      };
      const collar=.959/extension;
      let prior=[add(...root(outer?.137:collar),outer?.04:tone*.78,u,v)];
      for(const t of outer?[.213,.49,.741,.919]:[.19,.49,.74,.89]){
        const s=outer?t:mix(collar,1,t);
        const [x,y,z]=root(s),r=rx*(outer?1-.78*s**3:1.11-.99*t);
        const ring=Array.from({length:4},(_,j)=>{
          const angle=theta-j*Math.PI/2;
          return add(x+r*Math.cos(angle),y,z+r*Math.sin(angle),tone*s**1.59,u,v,outer?.39*s:.775);
        });
        join(prior,ring);prior=ring;
      }
      join(prior,[add(...root(1),tone,u,v,.83)]);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colour,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(chart,2));
  g.setIndex(ids);g.computeVertexNormals();
  // Inner tufts catch light together. Bend their shading normals toward
  // the cut so each bundle does not read as a separate dark spike.
  const normal=g.getAttribute('normal'),n=new THREE.Vector3();
  const up=new THREE.Vector3();
  for(let i=0;i<nap.length;i++)if(nap[i]){
    // Use the analytic gradient of the slanted dome at this fibre.
    const u=(chart[i*2]-phase)*period/a;
    const v=(chart[i*2+1]-phase*.616)*period/b;
    up.set((.414*u-.54*slope)*high/a,1,.414*v*high/b).normalize();
    n.fromBufferAttribute(normal,i).lerp(up,nap[i]).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  return g.applyMatrix4(heldByCup(style));
}

export function vanityBrushes(b:FittedCaseBuilder,cupX:number,wood:THREE.Material,metal:THREE.Material,
                             hair:THREE.Material,fine:boolean){
  for(const style of brushStyles){
    const position:[number,number,number]=[cupX,.82,-.13];
    b.geometry(pencil(style,fine),wood,position);
    b.geometry(ferruleCone(style,fine),metal,position);
    b.geometry(dressingHair(style,fine),hair,position);
  }
}
