import * as THREE from 'three';
import { AirportStock } from './villaAirportStock.js';
import { VILLA_AIRFIELD as field,VILLA_HANGAR as hangar,VILLA_RUNWAY_MARKINGS as marks,
  VILLA_PRIVATE_STANDS,VILLA_TAXI_STRIPS,VILLA_PRIVATE_WALK_PANELS,VILLA_PRIVATE_TAXI_OUT } from './villaAirfieldLayout.js';

export const APRON_Y=field.pavementY;
export const VILLA_AIRFIELD_OBSTACLES=[{id:'private-hangar',minX:138,maxX:182,minZ:-14,maxZ:28}];
type Point={x:number;z:number};
/** Mitered bands keep the wheel survey and every bend on the same centre line. */
function ribbon(b:AirportStock,line:readonly Point[],width:number,y:number,color:number) {
  const edge=(i:number,side:number):[number,number,number]=>{
    const p=line[i],a=line[Math.max(0,i-1)],c=line[Math.min(line.length-1,i+1)];
    const dx=c.x-a.x,dz=c.z-a.z,k=side*width*.5/Math.hypot(dx,dz);
    return [p.x+dz*k,y,p.z-dx*k];
  };
  b.sheet(line.length-1,1,(u,v)=>edge(Math.round(u*(line.length-1)),v*2-1),color,[0,1,0]);
}
function manorHangar(b:AirportStock) {
  const {x,z,width:w,depth:d}=hangar;
  const slate=0x374945,clad=0x7a8178,trim=0xc1a070,glass=0x658486;
  b.box(x,-.08,9,w,.22,52,0xaead9f);
  b.box(x,5.8,z-d/2,w,11.6,.35,slate);
  for(const side of [-1,1]){
    b.box(x+side*21.9,5.7,z,.32,11.4,d,clad);
    b.box(x+side*21,5.4,27.8,2,10.8,.6,slate);
    for(let i=0;i<14;i++){
      b.box(x+side*22.12,5.63,z-19.5+3*i,.13,11.26,.105,slate);
      b.box(x+side*22.13,8.9,z-19.5+3*i,.12,1.35,2.78,glass);
    }
    b.box(x+side*11.2,11.99,z,22.75,.26,43.5,slate,[0,0,-side*.048]);
    for(let i=0;i<6;i++)b.box(x+side*21.46,5.3,z-20+i*8,.53,10.6,.32,slate);
  }
  for(let i=0;i<6;i++)b.box(x,10.68,z-20+i*8,43,.37,.38,slate);
  b.box(x,11.05,28.05,44.5,1.1,.58,slate);
  b.box(x,10.55,28.37,42,.095,.09,trim);
  for(let i=0;i<9;i++)b.box(x-18+i*4.5,10.45,27.4,2,.05,.35,0xffedc5);
}
export function addVillaValleyAirfield(parent:THREE.Object3D) {
  const root=new THREE.Group();root.name='villa-valley-airfield';parent.add(root);
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:.04});
  const b=new AirportStock(root,'estate / private hangar and apron',mat);
  const y=APRON_Y,paint=0xead9ac;
  // Graded verges close the gap between the original gardens and the airfield.
  b.box(138,-.86,138,152,1.68,276,0x869260);
  b.box(160,-.86,-8,48,1.68,16,0x869260);
  b.box(282,-.86,199,136,1.68,154,0x869260);
  b.sheet(160,8,(u,v)=>[350+2000*u,-.03,140+224*v],0x8a9668,[0,1,0]);
  for(const t of VILLA_TAXI_STRIPS)ribbon(b,t.line,2*t.half,y-.018,0x787f7a);
  b.sheet(14,3,(u,v)=>[59+161*u,y,134+32*v],0x787f7a,[0,1,0]);
  for(const line of Object.values(VILLA_PRIVATE_TAXI_OUT))ribbon(b,line,.19,y+.011,0xe5b661);
  for(const r of VILLA_PRIVATE_STANDS){
    const w=r.maxX-r.minX,d=r.maxZ-r.minZ;
    b.box(r.x,y-.06,r.z,w,.12,d,0xa09f93);
    for(const side of [-1,1]){
      b.box(r.x+side*(w/2-1.1),y+.004,r.z,.12,.006,d-2,paint);
      b.box(r.x,y+.004,r.minZ+1.1,w-2,.006,.12,paint);
    }
    b.box(r.x,y+.006,r.z-2,4,.01,.18,0xd6ae65);
    for(let i=1;i<w/5;i++)b.box(r.minX+i*5,y+.002,r.z,.022,.004,d,0x797e76);
  }
  for(const r of VILLA_PRIVATE_WALK_PANELS){
    const w=r.maxX-r.minX,d=r.maxZ-r.minZ;
    b.box(r.minX+w/2,y-.025,r.minZ+d/2,w,.08,d,0xd7c9ae);
    for(const side of [-1,1])b.box(r.minX+w/2+(w<d?side*(w/2-.13):0),y+.019,
      r.minZ+d/2+(d<=w?side*(d/2-.13):0),w<d?.075:w,.006,w<d?d:.075,0xf4ebd3);
  }
  // Low call station to the west of the first pedestrian junction.
  b.box(128.31,.56,42.76,.21,1.1,.21,0x384b49);
  b.box(128.31,1.09,42.76,.235,.414,.575,0x887657);
  b.box(128.433,1.118,42.76,.018,.261,.425,0x223d43);
  for(let i=0;i<3;i++)b.box(128.445,1.188-i*.06,42.71,.011,.018,.256-i*.042,0xc9dcae);
  manorHangar(b);b.finish();
  const runway=new AirportStock(root,'estate / 2000 m runway',mat),r=field.runway;
  const len=r.maxX-r.minX,w=r.maxZ-r.minZ,cx=r.minX+len/2,cz=r.minZ+w/2;
  // Keep near-plane crossings short even at desktop runway viewing distances.
  const dark=new THREE.Color(0x434e52),base=new THREE.Color(0x666f72),pigment=new THREE.Color();
  runway.sheet(160,16,(u,v)=>[r.minX+u*len,y,r.minZ+v*w],(x,_y,z)=>{
    const tread=Math.exp(-(((Math.abs(z-cz)-5.2)/1.7)**2));
    return pigment.copy(base).lerp(dark,tread*(.51+.23*Math.cos(x*.085))).getHex();
  },[0,1,0]);
  const stripe=(x:number,z:number,length:number,width:number,paint:number)=>{
    runway.sheet(Math.ceil(length/12.5),1,(u,v)=>[x+length*(u-.5),y+.016,z+width*(v-.5)],paint,[0,1,0]);
  };
  for(let x=r.minX+70;x<r.maxX-68;x+=marks.dashPitch)
    stripe(x,cz,marks.dashLength,marks.dashWidth,0xf6f5e6);
  for(const side of [-1,1]){
    stripe(cx,cz+side*(w/2-marks.edgeInset),len,marks.edgeWidth,0xeee9da);
    for(let x=r.minX;x<=r.maxX;x+=40)runway.box(x,y+.08,cz+side*22,.25,.15,.23,0xffedba);
    for(let i=-5;i<=5;i++)if(i)stripe(cx+side*(len/2-23),cz+i*3,28,1.65,0xf5f4ea);
    for(const bank of [-1,1])stripe(cx+side*(len/2-210),cz+bank*10,41,5,0xf9f8ed);
  }
  runway.finish();return root;
}
/** Two banks of rigid sliding panels telescope onto parallel tracks.
 * Preserve panel and window dimensions throughout the door travel. */
