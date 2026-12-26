import * as THREE from 'three';
import { type VillaModelBuilder } from './villaModel.js';
import { coachSheet } from './villaCoachwork.js';
import { bentRail, mix, ovalLoop, roundedLoop, sectionLoft, type P2, type P3 } from './villaVehicleSections.js';
import { VILLA_ESTATE_ROAD_PATHS } from './villaDrivingCourse.js';
import { VILLA_AIRFIELD } from './villaAirfieldLayout.js';
import { VILLA_AIRPORT_ASPHALT_OUTLINE, VILLA_AIRPORT_MAP_BOUNDS } from './villaAirportApproachLayout.js';
import { POOL, VILLA_ESTATE_BOUNDS, VILLA_ESTATE_BUILDINGS, VILLA_ESTATE_FIELDS, VILLA_POND } from './villaEstateLayout.js';
import { VILLA_STREAM_SECTIONS } from './villaStream.js';
import { registerCircuitGlass } from './villaCircuitDisplay.js';
import { villaRoadGear } from './villaRoadSight.js';
import { villaRoadGearInk, villaRoadInkSheet } from './villaRoadSightInk.js';

type Stock = THREE.Material;
export interface CockpitStock {
  skin: Stock; insert: Stock; dark: Stock; rubber: Stock; metal: Stock; wood: Stock; thread: Stock;
  glass: THREE.MeshBasicMaterial; ink: THREE.MeshBasicMaterial;
}
export type TrimCut = 'pearl' | 'saddle' | 'utility';
type Frame = (x:number, y:number, depth?:number) => P3;
const front:P3 = [0,0,-1];
const limit = (n:number,lo:number,hi:number) => Math.max(lo,Math.min(n,hi));
const face = (x:number,y:number,z:number,rake=0,turn=0):Frame => (u,v,d=0) => [x+u,y+v,z+rake*v+turn*u+d];

// Pressed and upholstered cross-car members. Stations run along the fascia,
// rather than along a unit cube: at the pillars their front edge turns aft.
function wing(b:VillaModelBuilder,m:Stock,stations:P3[],section:P2[],veneer=false,reach?:(x:number)=>number) {
  const endProfile=section;
  if(veneer){
    const along:P3[]=[];
    for(let i=1;i<stations.length;i++){
      const a=stations[i-1],c=stations[i],n=Math.ceil((c[0]-a[0])/.046);
      for(let j=0;j<n;j++)along.push([mix(a[0],c[0],j/n),mix(a[1],c[1],j/n),mix(a[2],c[2],j/n)]);
    }
    along.push(stations[stations.length-1]);stations=along;
    const face:P2[]=[];
    for(let i=0;i<section.length;i++){
      const a=section[i],c=section[(i+1)%section.length],rows=i===1||i===2?5:1;
      for(let j=0;j<rows;j++)face.push([mix(a[0],c[0],j/rows),mix(a[1],c[1],j/rows)]);
    }
    section=face;
  }
  b.geometry(sectionLoft(stations.map(([x,y,z])=>section.map(([h,d]):P3=>[x,y+h,z+d*(reach?reach(x):1)])),!veneer,!veneer),m);
  // The endgrain uses the original die, not the many collinear sampling
  // points of the figured length (which would triangulate into slivers).
  if(veneer)for(const end of [false,true]){
    const [x,y,z]=stations[end?stations.length-1:0];
    b.geometry(sectionLoft([endProfile.map(([h,d]):P3=>[x,y+h,z+d])],!end,end,[1,0,0]),m);
  }
}
function tunnel(b:VillaModelBuilder,m:Stock,stations:readonly (readonly [number,number,number,number,number])[]) {
  // z, bottom, crown and half widths at the foot and at the shoulder.
  b.geometry(sectionLoft(stations.map(([z,y,top,foot,w])=>[
    [-foot,y,z],[foot,y,z],[w,top-.026,z],[w-.010,top-.005,z],[w-.023,top,z],
    [-w+.023,top,z],[-w+.010,top-.005,z],[-w,top-.026,z],
  ])) ,m);
}
function rim(b:VillaModelBuilder,m:Stock,f:Frame,w:number,h:number,r:number,stock:number,reach:number) {
  const ring=(ww:number,hh:number,d:number,rad:number)=>roundedLoop(ww,hh,rad,3).map(([x,y])=>f(x,y,d));
  b.geometry(sectionLoft([ring(w-.012,h-.010,reach,r),ring(w,h,.004,r),ring(w-.004,h-.003,-.002,r),
    ring(w-stock*2,h-stock*2,-.003,Math.max(.002,r-stock)),ring(w-stock*2+.001,h-stock*2+.001,reach,Math.max(.002,r-stock))],false,false,front),m);
}
function padFace(b:VillaModelBuilder,m:Stock,f:Frame,w:number,h:number,r:number,d:number) {
  const ring=(s:number,dd:number)=>roundedLoop(w*s,h*s,r*s).map(([x,y])=>f(x,y,dd));
  b.geometry(sectionLoft([ring(.96,d+.018),ring(1,d+.005),ring(.988,d)],true,true,front),m);
}
function vaneDuct(b:VillaModelBuilder,s:CockpitStock,f:Frame,w:number,h:number,count:number) {
  // No front cap: a ray between blades reaches the dark back wall, not the
  // bright rolled lip. The blades have a wedge section that catches daylight.
  const depth=.047;
  rim(b,s.metal,f,w,h,Math.min(.023,h*.30),.0055,depth);
  padFace(b,s.dark,f,w-.005,h-.004,.009,depth+.001);
  for(let i=0;i<count;i++) {
    const y=h*((i+1)/(count+1)-.5), hw=w/2-.009;
    b.geometry(sectionLoft([-hw,-hw+.009,hw-.009,hw].map((x,i)=>{
      const d=i===0||i===3?.012:.004;
      return [f(x,y+.0015,d),f(x,y+.006,d+.018),f(x,y+.004,d+.023),f(x,y-.002,d+.001)];
    })),s.dark);
    b.geometry(coachSheet(2,1,(u,v)=>f((2*u-1)*(hw-.010),y+.001+v*.002,.0038+v*.001),front),s.metal);
  }
}

