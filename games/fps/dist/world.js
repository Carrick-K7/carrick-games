import {plinth,tankEntry,onShell,tankSlide} from './tanks.js?v=2.22.50'
import {coast,breakthrough} from './harbour.js?v=2.22.50'
const {x:XMAX,z:ZMAX}=coast
import {galleries,galleryAt,flightAt,landingAt} from './gallery.js?v=2.22.50'
import {buildDistrict,deckAt} from './layout.js?v=2.22.50'
import {roofs,roofAt} from './roofs.js?v=2.22.50'
// All distances are game-space units. The x,z plane is shared by physics, AI, map and renderer.
export const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(l,x)), rand=(a,b)=>a+Math.random()*(b-a), dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const zones=breakthrough.zones;
// These are game-balance values and art keys. Indices 0–5 also read older saved loadouts.
// The knife sets the pace. Carrying a gun costs 2% plus 3.5 points per kg.
export const mobility=gun=>gun.melee?1:Math.max(.65,.98-.035*gun.weight)
export const kits=[
 {name:'AK47',weight:4,type:'突击步枪',mag:30,interval:.092,damage:31,kick:.025,spread:.019,zoom:1.55,reload:1.85,stats:[65,80,78]},
 {name:'PPSH-41',weight:3,type:'冲锋枪',mag:35,interval:.065,damage:23,kick:.0155,spread:.028,zoom:1.33,reload:1.68,stats:[48,98,63]},
 {name:'AWP',weight:6.6,scope:true,bolt:true,factory:true,type:'栓动狙击枪',mag:10,interval:1.15,damage:114,kick:.074,spread:.095,zoom:5.1,reload:2.32,stats:[98,18,99]},
 {name:'毛瑟',weight:1.2,type:'手枪',single:true,mag:10,interval:.175,damage:38,kick:.039,spread:.029,zoom:1.35,reload:1.94,stats:[47,52,63]},
 {name:'装甲车',type:'载具',mag:18,interval:.2,damage:56,kick:.018,spread:.014,zoom:1.6,reload:2.9},
 {name:'莫辛纳甘',weight:5.3,type:'栓动狙击枪',scope:true,bolt:true,factory:true,mag:5,interval:1.33,damage:138,kick:.088,spread:.129,zoom:4.2,reload:2.48,stats:[100,11,100]},
 {name:'M1 加兰德',weight:4.6,type:'半自动步枪',single:true,mag:8,interval:.23,damage:58,kick:.054,spread:.028,zoom:1.84,reload:1.93,stats:[82,42,89]},
 {name:'MG42',weight:8.5,type:'机枪',mag:50,interval:.074,damage:26,kick:.032,spread:.043,zoom:1.39,reload:3.05,stats:[61,91,55]},
 {name:'MP40',weight:2.8,type:'冲锋枪',mag:32,interval:.104,damage:29,kick:.018,spread:.022,zoom:1.46,reload:1.53,stats:[56,73,74]},
 {name:'沙漠之鹰',weight:2,type:'手枪',single:true,mag:7,interval:.31,damage:64,kick:.078,spread:.037,zoom:1.42,reload:1.52,stats:[84,32,69]},
 {name:'蝴蝶刀',weight:0.5,type:'近战',melee:true,zoom:1},
 {name:'爪子刀',weight:0.5,type:'近战',melee:true,zoom:1},
 // 12 is the existing Breakthrough launcher ID. It stays outside the loadout.
 {name:'RPG-7',weight:8,type:'反装甲',zoom:1.48,single:true,mag:1,interval:2.35,handling:.71},
 {name:'QBZ-191',weight:3.4,type:'突击步枪',mag:30,interval:.083,damage:28,kick:.019,spread:.016,zoom:1.5,reload:1.78,stats:[59,87,85]},
 {name:'M4A1',weight:3.1,type:'突击步枪',mag:30,interval:.078,damage:26,kick:.022,spread:.018,zoom:1.52,reload:1.7,stats:[55,90,80]},
 {name:'AUG A1',weight:3.7,type:'突击步枪',factory:true,scope:true,reticle:'annulus',mag:30,interval:.097,damage:30,kick:.021,spread:.014,zoom:1.5,reload:2.04,stats:[62,77,87]},
 {name:'MP5K',weight:2.2,type:'冲锋枪',mag:30,interval:.062,damage:21,kick:.014,spread:.032,zoom:1.26,reload:1.42,stats:[43,100,60]},
 {name:'P90',weight:2.6,type:'冲锋枪',factory:true,reticle:'ring',mag:50,interval:.068,damage:20,kick:.012,spread:.024,zoom:1,reload:2.16,stats:[41,96,76]},
 {name:'QBU-191',weight:4.3,type:'精确射手步枪',factory:true,scope:true,reticle:'grid',single:true,mag:20,interval:.245,damage:50,kick:.043,spread:.025,zoom:4,reload:2.06,stats:[75,40,94]},
 {name:'QBU-88',weight:4.7,type:'精确射手步枪',factory:true,scope:true,reticle:'mil',single:true,mag:10,interval:.34,damage:72,kick:.062,spread:.034,zoom:4,reload:2.26,stats:[89,29,96]},
 {name:'QJY-201',weight:7.2,type:'机枪',factory:true,scope:true,reticle:'horse',mag:100,interval:.089,damage:28,kick:.027,spread:.036,zoom:3,reload:3.42,stats:[59,82,66]}
]
export {primaries,sidearms,galleryItems,kitSlot} from './loadout.js?v=2.22.50'
export const cycleCues=[[.285,'lift'],[.411,'brush'],[.682,'clasp'],[.868,'seat']]
export const surfaceOf=type=>type==='crate'?'timber':['truss','wagon','tank','car','container','drum','panel','freight','pillar','bridge','deck','lintel','gallery','guard','stringer','plant'].includes(type)?'metal':type==='ground'?'dirt':'stone'

