import * as THREE from 'three';
import { AirportStock } from './villaAirportStock.js';
import { VILLA_AIRFIELD as field,VILLA_HANGAR as hangar,VILLA_RUNWAY_MARKINGS as marks,
  HANGAR_TOW_LINE,VILLA_PRIVATE_STANDS,VILLA_TAXI_STRIPS,VILLA_PRIVATE_WALK_PANELS,VILLA_PRIVATE_TAXI_OUT } from './villaAirfieldLayout.js';

export const APRON_Y=field.pavementY;
export const VILLA_AIRFIELD_OBSTACLES=[{id:'private-hangar',minX:hangar.x-hangar.depth/2,maxX:hangar.x+hangar.depth/2,minZ:hangar.z-hangar.width/2,maxZ:hangar.z+hangar.width/2}];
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
  const steel=0x313d42,linen=0xd7d6c9,bronze=0xb08c5d,oak=0xa1744b,light=0xfff1cf;
  b.at(x,0,z,-Math.PI/2,()=>{
    // Clear span portal frames and clerestories over the side walls.
    b.box(0,-.064,0,w,.204,d,0xbcbcb3);
    b.box(0,5.86,-d/2,w,11.72,.34,linen);
    for(const side of [-1,1]){
      const sx=side*(w/2-.13);
      b.box(sx,10.89,0,.26,.92,d,steel);
      b.box(sx,11.59,0,.26,.49,d,steel);
      b.box(sx,8.87,0,.24,1.47,d,linen);
      b.box(sx,6.21,0,.24,3.86,d,linen);
      if(side>0)b.box(sx,2.15,0,.24,4.30,d,linen);
      b.box(side*21,5.4,22.79,2,10.8,.54,steel);
      b.box(side*11.11,12.71,0,22.62,.20,d+1.8,steel,[0,0,-side*.082]);
      for(let i=0;i<=23;i++){
        const t=-23+2*i;
        b.box(side*22.07,side>0?5.78:7.92,t,.09,side>0?11.56:7.29,.081,0x687475);
      }
      for(let i=0;i<=6;i++){
        const t=-22.6+i*7.5;
        b.box(side*21.52,5.87,t,.42,11.74,.33,steel);
        b.box(side*11,12.44,t,22.4,.27,.33,linen,[0,0,-side*.082]);
        for(let j=0;j<5;j++){
          const heights=(k:number)=>12.24-k*.36;
          const a=j+(j%2),c=j+1-(j%2);
          b.rod([side*4.3*a,heights(a),t],[side*4.3*c,10.84,t],.074,steel,5);
        }
      }
      // Safety lanes lie beyond the wing tips and lead to the workbenches.
      b.box(side*18.5,.047,0,.11,.015,44,0xe7b852);
      for(let j=0;j<5;j++){
        const px=side*(2.3+3.74*j);
        b.box(px,.64,-21.91,3.63,1.21,1.36,steel);
        b.box(px,1.29,-21.91,3.7,.087,1.41,oak);
        for(let k=0;k<3;k++)b.box(px,.41+.24*k,-21.20,3.29,.04,.06,0x9fa7a3);
      }
    }
    for(let i=0;i<7;i++){
      const t=-22.6+i*7.5;
      b.box(0,10.88,t,43.5,.27,.25,steel);
      for(const px of [-15,-5,5,15])b.box(px,10.72,t,5.56,.061,.255,light);
    }
    b.box(0,11.17,23,44.7,1.57,.82,steel);
    b.box(0,10.43,23.46,42.3,.11,.13,bronze);
    b.box(0,.049,0,.143,.014,45.89,0xdca642);
    b.box(0,.05,-8,5.6,.01,.141,0xdca642);
    // North-side viewing lounge with a glazed front and an oak overhang.
    b.box(-25.54,4.54,0,8.8,.41,d+1.2,oak);
    b.box(-25.68,4.82,0,8.72,.24,d+1.4,steel);
    b.box(-25.65,-.045,0,7.5,.12,d,0xc9baa2);
    b.box(-25.58,2.14,-22.77,7.1,4.28,.19,oak);
    for(let i=0;i<19;i++)b.box(-29.14,2.18,-22+i*2.5,.24,4.36,.138,oak);
    for(const t of [-10,3,13]){
      b.box(-27,.33,t,1.06,.61,3.7,0x9d704c);
      b.box(-27.45,.73,t,.2,.83,3.7,0x705039);
      b.box(-25.51,.26,t,.99,.43,1.88,steel);
      b.box(-25.51,.52,t,1.06,.086,1.99,oak);
    }
  });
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
  b.box(240,-.85,-9,226,1.64,20,0x869260);
  b.box(284,-.87,61,140,1.68,122,0x869260);
  ribbon(b,HANGAR_TOW_LINE,22,y-.009,0x929892);
  ribbon(b,HANGAR_TOW_LINE,.17,y+.006,0xe2b357);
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
    // Panel offsets own these vertices for the life of the scene. The
    // rigid-surface indexer would replace this attribute and weld the
    // coincident panel edges before the first call to update().
    const p=o.geometry.getAttribute('position') as THREE.BufferAttribute;
    p.setUsage(THREE.DynamicDrawUsage);
    const home=new Float32Array(p.array);
    // Each panel consists of four boxes with dedicated vertices.
    const count=p.count/20;
    for(let i=0;i<20;i++)tracks.push({p,home,side:i<10?-1:1,panel:Math.min(i,19-i),start:count*i,end:count*(i+1)});
    o.frustumCulled=false;
  });
  doors.position.set(hangar.x-hangar.depth/2+.27,0,hangar.z);
  doors.rotation.y=-Math.PI/2;
  const panes=new THREE.Group();panes.name='hangar / viewing gallery';scene.add(panes);
  panes.position.set(hangar.x,0,hangar.z);panes.rotation.y=doors.rotation.y;
  const glazing=new THREE.MeshPhysicalMaterial({transparent:true,opacity:.23,depthWrite:false,color:0x96bbc2,roughness:.14});
  function pane(x:number,y:number,z:number,w:number,h:number,d:number){
    const pane=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),glazing);pane.position.set(x,y,z);panes.add(pane);
  }
  pane(-21.87,2.13,0,.038,4.26,46);
  pane(-25.6,2.14,22.91,7.36,4.28,.042);
  for(const side of [-1,1])pane(side*21.87,10,0,.04,.86,46);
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
