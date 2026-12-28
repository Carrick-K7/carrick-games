import * as THREE from 'three';
import { SALON_CUP, SALON_HANDLE, SALON_PLATE } from './villaSalonCeramicsData.js';
import { formedTube } from './villaFittingGeometry.js';
import { type FurnitureKit, type Profile, turn } from './villaFurnitureForms.js';
import { pantryPart, wheelFinish } from './villaPantryFinish.js';

// Kiln drawing in mm. Keep the rolled lips perfectly round. Broader bodies
// receive shallow combed ribs and a slip wash that pools below the ridge.
const mm=.001;
type TimedProfile=Parameters<typeof wheelFinish>[0];
function glaze(rings:ReadonlyArray<readonly [number,number]>, cup:boolean, fine:boolean) {
  const segments=fine?128:16;
  const profile:TimedProfile=rings.map(([radius,height],i)=>{
    let tint: number|[number,number,number]=1;
    if(cup){
      if(i<6)tint=[.80,.53,.40];
      else if(i===6||i===7)tint=[.24,.39,.35];
      else if(i<12)tint=[.40,.67,.60];
      else if(i<19)tint=[.65,.93,.89];
      else if(i===21||i===22)tint=[.21,.41,.39];
      else if(i<25)tint=[.66,1,.92];
      else if(i<30)tint=[1.86,1.45,1.19];
      else if(i<33)tint=[1.51,1.27,1.23];
      else tint=[1.03,1.20,1.17];
    } else {
      if(i<5)tint=[.78,.69,.57];
      if(i>=13&&i<=17)tint=[.22,.40,.33];
      if(i===18||i===19)tint=[1.26,.92,.50];
      if(i===22||i===23)tint=[.15,.37,.33];
      if(i===24||i===25)tint=[.40,.68,.60];
      if(i>30)tint=[.80,.81,.74];
      if(i>34)tint=[.58,.64,.57];
    }
    return [radius*mm,height*mm,tint];
  });
  if(!fine) {
    // Thin the original arc-length stations. Retain bearing surfaces, the
    // dark line, lip and liquid clearance even from the opposite gallery.
    const keep=cup?[0,1,2,3,6,10,14,18,21,22,24,28,32,36,41,46]:
      [0,2,3,5,9,15,19,22,23,30,36,37];
    return wheelFinish(keep.map(i=>profile[i]),segments);
  }
  const shell=wheelFinish(profile,segments), uv=shell.getAttribute('uv');
  const pos=shell.getAttribute('position'),color=shell.getAttribute('color');
  for(let i=0;i<pos.count;i++){
    const row=Math.round(uv.getY(i)*(profile.length-1)),angle=uv.getX(i)*2*Math.PI;
    const radius=profile[row][0],y=profile[row][1];
    const band=cup?(row>=9&&row<=20?Math.sin((row-9)/11*Math.PI):0)
      :(row>=6&&row<=33?THREE.MathUtils.smoothstep(radius,.054,.14):0);
    const rib=Math.pow((1+Math.cos(16*angle+.032*Math.sin(2*angle)))*.5,2);
    if(radius>0){
      const d=cup?.00086*band*(rib-.36):.00142*band*(rib-.45);
      const r=radius+d;
      pos.setXYZ(i,r*Math.cos(angle),y+(cup?0:.00058*band*rib),-r*Math.sin(angle));
    }
    const wash=(1+band*(.16*rib-.061))*(1+.018*Math.sin(angle*5+y*160)+.012*Math.cos(angle*7));
    color.setXYZ(i,color.getX(i)*wash,color.getY(i)*wash,color.getZ(i)*wash);
  }
  shell.computeVertexNormals();
  // Average opposite edge normals only. Keep the lathe UV seam split.
  const n=shell.getAttribute('normal'), a=new THREE.Vector3(),b=new THREE.Vector3();
  for(let base=1;base+segments<pos.count-1;base+=segments+1){
    a.fromBufferAttribute(n,base).add(b.fromBufferAttribute(n,base+segments)).normalize();
    n.setXYZ(base,a.x,a.y,a.z);n.setXYZ(base+segments,a.x,a.y,a.z);
  }
  return shell;
}
function outerRadius(y:number) {
  for(let j=10;j<=24;j++){
    const [a,b]=SALON_CUP[j-1], [c,d]=SALON_CUP[j];
    if(y<=d*mm)return a*mm+(c-a)*(y-b*mm)/(d-b);
  }
  throw Error('Cup lug outside its wall');
}

function pull(fine:boolean) {
  const sides=fine?24:8;
  const samples=fine?SALON_HANDLE:[0,6,10,14,19,24,29,34,38].map(i=>SALON_HANDLE[i]);
  const g=formedTube(samples.map(([x,y,r,w])=>[x*mm,y*mm,0,r*mm,w*mm]),sides);
  const pos=g.getAttribute('position');
  // Flatten both lugs onto the wall. Every end vertex lies 1.2 mm into the
  // glaze so neither a gap nor a protruding cap is visible inside the cup.
  for (const row of [0,samples.length-1]){
    const start=row*(sides+1);
    for(let j=start;j<=start+sides;j++){
      const r=outerRadius(pos.getY(j))-.0012;
      pos.setX(j,Math.sqrt(r*r-pos.getZ(j)**2));
    }
  }
  const tint=new Float32Array(pos.count*3);
  for(let i=0;i<pos.count;i++){
    const f=THREE.MathUtils.smoothstep(pos.getY(i),.038,.115);
    tint.set([.54+.24*f,.83+.18*f,.81+.13*f],3*i);
  }
  g.setAttribute('color',new THREE.BufferAttribute(tint,3));
  g.computeVertexNormals();
  return g;
}

export function salonTeaSetting(k:FurnitureKit,x:number,y:number,z:number,fine=true) {
  const seat=y+SALON_PLATE[SALON_PLATE.length-1][1]*mm;
  pantryPart(k,glaze(SALON_PLATE,false,fine),'oatmeal',x,y,z);
  pantryPart(k,glaze(SALON_CUP,true,fine),'celadon',x,seat,z,0,0,0,'wheel');
  pantryPart(k,pull(fine),'celadon',x,seat,z,0,0,0,'face');
  // Above the open well. Fit the liquid edge to the sampled inner wall.
  const [a,b]=SALON_CUP[36], [c,d]=SALON_CUP[37];
  const radius=(a+(c-a)*(80.7-b)/(d-b))*mm;
  const well:Profile=[[radius+.0003,.0807],[radius-.00033,.08013],[radius-.0015,.07975],[0,.0797]];
  const surface=turn(fine?well:[well[0],well[2],well[3]],fine?128:16), tint=new Float32Array(surface.getAttribute('position').count*3);
  const coords=surface.getAttribute('uv');
  for(let i=0;i<coords.count;i++){
    const value=coords.getY(i);
    tint.set([2.7-value*1.34,1.45-.84*value,.54-.32*value],3*i);
  }
  surface.setAttribute('color',new THREE.BufferAttribute(tint,3));
  pantryPart(k,surface,'tenmoku',x,seat,z);
}