export function impactSurface(box,y){
 if(box.type==='tank'&&y<=box.y+plinth+.001)return 'stone'
 if(box.type==='crate'&&box.area!==undefined)return 'metal'
 return surfaceOf(box.type)
}

export function makePort(){
 const boxes=[];
 function put(type,x,z,w,d,h,c=0,y=0){const box={type,x,z,w,d,h,c,y,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,top:h+y};box.index=boxes.length;boxes.push(box);return box}
 const box=(x,z,side,c=0,stack=1)=>{for(let i=0;i<stack;i++)put('container',x,z,side?12:3,side?3:12,3.05,(c+i*3)%6,3.05*i)};
 const bar=(x,z,side,l=5)=>put('block',x,z,side?l:1,side?1:l,1.13);
 const crate=(x,z,n=1)=>put('crate',x,z,1.65,1.65,n*1.48,n);
 const drum=(x,z)=>put('drum',x,z,.85,.85,1.23);
 const depot=(x,z,w,d,h,c)=>put('depot',x,z,w,d,h,c);
 const car=(x,z,side=0,c=0)=>put('car',x,z,side?5.2:2.35,side?2.35:5.2,c?2.19:2.38,c);
 // Quayside
 for(let z=-91;z<94;z+=12) {if(![5,17,29,53].includes(z))bar(-45,z,0,9); if(z%3&&![-7,5,65,77].includes(z))bar(45,z,0,8)}
 for(const [x,z,c,s] of [[-35,82,1,2],[-30,82,2,1],[32,87,0,2],[37,87,4,2],[-14,66,2,2],[19,69,1,1],[-25,47,5,1],[-14,47,0,1],[15,43,3,2],[21,43,5,1],[30,48.5,1,2],[-37,37,0,2],[39,19,5,2],[-16,18,1,2],[-28,16,2,1],[26,5,4,1],[-35,-12,3,2],[34,-16,0,2],[-23,-28,4,1],[11,-36,2,1],[-27,-59,4,2],[18,-69,0,1],[35,-69,2,2],[-33,-86,1,1]]) box(x,z,0,c,s);
 for(const [x,z,c,s] of [[-13,85,4,1],[17,86,1,2],[31,58,0,1],[-32,59,1,1],[-11,56,1,1],[11,33,2,1],[-29,28.5,3,1],[29,28,5,2],[13,14,4,1],[-34,1,0,2],[28,-25,1,1],[0,-26,1,1],[-33,-43,1,2],[28,-50,0,1],[14,-55,3,1],[-25,-74,2,2],[10,-90,3,1]])box(x,z,1,c,s);
 depot(39,70,13,14,6,2);depot(-17,-6,14,18,7.8,1);
 depot(-36,-29,13,14,5.5,1);depot(32,-37,20,14,8,3);depot(-39,-65,11,18,6,2);
 depot(-13,-79,7,11,7,1);depot(2,-79,8,11,10,3);depot(27,-84,14,12,6.2,1);
 // Low cover in the contested lanes. The permanent approach buildings are placed last.
 for(const [x,z,l] of [[7,73,6],[-9,70,5],[6,60,6],[-3,49,4],[6,40,4],[-3,36,6],[-10,27,6],[2,21,6],[-24,6,7],[13,3,5],[4,-4,4],[16,-12,5],[6,-17,7],[-14,-20,6],[25,-3,5],[2,-34,6],[-16,-37,5],[-10,-46,7],[-11,-55,4],[0,-62,5],[-12,-68,6],[25,-62,5],[2,-86,6]])bar(x,z,1,l);
 for(const [x,z] of [[-23,79],[27,73],[-37,48],[8,47],[-9,38],[11,24],[-1,9],[21,-4],[-26,-12],[-13,-29],[16,-44],[2,-50],[-15,-61],[24,-72]])bar(x,z,0,5);
 for(const [x,z,n] of [[-10,77,2],[-12,77],[14,68],[16,68,2],[-22,54],[-7,50],[6,52,2],[6,50],[24,50],[27,38,2],[-9,34,2],[5,30],[19,27,2],[-21,21],[-7,12],[3,6,2],[18,5],[20,5,2],[12,-3],[3,-12],[21,-18,2],[-5,-19],[-15,-31,2],[18,-32],[-3,-39,2],[9,-46],[-16,-48,2],[-11,-61],[4,-66,2],[7,-70],[-29,-70],[24,-57,2]])crate(x,z,n);
 for(const [x,z] of [[-13,75],[12,67],[-8,52],[7,54],[27,40],[-12,32],[6.75,29],[18,7],[15,-14],[-2,-16],[26,-20],[-17,-31],[15,-34],[-16,-50],[7,-51],[5,-64],[-22,-71]])drum(x,z);
 car(-5,62,0,1);car(23,55,1);car(-25,37);car(-2,26,0,1);car(22,15);car(-7,7,1);car(20,-20,1,1);car(-8,-28);car(-18,-41,0,1);car(6.45,-41,1);car(20.75,-54);car(-17,-70,1);car(8,-77,0,1);
 buildDistrict(boxes,put);indexBoxes(boxes);return boxes;
}
// Static cover and moving freight keep the same footprint for the entire match.
const stride=32,zBase=256,rows=zBase/8,cell=(x,z)=>((x+128)>>4)+stride*((z+zBase)>>4)
function indexBoxes(boxes){
 const cells=Array.from({length:stride*rows},()=>[])
 for(const b of boxes){
  for(let i=Math.floor((b.minX+125)/16);i<=Math.floor((b.maxX+131)/16);i++)
   for(let j=Math.floor((b.minZ+zBase-3)/16);j<=Math.floor((b.maxZ+zBase+3)/16);j++)cells[i+j*stride].push(b)
 }
 Object.defineProperties(boxes,{cells:{value:cells},sizeAtBuild:{value:boxes.length}})
}
export function around(boxes,x,z){
 return boxes.sizeAtBuild===boxes.length&&boxes.cells?.[cell(x,z)]||boxes
}
// Parametric ray / solid intersection with no allocations in the inner loop.
export function trace(boxes,x,y,z,dx,dy,dz,limit,result){
 const ix=1/(dx||1e-10),iy=1/(dy||1e-10),iz=1/(dz||1e-10);
 let hit=null;
 const useCells=boxes.cells&&boxes.length===boxes.sizeAtBuild&&Math.abs(x)<=XMAX&&Math.abs(z)<=ZMAX
 let ix0=(x+128)>>4,iz0=(z+zBase)>>4
 const sx=dx<0?-1:1,sz=dz<0?-1:1
 let ax=dx?((ix0+(dx>0))*16-128-x)*ix:Infinity,az=dz?((iz0+(dz>0))*16-zBase-z)*iz:Infinity
 for(;;){
 const group=useCells?boxes.cells[ix0+iz0*stride]:boxes
 for(const b of group){
  if(b.dead) continue;
  const xa=((dx>=0?b.minX:b.maxX)-x)*ix, xb=((dx>=0?b.maxX:b.minX)-x)*ix;
  if(xa>limit||xb<0)continue;
  const za=((dz>=0?b.minZ:b.maxZ)-z)*iz, zb=((dz>=0?b.maxZ:b.minZ)-z)*iz;
  if(za>limit||zb<0||xa>zb||za>xb)continue;
  let near=Math.max(0,xa,za,((dy>=0?b.y:b.top)-y)*iy)
  if(near>=limit)continue
  let far=Math.min(xb,zb,((dy>=0?b.top:b.y)-y)*iy)
  if(b.incline){
   // Clip the slab to its actual inclined top, including grazing paths.
   const rise=dy+b.incline*(b.transverse?dx:dz)
   const gap=b.top-y-Math.abs(b.incline)*.5-b.incline*(b.transverse?x-b.x:z-b.z)
   if(rise<0)near=Math.max(near,gap/rise)
   else if(rise>0)far=Math.min(far,gap/rise)
   else if(gap<0)continue
  }
  if(near>far)continue
  if(b.type==='tank')near=tankEntry(b,x,y,z,dx,dy,dz,near,far)
  if(near<limit){limit=near;hit=b}
 }
 if(!useCells||Math.min(ax,az)>=limit)break
 if(ax<az){ix0+=sx;ax+=16*Math.abs(ix)}else{iz0+=sz;az+=16*Math.abs(iz)}
 if(ix0<0||ix0>=16||iz0<0||iz0>=rows)break
 }
 if(result)result.box=hit;
 return limit;
}
export function clear(boxes,a,b,y=1.42,yt=1.42){return trace(boxes,a.x,y,a.z,b.x-a.x,yt-y,b.z-a.z,1)>=.998}
export function free(boxes,x,z,r=.47,y=0){
 if(x < -XMAX+r||x>XMAX-r||z< -ZMAX+r||z>ZMAX-r)return false;
 for(const b of (r>3?boxes:around(boxes,x,z)))if(!b.dead&&!(b.type==='gallery'&&y>=b.top-.33)&&(b.falling||b.y<=y+1.74)&&b.type!=='deck'&&b.top>y+.03&&x>b.minX-r&&x<b.maxX+r&&z>b.minZ-r&&z<b.maxZ+r){
  if(b.type==='tank'&&y>=b.y+plinth-.03&&!onShell(b,x,z,r))continue
  return false
 }
 return true
}
export function move(boxes,a,x,z,r=.38){
 let nx=clamp(a.x+x,-XMAX+r,XMAX-r),nz=clamp(a.z+z,-ZMAX+r,ZMAX-r);
 const near=around(boxes,nx,nz);
 for(const b of near){
  if(b.dead||b.top<=a.y+.04||b.type==="gallery"&&a.y>=b.top-.33||(!b.falling&&b.y>a.y+1.75)||b.type==="deck")continue;
  if(nx>b.minX-r && nx<b.maxX+r && a.z>b.minZ-r && a.z<b.maxZ+r){
   if(b.type==='tank'&&a.y>=b.y+plinth-.03)nx=tankSlide(b,nx,a.z,b.x,b.z,r)
   else nx=x>0?b.minX-r:b.maxX+r
  }
 }
 for(const b of near){
  if(b.dead||b.top<=a.y+.04||b.type==="gallery"&&a.y>=b.top-.33||(!b.falling&&b.y>a.y+1.75)||b.type==="deck")continue;
  if(nx>b.minX-r+.00001 && nx<b.maxX+r-.00001 && nz>b.minZ-r && nz<b.maxZ+r){
   if(b.type==='tank'&&a.y>=b.y+plinth-.03)nz=tankSlide(b,nz,nx,b.z,b.x,r)
   else nz=z>0?b.minZ-r:b.maxZ+r
  }
 }
 const step=(x,z)=>{
  const room=galleryAt(x,z),flight=room&&flightAt(room,x,z)
  if(r>1&&(flight||roofAt(x,z)))return false
  const delta=deckAt(x,z,a.y)-a.y
  return delta<=.33
 }
 if(!step(nx,a.z))nx=a.x
 if(!step(nx,nz))nz=a.z
 a.x=nx;a.z=nz;
}
// Cached reverse breadth-first wavefronts from points in the objective. Each squad has its own route.
export class Navigation{
 constructor(boxes,random=Math.random){
  this.random=random
  this.w=XMAX*2+1;this.h=ZMAX*2+1;this.boxes=boxes
  // Sparse second layer. A floor and the passage below it share coordinates but
  // never a node. Only the base of a flight joins the ground and upper graphs.
  const size=this.floorSize=this.w*this.h
  this.upper=new Int32Array(size)
  const nodes=[],closed=this.closed=new Uint8Array(size)
  for(const g of galleries){
   const h=g.room
   for(let x=h.x-h.w/2+1;x<h.x+h.w/2;x++)for(let z=h.z-h.d/2+1;z<h.z+h.d/2;z++){
    const i=this.idx(x,z),f=flightAt(g,x,z),y=deckAt(x,z)
    if(f&&y>.03)closed[i]=1
    if(y<.04||!free(boxes,x,z,.43,y))continue
    if(f||landingAt(g,x,z)){
     this.upper[i]=size+nodes.length;nodes.push([i,y])
    }
   }
  }
  for(const r of roofs){
   for(let x=r.x-8;x<=r.x+8;x++)for(let z=r.z-8;z<=r.z+8;z++){
    if(!roofAt(x,z))continue
    const i=this.idx(x,z),y=deckAt(x,z)
    if(!y)continue
    closed[i]=1
    if(!free(boxes,x,z,.47,y))continue
    this.upper[i]=size+nodes.length;nodes.push([i,y])
   }
  }
  this.grid=new Uint8Array(size+nodes.length)
  this.height=new Float32Array(this.grid.length)
  for(let i=0;i<size;i++){
   const x=i%this.w-XMAX,z=(i/this.w|0)-ZMAX
   this.height[i]=galleryAt(x,z)?0:deckAt(x,z)
  }
  this.flat=new Int32Array(nodes.length)
  nodes.forEach(([i,y],j)=>{this.height[size+j]=y;this.flat[j]=i})
  this.rebuild()
 }
 // One navigation cell spans several treads. Check the half-step on
 // steep flights so a vertical side of the same height stays blocked.
 walkableRise(i,j){
  const hi=this.height[i],hj=this.height[j],rise=Math.abs(hi-hj)
  if(rise<.34)return true
  if(rise>.51)return false
  const mid=deckAt((i%this.w+j%this.w)/2-XMAX,((i/this.w|0)+(j/this.w|0))/2-ZMAX)
  return Math.max(Math.abs(mid-hi),Math.abs(mid-hj))<=.33
 }
 rebuild(b){
  const g=this.grid
  if(!b){
   this.maps=new Map();this.queue=new Int32Array(g.length)
   this.dirs=[-1,1,-this.w,this.w]
   for(let i=0;i<this.floorSize;i++)g[i]=!this.closed[i]&&free(this.boxes,i%this.w-XMAX,(i/this.w|0)-ZMAX,.47,this.height[i])
   const links=this.links=new Array(g.length)
   for(let i=this.floorSize;i<g.length;i++){
    g[i]=1
    const xy=this.flat[i-this.floorSize]
    for(const d of this.dirs){
     const j=this.upper[xy+d]||xy+d
     if(Math.abs(this.height[i]-this.height[j])>.69||j<this.floorSize&&!g[j])continue
     ;(links[i]??=[]).push(j)
     if(j<this.floorSize)(links[j]??=[]).push(i)
    }
   }
   return
  }
  // Only the suspended freight can change walkability during a match.
  let changed=false
  for(let x=Math.max(-XMAX,Math.floor(b.minX-1));x<=Math.min(XMAX,b.maxX+1);x++)
   for(let z=Math.max(-ZMAX,Math.floor(b.minZ-1));z<=Math.min(ZMAX,b.maxZ+1);z++){
    const i=this.idx(x,z),v=+free(this.boxes,x,z,.47,this.height[i])
    if(g[i]!==v){g[i]=v;changed=true}
   }
  if(changed)this.maps.clear()
 }
 idx(x,z,y=0){
  const i=Math.round(x+XMAX)+this.w*Math.round(z+ZMAX)
  if(y>.26&&this.upper[i]&&Math.abs(y-this.height[this.upper[i]])<1.05)return this.upper[i]
  return i
 }
 nearby(x,z,r=0){
  for(let i=0;i<80;i++){
   const a=this.random()*6.283,d=i<35?this.random()*r:r+this.random()*7,X=Math.round(x+Math.sin(a)*d),Z=Math.round(z+Math.cos(a)*d);
   if(Math.abs(X)<XMAX&&Math.abs(Z)<ZMAX&&this.grid[this.idx(X,Z)])return {x:X,z:Z}
  }
  for(let rad=1;rad<=40;rad++)for(let j=-rad;j<=rad;j++)for(const [dx,dz] of [[rad,j],[-rad,j],[j,rad],[j,-rad]]){
   const X=Math.round(x+dx),Z=Math.round(z+dz)
   if(Math.abs(X)<XMAX&&Math.abs(Z)<ZMAX&&this.grid[this.idx(X,Z)])return {x:X,z:Z}
  }
  throw Error('No navigable cell near deployment')
 }
 flow(goal,radius=65535){
  const dest=this.idx(goal.x,goal.z,goal.y);
  const cached=this.maps.get(dest);if(cached&&cached.radius>=radius)return cached;
  const a=new Uint16Array(this.grid.length),q=this.queue,w=this.w,g=this.grid;
  a.fill(65535);a[dest]=0;q[0]=dest;let head=0,tail=1;
  while(head<tail){
   const i=q[head++];
   const level=a[i]+1
   if(level>radius)break
   const links=this.links[i]
   if(links)for(let j=0;j<links.length;j++){
    const v=links[j]
    if(a[v]===65535&&g[v]){a[v]=level;q[tail++]=v}
   }
   if(i>=this.floorSize)continue
   for(let j=0;j<4;j++){
    const v=i+(j===0?-1:j===1?1:j===2?-w:w)
    if(g[v]&&a[v]===65535&&this.walkableRise(i,v)){a[v]=level;q[tail++]=v}
   }
  }
  if(this.maps.size>64)this.maps.delete(this.maps.keys().next().value);
  a.radius=radius;this.maps.set(dest,a);return a
 }
 direction(a,dest){
  let grid=this.flow(dest,80);let x=Math.round(a.x+XMAX),z=Math.round(a.z+ZMAX),idx=this.idx(a.x,a.z,a.y);
  // Near the edge of a high span the nearest grid centre may sit on the
  // bridge. Keep the bot on the accessible side until it reaches a ramp.
  if(idx<this.floorSize&&this.height[idx]>a.y+.36){
   let min=Infinity,closest=idx
   for(const d of this.dirs){
    const beside=idx+d
    if(!this.grid[beside]||Math.abs(this.height[beside]-a.y)>.34)continue
    const d2=(beside%this.w-XMAX-a.x)**2+((beside/this.w|0)-ZMAX-a.z)**2
    if(d2<min){min=d2;closest=beside}
   }
   idx=closest;x=idx%this.w;z=idx/this.w|0
  }
  if(grid[idx]===65535&&grid.radius<65535)grid=this.flow(dest)
  let val=grid[idx],best=idx,bias=1e6;
  const links=this.links[idx]
  if(links)for(const i of links)if(grid[i]<val){val=grid[i];best=i}
  if(idx<this.floorSize)for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
   let i=idx+dx+this.w*dz,v=grid[i];
   if(!this.grid[i]||v>val||v>=grid[idx]||!this.walkableRise(idx,i))continue;
   if(dx&&dz&&(!this.grid[idx+dx]||!this.grid[idx+this.w*dz]))continue;
   let diff=(x+dx-XMAX-dest.x)**2+(z+dz-ZMAX-dest.z)**2;
   if(v<val||diff<bias){val=v;best=i;bias=diff}
  }
  if(idx>=this.floorSize&&best===idx&&grid[idx]===65535){
   // Recover if pushed into a railing cell by a nearby unit.
   const xy=x+this.w*z
   for(const off of this.dirs){
    const v=this.upper[xy+off]
    if(v&&grid[v]<val){val=grid[v];best=v}
   }
  }
  if(best>=this.floorSize)best=this.flat[best-this.floorSize]
  let ax=best%this.w-XMAX-a.x, az=(best/this.w|0)-ZMAX-a.z;
  return [ax,az]
 }
}
