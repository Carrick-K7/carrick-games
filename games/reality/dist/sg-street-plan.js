import {arcadeJoin,onJoin} from './sg-arcade-joins.js'
import {db,key,cellSize,inside,nearby,inBlock,nearTraffic} from './sg-net.js'
import {onWall,wallCoords,lotEdges,doorsOnWall,shopPanels,estateFinish} from './sg-frontage.js'
import {coachPath} from './sg-busway.js'
const {min,max,abs,hypot}=Math,clamp=(x,a,b)=>min(b,max(a,x))
const premises=new WeakMap()
const historic=/Keong Saik|Kreta Ayer|Jiak Chuan|Teck Lim|Trengganu|Chinatown|South Bridge|Duxton|Neil Road|Tanjong Pagar Road|Pagoda Street|Temple Street|Sago |Smith Street|Mosque Street|Banda Street|Telok Ayer|Amoy Street|Ann Siang|Club Street|Bukit Pasoh|Cantonment Road|Joo Chiat|Koon Seng|East Coast Road|Tanjong Katong|Emerald Hill|Blair Road|Everton Road|Spottiswoode Park Road|Jalan Besar|Petain Road|Kampong Bahru Road|Geylang Road|Sims Avenue|Serangoon Road|Desker Road|Upper Weld|Dunlop Street|Dickson Road|Race Course Road|Buffalo Road|Haji Lane|Arab Street|Bussorah|Baghdad Street|Kandahar Street|Sultan Gate|Circular Road|Boat Quay|Purvis Street|Seah Street|Tan Quee Lan|Liang Seah/i
const excluded=/^(?:church|temple|mosque|cathedral|synagogue|civic|religious|train_station|industrial|warehouse|stadium|hut|shed|hangar|service|garages|tower|sports_hall|grandstand|toilets|kiosk|museum|castle|ruins)$/