// One inked triangle batch on the face of an installed display. +x in the
// vehicle is screen LEFT. Thus south (the long road) goes to the right and
// east is up. The plot has a fixed metric scale, not a decorative squiggle.
function estateChart(b:VillaModelBuilder,glass:THREE.MeshBasicMaterial,
  plane:Frame,w:number,h:number,d:number,touring=false) {
  const pos:number[]=[],colors:number[]=[]; const c=new THREE.Color();
  const nightPaper:Record<number,number>={0xbcc9b2:0x354947,0x91ad93:0x516b5a,0xa0b792:0x4c6151,0xa5bb94:0x465c4d,0x98b18e:0x42574b,
    0xbcac81:0xa18963,0x897c6e:0xcead85,0x5799a4:0x6caaae,0x699fa6:0x679ba0,0x659fa8:0x73aaa9,0x8b8e79:0x2c3b3a,0xfaefc8:0xf2cd98,0xf3f0de:0xc4cec1};
  const poly=(xy:P2[],col:number,layer:number)=>{
    const points=xy.map(([x,y])=>new THREE.Vector2(x,y)); c.setHex(touring ? nightPaper[col] ?? col : col);
    for(const [a,b,cx] of THREE.ShapeUtils.triangulateShape(points,[])) for(const i of [cx,b,a]) {
      // triangulateShape preserves a reversed source path as well; earcut's
      // emitted triangles always face +Z, so reverse them for the driver.
      pos.push(...plane(xy[i][0],xy[i][1],d-layer*.00035));colors.push(c.r,c.g,c.b);
    }
  };
  const rect=(l:number,bot:number,r:number,top:number,col:number,layer:number)=>poly([[l,bot],[r,bot],[r,top],[l,top]],col,layer);
  type Extent = { minX:number;maxX:number;minZ:number;maxZ:number };
  const survey=(b:Extent)=>({ x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2,scale:Math.min((w-.017)/(b.maxZ-b.minZ),(h-.013)/(b.maxX-b.minX)) });
  const bounds=VILLA_ESTATE_BOUNDS,rb=VILLA_AIRPORT_MAP_BOUNDS,home=survey(bounds),region={...survey(rb),scale:Math.min((w-.017)/(rb.maxX-rb.minX),(h-.013)/(rb.maxZ-rb.minZ))},scale=home.scale;
  let view=home;
  // Keep the estate's familiar east-up map. In the region put north up and
  // east to screen RIGHT, using the LONG dimension of the same physical glass.
  const project=(x:number,z:number):P2=>view===home?[(view.z-z)*view.scale,(x-view.x)*view.scale]:[(view.x-x)*view.scale,(view.z-z)*view.scale];
  const box=(a:{minX:number;maxX:number;minZ:number;maxZ:number},col:number,layer:number)=>{
    const [l,bot]=project(a.minX,a.maxZ),[r,top]=project(a.maxX,a.minZ);rect(l,bot,r,top,col,layer);
  };
  poly(roundedLoop(w,h,.009),0xbcc9b2,0);
  // The orchard terrace, plots, service buildings, pool, creek and pond are
  // printed below the roads. No raster, remote tile service, timer or canvas.
  const patch=(pts:P2[],col:number)=>poly(pts.map(([x,z])=>project(x,z)),col,1);
  patch([[-38,-54],[58,-54],[58,-44],[39,-42],[13,-46],[-20,-40],[-38,-43]],0x91ad93);
  patch([[-36,18],[-8,17],[-11,33],[-12,56],[-26,71],[-37,58]],0xa0b792);
  patch([[40,73],[59,63],[59,149],[43,146],[29,129],[35,102]],0xa5bb94);
  patch([[-37,93],[-18,90],[-13,111],[-19,141],[-34,151]],0x98b18e);
  for(const f of VILLA_ESTATE_FIELDS) box(f,0xbcac81,2);
  for(const a of VILLA_ESTATE_BUILDINGS) box(a,0x897c6e,2);
  box(POOL,0x5799a4,2);
  poly(ovalLoop(VILLA_POND.radiusX,VILLA_POND.radiusZ,24).map(([x,z])=>project(VILLA_POND.x+x,VILLA_POND.z+z)),0x699fa6,2);
  const shore=VILLA_STREAM_SECTIONS.filter((p,i)=>p.x>=bounds.minX && p.x<=bounds.maxX && i%8===0);
  poly([...shore.map(p=>project(p.x,p.z-p.halfWidth)),...shore.slice().reverse().map(p=>project(p.x,p.z+p.halfWidth))],0x659fa8,2);
  VILLA_ESTATE_ROAD_PATHS.forEach((path,road)=>{
    const pts=path.filter((_,i)=>i===path.length-1 || i%(path.length>100?8:1)===0).map(p=>project(p.x,p.z));
    const strip=(thick:number,col:number,level:number)=>{
      const edges=pts.map(([x,y],i)=>{
        const a=pts[Math.max(i-1,0)],z=pts[Math.min(i+1,pts.length-1)],dx=z[0]-a[0],dy=z[1]-a[1],s=thick/Math.hypot(dx,dy);
        return [[x-dy*s,y+dx*s],[x+dy*s,y-dx*s]] as [P2,P2];
      });
      for(let i=1;i<edges.length;i++) poly([edges[i-1][0],edges[i-1][1],edges[i][1],edges[i][0]],col,level);
    };
    strip(scale*(road===5?1.2:3.25),0x8b8e79,3);strip(scale*(road===5?.79:2.25),road===2||road===1?0xfaefc8:0xf3f0de,4);
  });
  const homeCount=pos.length/3;
  view=region;
  poly(roundedLoop(w,h,.009),0xbcc9b2,0);
  box(bounds,0xa0b792,1);box(VILLA_ESTATE_BUILDINGS[0]!,0x897c6e,2);
  const {terminal,privateApron}=VILLA_AIRFIELD;
  box(privateApron,0x8b8e79,2);box({minX:terminal.x-terminal.width/2,maxX:terminal.x+terminal.width/2,minZ:terminal.z-terminal.depth/2,maxZ:terminal.z+terminal.depth/2},0x897c6e,2);
  poly(VILLA_AIRPORT_ASPHALT_OUTLINE.filter((_,i)=>i%3===0||i>=32).map(p=>project(p.x,p.z)),0xfaefc8,4);
  view=home;
  const g=new THREE.BufferGeometry(),p=new THREE.Float32BufferAttribute(pos,3);
  g.setAttribute('position',p);g.computeVertexNormals();g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setDrawRange(0,homeCount);
  glass.vertexColors=true;glass.color.setHex(0xffffff);
  const chart=new THREE.Mesh(g,glass);chart.name='landside-navigation-chart';chart.userData.kind='navigation-chart';b.root.add(chart);
  registerCircuitGlass(chart,plane,w,h,d);
  // Both chart ranges are immutable on one glass/one draw. No re-upload or
  // accumulated float reprojection error on repeated crossings of the gate.
  const select=(x:number,z:number)=>{
    const next=x>bounds.maxX||z>(view===home?bounds.maxZ:bounds.maxZ-3)?region:home;if(next===view)return false;
    g.setDrawRange(next===home?0:homeCount,next===home?homeCount:p.count-homeCount);view=next;return true;
  };
  return {project,select,angle:(yaw:number)=>(view===home?Math.PI*.5:Math.PI)-yaw};
}
function estateCursor(b:VillaModelBuilder,ink:THREE.MeshBasicMaterial,plane:Frame,d:number,project:(x:number,z:number)=>P2,angleFor:(yaw:number)=>number) {
  // Position and yaw affect only this rigid five-sided location pointer. It
  // stays registered to the map on ramps as well as on the garage slab.
  const pointer=new THREE.Group(); b.root.add(pointer);pointer.name='estate-position-on-glass';
  const xAxis=new THREE.Vector3(...plane(1,0)).sub(new THREE.Vector3(...plane(0,0)));
  const yAxis=new THREE.Vector3(...plane(0,1)).sub(new THREE.Vector3(...plane(0,0)));
  const mount=new THREE.Matrix4().makeBasis(xAxis,yAxis,new THREE.Vector3().crossVectors(xAxis,yAxis).normalize());
  pointer.matrixAutoUpdate=false;
  const outline:P2[]=[[0,.009],[.0068,-.006],[0,-.003],[-.0068,-.006]];
  const arrow=new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x,y])=>new THREE.Vector2(-x,y)))).toNonIndexed();arrow.rotateY(Math.PI);
  const mark=new THREE.Mesh(arrow,ink);pointer.add(mark);
  let px=NaN,pz=NaN,angle=NaN;
  return (x:number,z:number,yaw:number)=>{
    if(x===px && z===pz && angle===yaw)return;px=x;pz=z;angle=yaw;
    const [a,c]=project(x,z);pointer.matrix.copy(mount).setPosition(...plane(a,c,d-.0025));pointer.matrixWorldNeedsUpdate=true;
    mark.rotation.z=angleFor(yaw);
  };
}

