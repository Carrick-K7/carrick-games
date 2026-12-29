import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FIRED_CHEEK, FIRED_BEARER, FIRED_STOCK } from './villaCastGrate.js';

import { installSurfaceFinish } from './villaSurfaceBounds.js';

/** The sand impression and the rolled edge age at different rates. Follow
 * the casting in millimetres so the cavities stay still on camera movement.
 * Keep the two scales band-limited above the pixel footprint. */
const patina = `
float ironDie(vec3 p) {
  vec3 a=fract(p*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yxz+33.33);
  return fract((a.x+a.y)*a.z);
}
float ironSand(vec3 p) {
  vec3 a=floor(p),t=fract(p);
  t=t*t*(3.-2.*t);
  vec3 u=vec3(1.,0.,0.),v=u.yxz;
  vec3 b=a+u.yzx;
  vec4 low=vec4(ironDie(a),ironDie(a+u),ironDie(a+v),ironDie(a+u+v));
  vec4 high=vec4(ironDie(b),ironDie(b+u),ironDie(b+v),ironDie(b+u+v));
  vec4 s=mix(low,high,t.z);
  vec2 r=mix(s.xz,s.yw,t.x);
  return mix(r.x,r.y,t.y)-.5;
}`;
const castSkin=`
  vec3 stockPoint=vCasting*1000.;
  float span=max(length(dFdx(stockPoint)),length(dFdy(stockPoint)));
  float pits=ironSand(stockPoint*.514)*(1.-smoothstep(.54,1.75,span));
  float sand=ironSand(stockPoint*1.89)*(1.-smoothstep(.14,.49,span));
  float brass=smoothstep(.066,.152,vColor.r-vColor.g);
  float wear=smoothstep(.046,.146,vColor.r);
  float raised=(.64*pits+.6*sand)*(1.-.72*wear);
  float mill=ironSand(stockPoint*.064)*(1.-smoothstep(5.,15.,span));
  diffuseColor.rgb*=1.+.56*raised+.22*mill;
  diffuseColor.rgb+=vec3(.014,.008,.004)*smoothstep(.061,.314,mill)*(1.-brass);
  roughnessFactor=clamp(.498-.152*wear+.057*mill+.29*raised,.23,.67);
  metalnessFactor=mix(.589,.808,wear);
  // Bump from screen derivatives of relief in millimetres. Divide by the
  // determinant of the local tangent frame to preserve slope with distance.
  vec3 dx=dFdx(-vViewPosition)*1000.,dy=dFdy(-vViewPosition)*1000.;
  vec3 bx=cross(dy,normal),by=cross(normal,dx);
  float det=dot(dx,bx);
  vec3 slope=bx*dFdx(raised)+by*dFdy(raised);
  normal=normalize(normal-.135*sign(det)*slope/max(.000001,abs(det)));
`;

export function fettleIron(m:THREE.MeshStandardMaterial) {
  const declaration='#include <common>\nvarying vec3 vCasting;';
  installSurfaceFinish(m,shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',declaration)
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvCasting=position;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',declaration+'\n'+patina)
      .replace('#include <normal_fragment_maps>',castSkin);
  });
  m.customProgramCacheKey=()=>'villa-cast-skin-v1';
}

type Profile=readonly (readonly [number,number])[];
const {punch,thickness,sockets,yseat}=FIRED_STOCK;

/** The flat segment of each foot, the bed of the tenon and the width of
 * the log bars survive the bevel. The mould is all in millimetres here.
 * Model coordinates are (depth, height, -width), in this order. */
function die(path:Profile, width:number, round:number, drilled=false) {
  const shape=new THREE.Shape(path.map(([z,y])=>new THREE.Vector2(z,y)));
  if(drilled){
    const hole=new THREE.Path();
    hole.absarc(punch[0],punch[1],punch[2],0,Math.PI*2,false);
    shape.holes.push(hole);
  }
  const stock=new THREE.ExtrudeGeometry(shape,{depth:width-2*round,steps:1,
    bevelEnabled:true,bevelSize:round,bevelThickness:round,bevelOffset:-round,
    bevelSegments:3,curveSegments:16});
  stock.translate(0,0,round-width/2);
  const p=stock.getAttribute('position'), normal=stock.getAttribute('normal');
  const rgb:number[]=[];
  for(let i=0;i<p.count;i++) {
    const z=p.getX(i), y=p.getY(i), x=p.getZ(i);
    // More iron shows through at the edge of a casting. The corners and
    // the crown that takes the fuel are the most worn.
    const edge=Math.min(1,Math.max(0,(Math.abs(x)-width*.5+round)/round));
    const polish=4*edge*(1-edge)+.35*normal.getY(i)**2;
    const mill=.97+.06*Math.sin(.176*z+.131*y+2.17*edge);
    const a=(.036+.109*polish)*mill;
    rgb.push(1.1*a,1.01*a,.935*a);
  }
  stock.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  stock.deleteAttribute('uv');
  return toCreasedNormals(stock,.76).rotateY(-Math.PI*.5);
}

/** A single turned pin runs right through each of the two pierced cheeks.
 * Revolve across the gauge, with surfaces perpendicular to the axis at
 * both ends. No inner caps in the hole or separate coplanar washers. */
function peenedPin(){
  const side=[[17,11.75],[17,14.1],[17.4,15.2],[18.5,15.6],[19.4,15.35],[20.1,14.3],
    [20.3,12.9],[20.3,11.75],[21.3,11.7],[22.9,10.6],[24.7,7.4],[25.45,3.2]];
  const shape=[...side.slice().reverse().map(([x,r])=>[-x,r]),...side];
  const profile=shape.map(([x,r])=>new THREE.Vector2(r,x));
  const g=new THREE.LatheGeometry(profile,32).rotateZ(-Math.PI*.5);
  const cap=new THREE.CircleGeometry(3.2,32);
  const top=cap.clone().rotateY(Math.PI/2).translate(25.45,0,0);
  const stock=mergeGeometries([g,top,
    cap.rotateY(-Math.PI/2).translate(-25.45,0,0)],false);
  const all=stock.toNonIndexed(),p=all.getAttribute('position'),rgb:number[]=[];
  for (let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)),t=.48+.49*Math.min(1,Math.abs(x-20.25)*.915);
    rgb.push(.325*t,.154*t,.049*t);
  }
  g.dispose();top.dispose();cap.dispose();stock.dispose();
  all.deleteAttribute('uv');
  all.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  return toCreasedNormals(all,.91).translate(0,punch[1],punch[0]);
}

export function grateStock(){
  const shoe=die(FIRED_CHEEK,thickness,2.1,true);
  const tenon=die(FIRED_BEARER,1460,1.45),pin=peenedPin();
  const pieces:THREE.BufferGeometry[]=[];
  for(const x of [-616,616])pieces.push(shoe.clone().translate(x,0,0),pin.clone().translate(x,0,0));
  for(const z of sockets)pieces.push(tenon.clone().translate(0,yseat,z));
  const body=mergeGeometries(pieces,false);
  for(const p of [...pieces,shoe,tenon,pin])p.dispose();
  body.scale(.001,.001,.001);
  body.computeBoundingBox();
  return body;
}
