import {campusBends} from './sg-ntu-turns.js'
import {arcMark,platformMark} from './sg-arc.js'
import {kerb} from './sg-kerbs.js'
import {blSpots,passage,boonLink} from './sg-boon.js'
import {aprons} from './sg-aprons.js'
import {woodLinks} from './sg-wood-data.js'
import {passages} from './sg-passages.js'
import {priorityWays} from './sg-priority.js'
import {groundFloor,bounds,within,openFloor} from './sg-clearance.js'
import {roadProfiles,serviceProfile} from './sg-grades.js'
import {surfaceLink} from './sg-surface.js'
// RWS B1. The changing grade is measured along the two portal ways.
// Map layer -1 is mapped to a 7.2 m drop. This is a clearance estimate.
export const hubDepth=-7.2
export const rwsZone=(x,z)=>x>22&&x<630&&z>10215&&z<10692
export const woodZone=(x,z)=>x>-4110&&x<-3440&&z>-9850&&z<-9350
export const hubZone=(x,z)=>rwsZone(x,z)||woodZone(x,z)
export const woodWays=new Map([[143619,[0,1]],[143620,[1,0]],[143968,[0,1]],[143615,[1,0]],...[143616,143617,143709,143699,143965,14240,129826].map(i=>[i,[1,1]])])
export const xy=(lon,lat)=>[(lon-103.82)*111290,(1.35-lat)*110575]
export const marks=[
 ['bay','滨海湾','Marina Bay',103.85436,1.28606,1.978,-.094,19],
 ['nus','新加坡国立大学','NUS · University Town',103.7731385,1.3049529,-.22,-.096,1.66],
 ['ntu','南洋理工大学','NTU · The Hive',103.68289,1.342637,-.25,-.227,3.2],
 ['sentosa','圣淘沙','Sentosa · SkyHelix',103.818092,1.254791,-1.23,-.332,8.5],
 ['palawan','巴拉湾海滩','Palawan Beach',103.82195,1.248575,-2.34,-.07,2.6],
 ['merlion','鱼尾狮公园','Merlion Park',103.854624,1.286629,-.666,-.09,3.76],
 ['gardens','滨海湾花园','Gardens by the Bay',103.86286,1.28126,.98,-.22,11],
 ['adm','艺术设计与媒体学院','NTU · ADM',103.68421,1.348643,-.37,.038,22],
 ['flyer','新加坡摩天轮','Singapore Flyer',103.86152,1.29017,1.98,-.29,9],
 ['changi','樟宜机场','Changi Airport · Jewel',103.98850,1.35755,.431,.31,106],
 ['orchard','乌节路','Orchard Road',103.83152,1.30402],
 ['chinatown','牛车水','Chinatown',103.84478,1.28333],
 ['jurong','裕廊东','Jurong East',103.74246,1.33318],
 ['woodlands','兀兰','Woodlands',103.78664,1.4363],
 ['punggol','榜鹅','Punggol',103.90205,1.40526],
 ['tampines','淡滨尼','Tampines',103.9451,1.35306],
 ['east','东海岸公园','East Coast Park',103.91255,1.30236],
 ['littleindia','小印度','Little India',103.85114,1.30687],
 ['botanic','新加坡植物园','Singapore Botanic Gardens',103.8176,1.31501],
 ['tuas','大士','Tuas West Road',103.6378,1.33011],
 ['queen','女皇镇','Queenstown',103.8053,1.29436],
 ['raffles','莱佛士坊','Raffles Place',103.85137,1.28385],
 ['harbour','港湾','HarbourFront',103.82009,1.26561],
 ['fullerton','富丽敦酒店','The Fullerton Hotel',103.8541630,1.2868302,-2.21,.18,54],
 ['gaia','南大商学院','NTU · Gaia',103.683781,1.341164,-.748,-.29,2.6],
 ['uhall','国大行政楼','NUS · University Hall',103.777769,1.297592,2.935,-.229,2.51],
 ['boonlay','文礼地铁站','Boon Lay · EW27',103.7059680,1.3383300,-1.0059,-.1411,2.25],
 ['jp','裕廊坊','Jurong Point',103.7060950,1.3387920,.4306,-.2023,2.1],
 ['river','新加坡河','Singapore River · Boat Quay',103.8543247,1.2890188,-2.45,-.22,30],
 ['chc','华裔馆','NTU · Chinese Heritage Centre',103.6842466,1.3435067,-.7,-.236,3.2],
 ['rws','名胜世界换乘站','Resorts World Sentosa · B1',103.8208415,1.2566597,-.217,.016,-5.48],
 ['gb','滨海湾金沙','Marina Bay Sands',103.85766,1.28317,1.56,-.22,20]
].map(([slug,zh,name,lon,lat,h,tilt,eye])=>{const [x,z]=xy(lon,lat);return {slug,zh,name,x,z,h,tilt,eye}})
for(const place of [...blSpots,arcMark,platformMark]){
 const old=marks.find(t=>t.slug===place.slug)
 if(old)Object.assign(old,place)
 else marks.push(place)
}
export async function readData(key){
 const embedded=window.sgPacked?.[key]
 let stream
 if(embedded){
  const s=atob(embedded),a=new Uint8Array(s.length)
  for(let j=0;j<a.length;j++)a[j]=s.charCodeAt(j)
  stream=new Blob([a]).stream()
 }else{
  const r=await fetch('./sg/'+key+'.bin')
  if(!r.ok)throw Error('读取地图失败 '+r.status)
  stream=r.body
 }
 const text=await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).text()
 return JSON.parse(text)
}
export const cellSize=240,tiles=new Map(),key=(i,j)=>i+j*1024
export const cell=(x,z)=>key(Math.floor(x/cellSize),Math.floor(z/cellSize))
function add(x,z,kind,data){
 const k=cell(x,z)
 let o=tiles.get(k)
 if(!o)tiles.set(k,o={x:(Math.floor(x/cellSize)+.5)*cellSize,z:(Math.floor(z/cellSize)+.5)*cellSize,b:[],r:[],s:[],t:[],g:[],a:[],p:[],d:[],f:[],rail:[]})
 o[kind].push(data)
}
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b))
export let db
const dist=Math.hypot
export const decimal=a=>{for(let j=0;j<a.length;j++)a[j]*=.1;return a}
const mid=(a)=>{let x=0,z=0;for(let i=0;i<a.length;i+=2){x+=a[i];z+=a[i+1]}return [x*2/a.length,z*2/a.length]}
const nodeKey=(x,z)=>Math.round(x*10)+Math.round(z*10)*1e6
export function indexData([names,roads,signals,runways],blocks,[ground,coast,water,zones],[stops,lines],places,masks,streets){
 tiles.clear();roadCells.clear()
 roads.push(...priorityWays())
 const points=masks.map(([x,z,r])=>[...xy(x,z),r])
 db={names,roads,signals,runways,blocks,ground,coast,water,zones,stops,lines,places,roadIndex:new Map(),solids:new Map()}
 const [[rt,ri],[bt,bi],nodes,foot,rail]=streets||[[[],[]],[[],[]],[],[],[]]
 const estates=bt.map(([type,name='',number='',street='',levels=0,roof='',colour=''])=>({type,name,number,street,levels,roof,colour}))
 let ix=0
 for(const b of blocks){
  b.passage=passages[ix]
  if(b.passage){b[1]=Math.max(70,b[1]);b[2]=62}
  b.sg=estates[bi[ix++]]
  const [x,z]=mid(decimal(b[3]))
  b[5]=x;b[6]=z;b[7]=points.some(([u,v,r])=>Math.abs(u-x)<r&&Math.abs(v-z)<r&&dist(x-u,z-v)<r)
  b.bounds=bounds(b[3])
  add(x,z,'b',b)
  const o=tiles.get(cell(x,z)),{left,right,top,bottom}=b.bounds
  o.radius=Math.max(o.radius||0,dist(Math.max(o.x-left,right-o.x),Math.max(o.z-top,bottom-o.z)))
  // Some terminals span several tiles. Index the entire footprint for
  // collision, while keeping just one copy of its visible geometry.
  for(let i=Math.floor(left/cellSize);i<=Math.floor(right/cellSize);i++)
   for(let j=Math.floor(top/cellSize);j<=Math.floor(bottom/cellSize);j++){
    const k=key(i,j)
    if(!db.solids.has(k))db.solids.set(k,[])
    db.solids.get(k).push(b)
   }
 }
 for(const [code,way,coords,tris]of aprons){
  const a=decimal(coords.slice()),[x,z]=mid(a)
  add(x,z,'g',[6,a,tris])
  const tile=tiles.get(cell(x,z))
  let radius=tile.radius||0
  for(let j=0;j<a.length;j+=2)radius=Math.max(radius,dist(a[j]-tile.x,a[j+1]-tile.z))
  tile.radius=radius
 }
 for(const f of ground){
  const a=decimal(f[1]),[x,z]=mid(a)
  add(x,z,'g',f)
  const tile=tiles.get(cell(x,z))
  // Terrain chunks can be 600 m wide, larger than the 240 m rendering grid.
  let r=tile.radius||0
  for(let j=0;j<a.length;j+=2)r=Math.max(r,Math.hypot(a[j]-tile.x,a[j+1]-tile.z))
  tile.radius=r
 }
 for(const rings of [...coast,...water])for(const a of rings)decimal(a)
 for(const [r,a] of runways){decimal(a);for(let j=2;j<a.length;j+=2){
  const x=a[j-2],z=a[j-1],u=a[j],v=a[j+1],n=Math.ceil(dist(u-x,v-z)/185)
  for(let f=0;f<n;f++)add(x+(u-x)*(f+.5)/n,z+(v-z)*(f+.5)/n,'a',[r,x+(u-x)*f/n,z+(v-z)*f/n,x+(u-x)*(f+1)/n,z+(v-z)*(f+1)/n])
 }}
 const joints=new Map()
 // Count approaches at shared OSM vertices. Different elevations must not
 // create an at-grade junction at a flyover.
 for(let j=0;j<roads.length;j++){
  const w=roads[j],a=w[5]
  w.sg=rt[ri[j]]||[]
  if(w[0]>5)continue
  for(let i=0;i<a.length;i+=2){
   const k=a[i]+1e6*a[i+1]
   if(i>0&&i<a.length-2)continue
   if(!joints.has(k))joints.set(k,[])
   joints.get(k).push(j)
  }
 }
 for(let j=0;j<roads.length;j++){
  const w=roads[j],a=w[5]
  if(w[0]>5)continue
  for(let i=2;i<a.length-2;i+=2){
   const q=joints.get(a[i]+1e6*a[i+1]);if(q)q.push(j,j)
  }
 }
 for(const [k,ids] of joints)if(ids.length===1)joints.delete(k)
 db.joints=joints
 for(let [x,z,...props]of nodes)if(!['traffic_signals','crossing'].includes(props[0])||['traffic_signals','zebra','marked','pedestrian_signals'].includes(props[2]))add(x*.1,z*.1,'d',[x*.1,z*.1,...props])
 function path(kind,a,field){
  decimal(a)
  for(let j=2;j<a.length;j+=2){
   const x=a[j-2],z=a[j-1],dx=a[j]-x,dz=a[j+1]-z
   const n=Math.ceil(dist(dx,dz)/122)
   for(let i=0;i<n;i++)add(x+dx*(i+.5)/n,z+dz*(i+.5)/n,field,[kind,x+dx*i/n,z+dz*i/n,dx/n,dz/n,j===2&&i===0])
  }
 }
 for(let [kind,a]of foot)path(kind,a,'f')
 for(let a of rail)path(0,a,'rail')
 function bend(x,z,u,v){
  const len=dist(x,z)
  return len>.01?clamp((x*v-z*u)/Math.max(.1,len+x*u+z*v),-1.55,1.55):0
 }

 for(const w of roads)decimal(w[5])
 const profiles=roadProfiles(roads,names,joints,nodeKey)
 for(let id=0;id<roads.length;id++){
  let w=roads[id],a=w[5],flags=w[3],total=0
  for(let j=2;j<a.length;j+=2)total+=dist(a[j]-a[j-2],a[j+1]-a[j-1])
  w[7]=total;w[8]=id
  if(w[4]&&(!db.roadIndex.has(w[4])||total>db.roadIndex.get(w[4])[7]))db.roadIndex.set(w[4],w)
  const profile=profiles.get(w)
  const depth=woodWays.get(id),underground=depth||(flags&4)&&rwsZone(a[0],a[1])
  const level=t=>depth?hubDepth*(depth[0]+(depth[1]-depth[0])*t/total):hubDepth*clamp(id===12310?t/117:id===12723?(total-t)/total:1,0,1)
  if(underground||id===63343||id===7616)w.b1=true
  let d=0
  for(let j=2;j<a.length;j+=2){
   const x=a[j-2],z=a[j-1],dx=a[j]-x,dz=a[j+1]-z,len=dist(dx,dz)
   if(len<.02)continue
   const n=Math.ceil(len/(profile?13:underground?22:155)),U=dx/len,V=dz/len
   const start=d
   const y=t=>underground?level(t):profile?profile(j/2-1,t-start,len,t,total):0
   if(profile)(w.offsets??=[])[j/2-1]=start
   const m0=j>2?bend(x-a[j-4],z-a[j-3],U,V):0,m1=j+2<a.length?bend(a[j+2]-a[j],a[j+3]-a[j+1],U,V):0
   for(let l=0;l<n;l++){
    const u=x+dx*l/n,v=z+dz*l/n
    const segment=[id,u,v,U,V,len/n,y(d),y(d+len/n),d,l===0?m0:0,l===n-1?m1:0]
    add(u+dx*.5/n,v+dz*.5/n,'r',segment)
    if(profile)(w.deck??=[]).push(segment)
    d+=len/n
   }
  }
 }
 for(const p of signals){decimal(p);add(...p,'s',p)}
 // Split cross-border loops at Woodlands, retaining the domestic return.
 const overseas=new Set(['46211','46219','46239','47711'])
 for(const [id,s]of Object.entries(stops)){
  if(overseas.has(id)){delete stops[id];continue}
  s[0]/=10;s[1]/=10;s[4]=id
  const k=kerb(id)
  if(k)add(k.wait.x,k.wait.z,'t',[k.wait.x,k.wait.z,...s.slice(2)])
  else add(s[0],s[1],'t',s)
 }
 db.lines=[]
 for(const [no,dir,title,ids,raw] of lines){
  decimal(raw)
  if(!ids.some(id=>overseas.has(id))){db.lines.push([no,dir,title,ids,raw]);continue}
  const pieces=[[]]
  for(const id of ids){
   if(overseas.has(id)){if(pieces.at(-1).length)pieces.push([])}
   else pieces.at(-1).push(id)
  }
  let j=0
  for(const seq of pieces)if(seq.length>1){
   db.lines.push([no,dir+j++,stops[seq[0]][2]+' → '+stops[seq.at(-1)][2],seq,[]])
  }
 }
 db.stopServices=new Map()
 for(const [no,,,ids]of db.lines)for(const id of ids){
  if(!db.stopServices.has(id))db.stopServices.set(id,new Set())
  db.stopServices.get(id).add(no)
 }
 const kept=new Set()
 for(const p of places){
  const [n,cn,t,x,z]=p
  if(!['cafe','restaurant','bank','fast_food','food_court','supermarket','convenience','mall','pharmacy','station'].includes(t)||n.length>31)continue
  const k=Math.floor(x/17)+Math.floor(z/17)*10000
  if(!kept.has(k)){add(x,z,'p',p);kept.add(k)}
 }
 return db
}
export function nearby(x,z,fn,r=1){
 const i=Math.floor(x/cellSize),j=Math.floor(z/cellSize)
 for(let a=i-r;a<=i+r;a++)for(let b=j-r;b<=j+r;b++){
  const t=tiles.get(key(a,b));if(t)fn(t)
 }
}
export function inside(a,x,z){
 let ok=false
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2)if((a[i+1]>z)!==(a[j+1]>z)&&x<(a[j]-a[i])*(z-a[i+1])/(a[j+1]-a[i+1])+a[i])ok=!ok
 return ok
}
export function dry(x,z){
 let ground=false,wet=false
 nearby(x,z,o=>{for(const [id,a,t]of o.g){
  if(id!==0&&id!==5||id===0&&ground)continue
  for(let i=0;i<t.length;i+=3){
   const j=t[i]*2,k=t[i+1]*2,l=t[i+2]*2
   const cr=(u,v)=>(a[v]-a[u])*(z-a[u+1])-(a[v+1]-a[u+1])*(x-a[u])
   const b=cr(j,k),c=cr(k,l),d=cr(l,j)
   if((b>=0&&c>=0&&d>=0)||(b<=0&&c<=0&&d<=0)){if(id===0)ground=true;else wet=true;break}
  }
 }},3)
 return ground&&!wet
}
export const floorOf=b=>groundFloor(b,db.roads,nearby,inside,cellSize)
export function inBlock(x,z,y=0){
 if(y<-.15&&hubZone(x,z))return false
 for(const b of db.solids.get(cell(x,z))||[]){
   if(!within(b.bounds,x,z)||b[1]*.1<=y+.25||b[2]*.1>=y+1.2&&!b.passage||!inside(b[3],x,z))continue
   const cut=floorOf(b)
   if(cut&&y+.28<cut.ceiling&&openFloor(cut,x,z))continue
   if(y<4.6&&passage(x,z,b)===false)continue
   // The overhead EW28 station has no ground-floor wall across St 63.
   // Restrict the opening to the road + verges, outside both stair cores.
   if(y<4.65&&b.sg?.type==='train_station'&&Math.abs(x+13643)<82&&
      Math.abs(z-1372.8+.00888*(x+13643))<16.95)continue
   if(b.passage&&y+1.2<6.2&&!b.passage[1].some(([p,...holes])=>inside(p,x,z)&&!holes.some(r=>inside(r,x,z))))continue
   return true
 }
 return false
}
// A 30 m cell never crosses a 240 m tile. Cache a conservative, ordered
// subset of the original nine tiles. Any excluded segment costs more than
// 24^2, even with a height bias. A distant or absent match gets the full scan.
const roadCells=new Map()
function localRoads(x,z){
 const i=Math.floor(x/30),j=Math.floor(z/30),k=i+j*65536
 let list=roadCells.get(k)
 if(list)return list
 list=[]
 const l=i*30-24.01,t=j*30-24.01,h=l+78.02,b=t+78.02
 nearby(x,z,o=>{
  for(const s of o.r){
   const a=s[1],c=s[2],u=a+s[3]*s[5],v=c+s[4]*s[5]
   if(a<l&&u<l||a>h&&u>h||c<t&&v<t||c>b&&v>b)continue
   list.push(s)
  }
 })
 if(roadCells.size>=8192)roadCells.delete(roadCells.keys().next().value)
 roadCells.set(k,list)
 return list
}
// A flyover is a camera obstruction even when the road below is a better
// planar match. Look at both levels, including the underside of its rails.
export function atDeck(x,z,y,ground){
 for(const [id,a,b,u,v,len,lo,hi]of localRoads(x,z)){
  if(Math.max(lo,hi)<ground+2.65||Math.min(lo,hi)>y+1.04||Math.max(lo,hi)<y-1.28)continue
  const t=clamp((x-a)*u+(z-b)*v,0,len)
  if((x-a-t*u)**2+(z-b-t*v)**2>(db.roads[id][1]*.05+.62)**2)continue
  const deck=lo+(hi-lo)*t/len
  if(deck>ground+2.65&&y>deck-1.04&&y<deck+1.28)return true
 }
 return false
}
export function nearRoad(x,z,r=1,drive=false,last=null,hub=false){
 let d2=Infinity,best=null
 function scan(list){
  for(const s of list){
   const w=db.roads[s[0]]
   if(hub&&!w.b1)continue
   if(drive&&(w[0]>5||w[3]&16||w[3]&4||w[1]<40))continue
   const a=s[1],b=s[2],u=s[3],v=s[4],l=s[5]
   const t=clamp((x-a)*u+(z-b)*v,0,l),xx=a+t*u,zz=b+t*v,elev=s[6]+(s[7]-s[6])*t/l
   const d=(x-xx)**2+(z-zz)**2,cost=d+(last==null?0:Math.min(12,Math.abs(last-elev)*3)**2)
   if(cost>=d2)continue
   d2=cost;best={x:xx,z:zz,elev,u,v,h:Math.atan2(u,-v),at:t+s[8],s,w,d:Math.sqrt(d),name:db.names[w[4]]}
  }
 }
 if(r===1){
  scan(localRoads(x,z))
  if(d2<=576)return best
  d2=Infinity;best=null
 }
 nearby(x,z,o=>scan(o.r),r)
 return best
}
export function parking(x,z){
 let p=nearRoad(x,z,1,true)||nearRoad(x,z,4,true)||nearRoad(x,z,3)||nearRoad(x,z,12,true)
 if(!p)return null
 const off=p.w[2]>1?(p.w[1]*.05-p.w[1]*.05/p.w[2]):0
 return {...p,x:p.x+p.v*off,z:p.z-p.u*off}
}
export const jwStops=['22501','22511','22521','22529','22519','22509']
export function jwCurb(id){
 const stop=db.stops[id]
 if(!stop||!jwStops.includes(id))return null
 const a=nearRoad(stop[0],stop[1],1,true)
 if(!a||a.name!=='Jurong West Street 63')return null
 // Use the oriented lane, not the stop pin. Pin 22521 is inside the carriageway.
 const t=a.w[1]*.05+1.74
 return {x:a.x+a.v*t,z:a.z-a.u*t,h:a.h-1.57079632679,a}
}
export function worldStop(v){
 const a=db.stops[v];return {x:a[0],z:a[1],name:a[2],street:a[3],id:v}
}
export const distTo=(a,b)=>dist(a.x-b.x,a.z-b.z)
export function roadPitch(s,h){
 return s?Math.atan((s[7]-s[6])*(s[3]*Math.sin(h)-s[4]*Math.cos(h))/s[5]):0
}
export function point(a,d){
 d=clamp(d,0,a.total)
 let lo=0,hi=a.length-1
 while(lo<hi){const m=(lo+hi)>>1;if(a[m].end<d)lo=m+1;else hi=m}
 const p=a[lo],t=d-p.start
 return {x:p.x+p.u*t,z:p.z+p.v*t,h:Math.atan2(p.u,-p.v),i:lo}
}
export function track(a){
 const out=[];let d=0
 for(let i=2;i<a.length;i+=2){
  const x=a[i-2],z=a[i-1],dx=a[i]-x,dz=a[i+1]-z,l=dist(dx,dz)
  if(l<.05)continue
  out.push({x,z,l,u:dx/l,v:dz/l,start:d,end:d+l});d+=l
 }
 out.total=d;return out
}
export function onTrack(line,p,min=0,max=Infinity,expected=null){
 let best=Infinity,res=null
 for(let i=0;i<line.length;i++){
  const a=line[i]
  if(a.end<min||a.start>max)continue
  const t=clamp((p.x-a.x)*a.u+(p.z-a.z)*a.v,Math.max(0,min-a.start),Math.min(a.l,max-a.start))
  const x=a.x+t*a.u,z=a.z+t*a.v,d=a.start+t,c=(p.x-x)**2+(p.z-z)**2+(expected==null?0:Math.abs(d-expected)*.5)
  if(c<best){best=c;res={d,x,z,i,dist:dist(p.x-x,p.z-z)}}
 }
 return res
}
// Timetabled traffic and the player can ride the same alignment many
// times. Share its profile, never the mutable progress or stop records.
const serviceGrades=new WeakMap(),serviceLines=new WeakMap()
export function busHeight(trip,at){
 const key=serviceLines.get(trip.seg)||trip.seg
 let grade=serviceGrades.get(key)
 if(!grade){
  grade=serviceProfile(trip,point,localRoads,db.roads)
  serviceGrades.set(key,grade)
 }
 const {heights,step}=grade,d=at/step,i=Math.min(heights.length-2,Math.floor(d))
 return heights[i]+(heights[i+1]-heights[i])*(d-i)
}
export function busTrip(line,links=db.links){
 const [no,dir,title,ids,a]=line
 const list=ids.map(worldStop)
 const linked=ids.every((id,i)=>!i||links?.[no+'/'+dir+'/'+(i-1)]||links?.[ids[i-1]+'-'+id])
 let raw=linked?[]:track(a)
 if(raw.length&&distTo(point(raw,0),list[0])>distTo(point(raw,raw.total),list[0])+90){
  const rev=[];for(let i=a.length-2;i>=0;i-=2)rev.push(a[i],a[i+1]);raw=track(rev)
 }
 // A shared OSM alignment is preferred for each pair of stops. If it is
 // disconnected, use the matching portion of the published service shape.
 const direct=list.map((s,i)=>i?distTo(s,list[i-1]):0)
 let total=direct.reduce((x,y)=>x+y,0),cut=0,prev=0,unmatched=0,surfaceFrom=null
 const path=[],anchors=[]
 const append=(x,z)=>{if(!path.length||Math.hypot(path.at(-2)-x,path.at(-1)-z)>.21)path.push(x,z)}
 for(let i=0;i<list.length;i++){
  const stop=list[i]
  cut+=direct[i]
  const next=linked?null:onTrack(raw,stop,Math.min(prev+1,raw.total),raw.total,cut/Math.max(total,1)*raw.total)
  if(i){
   const shift=woodLinks[no+'/'+dir+'/'+(i-1)]
   if(shift&&shift[2])list[i-1].berth='B'+shift[2]
   let link=shift?.[0]||links?.[no+'/'+dir+'/'+(i-1)]||links?.[list[i-1].id+'-'+stop.id]
   if(link&&links===db.links){
    const surface=surfaceLink(ids,i,link)
    if(surface!==link)surfaceFrom??=i===1?0:i
    link=surface
   }
   link=boonLink(link,no,list[i-1],stop)
   if(no==='179'&&link)link=campusBends(link)
   if(link){
    for(let j=0;j<link.length;j+=2)append(link[j]/10,link[j+1]/10)
   }else{
    unmatched++
    if(!path.length)append(list[i-1].x,list[i-1].z)
    if(next&&next.dist<155&&next.d-prev<Math.max(direct[i]*3.6,1600))
     for(const p of raw)if(p.start>prev+20&&p.start<next.d-20&&p.z>-14000)append(p.x,p.z)
    append(stop.x,stop.z)
   }
   anchors[i]=Math.max(0,path.length/2-1)
  }
  prev=next?.d??prev
 }
 const seg=track(path)
 if(!seg.length)return null
 if(links===db.links)serviceLines.set(seg,line)
 for(let i=0;i<list.length;i++){
  const q=list[i]
  if(q.gate!=null&&!q.alight)q.service=no
  q.d=i===0?0:(i===list.length-1?seg.total:seg[anchors[i]-1]?.end??seg.total)
  // Stop identifiers can describe an entire interchange or concourse.
  // Keep the official map pin, and resolve boarding against its bus bay.
  const k=kerb(q.id)
  if(k){
   const at=q.d-k.advance,bay=point(seg,at)
   if(at>0&&distTo(bay,k)<5.4&&Math.cos(bay.h-k.yaw)>.97){
    q.originalBay=point(seg,q.d);q.d=at;q.platform=k.wait
   }
  }
  q.bay=point(seg,q.d)
  if(q.changeGear)q.bay.h+=Math.PI
 }
 const wood=[]
 for(let i=1;i<list.length;i++){
  const w=woodLinks[no+'/'+dir+'/'+(i-1)]
  if(w)wood.push(w[1]>0?[list[i-1].d,list[i-1].d+w[1]]:[list[i].d+w[1],list[i].d])
 }
 let hub=null
 if(no==='123'&&dir===0){
  const stop=list.find(t=>t.id==='14519')
  if(stop)hub=[onTrack(seg,{x:594,z:10526},stop.d-1100,stop.d-200).d,onTrack(seg,{x:568.4,z:10513.3},stop.d+100,stop.d+940).d]
 }
 const reverseEnd=list[0].changeGear?seg[list[0].changeGear-1].end:0
 return {no,dir,title,list,path,seg,total:seg.total,unmatched,hub,wood,reverseEnd,surfaceFrom}
}

