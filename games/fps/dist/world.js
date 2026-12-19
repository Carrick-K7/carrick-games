import {coast,breakthrough} from './harbour.js?v=2.7.0'
const {x:XMAX,z:ZMAX}=coast
import {buildDistrict,deckAt} from './layout.js?v=2.7.0'
// All distances are game-space units. The x,z plane is shared by physics, AI, map and renderer.
export const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(l,x)), rand=(a,b)=>a+Math.random()*(b-a), dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const zones=breakthrough.zones;
// These are game-balance values and art keys. Indices 0–5 also read older saved loadouts.
export const kits=[
 {name:'AK47',type:'突击步枪',mag:30,interval:.092,damage:31,kick:.025,spread:.019,zoom:1.55,reload:1.85,stats:[65,80,78]},
 {name:'PPSH-41',type:'冲锋枪',mag:35,interval:.065,damage:23,kick:.0155,spread:.028,zoom:1.33,reload:1.68,stats:[48,98,63]},
 {name:'AWP',scope:true,bolt:true,type:'栓动狙击枪',mag:10,interval:1.15,damage:114,kick:.074,spread:.095,zoom:5.1,reload:2.32,stats:[98,18,99]},
 {name:'毛瑟',type:'手枪',single:true,mag:10,interval:.175,damage:38,kick:.039,spread:.029,zoom:1.35,reload:1.94,stats:[47,52,63]},
 {name:'装甲车',type:'载具',mag:18,interval:.2,damage:56,kick:.018,spread:.014,zoom:1.6,reload:2.9},
 {name:'莫辛纳甘',type:'栓动狙击枪',scope:true,bolt:true,mag:5,interval:1.33,damage:138,kick:.088,spread:.129,zoom:4.2,reload:2.48,stats:[100,11,100]},
 {name:'M1 加兰德',type:'半自动步枪',single:true,mag:8,interval:.23,damage:58,kick:.054,spread:.028,zoom:1.84,reload:1.93,stats:[82,42,89]},
 {name:'MG42',type:'机枪',mag:50,interval:.074,damage:26,kick:.032,spread:.043,zoom:1.39,reload:3.05,stats:[61,91,55]},
 {name:'MP40',type:'冲锋枪',mag:32,interval:.104,damage:29,kick:.018,spread:.022,zoom:1.46,reload:1.53,stats:[56,73,74]},
 {name:'沙漠之鹰',type:'手枪',single:true,mag:7,interval:.31,damage:64,kick:.078,spread:.037,zoom:1.42,reload:1.52,stats:[84,32,69]},
 {name:'蝴蝶刀',type:'近战',melee:true,zoom:1},
 {name:'爪子刀',type:'近战',melee:true,zoom:1}
]
export {primaries,sidearms,galleryItems,kitSlot} from './loadout.js?v=2.7.0'
export const cycleCues=[[.285,'lift'],[.411,'brush'],[.682,'clasp'],[.868,'seat']]
export const surfaceOf=type=>type==='crate'?'timber':['truss','wagon','tank','car','container','drum','panel','freight','pillar','bridge','deck','lintel'].includes(type)?'metal':type==='ground'?'dirt':'stone'