// Dedicated, already-budgeted cluster ink. Only the short index list of lit
// segments changes on crossing a whole km/h. Glass/geometry/texture pixels
// are never regenerated, and all three places share one material and draw.
export function gaugeDigits(plane:Frame,size:number,places=3,minimumDigits=1) {
  const pos:number[]=[],perDigit:number[][][]=[];
  const segments:P2[][]=[[[1,1],[-1,1]],[[-1,1],[-1,0]],[[-1,0],[-1,-1]],[[-1,-1],[1,-1]],[[1,-1],[1,0]],[[1,0],[1,1]],[[1,0],[-1,0]]];
  const masks=[0x3f,0x06,0x5b,0x4f,0x66,0x6d,0x7d,0x07,0x7f,0x6f];
  for(let place=0;place<places;place++) {
    const indices:number[][]=[];perDigit.push(indices);
    for(const [[x,y],[ex,ey]] of segments){
      const a:P2=[x*.47,y],e:P2=[ex*.47,ey],len=Math.hypot(e[0]-a[0],e[1]-a[1]);
      const u=(e[0]-a[0])/len,v=(e[1]-a[1])/len,half=places===3?.148:.103;
      const corners:P2[]=[[.045,0],[.15,half],[len-.15,half],[len-.045,0],[len-.15,-half],[.15,-half]];
      const start=pos.length/3;
      for(const j of [0,1,2,0,2,5,5,2,4,4,2,3]){
        const [t,n]=corners[j];pos.push(...plane(size*(((places-1)/2-place)*1.43+a[0]+t*u-n*v),size*(a[1]+t*v+n*u)));
      }
      indices.push(Array.from({length:12},(_,j)=>start+j));
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
  // The LCD mask and its figures share a neutral material with explicit per-vertex ink colours.
  const ink=new THREE.Color(0xd5efe7),color=new Float32Array(pos.length);
  for(let i=0;i<color.length;i+=3){color[i]=ink.r;color[i+1]=ink.g;color[i+2]=ink.b;}
  g.setAttribute('color',new THREE.BufferAttribute(color,3));
  const idx=new THREE.BufferAttribute(new Uint16Array(pos.length/3),1);g.setIndex(idx);
  let previous=-1;
  const update=(value:number)=>{
    const k=limit(Math.round(Number.isFinite(value)?value:0),0,10**places-1);if(k===previous)return false;previous=k;
    let n=0;for(let p=0;p<places;p++) {
      const shift=10**(places-1-p);if(p<places-minimumDigits && k<shift)continue;
      const mask=masks[Math.floor(k/shift)%10];for(let j=0;j<7;j++)if(mask&(1<<j))for(const index of perDigit[p][j])idx.array[n++]=index;
    }
    g.setDrawRange(0,n);return true;
  };
  update(0);return {geometry:g,set:update};
}
function driveFigures(parent:THREE.Object3D,paper:THREE.BufferGeometry,speedPlane:Frame,size:number,gearPlane:Frame,letterSize:number,trip?:ReturnType<typeof gaugeDigits>) {
  const speed=gaugeDigits(speedPlane,size),gear=villaRoadGearInk(gearPlane,letterSize);
  const sync=villaRoadInkSheet(parent,{speed:speed.geometry,gear:gear.geometry,...(trip?{trip:trip.geometry}:{}),paper});
  return (ms:number,handbrake=false,tenths=0)=>{
    const a=speed.set(Math.abs(ms)*3.6),b=gear.set(villaRoadGear(ms,handbrake)),c=trip?.set(tenths);
    if(!a&&!b&&!c)return false;sync();return true;
  };
}

export function pearlBridge(b:VillaModelBuilder,cluster:VillaModelBuilder,s:CockpitStock) {
  // Front edge of the low bridge rolls towards each door. The glasshouse's
  // inclined outer surface sets the back edge; the new bridge is inside it.
  const stations:P3[]=[[-.849,.872,.565],[-.805,.888,.598],[-.68,.901,.649],[-.45,.912,.695],[-.20,.920,.726],
    [.01,.925,.737],[.22,.929,.740],[.43,.930,.729],[.63,.918,.690],[.77,.894,.624],[.848,.872,.569]];
  wing(b,s.skin,stations,[[-.029,.039],[-.017,.006],[-.005,-.001],[.006,.003],[.016,.016],[.024,.077],[.021,.115],[-.020,.125]]);
  // Below it, a substantial bookmatched timber rail and a separate pale knee
  // bolster. The set-back section between rail and pad is a continuous duct.
  const below=stations.map(([x,y,z]):P3=>[x,y-.081,z+.018]);
  wing(b,s.wood,below,[[-.014,.048],[-.008,.001],[.013,-.007],[.039,.009],[.046,.041],[.042,.075],[-.008,.085]],true);
  wing(b,s.dark,below,[[.021,.068],[.025,.045],[.061,.043],[.064,.076]]);
  wing(b,s.insert,below,[[-.123,.078],[-.107,.025],[-.077,.014],[-.037,.006],[-.022,.017],[-.024,.105],[-.097,.126]]);
  // Central console rises from two diverging cheeks. There is real air under
  // the bridge and the charging cradles stay usable, not covered by a box.
  for(const side of [-1,1]) {
    // Sections perpendicular to the tunnel, never coplanar with its rising
    // flanks. The last stations turn in BEHIND the casting; neither shoulder
    // crosses the driver's oblique line from the seat to the glass.
    const cheek=[[.104,.438,.613,.321,.041],[.132,.457,.641,.412,.047],[.150,.491,.696,.523,.055],
      [.159,.556,.749,.574,.058],[.176,.648,.823,.626,.060],[.179,.721,.848,.657,.058]];
    b.geometry(sectionLoft(cheek.map(([x,low,top,z,w])=>roundedLoop(w,top-low,.020).map(([a,h]):P3=>
      [side*(x+a+.027*h/(top-low)),(low+top)/2+h,z]))),s.insert);
  }
  const f=face(.004,.925,.600,.32,.085);
  // Full-width die-cast surround, sloped back shell, recessed screen and a
  // lower air outlet are carried by the cheeks (not a tablet on a stalk).
  const shell=(w:number,h:number,depth:number,r:number)=>roundedLoop(w,h,r).map(([x,y])=>f(x,y,depth));
  b.geometry(sectionLoft([shell(.361,.185,.104,.054),shell(.487,.255,.037,.049),shell(.503,.265,.010,.044),
    shell(.494,.258,-.001,.041),shell(.464,.225,-.002,.027),shell(.455,.216,.010,.020)],true,false,front),s.skin);
  rim(b,s.dark,f,.465,.228,.026,.011,.018);
  const chart=estateChart(b,s.glass,f,.446,.209,.009),moveMap=estateCursor(b,s.ink,f,.009,(x,z)=>{chart.select(x,z);return chart.project(x,z);},chart.angle);
  vaneDuct(b,s,face(.004,.783,.564,.34,.085),.357,.039,1);
  // A shallow instrument brow ahead of the lowered column. Its rear foot grows out of the original bridge;
  // the lens itself is upright, behind the wheel, and below the fastback's steep outer glazing.
  const lens=face(.43,1.046,.629,.16);
  const lensRing=(w:number,h:number,r:number,d:number,lift=0)=>roundedLoop(w,h,r).map(([x,y])=>lens(x,y+lift,d));
  // Bigger real digits and a bigger gear letter in the SAME glass: the binnacle keeps the
  // clearance to the swept steering wheel it had before the readout grew.
  cluster.geometry(sectionLoft([lensRing(.228,.072,.026,.120,-.079),lensRing(.285,.080,.028,.055,-.024),lensRing(.346,.109,.037,.017),
    lensRing(.350,.114,.038,-.005),lensRing(.343,.109,.035,-.011),lensRing(.312,.083,.026,-.009),lensRing(.301,.077,.021,.002)],true,false,front),s.dark);
  padFace(cluster,s.dark,lens,.304,.079,.022,.004);
  const paper=(x:number,y:number,d=0)=>lens(x,y,.003+d);
  const mask=printedDial(paper,(poly,line,letter)=>{
    poly(roundedLoop(.299,.074,.019),0x101c20);letter('KM/H',.104,-.001,.016,0xd5e2d9);
    line([-.074,-.020],[-.074,.020],.0018,0x788c89);
    for(let i=0;i<3;i++)line([-.136+i*.005,-.012],[-.136+i*.005,-.001-i*.002],.0025,0xa6bbb4);
  });
  const readSpeed=driveFigures(cluster.root,mask,(x,y)=>paper(x+.005,y,-.0008),.030,(x,y)=>paper(x+.104,y,-.0008),.028);
  return { moveMap,readSpeed };
}

/** Rectangular cut in a reed mould. Valleys are actually recessed between
 * the crests, while the ends and lower edge turn into the upholstered carcass. */
function reedField(b:VillaModelBuilder,m:Stock,f:Frame,w:number,h:number,n:number) {
  const section:P3[][]=[];
  for(let i=0;i<=n*4;i++) {
    const u=i/(n*4),x=(u-.5)*w,flute=(.5-.5*Math.cos(u*n*Math.PI*2))*.009;
    const end=.006*Math.cos((2*u-1)*Math.PI),top=h*.5+end,bot=-h*.5+end;
    section.push([f(x,bot+.004,.011),f(x,bot,-flute+.003),f(x,bot+.007,-flute-.001),
      f(x,top-.007,-flute-.001),f(x,top,-flute+.002),f(x,top+.002,.012)]);
  }
  b.geometry(sectionLoft(section),m);
}

function consoleDrum(b:VillaModelBuilder,f:Frame,r:number,body:Stock,faceStock:Stock,detail:Stock,flutes:number,orientation:number) {
  const ring=(radius:number,d:number,teeth=0)=>ovalLoop(1,1,flutes*2).map(([x,y],i)=>{
    const a=radius+(i%2)*teeth;return f(x*a,y*a,d);
  });
  b.geometry(sectionLoft([ring(r*.83,.015),ring(r,.003),ring(r,0),ring(r*.84,-.001)],true,true,front),body);
  b.geometry(sectionLoft([ring(r*.85,-.002,.0020),ring(r*.84,-.022,.0020),ring(r*.78,-.027)],true,true,front),body);
  b.geometry(sectionLoft([ring(r*.73,-.026),ring(r*.72,-.029),ring(r*.63,-.030)],false,true,front),faceStock);
  b.geometry(coachSheet(1,1,(u,v)=>{
    const a=(u-.5)*r*.12,d=r*(.35+.34*v);return f(Math.cos(orientation)*d-Math.sin(orientation)*a,
      Math.sin(orientation)*d+Math.cos(orientation)*a,-.0305);
  },front),detail);
}

export function stowedShade(b:VillaModelBuilder,roof:(u:number,v:number)=>P3,side:number,linen:Stock,edge:Stock) {
  // Folded against the curved headliner, with its free edge towards the seat.
  // The old horizontal block sat 45 mm down in the windscreen aperture.
  const section=(w:number,length:number,drop:number)=>roundedLoop(w,length,.024).map(([dx,dz]):P3=>{
    const z=-.114+dz,p=roof(.5+side*(.434+dx)/(2*.788),(z+1.35)/1.48);return [p[0],p[1]-drop,z];
  });
  b.geometry(sectionLoft([section(.335,.153,.042),section(.343,.154,.046),section(.339,.151,.050),section(.323,.138,.053)]),linen);
  for(const off of [-.136,.122]){
    const p=roof(.5+side*(.434+off)/(2*.788),(-.044+1.35)/1.48);
    b.beam([p[0]-.015,p[1]-.047,-.043],[p[0]+.015,p[1]-.047,-.043],.007,edge,8);
  }
}

export function saddleCascade(b:VillaModelBuilder,s:CockpitStock) {
  // The saddle's canopy actually swells up over the driver, only. From its
  // shoulder the lower seam descends to a wide, low passenger-side timber bay.
  const sweep:P3[]=[[-.852,1.046,.462],[-.809,1.067,.491],[-.72,1.085,.519],[-.55,1.097,.568],[-.33,1.103,.614],
    [-.13,1.116,.640],[.089,1.135,.644],[.24,1.208,.623],[.322,1.299,.568],[.392,1.314,.557],[.47,1.315,.555],
    [.58,1.315,.555],[.638,1.314,.559],[.686,1.297,.564],[.752,1.171,.582],[.801,1.124,.551],[.853,1.097,.488]];
  // Short leather return under the sloping windshield at the crown; the passenger section keeps its depth.
  wing(b,s.skin,sweep,[[-.030,.078],[-.023,.016],[-.014,.001],[.001,-.004],[.014,.009],[.020,.039],[.010,.083],[-.016,.103]],false,
    x=>1-.48*limit((x-.23)/.09,0,1)*limit((.76-x)/.06,0,1));
  wing(b,s.thread,sweep,[[-.017,.003],[-.014,-.001],[-.011,-.001],[-.012,.006]]);
  const base:P3[]=[[-.855,.973,.483],[-.765,.986,.501],[-.57,.993,.561],[-.32,.994,.603],[-.13,.982,.631],
    [.18,.967,.647],[.44,.995,.660],[.65,1.012,.624],[.78,1.027,.550],[.850,1.010,.481]];
  wing(b,s.insert,base,[[-.109,.070],[-.087,.015],[-.050,-.001],[-.006,-.001],[.006,.018],[.009,.115],[-.083,.143]]);
  reedField(b,s.wood,face(-.511,1.029,.544,.18,.23),.590,.088,26);
  reedField(b,s.wood,face(.709,1.060,.550,.16,-.48),.237,.061,11);
  vaneDuct(b,s,face(-.695,1.092,.460,.27,.35),.255,.052,2);
  vaneDuct(b,s,face(.760,1.126,.480,.24,-.39),.169,.060,2);
  // A real, shallow face under the sewn arch, with a raised wood bead and a return behind the lens.
  // The old deep socket hid the top of the graphic at steep sight angles. The edge still casts a shadow.
  const instrument=face(.508,1.236,.577,.19,.015);
  rim(b,s.wood,instrument,.368,.121,.039,.009,.029);
  padFace(b,s.dark,instrument,.351,.103,.029,.011);
  const paper=(x:number,y:number,d=0)=>instrument(x,y,.010+d);
  const mask=printedDial(paper,(poly,line,letter)=>{
    poly(roundedLoop(.342,.096,.026),0x161e21);letter('KM/H',.106,-.002,.017,0xe2cfb8);
    line([-.070,-.025],[-.070,.025],.0018,0xa68e73);
    for(let i=0;i<4;i++)line([-.152+i*.005,-.006],[-.152+i*.005,.003-i*.001],.0025,0xd2ac7d);
  });
  // Bigger real digits and a bigger gear letter: the SUV's readout must read on a phone.
  const updateSpeed=driveFigures(b.root,mask,(x,y)=>paper(x+.003,y,-.0008),.031,(x,y)=>paper(x+.112,y,-.0008),.030);

  // Leather-sided cascade turns towards +X (the driver). Its base grows out
  // of the tunnel shoulders and narrows, then fans out behind the glass.
  const courses:readonly (readonly [number,number,number,number,number])[]=[
    [.886,.005,.310,.14,.110],[.978,.002,.325,.155,.113],[1.033,-.020,.374,.169,.119],
    [1.077,-.062,.453,.189,.118],[1.100,-.096,.515,.207,.098],[1.108,-.118,.568,.215,.078],
    [1.112,-.124,.594,.216,.065]];
  b.geometry(sectionLoft(courses.map(([y,cx,z,w,depth])=>roundedLoop(w*2,depth,.013).map(([x,v]):P3=>
    [cx+x,y,z+depth/2+v+x*.19]))),s.skin);
  // Timber console rails recur on the grab-side of the stack and meet the
  // cup deck, rather than ending at a free-standing rectangular monitor.
  for(const sign of [-1,1]) {
    b.geometry(sectionLoft(courses.slice(0,-1).map(([y,cx,z,w])=>roundedLoop(.024,.037,.009).map(([dx,dz]):P3=>
      [cx+sign*(w-.006)+dx,y,z+sign*w*.19+dz]))),s.wood);
  }
  const f=face(-.124,1.190,.626,.57,.19);
  // The cascade ends under this opening. Its upper return sweeps round the
  // sides and back of the lens, never through the chart's lower half.
  const mouth=(w:number,h:number,d:number,r:number)=>roundedLoop(w,h,r).map(([x,y])=>f(x,y,d));
  b.geometry(sectionLoft([mouth(.413,.143,.048,.032),mouth(.455,.172,.017,.036),mouth(.455,.170,-.001,.035),
    mouth(.437,.151,-.005,.025),mouth(.427,.140,.012,.021)],true,false,front),s.skin);
  rim(b,s.wood,f,.438,.150,.026,.008,.020);
  const chart=estateChart(b,s.glass,f,.425,.135,.008,true);
  // The central outlet sits on the lower step of the cascade, with real
  // aluminium-edged vents and two substantial crowned rotary controllers.
  vaneDuct(b,s,face(-.070,1.093,.478,.72,.19),.244,.041,1);
  for(const sign of [-1,1])consoleDrum(b,face(-.060+sign*.131,1.064,.417+sign*.024,.70,.19),.028,s.wood,s.metal,s.dark,12,sign>0?.91:2.18);
  tunnel(b,s.skin,[[-.466,.920,1.065,.102,.139],[-.391,.944,1.091,.124,.151],[-.225,.943,1.092,.127,.153],[-.171,.942,1.065,.119,.134]]);
  for(const sign of [-1,1]) {
    // Upholstered side pieces bear on the existing console carcass. Rounded
    // shoulders meet the cup deck; no tubular rails floating above it.
    const stations=[[-.218,.136,.163,.84,1.024],[-.073,.140,.173,.82,1.033],[.107,.140,.173,.81,1.036],
      [.251,.140,.171,.81,1.043],[.326,.127,.161,.84,1.055],[.367,.114,.146,.88,1.064]];
    b.geometry(sectionLoft(stations.map(([z,inner,outer,low,top]):P3[]=>[[sign*inner,low,z],[sign*(outer-.014),low+.008,z],
      [sign*outer,top-.030,z],[sign*(outer-.003),top-.010,z],[sign*(outer-.012),top,z],[sign*inner,top-.002,z]])),s.skin);
  }
  return (pose:{x:number;z:number;speed:number;handbrake:boolean})=>{const scaled=chart.select(pose.x,pose.z);return updateSpeed(pose.speed,pose.handbrake)||scaled;};
}

/** The stamp on the utility truck's enamel dials is native triangle ink. Ink
 * coordinates increase to the reader's RIGHT, opposite to vehicle-local X. */
type Print = (poly:(xy:P2[],color:number)=>void,line:(a:P2,c:P2,girth:number,color:number)=>void,letter:(text:string,x:number,y:number,size:number,color:number)=>void)=>void;
function printedDial(f:Frame,draw:Print) {
  const pos:number[]=[],rgb:number[]=[],color=new THREE.Color();
  const poly=(xy:P2[],tone:number,depth=0)=>{
    color.setHex(tone);
    for(const tri of THREE.ShapeUtils.triangulateShape(xy.map(([x,y])=>new THREE.Vector2(x,y)),[]))for(const i of tri){
      pos.push(...f(-xy[i][0],xy[i][1],depth));rgb.push(color.r,color.g,color.b);
    }
  };
  const line=(a:P2,c:P2,girth:number,tone:number)=>{const dx=c[0]-a[0],dy=c[1]-a[1],k=girth*.5/Math.hypot(dx,dy),x=-dy*k,y=dx*k;
    poly([[a[0]+x,a[1]+y],[a[0]-x,a[1]-y],[c[0]-x,c[1]-y],[c[0]+x,c[1]+y]],tone,-.0005);};
  const glyph:Record<string,number[][]>={
    '0':[[0,2,8,6,0]],'1':[[1,7]],'2':[[0,2,5,3,6,8]],'4':[[0,3,5],[2,8]],'8':[[0,2,8,6,0],[3,5]],
    N:[[6,0,8,2]],E:[[2,0,6,8],[3,5]],S:[[2,0,3,5,8,6]],W:[[0,6,4,8,2]],
    T:[[0,2],[1,7]],R:[[6,0,2,5,3,8]],I:[[1,7]],P:[[6,0,2,5,3]],
    K:[[0,6],[2,3,8]],M:[[6,0,4,2,8]],H:[[0,6],[2,8],[3,5]],'/':[[6,2]],
  };
  const letter=(text:string,x:number,y:number,size:number,tone:number)=>{
    const pitch=size*.95;
    for(let i=0;i<text.length;i++){
      const point=(k:number):P2=>[x+(i-(text.length-1)/2)*pitch+(k%3-1)*size*.29,y+(1-Math.floor(k/3))*size*.5];
      for(const stroke of glyph[text[i]]??[])for(let j=1;j<stroke.length;j++)line(point(stroke[j-1]),point(stroke[j]),size*.12,tone);
    }
  };
  draw(poly,line,letter);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));return g;
}
function dialInk(b:VillaModelBuilder,m:THREE.MeshBasicMaterial,f:Frame,draw:Print){
  m.vertexColors=true;m.color.setHex(0xffffff);b.geometry(printedDial(f,draw),m);
}