// Find the named street, the nearest vehicular carriageway and the immediate
// kerb from a single neighbourhood query. A shophouse often has an alley much
// closer to its centroid than its public entrance.
function streetsAt(x,z,street,bounds){
 let nearest=null,named=null,drive=null
 const segments=[],[l,r,n,f]=bounds
 nearby(x,z,o=>{
  for(const s of o.r){
   const [id,a,b,u,v,len,lo,hi]=s
   if(lo>1.8&&hi>1.8)continue
   const w=db.roads[id]
   if(w[3]&4)continue
   const h=clamp((x-a)*u+(z-b)*v,0,len),xx=a+h*u,zz=b+h*v
   const gap2=(x-xx)**2+(z-zz)**2
   if(gap2<((r-l+f-n)*.5+19)**2)segments.push(s)
   if(gap2>16900)continue
   const name=db.names[w[4]]
   const match=street&&street===name&&(!named||named.r2>gap2)
   const main=w[0]<6&&w[1]>=40&&(!drive||drive.r2>gap2)
   const close=!nearest||nearest.r2>gap2
   if(match||main||close){
    const rd={x:xx,z:zz,u,v,w,name,r2:gap2,d:Math.sqrt(gap2)}
    if(match)named=rd
    if(main)drive=rd
    if(close)nearest=rd
   }
  }
 })
 if(!nearest)return null
 let road=nearest
 if(named&&named.d<nearest.d+50)road=named
 else if(!nearest.name&&nearest.w[0]===6&&drive&&drive.d<nearest.d+14)road=drive
 if(drive&&drive!==road&&drive.d<nearest.d+14)road.alternate=drive
 road.clearance=(x,z)=>{
  let gap=30
  for(const [id,a,b,u,v,len]of segments){
   const h=clamp((x-a)*u+(z-b)*v,0,len)
   const d2=(x-a-h*u)**2+(z-b-h*v)**2
   if(d2<(gap+16)**2)gap=min(gap,Math.sqrt(d2)-db.roads[id][1]*.05)
  }
  return gap
 }
 return road
}
function frontage(b){
 // Tie the public edge of a unit to the road it faces, even if its OSM
 // outline was stored clockwise instead of counterclockwise.
 const [kind,ht,,a,,x,z]=b,sg=b.sg||{}
 const finish=estateFinish(sg,b.hdb)
 const carpark=(sg.type==='parking'||sg.type==='garage'||(finish?.flags&9)===8)&&ht>=78
 const retailPodium=!!sg.name&&(/(?:Hotel|Hilton|Centre|Center|Tower|Mall|Orchard|Plaza|Arcade|Galleria|Market|Atrium|Square|Shopping|Bank|Exchange|Court|Gallery|Suites|Hawker)/i.test(sg.name)||/^(office|retail|hotel|commercial)$/.test(sg.type))
 const home=!!(finish?.flags&1||kind===1&&!retailPodium)&&ht>=119&&!carpark
 const apron=kind===2||kind===4||home||retailPodium||carpark
 const nearCentre=x>1330&&x<5320&&z>3600&&z<8810
 const nearKatong=x>7650&&x<11000&&z>1600&&z<5530
 if(!apron&&!nearCentre&&!nearKatong&&!sg.name&&!historic.test(sg.street)&&!b.tenants&&!b.market&&!b.conserved)return
 if(!apron&&!sg.name&&/^(house|detached|semidetached_house|bungalow)$/.test(sg.type)&&!historic.test(sg.street))return
 if(!apron&&/Church|Temple|Mosque|Shrine|Synagogue|Cathedral/.test(sg.name))return
 let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity
 for(let i=0;i<a.length;i+=2){xmin=min(xmin,a[i]);xmax=max(xmax,a[i]);zmin=min(zmin,a[i+1]);zmax=max(zmax,a[i+1])}
 const bounds=[xmin,xmax,zmin,zmax]
 const names=b.tenants||[]
 const heritagePlot=ht>=57&&ht<=165&&(a.length<=40||b.conserved)&&kind!==4&&!home
 if(!apron&&!names.length&&!heritagePlot)return
 const road=streetsAt(x,z,sg.street,bounds)
 if(!road)return
 const street=sg.street||road.name||''
 const heritage=heritagePlot&&!carpark&&(historic.test(street)||historic.test(road.name)||sg.type==='shophouse'||!!b.conserved&&/^(?:retail|terrace|commercial|residential|apartments|house|yes)$/.test(sg.type))
 if(!apron&&!names.length&&!heritage)return
 const hits=[],crossStreet=[]
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
  let u=a[i]-a[j],v=a[i+1]-a[j+1],w=hypot(u,v)
  if(w<(heritage?3.46:5.1))continue
  const cx=(a[i]+a[j])*.5,cz=(a[i+1]+a[j+1])*.5
  u/=w;v/=w
  if(inside(a,cx-v*.12,cz+u*.12)){u=-u;v=-v}
  const along=(road.x-cx)*u+(road.z-cz)*v
  const away=(road.z-cz)*u-(road.x-cx)*v
  const offset=max(abs(along)-w*.5,0),alignment=abs(u*road.u+v*road.v)
  const nearRoadway=away>=.72&&offset<max(43,w)
  const other=heritage&&!nearRoadway&&road.alternate
  if(!nearRoadway&&!other&&(!(home||carpark)||w<10))continue
  const e={x:cx,z:cz,a:Math.atan2(v,u),w,u,v}
  e.doors=doorsOnWall(e,b)
  e.score=(nearRoadway?0:170)+abs(away)+offset*1.6-alignment*12-min(w,20)*.5-(e.doors.length?e.doors[0].main?18:6:0)
  if(other){
   const dx=other.x-cx,dz=other.z-cz
   if(dz*u-dx*v>.72&&abs(dx*u+dz*v)<w*.5+12)crossStreet.push(e)
  }else hits.push(e)
 }
 hits.sort((a,b)=>a.score-b.score)
 const edges=[]
 let narrow=false
 // If a narrow service slot is the only primary candidate, try the
 // public side. Never transfer a tenant panel to a different street.
 for(const t of hits.concat(crossStreet.sort((a,b)=>b.w-a.w))){
  if(crossStreet.includes(t)&&!narrow)continue
  if(edges.length>=(carpark?8:home?5:1))break
  if(edges.length&&t.w<10)continue
  let gap=road.clearance(t.x,t.z)
  // Check the whole extrusion, including the ends of long shop rows.
  const n=Math.ceil(t.w/.72)
  for(let k=0;k<=n&&gap>.6;k++){
   const along=(k/n-.5)*t.w
   gap=min(gap,road.clearance(t.x+along*t.u,t.z+along*t.v))
  }
  if(gap<.89)continue
  let d=clamp(gap-.67,.18,home?3.4:2.8)
  // The top corner of a double-decker can sweep past the kerb.
  // Recess the awning along its whole width on these bends.
  for(let k=0;k<=n&&d>.18;k++){
   const along=(k/n-.5)*t.w
   const X=t.x+along*t.u,Z=t.z+along*t.v
   while(d>.18&&coachPath(X-t.v*d,Z+t.u*d,.49))d=max(.18,d-.37)
  }
  if(inside(b[3],t.x-t.v*d,t.z+t.u*d))continue
  // A terrace's shared party wall is often closer to the street
  // centroid than the narrow shop entrance. Check the pedestrian
  // corridor against all neighbouring footprints before choosing it.
  if(heritage||names.length||home){
   let blocked=false
   const spacing=heritage?.16:.62
   const count=Math.ceil((t.w-.6)/spacing)
   for(let i=0;i<=count;i++){
    const x=(i/count-.5)*(t.w-.6)
    const p=onWall(t,x,min(.58,d))
    if(inBlock(p.x,p.z)){blocked=true;break}
   }
   if(blocked)continue
  }
  // A slot between two unrelated buildings can pass the first probe
  // but end before the outside of the tiled path. Keep the walking
  // strip and its lip on the same side of that wall.
  if(heritage&&t.w<=25&&max(xmax-xmin,zmax-zmin)<59){
   const end=min(d,1.58)+.22,count=Math.ceil((t.w-.6)/.42)
   outer:for(let v=.38;v<end+.2;v+=.2){
    for(let k=0;k<=count;k++){
     const p=onWall(t,(k/count-.5)*(t.w-.6),min(v,end))
     if(inBlock(p.x,p.z)){
      d=min(d,min(v,end)-.42)
      if(d<.56)d=0
      break outer
     }
    }
   }
   if(!d){narrow=true;continue}
  }
  edges.push({...t,d})
 }
 if(!edges.length)return
 const edge=edges[0]
 const old=heritage&&edge.w<=25&&max(xmax-xmin,zmax-zmin)<59
 if(old)edges.length=1
 const wood=old&&/Koon Seng|Blair Road|Everton Road|Spottiswoode/.test(street)&&!names.length
 const cuts=old?lotEdges(edge,b.conserved):[-edge.w/2,edge.w/2]
 const titleSource=b.market?.[0]||sg.name
 const title=titleSource&&titleSource.length<=48&&!/^\d+$/.test(titleSource)&&!names.some(p=>p[0]===titleSource)?titleSource:''
 const business=street&&!crossStreet.includes(edge)&&road.name===street?shopPanels(edge,names,cuts):[]
 if(!old&&!home&&!carpark&&kind!==2&&!business.length&&!title&&kind!==4)return
 let clr=0
 if(/^#[a-f0-9]{6}$/i.test(sg.colour))clr=parseInt(sg.colour.slice(1),16)
 return {edges,street,business,cuts,finish,old,wood,home,title,clr,retailPodium,carpark}
}
export function streetDetails(b){
 const [kind,ht,base]=b,hide=b[7],sg=b.sg||{}
 if(hide||base||ht<39||kind===3&&sg.type!=='parking'||excluded.test(sg.type))return
 let data=premises.get(b)
 if(data===undefined){data=frontage(b)||null;premises.set(b,data)}
 return data
}