export function makePort(){
 const boxes=[];
 function put(type,x,z,w,d,h,c=0,y=0){const box={type,x,z,w,d,h,c,y,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,top:h+y,hp:type==='crate'?72:type==='drum'?45:Infinity};box.index=boxes.length;boxes.push(box);return box}
 const box=(x,z,side,c=0,stack=1)=>{for(let i=0;i<stack;i++)put('container',x,z,side?12:3,side?3:12,3.05,(c+i*3)%6,3.05*i)};
 const bar=(x,z,side,l=5)=>put('block',x,z,side?l:1,side?1:l,1.13);
 const crate=(x,z,n=1)=>put('crate',x,z,1.65,1.65,n*1.48,n);
 const drum=(x,z)=>put('drum',x,z,.85,.85,1.23);
 const depot=(x,z,w,d,h,c)=>put('depot',x,z,w,d,h,c);
 const car=(x,z,side=0,c=0)=>put('car',x,z,side?5.2:2.35,side?2.35:5.2,c?2.19:2.38,c);
 // Quayside
 for(let z=-91;z<94;z+=12) {if(z!==5&&z!==53)bar(-45,z,0,9); if(z%3&&z!==65&&z!==77)bar(45,z,0,8)}
 for(const [x,z,c,s] of [[-35,82,1,2],[-30,82,2,1],[32,87,0,2],[37,87,4,2],[-19,65,2,2],[19,69,1,1],[-25,47,5,1],[-14,47,0,1],[15,43,3,2],[21,43,5,1],[30,45,1,2],[-34,37,0,2],[39,19,5,2],[-16,18,1,2],[-28,16,2,1],[26,5,4,1],[-35,-12,3,2],[34,-16,0,2],[-23,-28,4,1],[11,-36,2,1],[-24,-59,4,2],[18,-69,0,1],[35,-69,2,2],[-33,-86,1,1]]) box(x,z,0,c,s);
 for(const [x,z,c,s] of [[-13,85,4,1],[17,86,1,2],[31,58,0,1],[-32,59,1,1],[-11,56,1,1],[11,33,2,1],[-22,30,3,1],[29,28,5,2],[13,14,4,1],[-34,1,0,2],[28,-25,1,1],[0,-26,1,1],[-33,-43,1,2],[28,-50,0,1],[14,-55,3,1],[-25,-74,2,2],[10,-90,3,1]])box(x,z,1,c,s);
 depot(39,70,13,14,6,2);depot(-39,18,11,15,7,3);depot(-14,-6,20,18,7.8,1);depot(38,2,12,16,6,2);
 depot(-36,-29,13,14,5.5,1);depot(32,-37,20,14,8,3);depot(-39,-65,11,18,6,2);
 depot(-4,-79,20,11,10,3);depot(27,-84,14,12,6.2,1);
 // Staggered low cover and destructibles. Lane down the middle stays open at deployment.
 for(const [x,z,l] of [[7,73,6],[-9,70,5],[6,60,6],[-3,49,4],[6,40,4],[-3,36,6],[-10,27,6],[2,21,6],[-24,6,7],[13,3,5],[4,-4,4],[16,-12,5],[6,-17,7],[-14,-20,6],[25,-7,6],[2,-34,6],[-16,-37,5],[-10,-46,7],[-11,-55,4],[0,-62,5],[-12,-68,6],[25,-62,5],[2,-86,6]])bar(x,z,1,l);
 for(const [x,z] of [[-23,79],[27,73],[-37,48],[8,47],[-9,42],[11,24],[-1,9],[21,-4],[-26,-12],[-13,-29],[16,-44],[2,-50],[-15,-61],[24,-72]])bar(x,z,0,5);
 for(const [x,z,n] of [[-10,77,2],[-12,77],[14,68],[16,68,2],[-22,54],[-7,50],[6,52,2],[6,50],[24,50],[27,38,2],[-9,34,2],[5,30],[19,27,2],[-21,21],[-7,12],[3,6,2],[18,5],[20,5,2],[12,-3],[3,-12],[21,-18,2],[-5,-19],[-15,-31,2],[18,-32],[-3,-39,2],[9,-46],[-16,-48,2],[-11,-61],[4,-66,2],[7,-70],[-29,-70],[24,-57,2]])crate(x,z,n);
 for(const [x,z] of [[-13,75],[12,67],[-8,52],[7,54],[27,40],[-12,32],[6.75,29],[18,7],[15,-14],[-2,-16],[26,-20],[-17,-31],[15,-34],[-16,-50],[7,-51],[5,-64],[-22,-71]])drum(x,z);
 car(-5,62,0,1);car(23,55,1);car(-25,37);car(-2,26,0,1);car(22,15);car(-7,7,1);car(20,-20,1,1);car(-8,-28);car(-18,-41,0,1);car(6.45,-41,1);car(20.75,-54);car(-17,-70,1);car(8,-77,0,1);
 buildDistrict(boxes,put);indexBoxes(boxes);return boxes;
}
// A padded static spatial index serves both physics and discrete prop destruction.
// Moving freight stays within its footprint. Dead boxes are skipped immediately.
const stride=32,cell=(x,z)=>((x+128)>>4)+stride*((z+224)>>4)
function indexBoxes(boxes){
 const cells=Array.from({length:stride*30},()=>[])
 for(const b of boxes){
  for(let i=Math.floor((b.minX+125)/16);i<=Math.floor((b.maxX+131)/16);i++)
   for(let j=Math.floor((b.minZ+221)/16);j<=Math.floor((b.maxZ+227)/16);j++)cells[i+j*stride].push(b)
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
 let ix0=(x+128)>>4,iz0=(z+224)>>4
 const sx=dx<0?-1:1,sz=dz<0?-1:1
 let ax=dx?((ix0+(dx>0))*16-128-x)*ix:Infinity,az=dz?((iz0+(dz>0))*16-224-z)*iz:Infinity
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
  if(near<limit&&near<=far){limit=near;hit=b}
 }
 if(!useCells||Math.min(ax,az)>=limit)break
 if(ax<az){ix0+=sx;ax+=16*Math.abs(ix)}else{iz0+=sz;az+=16*Math.abs(iz)}
 if(ix0<0||ix0>=16||iz0<0||iz0>=28)break
 }
 if(result)result.box=hit;
 return limit;
}
export function clear(boxes,a,b,y=1.42,yt=1.42){return trace(boxes,a.x,y,a.z,b.x-a.x,yt-y,b.z-a.z,1)>=.998}
export function free(boxes,x,z,r=.47,y=0){
 if(x < -XMAX+r||x>XMAX-r||z< -ZMAX+r||z>ZMAX-r)return false;
 for(const b of (r>3?boxes:around(boxes,x,z)))if(!b.dead&&(b.falling||b.y<=y+1.74)&&b.type!=='deck'&&b.top>y+.03&&x>b.minX-r&&x<b.maxX+r&&z>b.minZ-r&&z<b.maxZ+r)return false;
 return true
}
export function move(boxes,a,x,z,r=.38){
 let nx=clamp(a.x+x,-XMAX+r,XMAX-r),nz=clamp(a.z+z,-ZMAX+r,ZMAX-r);
 const near=around(boxes,nx,nz);
 for(const b of near){
  if(b.dead||b.top<=a.y+.04||(!b.falling&&b.y>a.y+1.75)||b.type==="deck")continue;
  if(nx>b.minX-r && nx<b.maxX+r && a.z>b.minZ-r && a.z<b.maxZ+r)nx=x>0?b.minX-r:b.maxX+r;
 }
 for(const b of near){
  if(b.dead||b.top<=a.y+.04||(!b.falling&&b.y>a.y+1.75)||b.type==="deck")continue;
  if(nx>b.minX-r+.00001 && nx<b.maxX+r-.00001 && nz>b.minZ-r && nz<b.maxZ+r)nz=z>0?b.minZ-r:b.maxZ+r;
 }
 if(deckAt(nx,a.z,a.y)>a.y+.28)nx=a.x
 if(deckAt(nx,nz,a.y)>a.y+.28)nz=a.z
 a.x=nx;a.z=nz;
}
// Cached reverse breadth-first wavefronts from points in the objective. Each squad has its own route.
export class Navigation{
 constructor(boxes,random=Math.random){
  this.random=random
  this.w=XMAX*2+1;this.h=ZMAX*2+1;this.grid=new Uint8Array(this.w*this.h);this.boxes=boxes;this.height=Float32Array.from(this.grid,(_,i)=>deckAt(i%this.w-XMAX,(i/this.w|0)-ZMAX));this.rebuild()
 }
 rebuild(b){
  const g=this.grid
  if(!b){
   this.maps=new Map();this.queue=new Int32Array(g.length)
   this.dirs=[-1,1,-this.w,this.w]
   for(let i=0;i<g.length;i++)g[i]=free(this.boxes,i%this.w-XMAX,(i/this.w|0)-ZMAX,.47,this.height[i])
   return
  }
  // A falling load can close a route. Destruction can only shorten routes.
  const opened=[];let closed=false
  for(let x=Math.max(-XMAX,Math.floor(b.minX-1));x<=Math.min(XMAX,b.maxX+1);x++)
   for(let z=Math.max(-ZMAX,Math.floor(b.minZ-1));z<=Math.min(ZMAX,b.maxZ+1);z++){
    const i=this.idx(x,z),v=+free(this.boxes,x,z,.47,this.height[i])
    if(g[i]===v)continue
    if(v)opened.push(i)
    else closed=true
    g[i]=v
   }
  if(closed){this.maps.clear();return}
  if(!opened.length)return
  // Relax only distances improved by the new opening, respecting the same
  // step height and radius as flow(). The outer ring is always impassable.
  const h=this.height,dirs=this.dirs,work=[]
  for(const d of this.maps.values()){
   work.length=0
   for(const i of opened){
    let best=d[i]
    for(const step of dirs){
     const j=i+step
     if(g[j]&&d[j]+1<best&&Math.abs(h[i]-h[j])<.34)best=d[j]+1
    }
    if(best<=d.radius&&best<d[i]){d[i]=best;work.push(i)}
   }
   for(let k=0;k<work.length;k++){
    const i=work[k],v=d[i]+1
    if(v>d.radius)continue
    for(const step of dirs){
     const j=i+step
     if(g[j]&&v<d[j]&&Math.abs(h[i]-h[j])<.34){d[j]=v;work.push(j)}
    }
   }
  }
 }
 idx(x,z){return Math.round(x+XMAX)+this.w*Math.round(z+ZMAX)}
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
  const dest=this.idx(goal.x,goal.z);
  const cached=this.maps.get(dest);if(cached&&cached.radius>=radius)return cached;
  const a=new Uint16Array(this.grid.length),q=this.queue,w=this.w,g=this.grid,h=this.height;
  a.fill(65535);a[dest]=0;q[0]=dest;let head=0,tail=1;
  while(head<tail){
   const i=q[head++];
   const level=a[i]+1,base=h[i]
   if(level>radius)break
   for(let j=0;j<4;j++){
    const v=i+(j===0?-1:j===1?1:j===2?-w:w)
    if(g[v]&&a[v]===65535&&Math.abs(h[v]-base)<.34){a[v]=level;q[tail++]=v}
   }
  }
  if(this.maps.size>64)this.maps.delete(this.maps.keys().next().value);
  a.radius=radius;this.maps.set(dest,a);return a
 }
 direction(a,dest){
  let grid=this.flow(dest,80);let x=Math.round(a.x+XMAX),z=Math.round(a.z+ZMAX),idx=x+this.w*z;
  if(grid[idx]===65535&&grid.radius<65535)grid=this.flow(dest)
  let val=grid[idx],best=idx,bias=1e6;
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
   let i=idx+dx+this.w*dz,v=grid[i];
   if(!this.grid[i]||Math.abs(this.height[i]-this.height[idx])>.34||v>val||v>=grid[idx])continue;
   if(dx&&dz&&(!this.grid[idx+dx]||!this.grid[idx+this.w*dz]))continue;
   let diff=(x+dx-XMAX-dest.x)**2+(z+dz-ZMAX-dest.z)**2;
   if(v<val||diff<bias){val=v;best=i;bias=diff}
  }
  let ax=best%this.w-XMAX-a.x, az=(best/this.w|0)-ZMAX-a.z;
  return [ax,az]
 }
}