export function createVillaApronService(scene:THREE.Scene){
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.58});
  const doors=new THREE.Group();doors.name='hangar / folding doors';scene.add(doors);
  const stock=new AirportStock(doors,'hangar / door panels',material);
  for(let i=0;i<20;i++){
    const x=(i-9.5)*2;
    stock.box(x,5.16,0,1.99,10.31,.088,0x60736e);
    stock.box(x-.98,5.16,.06,.062,10.31,.07,0x3b524e);
    stock.box(x,7.93,.077,1.79,1.17,.09,0x293f43);
    stock.box(x,1.21,.078,2,.116,.033,0xba9458);
  }
  const tracks:{p:THREE.BufferAttribute;home:Float32Array;side:number;panel:number;start:number;end:number}[]=[];
  stock.finish().traverse(o=>{
    if(!(o instanceof THREE.Mesh))return;
    const p=o.geometry.getAttribute('position') as THREE.BufferAttribute;
    const home=new Float32Array(p.array);
    // Each panel consists of four boxes with dedicated vertices.
    const count=p.count/20;
    for(let i=0;i<20;i++)tracks.push({p,home,side:i<10?-1:1,panel:Math.min(i,19-i),start:count*i,end:count*(i+1)});
    o.frustumCulled=false;
  });
  doors.position.set(hangar.x,0,27.8);
  let lastOpening=-1;
  const tug=new THREE.Group();tug.name='G700 / ground tug';scene.add(tug);
  const tractor=new AirportStock(tug,'ground handling',material);
  tractor.box(0,.48,0,1.8,.56,2.85,0xcbaa67);tractor.box(0,.94,.42,1.56,.51,1.13,0x495d60);
  tractor.box(0,1.26,.42,1.67,.124,1.24,0xe9e0c7);
  for(const side of [-1,1])for(const axle of [-1,1]){
    tractor.rod([side*.76,.33,axle*.88],[side*1.025,.33,axle*.88],.33,0x262c2a,12);
    tractor.box(side*.68,.55,-1.45,.196,.14,.068,0xffedba);
  }
  tractor.rod([0,.38,1.38],[0,.27,3.67],.06,0xd7cfb5);tractor.finish();tug.visible=false;
  return (opening:number,towing:boolean,x:number,z:number,heading=0)=>{
    if(opening!==lastOpening){
      for(const {p,home,side,panel,start,end} of tracks){
        const shift=side*Math.min(18*opening,panel*2);
        for(let k=start;k<end;k++)p.setXYZ(k,home[k*3]+shift,home[k*3+1],home[k*3+2]-panel*.22);
        p.needsUpdate=true;
      }
      lastOpening=opening;
    }
    tug.visible=towing;
    if(towing){
      tug.position.set(x+Math.sin(heading)*12,APRON_Y,z-Math.cos(heading)*12);
      tug.rotation.y=-heading;
    }
  };
}