// One footprint for the visible tiles, low step and pillars. The wall may
// be on the next spatial tile even when the player is standing on the lip.
export const tileHeight=.078
export const rowDepth=e=>min(e.d,1.58)
export const rowPost=(w,cut)=>clamp(cut,-w/2+.166,w/2-.166)
const blocksAt=(x,z)=>db.solids.get(key(Math.floor(x/cellSize),Math.floor(z/cellSize)))
const clear=(x,z)=>!coachPath(x,z,.22)&&!inBlock(x,z)&&!nearTraffic(x,z,.03)
export const rowJoin=e=>arcadeJoin(e,blocksAt,streetDetails,clear)
const rows=new WeakMap()
function rowCandidates(blocks){
 let list=rows.get(blocks)
 if(!list)rows.set(blocks,list=blocks.filter(b=>b[1]>=57&&b[1]<=165&&!b[2]&&!b[7]))
 return list
}
export function arcadeGrade(x,z){
 const leftTile=Math.floor((x-1.58)/cellSize),rightTile=Math.floor((x+1.58)/cellSize)
 const topTile=Math.floor((z-1.58)/cellSize),bottomTile=Math.floor((z+1.58)/cellSize)
 let y
 for(let ix=leftTile;ix<=rightTile;ix++){
  for(let iz=topTile;iz<=bottomTile;iz++){
   const blocks=db.solids.get(key(ix,iz))
   if(!blocks)continue
   for(const b of rowCandidates(blocks)){
    const {left,right,top,bottom}=b.bounds
    if(x<left-1.58||x>right+1.58||z<top-1.58||z>bottom+1.58)continue
    const data=streetDetails(b)
    if(!data?.old||data.wood)continue
    const e=data.edges[0],depth=rowDepth(e),[u,v]=wallCoords(e,x,z)
    if(v< -1e-7||v>depth+1e-7||u< -e.w/2-1e-7)continue
    if(u>e.w/2+1e-7){
     if(u<=e.w/2+depth&&onJoin(rowJoin(e),u-e.w/2,v))y=tileHeight
     continue
    }
    if(depth>=1.18&&abs(v-depth+.187)<.155&&data.cuts.some(k=>abs(rowPost(e.w,k)-u)<.167))return false
    y=tileHeight
   }
  }
 }
 return y
}
