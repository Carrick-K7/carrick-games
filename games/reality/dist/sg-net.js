import {validFronts} from './sg-property.js'
import {validMarkings} from './sg-marking-schema.js'
import {yishunBasin} from './sg-yishun.js'
import {terminalHall,terminalLink} from './sg-terminals.js'
import {airlineLink,cargoZone} from './sg-airline.js'
import {coachBends,campusLink,libraryLink} from './sg-ntu-turns.js'
import {coveredPlatforms} from './sg-ntu-bays.js'
import {canopy,canopySolid,linkCanopy} from './sg-canopy.js'
import {arcMark,platformMark} from './sg-arc.js'
import {kerb,pioneerStops} from './sg-kerbs.js'
import {blSpots,passage,boonLink,boonPassage} from './sg-boon.js'
import {aprons} from './sg-aprons.js'
import {woodLinks} from './sg-wood-data.js'
import {woodPath} from './sg-wood-path.js'
import {passages} from './sg-passages.js'
import {priorityWays} from './sg-priority.js'
import {accessTags,accessWays,localLinks,usableWidths,endCaps} from './sg-access-data.js'
import {groundFloor,bounds,within,openFloor} from './sg-clearance.js'
import {jmPlan,inJM16} from './sg-jm16.js'
import {roadProfiles,serviceProfile,lowSpans,tunnelHeight,fineGrade} from './sg-grades.js'
import {surfaceLink} from './sg-surface.js'
import {approach} from './sg-kerb-links.js'
import {walkways,stairways} from './sg-walk-data.js'
import {coincident} from './sg-coincident.js'
import {aliases,interior} from './sg-nodes.js'
import {decks} from './sg-deck-data.js'
import {tunnels} from './sg-tunnel-data.js'
// RWS B1. The changing grade is measured along the two portal ways.
// Map layer -1 is mapped to a 7.2 m drop. This is a clearance estimate.
export const hubDepth=-7.2
// Start the descent before the inbound lane crosses the outbound lane
// and Sentosa Gateway. Fractions of B1, independent of the layer tag.
const rwsRamps=new Map([
 [63343,[0,.68]],[12310,[.68,1,0,34]],
 [12723,[1,.52]],[7616,[.52,0,0,50]],
 // The northbound drive climbs out of B1 before joining the four
 // metre Sentosa Gateway deck. Only the final open section is raised.
 [7617,[0,1,60,100]],[7049,[1,0,0,96,4]]
])
export const rwsZone=(x,z)=>x> -38&&x<639&&z>10123&&z<10692
export const woodZone=(x,z)=>x>-4110&&x<-3440&&z>-9850&&z<-9350
export const hubZone=(x,z)=>rwsZone(x,z)||woodZone(x,z)
export const woodWays=new Map([[143619,[0,1]],[143620,[1,0]],[143968,[0,1]],[143615,[1,0]],...[143616,143617,143709,143699,143965,14240,129826,143989,143990,144054,143627].map(i=>[i,[1,1]])])
export const xy=(lon,lat)=>[(lon-103.82)*111290,(1.35-lat)*110575]
// LTA MRT Station Exit, Singapore Open Data Licence, objects 28433 and 28696.
// https://data.gov.sg/datasets/d_b39d3a0871985372d7e1637193335da5/view
export const pioneerExits={
 A:xy(103.69715537341133,1.3373446269204403),
 B:xy(103.69712945287633,1.3378316280054785)
}
// EW28's station footprint includes the entire street. Test the solid
// stairs and landing posts individually below the elevated platforms.
// A opens east, B west. Keep drive 6514 north of the B staircase free.
const stairYaw=-.00888
const pc=Math.cos(stairYaw),ps=Math.sin(stairYaw)
export const pioneerDoors={A:pioneerExits.A,B:[pioneerExits.B[0]-ps*3.75,pioneerExits.B[1]+pc*3.75]}
// From the existing covered path behind 22521, cross the cycle track
// once and stay outside the garage. B joins the existing northern path.
export const pioneerWalk=[
 [-13604.7,1394.8],[-13625,1394.65],[-13640,1396.36],[-13664,1396.36],
 [-13668.5,1399.37],pioneerDoors.A
]
function pioneerSolid(x,z){
 if(x< -13691||x> -13657||Math.abs(z-1373)>31)return false
 for(const side of [1,-1]){
  const [a,b]=side>0?pioneerDoors.A:pioneerDoors.B
  const u=((x-a)*pc+(z-b)*ps)*side,v=(z-b)*pc-(x-a)*ps
  if(u< -1.27&&u> -15.52&&Math.abs(v)<2.24||Math.hypot(u-1.79,Math.abs(v)-2.17)<.31)return true
 }
 return false
}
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
function validData(key,data){
 const record=a=>!!a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length>0
 if(key==='links')return record(data)
 if(key==='markings')return validMarkings(data)
 if(key==='fronts')return validFronts(data)
 if(!Array.isArray(data)||!data.length)return false
 if(key==='walk')return data.length===3&&data.every(Array.isArray)&&data[0].length>0&&
  data[0].every(r=>Array.isArray(r)&&Number.isSafeInteger(r[0])&&Number.isInteger(r[1])&&r[1]>=0&&r[1]<=4&&
    Array.isArray(r[2])&&r[2].length>=4&&!(r[2].length%2)&&r[2].every(Number.isSafeInteger)&&
    (Number.isInteger(r[3])||Array.isArray(r[3])&&r[3].length*2===r[2].length&&r[3].every(Number.isInteger))&&
    (!r[4]||Array.isArray(r[4])&&!(r[4].length%2)&&r[4].every(Number.isSafeInteger)))&&
    data[1].every(r=>Array.isArray(r)&&Number.isSafeInteger(r[0])&&Array.isArray(r[1]))&&
    data[2][0]===null&&data[2].slice(1).every(r=>Array.isArray(r)&&r.every(a=>a.length===3&&a.every(Number.isInteger)))
 if(key==='volumes')return data.every((r,i)=>Array.isArray(r)&&Number.isInteger(r[0])&&r[0]>=0&&
  (!i||r[0]>data[i-1][0])&&r[0]<124293&&Number.isInteger(r[1])&&r[1]>=0&&r[1]<=3200&&
  [1,2,3,4].includes(r[2])&&Number.isInteger(r[3])&&r[3]>=0&&Array.isArray(r[4])&&
  r[4].every(t=>Array.isArray(t)&&Number.isInteger(t[0])&&t[0]>=r[1]&&Number.isInteger(t[1])&&
   t[1]>t[0]&&t[1]<=3200&&Array.isArray(t[2])&&t[2].length>=6&&t[2].every(Number.isFinite)&&
   Array.isArray(t[3])&&t[3].at(-1)*2===t[2].length&&
   t[3].every((end,j)=>Number.isInteger(end)&&end-(j?t[3][j-1]:0)>=3)&&
   Array.isArray(t[4])&&t[4].length>=3&&t[4].length%3===0&&t[4].every(j=>Number.isInteger(j)&&j>=0&&j<t[2].length/2)))
 if(key==='areas')return data.length===332&&data.every(r=>Array.isArray(r)&&
  Array.isArray(r[4])&&r[4].length&&r[4].every(p=>Array.isArray(p)&&p.length&&
   p.every(a=>Array.isArray(a)&&a.length>=6&&a.length%2===0&&a.every(Number.isFinite))))
 const tuple={roads:4,land:4,streets:5,transit:2}[key]
 if(!tuple)return data.every(row=>Array.isArray(row)&&row.length>=5)
 return data.length===tuple&&data.every((a,i)=>key==='transit'&&!i?record(a):Array.isArray(a)&&a.length)
}
async function unpack(key,stream){
 const text=await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).text()
 const data=JSON.parse(text)
 if(!validData(key,data))throw Error('Invalid '+key)
 return data
}
// Chromium can skip large HTTP-cache entries, especially in private windows.
// Keep only the last successfully decoded, immutable building bundle. Quota,
// privacy mode and cache eviction must never prevent the normal network path.
async function buildingCache(key){
 if(key!=='blocks'||!location.pathname.includes('/reality/releases/')||!window.isSecureContext)return
 try{return await caches.open('carrick.reality.sg.blocks.1')}catch{}
}
async function remember(cache,path,response){
 try{
  await cache.put(path,response)
  for(const req of await cache.keys())if(req.url!==path)await cache.delete(req)
 }catch{}
}
export async function readData(key){
 const embedded=window.sgPacked?.[key]
 let stream,cache,saved,path
 if(embedded){
  try{
   const s=atob(embedded),a=new Uint8Array(s.length)
   for(let j=0;j<a.length;j++)a[j]=s.charCodeAt(j)
   stream=new Blob([a]).stream()
  }catch(e){throw Object.assign(new Error(key),{code:'data',cause:e})}
 }else{
  path=new URL('./sg/'+key+'.bin',location.href).href
  cache=await buildingCache(key)
  if(cache){
   try{
    const hit=await cache.match(path)
    if(hit)return await unpack(key,hit.body)
   }catch{try{await cache.delete(path)}catch{}}
  }
  try{
   const r=await fetch(path,history.state?.retryMap?{cache:'reload'}:undefined)
   if(!r.ok)throw Error('读取地图失败 '+r.status)
   if(cache&&/\bimmutable\b/i.test(r.headers.get('cache-control')))saved=r.clone()
   stream=r.body
  }catch(e){throw Object.assign(new Error(key),{code:'network',cause:e})}
 }
 try{
  const data=await unpack(key,stream)
  if(saved)await remember(cache,path,saved)
  return data
 }catch(e){throw Object.assign(new Error(key),{code:'data',cause:e})}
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
export const junctionKey=(w,j)=>w.aliases?.[j]??nodeKey(w[5][j],w[5][j+1])
export function indexData([names,roads,signals,runways],blocks,[ground,coast,water,zones],[stops,lines],places,masks,streets,volumes=[],useDecks=true,useTunnels=useDecks){
 tiles.clear();roadCells.clear()
 roads.push(...priorityWays())
 // OSM 1501287875 is a service lane beside Mandai Lake Road. The
 // estimated widths overlap below platform 410467290. Keep both
 // shared junctions in place and bow the two unshared bend points
 // outwards to make room for the bus doors and the waiting area.
 const drive=roads[140972]?.[5]
 if(drive?.[0]===-44437&&drive[1]===-65043&&drive[2]===-44402){
  drive[2]=-44356;drive[3]=-65014;drive[4]=-43557;drive[5]=-64378
 }
 const points=masks.map(([x,z,r])=>[...xy(x,z),r])
 db={names,roads,signals,runways,blocks,ground,coast,water,zones,stops,lines,places,roadIndex:new Map(),solids:new Map()}
 const [[rt,ri],[bt,bi],nodes,foot,rail]=streets||[[[],[]],[[],[]],[],[],[]]
 const estates=bt.map(([type,name='',number='',street='',levels=0,roof='',colour=''])=>({type,name,number,street,levels,roof,colour}))
 for(const [id,height,source,floors,parts] of volumes){
  const b=blocks[id]
  b[1]=height;b.source=source;b.peak=height
  if(floors)b.floors=floors
  if(parts.length)b.tiers=parts.map(([bottom,top,a,ends,tri,colour,material])=>{
   b.peak=Math.max(b.peak,top)
   return {bottom:bottom*.1,top:top*.1,a:decimal(a),ends,tri,colour,material}
  })
 }
 const transportRoofs=[]
 let ix=0
 for(const b of blocks){
  // Underground station outlines are retained for source lookup. Their
  // surface exits and bus apron have separate footprints.
  b.passage=b.source===4?null:passages[ix]
  if(ix===123909&&b.passage?.[0]==='Boon Lay Int')b.passage=boonPassage(b.passage)
  terminalHall(ix,b)
  if(b.passage){b[1]=Math.max(70,b[1]);b[2]=62;b.peak=Math.max(b[1],b.peak??0)}
  b.sg=estates[bi[ix++]]
  if(b.floors)b.sg={...b.sg,levels:b.floors}
  const [x,z]=mid(decimal(b[3]))
  if(ix-1===1670)jmPlan(b)
  b[5]=x;b[6]=z;b[7]=points.some(([u,v,r])=>Math.abs(u-x)<r&&Math.abs(v-z)<r&&dist(x-u,z-v)<r)
  b.bounds=bounds(b[3])
  if(b.source===4){b[7]=true;continue}
  const replacement=coveredPlatforms.get(ix-1)
  if(replacement){
   const k=kerb(replacement[0])
   if(b.sg?.type==='yes'&&dist(x-k.x,z-k.z)<4){
    b[7]=true;b.shelter=k.id
    continue
   }
  }
  const structure=canopy(b,ix-1,inside)
  if(structure){
   b.canopy=structure
   if(structure.transport)transportRoofs.push(b)
  }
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
  if(f[0]===5){
   const above=yishunBasin(a,blocks[88350])
   if(above)f[3]=above
  }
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
 const joints=new Map(interior.map(k=>[k,[]]))
 for(const [id,j,n] of aliases)if(roads[id])(roads[id].aliases??={})[2*j]=1e12+n
 // Count approaches at shared OSM vertices. Different elevations must not
 // create an at-grade junction at a flyover.
 for(let j=0;j<roads.length;j++){
  const w=roads[j],a=w[5]
  w.sg=rt[ri[j]]||[]
  if(w[0]>5)continue
  for(let i=0;i<a.length;i+=2){
   const k=w.aliases?.[i]??(a[i]+1e6*a[i+1])
   if(i>0&&i<a.length-2)continue
   if(!joints.has(k))joints.set(k,[])
   joints.get(k).push(j)
  }
 }
 for(let j=0;j<roads.length;j++){
  const w=roads[j],a=w[5]
  if(w[0]>5)continue
  for(let i=2;i<a.length-2;i+=2){
   const q=joints.get(w.aliases?.[i]??(a[i]+1e6*a[i+1]));if(q)q.push(j,j)
  }
 }
 for(const [k,ids] of joints)if(ids.length===1)joints.delete(k)
 db.joints=joints
 for(let [x,z,...props]of nodes)if(!['traffic_signals','crossing'].includes(props[0])||['traffic_signals','zebra','marked','pedestrian_signals'].includes(props[2]))add(x*.1,z*.1,'d',[x*.1,z*.1,...props])
 const profilesByPath=new Map(walkways.map(([id,...p])=>[id,p]))
 function path(kind,a,field,id){
  decimal(a)
  const span=kind===3?profilesByPath.get(id):null
  for(let j=2;j<a.length;j+=2){
   const x=a[j-2],z=a[j-1],dx=a[j]-x,dz=a[j+1]-z
   const n=Math.ceil(dist(dx,dz)/122)
   for(let i=0;i<n;i++){
    const seg=[kind,x+dx*i/n,z+dz*i/n,dx/n,dz/n,j===2&&i===0]
    if(span)seg.push(span[0]*.01,span[1]*.1,span[2],span[0]*.01,0,id)
    add(x+dx*(i+.5)/n,z+dz*(i+.5)/n,field,seg)
   }
  }
 }
 for(const [id,[kind,a]]of foot.entries())path(kind,a,'f',id)
 if(foot.length)for(const [id,from,to,width,flags,count,points,X,Z] of stairways){
  const a=decimal(points.slice()),d=[0]
  if(X!=null){
   const x=a.at(from>to?0:-2),z=a.at(from>to?1:-1),h=Math.max(from,to)*.01
   add(x,z,'f',[3,x,z,X*.1-x,Z*.1-z,false,h,width*.1,flags,h,0,id])
  }
  for(let j=2;j<a.length;j+=2)d.push(d.at(-1)+dist(a[j]-a[j-2],a[j+1]-a[j-1]))
  const step=k=>Math.round(count*d[k]/d.at(-1))
  const y=k=>(from+(to-from)*k/count)*.01
  for(let j=1;j<d.length;j++){
   const x=a[2*j-2],z=a[2*j-1],dx=a[2*j]-x,dz=a[2*j+1]-z
   if(d[j]<=d[j-1])continue
   const u=step(j-1),v=step(j)
   add(x+dx*.5,z+dz*.5,'f',[4,x,z,dx,dz,j===1,y(u),width*.1,flags,y(v),v-u,id])
  }
 }
 for(let a of rail)path(0,a,'rail')
 function bend(x,z,u,v){
  const len=dist(x,z)
  return len>.01?clamp((x*v-z*u)/Math.max(.1,len+x*u+z*v),-1.55,1.55):0
 }

 // Parking aisles and passenger-service links have their own directed
 // access checks. Keep the original road indices and ambient road joins.
 db.accessStart=roads.length
 for(const [id,area]of localLinks)roads[id].area=area
 const nameIndex=new Map(names.map((name,i)=>[name,i]))
 const details=accessTags.map(([speed,f,b,junction,kind,dest,service,walk])=>{
  const text=[speed,f,b,'','',dest,'','',junction,'',walk,'','','','',0,kind]
  text.service=service
  return text
 })
 for(const [oid,k,width,n,flags,name,p,tag,area,traffic,alias] of accessWays()){
  if(name&&!nameIndex.has(name)){nameIndex.set(name,names.length);names.push(name)}
  for(let j=2;j<p.length;j++)p[j]+=p[j-2]
  const end=endCaps.get(oid)
  if(end)p.splice(-2,2,...end)
  // Width is an OSM value or an estimate. Only narrow estimated
  // margins where the existing buildings bound the parking aisle.
  const w=[k,usableWidths.get(oid)??width,n,flags,name?nameIndex.get(name):0,p,0]
  w.sg=details[tag];w.spur=oid;w.area=area;w.traffic=traffic
  if(alias)for(let j=0;j<alias.length;j+=2)(w.aliases??={})[alias[j]]=1e12+alias[j+1]
  roads.push(w)
 }
 for(const w of roads)decimal(w[5])
 const profiles=roadProfiles(roads,names,joints,junctionKey)
 for(let id=0;id<roads.length;id++){
  let w=roads[id],a=w[5],flags=w[3],total=0
  for(let j=2;j<a.length;j+=2)total+=dist(a[j]-a[j-2],a[j+1]-a[j-1])
  w[7]=total;w[8]=id
  if(coincident.has(id))w.duplicateOf=coincident.get(id)
  if(w.duplicateOf==null&&w[4]&&(!db.roadIndex.has(w[4])||total>db.roadIndex.get(w[4])[7]))db.roadIndex.set(w[4],w)
  const tube=useTunnels&&tunnels.get(id),above=useDecks&&decks.get(id)
  const samples=tube||above
  if(tube)w.tunnel=true
  const profile=profiles.get(w),elevated=!!(profile||samples)
  const depth=woodWays.get(id)??rwsRamps.get(id)
  const underground=depth||(flags&4)&&rwsZone(a[0],a[1])
  // West of the concourse both ends of 175840095 join B1 links.
  // Its two 124–133 m straight approaches rise to the open turning loop.
  const west=id===143627&&[dist(a[2]-a[0],a[3]-a[1]),dist(a.at(-2)-a.at(-4),a.at(-1)-a.at(-3))]
  const busRamp=woodWays.has(id)&&depth[0]!==depth[1]
  const level=t=>{
   if(busRamp){
    // Match both flat decks, including the rear overhang at the portal.
    const u=clamp(t/total,0,1)
    return hubDepth*(depth[0]+(depth[1]-depth[0])*u*u*(3-2*u))
   }
   if(west){
    const u=clamp(Math.min(t/west[0],(total-t)/west[1]),0,1)
    return hubDepth*(1-u*u*(3-2*u))
   }
   if(!depth)return hubDepth
   const run=t-(depth[2]||0),len=depth[3]||total
   if(depth[4]&&run>len)return depth[4]*clamp((run-len)/(total-len),0,1)
   return hubDepth*(depth[0]+(depth[1]-depth[0])*clamp(run/len,0,1))
  }
  if(underground){w.b1=true;w.b1Level=level}
  let d=0
  for(let j=2;j<a.length;j+=2){
   const x=a[j-2],z=a[j-1],dx=a[j]-x,dz=a[j+1]-z,len=dist(dx,dz)
   if(len<.02)continue
   const detail=tube&&w[0]===6&&!above&&!profile||elevated&&fineGrade(id)
   const n=Math.ceil(len/(west?4:busRamp?2:detail?3:elevated?13:underground?22:155)),U=dx/len,V=dz/len
   const start=d
   const y=t=>underground?level(t):profile?profile(j/2-1,t-start,len,t,total):0
   if(elevated||underground)(w.offsets??=[])[j/2-1]=start
   const m0=j>2?bend(x-a[j-4],z-a[j-3],U,V):0,m1=j+2<a.length?bend(a[j+2]-a[j],a[j+3]-a[j+1],U,V):0
   for(let l=0;l<n;l++){
    const u=x+dx*l/n,v=z+dz*l/n
    const k=w.deck?.length??0
    const height=(j,t)=>samples?samples[j]*.001+(underground?level(t):0):y(t)
    const segment=[id,u,v,U,V,len/n,height(k,d),height(k+1,d+len/n),d,l===0?m0:0,l===n-1?m1:0]
    // Keep the source stream intact for independent deck replays. The
    // renderer, physics and route graph all use the canonical way only.
    add(u+dx*.5/n,v+dz*.5/n,'r',segment)
    if(elevated)(w.deck??=[]).push(segment)
    d+=len/n
   }
  }
  if(samples&&w.deck?.length!==samples.length-1)throw Error('Road height data mismatch '+id)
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
 db.roofStops=new Map()
 const localStops=Object.values(stops).filter(s=>!kerb(s[4]))
 for(const b of transportRoofs)linkCanopy(db.roofStops,b,localStops)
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
// A separate graph for people on foot avoids walking in the centre of a
// traffic lane. Its coordinates and tile index are only expanded on demand.
export function indexGuidance(walk,markings){
 if(walk){
  const [rows,gates,windows]=walk
  db.walk={rows,gates:new Map(gates),windows}
 }
 if(markings)db.markings=markings
}
export function footWays(){
 const q=db.walk
 if(!q||q.ways)return q?.ways
 const open=[8]
 const ways=[]
 for(const [osm,kind,p,level,alias,rule]of q.rows){
  for(let i=2;i<p.length;i++)p[i]+=p[i-2]
  const id=db.roads.length+ways.length
  const w=[7,20,1,0,0,decimal(p),0,0,id]
  w.walk=rule||open;w.osm=osm;w.kind=kind;w.level=level
  if(alias)for(let i=0;i<alias.length;i+=2)(w.aliases??={})[alias[i]]=1e12+alias[i+1]
  let last
  for(let j=2;j<p.length;j+=2){
   const x=p[j-2],z=p[j-1],u=p[j]-x,v=p[j+1]-z,n=Math.ceil(dist(u,v)/120)
   for(let k=0;k<n;k++){
    const t=tiles.get(cell(x+u*(k+.5)/n,z+v*(k+.5)/n))
    if(t&&last!==t){(t.walkIds??=[]).push(id);last=t}
   }
  }
  ways.push(w)
 }
 delete q.rows
 return q.ways=ways
}
export function nearby(x,z,fn,r=1){
 const i=Math.floor(x/cellSize),j=Math.floor(z/cellSize)
 for(let a=i-r;a<=i+r;a++)for(let b=j-r;b<=j+r;b++){
  const t=tiles.get(key(a,b));if(t)fn(t)
 }
}
// Select a continuous deck beside the feet. At grade the road is still
// available under a span. Only a connected stair can change levels.
export function walkwayAt(x,z,y){
 let best=Infinity,surface
 nearby(x,z,o=>{
  for(const [kind,X,Z,u,v,,lo,w,flags,hi] of o.f){
   if(kind<3||flags&4||Math.min(lo,hi)>y+.34||Math.max(lo,hi)<y-.34)continue
   const dx=x-X,dz=z-Z,len=u*u+v*v
   if(!len||dx*dx+dz*dz>len+6*Math.sqrt(len)+9)continue
   const k=clamp((dx*u+dz*v)/len,0,1)
   const e=(dx-k*u)**2+(dz-k*v)**2
   if(e>(w*.5-.11)**2)continue
   const level=lo+k*(hi-lo),diff=Math.abs(level-y)
   if(diff>.34)continue
   const cost=e+diff*diff*.12
   if(cost<best){best=cost;surface=level}
  }
 })
 return surface
}
export function inside(a,x,z){
 let ok=false
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2)if((a[i+1]>z)!==(a[j+1]>z)&&x<(a[j]-a[i])*(z-a[i+1])/(a[j+1]-a[i+1])+a[i])ok=!ok
 return ok
}
export function dry(x,z){
 let ground=false,wet=false
 nearby(x,z,o=>{for(const [id,a,t,above]of o.g){
  if(above||id!==0&&id!==5||id===0&&ground)continue
  for(let i=0;i<t.length;i+=3){
   const j=t[i]*2,k=t[i+1]*2,l=t[i+2]*2
   const cr=(u,v)=>(a[v]-a[u])*(z-a[u+1])-(a[v+1]-a[u+1])*(x-a[u])
   const b=cr(j,k),c=cr(k,l),d=cr(l,j)
   if((b>=0&&c>=0&&d>=0)||(b<=0&&c<=0&&d<=0)){if(id===0)ground=true;else wet=true;break}
  }
 }},3)
 return ground&&!wet
}
export const floorOf=b=>groundFloor(b,db.roads,nearby,inside,cellSize,db.names)
function insideTier({a,ends},x,z){
 let first=0,ok=false
 for(const end of ends){
  for(let i=first,j=end*2-2;i<end*2;j=i,i+=2){
   if((a[i+1]>z)!==(a[j+1]>z)&&x<(a[j]-a[i])*(z-a[i+1])/(a[j+1]-a[i+1])+a[i])ok=!ok
  }
  first=2*end
 }
 return ok
}
export function inBlock(x,z,y=0){
 if(y<-.15&&hubZone(x,z))return false
 if(y<4.65&&pioneerSolid(x,z))return true
 for(const b of db.solids.get(cell(x,z))||[]){
   if(!within(b.bounds,x,z)||(b.peak??b[1])*.1<=y+.25||b[2]*.1>=y+1.2&&!b.passage||!inside(b[3],x,z))continue
   if(b.tiers&&b[1]*.1<=y+.25&&!b.tiers.some(t=>t.top>y+.25&&t.bottom<y+1.2&&insideTier(t,x,z)))continue
   const cut=floorOf(b)
   if(cut&&y+.28<cut.ceiling&&openFloor(cut,x,z))continue
   if(b.canopy&&!canopySolid(b.canopy,x,z,y))continue
   if(y<4.6&&passage(x,z,b)===false)continue
   if(y<4.65&&b.sg?.type==='train_station'&&Math.abs(x+13643)<82&&Math.abs(z-1372.8)<34)continue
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
// A narrow path can be the closest centreline and still run inside a
// broader carriageway. Check each strip on the pedestrian's level.
export function nearTraffic(x,z,margin=.37){
 for(const [id,a,b,u,v,len,lo,hi]of localRoads(x,z)){
  const w=db.roads[id]
  if(w[0]>=7||len<.01)continue
  const t=clamp((x-a)*u+(z-b)*v,0,len),r=w[1]*.05+margin
  if((x-a-u*t)**2+(z-b-v*t)**2<r*r&&Math.abs(lo+(hi-lo)*t/len)<2.2)return true
 }
 return false
}
export function lowRoof(x,z,y,r=0){
 if(y>-.35&&y<2.15&&inJM16(x,z,Math.min(r,1.32)))return true
 for(const b of db.solids.get(cell(x,z))||[]){
  if(!b.canopy||b.canopy.eave-y>4.81||b.canopy.top-y<.1||!within(b.bounds,x,z)||!inside(b[3],x,z))continue
  const cut=floorOf(b)
  if(!cut||!openFloor(cut,x,z))return true
 }
 for(const s of localRoads(x,z)){
  const [id,a,b,u,v,len,lo,hi]=s
  const way=db.roads[id],garage=way.tunnel&&tunnelHeight(way,s)<3&&Math.min(lo,hi)<0
  if(!garage&&!lowSpans.has(id))continue
  const t=clamp((x-a)*u+(z-b)*v,0,len)
  const gap=lo+(hi-lo)*t/len-y
  if(garage){
   if(Math.abs(gap)<1.26&&gap+y<-1.17&&(x-a-t*u)**2+(z-b-t*v)**2<(way[1]*.05+r)**2)return true
   continue
  }
  if(gap>1.8&&gap<4.96&&(x-a-t*u)**2+(z-b-t*v)**2<(db.roads[id][1]*.05+.31+r)**2)return true
 }
 return false
}
// Return the usable cross-section at this level. A ramp passing just
// below an unrelated road must never pull the camera or a pedestrian
// onto that road. Curves share their outer verge at the same elevation.
export function tunnelAt(x,z,ground,margin=0){
 let best=Infinity,section
 for(const s of localRoads(x,z)){
  const w=db.roads[s[0]]
  if(!w.tunnel)continue
  const [,a,b,u,v,len,lo,hi]=s,along=(x-a)*u+(z-b)*v,k=clamp(along,0,len)
  // A rounded end cap can reach through the side wall of a sharp
  // bend. Stay within the actual straight or its mitred end face.
  const lateral=(z-b)*u-(x-a)*v
  const limit=len*.48/(w[1]*.05+.61)
  if(along<lateral*clamp(s[9],-limit,limit)-.05||
   along>len+lateral*clamp(s[10],-limit,limit)+.05)continue
  const reach=w[1]*.05+.36+margin,dx=x-a-k*u,dz=z-b-k*v
  if(dx*dx+dz*dz>reach*reach)continue
  const y=lo+(hi-lo)*k/len,delta=Math.abs(y-ground)
  if(delta>.94)continue
  const score=delta*delta*4+(dx*dx+dz*dz)/(reach*reach)
  if(score>=best)continue
  const cap=tunnelHeight(w,s)
  best=score
  const headroom=cap<3?2.1:4.45
  section={s,y,ceiling:Math.min(y,lo+(hi-lo)*along/len)+headroom}
 }
 return section
}
// A flyover is a camera obstruction even when the road below is a better
// planar match. Look at both levels, including the underside of its rails.
export function atDeck(x,z,y,ground){
 for(const [id,a,b,u,v,len,lo,hi]of localRoads(x,z)){
  if(Math.max(lo,hi)<ground+2||Math.min(lo,hi)>y+1.04||Math.max(lo,hi)<y-1.28)continue
  const t=clamp((x-a)*u+(z-b)*v,0,len)
  if((x-a-t*u)**2+(z-b-t*v)**2>(db.roads[id][1]*.05+.62)**2)continue
  const deck=lo+(hi-lo)*t/len
  const depth=lowSpans.has(id)?.41:1.04
  if(deck>ground+2&&y>deck-depth&&y<deck+1.28)return true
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
// A lane on a five-lane flyover may be 7 m from its own centreline. Looking
// up just the nearest line can select a narrow service road or a footpath
// underneath it and drop the car to ground level at the crossing.
export function drivingDeck(x,z,y,h,previous=null,reverse=false){
 const underground=y<-.3&&hubZone(x,z),sin=Math.sin(h),cos=Math.cos(h)
 let best=null,cost=Infinity
 for(const s of localRoads(x,z)){
  const w=db.roads[s[0]]
  if(w.duplicateOf!=null||w[0]===7||underground&&!w.b1)continue
  const dx=x-s[1],dz=z-s[2],along=dx*s[3]+dz*s[4],k=clamp(along,0,s[5])
  const across=dx*s[4]-dz*s[3],end=Math.abs(along-k),radius=w[1]*.05
  if(across*across+end*end>(radius+.35)**2)continue
  const elev=s[6]+(s[7]-s[6])*k/s[5]
  const delta=Math.abs(elev-y)
  if(delta>1.8)continue
  const travel=(sin*s[3]-cos*s[4])*(reverse?-1:1),lane=2*radius/w[2]
  const phase=(radius-across)/lane
  const laneDistance=Math.abs(phase-Math.floor(phase)-.5)
  // Do not let the round end cap of the preceding segment extend the
  // height of a flat deck past the start of the ramp. At a fork prefer
  // the surface that actually contains the heading and centre of the lane.
  const continuity=previous===s ? .06 : previous?.[0]===s[0] ? .03 : 0
  // At a shared node use the *outgoing* grade to predict the next height.
  // Otherwise the first ramp step can latch onto a flat parallel slip road.
  const leaving=!previous&&(travel>0?s[5]-k:k)<.02
  const score=delta*3+(1-Math.abs(travel))*4.2+end*.77+laneDistance*.62-continuity+(leaving?.04:0)
  if(score<cost){cost=score;best={s,elev}}
 }
 return best
}
export function parking(x,z){
 if(cargoZone(x,z))return null
 let p=nearRoad(x,z,1,true)||nearRoad(x,z,4,true)||nearRoad(x,z,3)||nearRoad(x,z,12,true)
 // The raw nearest-road scan intentionally retains old source IDs.
 // Parking must never grant access under an alternate street name.
 if(!p||cargoZone(p.x,p.z))return null
 if(p.w.duplicateOf!=null){
  const w=db.roads[p.w.duplicateOf]
  if(w[3]&16)return null
  if(w[5][0]===p.w[5].at(-2)&&w[5][1]===p.w[5].at(-1)){
   p.u=-p.u;p.v=-p.v;p.h=Math.atan2(p.u,-p.v)
  }
  p.w=w;p.name=db.names[w[4]]
 }
 const off=p.w[2]>1?(p.w[1]*.05-p.w[1]*.05/p.w[2]):0
 return {...p,x:p.x+p.v*off,z:p.z-p.u*off}
}
export const jwStops=pioneerStops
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
export function busTrip(line,links=db.links,{library=libraryLink}={}){
 const [no,dir,title,ids,a]=line
 const list=ids.map(worldStop)
 // Event detours retain the original route-specific link numbers on
 // both sides of the closure, even when one or more stops are skipped.
 const key=i=>no+'/'+dir+'/'+(line.ordinals?.[i]??i)
 const linkAt=i=>line.alternate?.start===i?line.alternate.path:links?.[key(i)]||links?.[ids[i]+'-'+ids[i+1]]
 const linked=ids.every((id,i)=>!i||linkAt(i-1))
 let raw=linked?[]:track(a)
 if(raw.length&&distTo(point(raw,0),list[0])>distTo(point(raw,raw.total),list[0])+90){
  const rev=[];for(let i=a.length-2;i>=0;i-=2)rev.push(a[i],a[i+1]);raw=track(rev)
 }
 // A shared OSM alignment is preferred for each pair of stops. If it is
 // disconnected, use the matching portion of the published service shape.
 const direct=list.map((s,i)=>i?distTo(s,list[i-1]):0)
 let total=direct.reduce((x,y)=>x+y,0),cut=0,prev=0,unmatched=0,surfaceFrom=null,approachFrom=null
 const path=[],anchors=[],woodLevels=[]
 const append=(x,z)=>{if(!path.length||Math.hypot(path.at(-2)-x,path.at(-1)-z)>.21)path.push(x,z)}
 for(let i=0;i<list.length;i++){
  const stop=list[i]
  cut+=direct[i]
  const next=linked?null:onTrack(raw,stop,Math.min(prev+1,raw.total),raw.total,cut/Math.max(total,1)*raw.total)
  if(i){
   const shift=woodLinks[key(i-1)]
   if(shift&&shift[2])list[i-1].berth='B'+shift[2]
   let link=shift?.[0]||linkAt(i-1)
   if(link&&links===db.links){
    const surface=surfaceLink(ids,i,link)
    if(surface!==link)surfaceFrom??=i===1?0:i
    link=surface
    if(!line.alternate||line.alternate.start!==i-1){
     link=approach(links,link,ids,i,linkAt(i-2))
     if(link!==surface)approachFrom??=i
    }
   }
   if(shift){
    const path=links===db.links?woodPath(shift,link):null
    if(path)link=path.link
    woodLevels[i]=path?.level??shift[1]
   }
   link=boonLink(link,no,list[i-1],stop)
   link=terminalLink(link,links,no,dir,list[i-1],stop,i,list.length-1)
   link=airlineLink(link,list[i-1].id,stop.id)
   if(link)link=campusLink(library(link,list[i-1].id,stop.id),list[i-1].id,stop.id)
   if(link&&(no==='179'||list[i-1].id==='44989'))link=coachBends(link)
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
   if(at>=0&&at<=seg.total&&distTo(bay,k)<5.4&&Math.cos(bay.h-k.yaw)>.97){
    q.originalBay=point(seg,q.d);q.d=at;q.platform=k.wait
   }
  }
  q.bay=point(seg,q.d)
  if(q.changeGear)q.bay.h+=Math.PI
 }
 const wood=[]
 for(let i=1;i<list.length;i++){
  const d=woodLevels[i]
  if(d)wood.push(d>0?[list[i-1].d,list[i-1].d+d]:[list[i].d+d,list[i].d])
 }
 let hub=null
 if(no==='123'&&dir===0){
  const stop=list.find(t=>t.id==='14519')
  if(stop)hub=[onTrack(seg,{x:538.6,z:10467.9},stop.d-1120,stop.d-200).d,onTrack(seg,{x:615.1,z:10595.7},stop.d+100,stop.d+940).d]
 }
 const reverseEnd=list[0].changeGear?seg[list[0].changeGear-1].end:0
 return {no,dir,title,list,path,seg,total:seg.total,unmatched,hub,wood,reverseEnd,surfaceFrom,approachFrom,ordinals:line.ordinals,detour:line.detour}
}