function pickupPointers(b:VillaModelBuilder,material:THREE.MeshBasicMaterial,frames:Frame[]) {
  const g=new THREE.BufferGeometry(),p=new THREE.BufferAttribute(new Float32Array(3*12*2),3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position',p);const tint=new THREE.Color(),colors=new Float32Array(p.count*3);
  const indices=[0,1,2,0,2,3,0,3,4,0,4,5];
  const blade:P2[]=[[0,.0595],[-.0033,.0156],[-.0046,-.0082],[-.0027,-.0174],[.0037,-.0146],[.0037,.0092]];
  // Pointed vermilion blades and a short dark counterweight; a distinct
  // brass hub covers the pivots. Both needles share ONE dynamic draw.
  for(let i=0;i<p.count;i++){
    tint.setHex(i<12?0xc84725:i%12<6?0xf0ce82:0xc46a40);colors.set([tint.r,tint.g,tint.b],i*3);
  }
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));material.color.setHex(0xffffff);material.vertexColors=true;
  const needles=new THREE.Mesh(g,material);needles.name='speed-and-bearing-pointers';b.root.add(needles);
  const last=[NaN,NaN];
  const update=(ms:number,yaw:number)=>{
    const speed=limit(Math.round(Math.abs(Number.isFinite(ms)?ms:0)*3.6),0,140),heading=Math.round(yaw*180/Math.PI);
    let changed=false;
    for(let i=0;i<2;i++){
      const value=i===0?speed:heading;if(value===last[i])continue;last[i]=value;
      const angle=i===0?(-134+speed*268/140)*Math.PI/180:Math.PI-heading*Math.PI/180;
      const sn=Math.sin(angle),cs=Math.cos(angle),f=frames[i];
      for(let j=0;j<indices.length;j++){
        const [x,y]=blade[indices[j]];p.setXYZ(i*12+j,...f(-(x*cs+y*sn),y*cs-x*sn,-.0009));
      }
      changed=true;
    }
    if(changed)p.needsUpdate=true;return changed;
  };
  update(0,0);g.computeVertexNormals();
  // These two planes do not change, so the face normals are invariant. Fixed
  // conservative bounds contain the full sweep even at 140 km/h or in reverse.
  g.boundingSphere=new THREE.Sphere(new THREE.Vector3(...frames[0](0,0)).lerp(new THREE.Vector3(...frames[1](0,0)),.5),
    Math.abs(frames[0](0,0)[0]-frames[1](0,0)[0])*.5+.066);
  return update;
}

