import * as THREE from 'three';
import { manorHangar } from './villaHangarArchitecture.js';
import { groundTug } from './villaGroundTug.js';
import { VillaModelBuilder } from './villaModel.js';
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
export function addVillaValleyAirfield(parent:THREE.Object3D) {
  const root=new THREE.Group();root.name='villa-valley-airfield';parent.add(root);
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:.04});
  const b=new AirportStock(root,'estate / apron and 2000 m runway',mat);
  const y=APRON_Y,paint=0xead9ac;
  // Graded verges close the gap between the original gardens and the airfield.
  b.box(138,-.86,138,152,1.68,276,0x869260);
  b.box(160,-.86,-8,48,1.68,16,0x869260);
  b.box(282,-.86,199,136,1.68,154,0x869260);
  b.sheet(160,4,(u,v)=>[350+2000*u,-.03,140+224*v],0x8a9668,[0,1,0]);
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
  // Cull the fitted hangar independently of the distant airfield surface.
  const building = new AirportStock(root, 'estate / private hangar', mat);
  manorHangar(building); building.finish();
  const runway=b,r=field.runway;
  const len=r.maxX-r.minX,w=r.maxZ-r.minZ,cx=r.minX+len/2,cz=r.minZ+w/2;
  // Keep near-plane crossings short even at desktop runway viewing distances.
  const dark=new THREE.Color(0x434e52),base=new THREE.Color(0x666f72),pigment=new THREE.Color();
  // Longitudinal seams stay every 12.5 m. Outside ±11.25 m the
  // tyre colour already quantizes to base asphalt on every former row.
  const bands=[0,4,5,6,7,8,9,10,11,12,16];
  runway.sheet(160,10,(u,v)=>[r.minX+u*len,y,r.minZ+bands[Math.round(10*v)]*w/16],(x,_y,z)=>{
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
 * Both the glazing and the surrounding metal move as complete leaves. */
export function createVillaApronService(scene: THREE.Scene) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .51, metalness: .13 });
  const glazing = new THREE.MeshPhysicalMaterial({
    transparent: true, opacity: .24, depthWrite: false, color: 0x91afb4, roughness: .14,
  });
  const doors = new THREE.Group(); doors.name = 'hangar / folding doors'; scene.add(doors);
  doors.position.set(hangar.x - hangar.depth / 2 + .27, 0, hangar.z); doors.rotation.y = -Math.PI / 2;
  const stock = new AirportStock(doors, 'hangar / door panels', material);
  const glass = new VillaModelBuilder(doors, 'hangar / door glazing');
  for (let i = 0; i < 20; i++) {
    const x = (i - 9.5) * 2;
    const face = 0x52716b, edge = 0x314a48, bronze = 0xc3a16c, rib = 0x7a9387;
    stock.box(x, 3.6975, 0, 1.993, 7.305, .09, face);
    stock.box(x, 9.41, 0, 1.993, 1.81, .09, face);
    for (const side of [-1,1]) {
      stock.box(x+side*.949, 7.93, 0, .096, 1.182, .088, edge);
      stock.box(x+side*.971, 5.18, .052, .051, 10.27, .05, edge);
      stock.box(x+side*.876, 7.93, .037, .051, 1.163, .036, bronze);
      stock.box(x, 7.93+side*.568, .038, 1.793, .062, .046, edge);
      for (const offset of [.35,.69])
        stock.box(x+side*offset, 4.275, .051, .025, 5.861, .024, rib);
    }
    stock.box(x - .982, 5.18, -.061, .057, 10.27, .131, edge);
    stock.box(x + .98, 5.18, -.069, .035, 10.27, .109, edge);
    stock.box(x, .32, .044, 1.917, .47, .048, edge);
    stock.box(x, 1.21, .057, 1.968, .093, .038, bronze);
    stock.box(x, 1.081, .059, 1.953, .028, .025, bronze);
    stock.box(x, 8.724, .047, 1.91, .046, .051, rib);
    glass.box(x, 7.93, 0, 1.82, 1.17, .034, glazing, 0);
  }
  const tracks: { p: THREE.BufferAttribute; home: Float32Array; side: number; panel: number; start: number; end: number }[] = [];
  for (const batch of [stock.finish(), glass.finish()]) batch.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    // Each batch has exactly 20 leaves, in insertion order. The dynamic
    // attribute tells the rigid indexer not to weld vertices across leaves.
    const p = o.geometry.getAttribute('position') as THREE.BufferAttribute;
    p.setUsage(THREE.DynamicDrawUsage);
    const home = new Float32Array(p.array), count = p.count / 20;
    for (let i = 0; i < 20; i++) tracks.push({ p, home, side: i<10 ? -1 : 1,
      panel: Math.min(i, 19-i), start: count*i, end: count*(i+1) });
    // Include both extremes of every track; neither the initial closed
    // bounds nor a snapshot at full travel encloses the whole sweep.
    const swept = new THREE.Box3().setFromBufferAttribute(p);
    // Travel displaces panels towards their own jamb, always within the
    // original lateral span. The centre leaves are nine tracks behind it.
    swept.min.z -= 9*.22 + .001;
    swept.expandByScalar(.001);
    o.geometry.boundingBox = swept;
    o.geometry.boundingSphere = swept.getBoundingSphere(new THREE.Sphere());
  });
  const panes = new VillaModelBuilder(scene, 'hangar / viewing gallery');
  panes.at(hangar.x, 0, hangar.z, doors.rotation.y, () => {
    panes.box(-21.87, 2.13, 0, .038, 4.26, 46, glazing, 0);
    panes.box(-25.6, 2.14, 22.91, 7.36, 4.28, .042, glazing, 0);
    for (const side of [-1,1]) panes.box(side*21.87, 10, 0, .04, .86, 46, glazing, 0);
  });
  panes.finish();
  const moveTug = groundTug(scene, material);
  let lastOpening = -1;
  return (opening: number, towing: boolean, x: number, z: number, heading = 0) => {
    if (opening !== lastOpening) {
      for (const { p, home, side, panel, start, end } of tracks) {
        const shift = side * Math.min(18 * opening, panel * 2);
        for (let k = start; k < end; k++)
          p.setXYZ(k, home[k*3] + shift, home[k*3+1], home[k*3+2] - panel*.22);
        p.needsUpdate = true;
      }
      lastOpening = opening;
    }
    moveTug(towing, x, z, heading);
  };
}