export function utilityBench(b:VillaModelBuilder,s:CockpitStock) {
  const stations:P3[]=[[-.946,1.221,.848],[-.884,1.249,.873],[-.73,1.264,.918],[-.49,1.272,.960],
    [-.26,1.274,.999],[0,1.275,1.015],[.27,1.271,1.020],[.56,1.271,1.022],[.75,1.270,.981],[.884,1.253,.905],[.946,1.229,.850]];
  wing(b,s.skin,stations,[[-.098,.078],[-.079,.017],[-.044,-.006],[.005,-.006],[.028,.003],
    [.042,.027],[.041,.102],[.014,.149],[-.058,.139]]);
  // Upright paired binocular casting: the backing cross section is stepped
  // around TWO circular bosses, not a square with painted/toroidal dials.
  const cluster=face(.520,1.429,.951,.13);
  const hex:P2[]=[[-.278,-.068],[-.274,.025],[-.250,.079],[-.214,.099],[-.167,.105],[-.113,.093],[-.080,.058],
    [0,.051],[.080,.058],[.113,.093],[.167,.105],[.214,.099],[.250,.079],[.274,.025],[.278,-.068],[.256,-.093],[-.256,-.093]];
  // A wider casting: the central LCD needs real room for digits and a gear letter.
  const die=(scale:number,d:number,lift=0)=>hex.map(([x,y])=>cluster(x*scale*1.06,y*scale+lift,d));
  b.geometry(sectionLoft([die(.79,.106,-.113),die(.94,.047,-.021),die(1.02,.002),die(1,-.013),die(.956,-.016),die(.910,.015)],true,true,front),s.skin);
  const dials:Frame[]=[];
  // The two dials move apart and give up a little bezel so the central LCD can carry
  // real digits and a gear letter that the driver reads at a glance.
  const dialScale=.915;
  for(let i=0;i<2;i++){
    const cx=i===0?.700:.340,f=face(cx,1.430,.935,.13),steps=36;
    const hoop=(r:number,d:number)=>ovalLoop(r*dialScale,r*dialScale,steps).map(([x,y])=>f(x,y,d));
    b.geometry(sectionLoft([hoop(.087,.040),hoop(.094,.007),hoop(.092,-.008),hoop(.086,-.012),
      hoop(.082,-.010),hoop(.079,.019)],true,false,front),s.dark);
    b.geometry(sectionLoft([hoop(.084,-.0103),hoop(.081,-.0115),hoop(.078,.008)],false,false,front),s.metal);
    b.geometry(sectionLoft([hoop(.080,.022),hoop(.078,.016)],true,true,front),i===0?s.thread:s.rubber);
    const d=(x:number,y:number,depth=0)=>f(x,y,.015+depth);dials.push(d);
    dialInk(b,s.glass,d,(poly,line,letter)=>{
      // Backlit enamel and contrasting printed marks are readable at dusk as well as in sunlight.
      poly(ovalLoop(.0775*dialScale,.0775*dialScale,steps),i===0?0xeaddc3:0x19241f);
      const tone=i===0?0x28352c:0xf2deba;
      const radial=(angle:number,r:number):P2=>[r*dialScale*Math.sin(angle),r*dialScale*Math.cos(angle)];
      const stops=i===0?28:32;
      for(let j=0;j<=(i===0?stops:stops-1);j++){
        const a=(i===0?(-134+j/stops*268):j/stops*360)*Math.PI/180,major=j%4===0;
        line(radial(a,major?.059:.065),radial(a,.071),major?.0025:.0014,tone);
      }
      if(i===0){
        for(const speed of [0,40,80,120]){const [x,y]=radial((-134+speed/140*268)*Math.PI/180,.047);letter(String(speed),x,y,.011*dialScale,tone);}
        letter('KM/H',0,-.031,.007*dialScale,tone);
      }else for(const [j,k] of ['N','E','S','W'].entries()){const [x,y]=radial(j*Math.PI*.5,.046);letter(k,x,y,.014*dialScale,tone);}
    });
    b.geometry(sectionLoft([hoop(.010,.013),hoop(.009,.009),hoop(.006,.007)],true,true,front),s.metal);
  }
  const pointers=pickupPointers(b,s.ink,dials);
  // Separate enamel speedometer/compass and a small bonded digital window BETWEEN their bezels. No pointer
  // traverses the numbers; the passenger trip odometer still counts distance rather than masquerading as speed.
  const display=face(.520,1.427,.909,.13);
  rim(b,s.dark,display,.176,.090,.012,.004,.018);padFace(b,s.dark,display,.168,.082,.009,.006);
  const paper=(x:number,y:number,d=0)=>display(x,y,.005+d);
  const mask=printedDial(paper,(poly,line)=>{poly(roundedLoop(.166,.079,.008),0x1b2a25);line([-.033,-.022],[-.033,.022],.0018,0x819182);});
  // Open vertical corner outlets and rolled sloping end cap, visible at the
  // left pillar even without a passenger look. Wedges return INTO the duct.
  for(const sign of [-1,1])vaneDuct(b,s,face(sign*.836,1.277,.868,.13,-sign*.38),.160,.096,3);
  const fascia=face(-.012,1.274,.916,.12,.07);
  const edge:P2[]=[[-.159,-.150],[-.204,-.063],[-.206,.100],[-.184,.137],[-.143,.149],[.149,.144],
    [.199,.114],[.208,.078],[.193,-.061],[.147,-.149],[.121,-.164],[-.119,-.164]];
  const bezel=(scale:number,d:number)=>edge.map(([x,y])=>fascia(x*scale,y*scale,d));
  b.geometry(sectionLoft([bezel(.94,.134),bezel(1.032,.041),bezel(1.015,.010),bezel(.974,-.002)],true,true,front),s.skin);
  // A removable, shallow instrument plate seats inside the cast shoulders;
  // only the face is sand-coloured. The angled lower return joins the tray.
  b.geometry(sectionLoft([bezel(.970,-.0015),bezel(.966,-.0065),bezel(.941,-.0095)],false,true,front),s.insert);
  const lcd=face(0,1.341,.903,.13,.07);
  rim(b,s.dark,lcd,.295,.100,.014,.008,.021);
  dialInk(b,s.glass,lcd,(poly,line,letter)=>{
    poly(roundedLoop(.282,.087,.009),0x344239);
    // Printed legends sit on the same type of bonded LCD as the figures,
    // separated by a small air gap from the changing odometer readout.
    const print=0xa7c3ae;letter('TRIP',-.088,.014,.013,print);letter('KM',.108,-.016,.012,print);
    line([-.114,-.004],[-.067,-.004],.002,print);
  });
  const trip=gaugeDigits((x,y)=>lcd(x+.014,y+.002,-.0015),.019,4,2);
  const figures=driveFigures(b.root,mask,(x,y)=>paper(x-.026,y,-.0008),.028,(x,y)=>paper(x+.062,y,-.0008),.027,trip);
  b.geometry(coachSheet(1,1,(u,v)=>lcd(-.013+u*.004,-.014+v*.004,-.0017),front),s.thread);
  for(const x of [-.114,-.005,.104])consoleDrum(b,face(x,1.250,.902+(x+.01)*.07,.14,.07),.036,s.dark,s.metal,s.rubber,14,x*4+1.44);
  const bank=(x:number,y:number,d=0)=>fascia(x,y-.104,d-.019);
  padFace(b,s.dark,bank,.286,.044,.011,0);
  // Recessed common switch bank, referenced to the instrument plate itself.
  // Rear heels sit in the bank; front toes stand clear of the casting.
  for(let i=0;i<5;i++){
    const f=(x:number,y:number,d=0)=>bank(-.107+i*.0535+x,y,d);
    b.geometry(sectionLoft([roundedLoop(.036,.027,.004).map(([x,y])=>f(x,y,-.001)),
      roundedLoop(.033,.024,.004).map(([x,y])=>f(x,y,-.011+y*.45))]),i===3?s.skin:s.metal);
    b.geometry(coachSheet(1,1,(u,v)=>f((u-.5)*.016,.002+.003*v,-.0117+(.002+.003*v)*.45),front),s.dark);
  }
  // Solid hand grip borne at BOTH ends. Space behind the middle accepts an
  // actual hand. It is a formed passenger part, independent of the glovebox.
  const rail:P3[]=[[-.741,1.251,.945],[-.726,1.259,.918],[-.694,1.271,.865],[-.646,1.275,.845],
    [-.371,1.278,.857],[-.323,1.277,.873],[-.286,1.270,.916],[-.277,1.260,.950]];
  b.geometry(bentRail(rail,.020,12),s.dark);
  const door=face(-.543,1.123,.952,.22,.15);
  padFace(b,s.dark,door,.609,.211,.030,.008);padFace(b,s.skin,door,.591,.194,.024,-.004);
  padFace(b,s.metal,face(-.534,1.171,.949,.2,.15),.094,.021,.004,-.004);
  // Lower the carcass under the actual opening. Its leading two haunches
  // take the bottom and sides of the radio/heater unit; the folded tray runs
  // right back to the cup deck, not a loose box floating in the footwell.
  tunnel(b,s.skin,[[.407,.660,1.088,.094,.117],[.493,.646,1.072,.108,.131],[.634,.642,1.075,.119,.147],
    [.785,.648,1.079,.129,.157],[.879,.675,1.102,.142,.165],[.962,.754,1.145,.148,.168]]);
  for(const side of [-1,1]) b.geometry(sectionLoft([[.672,1.071,1.105,.137],[.778,1.068,1.129,.150],
    [.844,1.075,1.151,.158],[.917,1.076,1.192,.163],[.967,1.085,1.201,.168]].map(([z,bot,top,x])=>
    roundedLoop(.035,top-bot,.009).map(([dx,dy]):P3=>[side*(x+dx),.5*(top+bot)+dy,z]))),s.skin);
  const tray=(w:number,l:number,h:number)=>roundedLoop(w,l,.022).map(([x,z]):P3=>[x,h+z*.063,.645+z]);
  b.geometry(sectionLoft([tray(.238,.402,1.089),tray(.282,.438,1.143),tray(.278,.437,1.151),
    tray(.253,.413,1.151),tray(.244,.404,1.142),tray(.217,.379,1.094)],false,true,[0,1,0]),s.rubber);
  tunnel(b,s.skin,[[-.182,1.065,1.173,.116,.131],[-.152,1.073,1.196,.129,.145],
    [-.026,1.074,1.202,.132,.146],[.051,1.078,1.171,.125,.135]]);
  return (speed:number,yaw:number,metres:number,handbrake:boolean)=>{
    const dial=pointers(speed,yaw),digital=figures(speed,handbrake,Math.max(0,Math.floor(metres/100))%10000);return dial||digital;
  };
}
