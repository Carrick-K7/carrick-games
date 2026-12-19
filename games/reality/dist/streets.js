// Source geometry stays in geodata.js. Profiles below are simulation decisions,
// not surveyed kerb widths. Never apply a street-wide rule to a slip road.
import {segments,project} from './geometry.js'
const {hypot,min,max,abs,ceil}=Math
const jihua=new Set([727096116,727096128,948167841,948167911,727096123,727096126,388700757,727096114])
// Only whole mainline ways inside the Yanan–Bell project. Ways that run
// past the project boundaries and short tagged junctions keep the base data.
const wuhe=new Set([617632892,617632893,776892279,1229880325,1229880328,
 1268709978,1268709980,1268709981,1268709984,1268709995,1268709998,
 1268710001,1468770632,177399864,392827367,727096122,727096124,
 776892277,776892281,776892282,948167907,948167909,948167910,1193504505,1193504507])
const bell=new Set([495446980,948167850,948167853,948167857,948167876,948167880,948167882,948167887,948167888])
const ring=new Set([534700477,534700529])
const sameWay=new Set([1068798214,1463915895,727096104])
const entrance=new Set([948167854,948167840,727096115,948167830,948167839])
const corridor=new Set(['坂雪岗大道','环城东路','环城路','雪岗北路','居里夫人大道','布龙路','贝尔路','稼先路','五和大道','吉华路','冲之大道','永香路','龙颈坳路','雅园路'])
export const roadLabel=(w,x)=>ring.has(w.id)&&x>=-410?'环城北路':w.n
function profile(w){
 if(w.deck||!w.o||w.k!=='primary')return
 // Shenzhen News, 2020-04-16 and 2020-05-26. Mainline sections only.
 let l=0,source='section'
 if(w.n==='坂雪岗大道'&&![52220029,948167831,1463853515].includes(w.id)){
  if(entrance.has(w.id)&&w.tag){l=w.l;source='tag'}
  else l=3
 }else if(jihua.has(w.id)||ring.has(w.id)||wuhe.has(w.id))l=3
 else if(bell.has(w.id)||w.n==='布龙路')l=4
 else if(sameWay.has(w.id)||w.n==='环城东路'&&w.l===3){
  l=3;source=w.tag?'tag':'paired'
 }else return
 // A 3.5 m mixed outer lane, 3.25 m inner lanes and two 15 cm edge bands.
 w.profile=source
 if(w.tag&&l!==w.l)w.mappedLanes=w.l
 w.l=l;w.w=((l-1)*3.25+3.50+.30)/2
}
export function laneBoundary(w,i){
 if(!w.profile||!i||i===w.l)return (2*i/w.l-1)*w.w
 return -w.w+.15+3.25*i
}
export function laneCenter(w,i){
 if(!w.profile)return (2*(i+.5)/w.l-1)*w.w
 return laneBoundary(w,i+1)-(i===w.l-1?1.9:1.625)
}
// Short, bounded Hermite spans: interpolate every original junction and centreline
// point, easing only the heading between them. No rounding across side roads.
function detail(p){
 const dirs=segments(p)
 if(dirs.length!==p.length-1||p.length<3)return p
 const out=[p[0]]
 function slope(q,t){
  if(!t||q.u*t.u+q.v*t.v<.87)return 0
  const k=min(1,2*min(t.l,q.l)/(t.l+q.l))
  return (q.u*t.v-q.v*t.u)/(1+t.u*q.u+t.v*q.v)*k
 }
 for(let i=0;i<dirs.length;i++){
  const q=dirs[i],a=slope(q,dirs[i-1]),b=slope(q,dirs[i+1])
  const n=abs(a)+abs(b)<.009?1:ceil(q.l/6)
  const scale=min(1,3.2/(q.l*max(abs(a),abs(b))||1))
  for(let j=1;j<n;j++){
   const t=j/n,d=q.l*t*(1-t)*((1-t)*a-t*b)*scale
   out.push([q.x+q.u*q.l*t-q.v*d,q.z+q.v*q.l*t+q.u*d])
  }
  out.push(p[i+1])
 }
 return out
}
const key=p=>p[0]+','+p[1]
// Tangent arcs for isolated bends in a connector, never across graph nodes.
function connector(p,used){
 const out=[p[0]]
 for(let i=1;i<p.length-1;i++){
  const b=p[i],a=p[i-1],c=p[i+1]
  if(used.get(key(b))>1){out.push(b);continue}
  const u=hypot(a[0]-b[0],a[1]-b[1]),v=hypot(c[0]-b[0],c[1]-b[1])
  if(min(u,v)<2){out.push(b);continue}
  const l=min(u*.46,v*.46,11)
  for(let j=0;j<=4;j++){
   const t=j/4
   out.push(b.map((x,k)=>x+l*((1-t)**2*(a[k]-x)/u+t*t*(c[k]-x)/v)))
  }
 }
 out.push(p.at(-1))
 return out
}
// South of Jihua, two long, nearly straight Wuhe ways cut into the
// west frontage (1450163646–55). Fit both ribbons into the available
// corridor; tie the joining slip to the same endpoint. Do not move the
// Jihua junction, the signal control point or the Changfa junction.
const wuheFit=new Set([177399864,776892281,948167907,727096120])
function fitWuhe(w){
 const ease=t=>t<0?0:t>1?1:t*t*(3-2*t)
 const out=[w.p[0]]
 for(const q of segments(w.p)){
  const n=Math.max(q.z,q.z1)>-640&&Math.min(q.z,q.z1)<-351.5?Math.ceil(q.l/6):1
  for(let j=1;j<=n;j++)out.push(j===n?[q.x1,q.z1]:[q.x+q.u*q.l*j/n,q.z+q.v*q.l*j/n])
 }
 return out.map(([x,z])=>{
  const east=w.id===776892281
  const taper=east?ease((z+624.8)/31):ease((z+638)/53)
  const shift=(east?2.95:2.08)*taper*(1-.73*ease((z+552)/49))*(1-ease((z+372)/20))
  return [x+shift,z]
 })
}
export function profileRoads(roads){
 const used=new Map(),groups=new Map()
 for(const w of roads){
  for(const p of w.p)used.set(key(p),(used.get(key(p))||0)+1)
 }
 for(const w of roads){
  profile(w)
  if(!w.deck&&w.k==='primary_link'&&w.o&&w.l===1&&w.p.length>2)w.p=connector(w.p,used)
  else if(!w.deck&&corridor.has(w.n))w.p=detail(w.p)
  if(!w.profile)continue
  if(!groups.has(w.n))groups.set(w.n,[])
  for(const q of segments(w.p))groups.get(w.n).push({...q,way:w})
 }
 for(const w of roads)if(wuheFit.has(w.id))w.p=fitWuhe(w)
 // Correct small overlaps of paired road ribbons symmetrically. Keep intersections,
 // signal nodes and endpoints fixed. All tests refer to the unshifted neighbour.
 for(const w of roads)if(w.profile&&!wuheFit.has(w.id)){
  let ss=segments(w.p)
  if(ss.length!==w.p.length-1)continue
  const group=groups.get(w.n)
  w.p=w.p.map((p,i)=>{
   if(!i||i===ss.length||used.get(key(p))>1)return p
   const [x,z]=p,q=ss[i]
   let shift=0
   for(const t of group){
    if(t.way===w||q.u*t.u+q.v*t.v>-.973||abs(x-t.x)>t.l+16||abs(z-t.z)>t.l+16)continue
    const at=project(t,x,z),dx=t.x+at*t.u-x,dz=t.z+at*t.v-z
    if(dx*q.v-dz*q.u<6)continue
    shift=max(shift,(w.w+t.way.w+.24-hypot(dx,dz))/2)
   }
   if(!shift)return p
   const d=min(.96,shift,.14*q.l,.14*ss[i-1].l)
   return [x-q.v*d,z+q.u*d]
  })
 }
}

// Circular kerb returns on level, connected junctions only. Build polygon once
// and use it in the renderer, map, tyre surface and roadside object exclusion.
export function junctionCorners(roads){
 const joins=new Map(),corners=[]
 for(const w of roads)if(!w.deck&&!w.restricted&&['primary','secondary','tertiary','residential','unclassified'].includes(w.k)){
  for(const q of w.seg)for(const sign of [1,-1]){
   const x=sign>0?q.x:q.x1,z=sign>0?q.z:q.z1,k=key([x,z])
   if(!joins.has(k))joins.set(k,[])
   joins.get(k).push({x,z,a:Math.atan2(q.v*sign,q.u*sign),w})
  }
 }
 for(const arms of joins.values()){
  if(arms.length<3||!arms.some(v=>corridor.has(v.w.n)))continue
  arms.sort((a,b)=>a.a-b.a)
  for(let j=0;j<arms.length;j++){
   const {a,x,z,w}=arms[j],b=arms[(j+1)%arms.length]
   if(w.n===b.w.n||w.w<2.6||b.w.w<2.6)continue
   const t=(b.a-a+2*Math.PI)%(2*Math.PI)
   if(t<.87||t>2.39)continue
   const sa=Math.sin(a),ca=Math.cos(a),r=min(8,min(w.w,b.w.w)*2.25,8.8*Math.tan(t/2))
   const d=(b.w.w+w.w*Math.cos(t))/Math.sin(t)+r/Math.tan(t/2)
   const cx=x+ca*d-sa*(w.w+r),cz=z+sa*d+ca*(w.w+r)
   const p=[[x,z]]
   for(let i=0;i<=10;i++){
    const u=a-Math.PI/2-(Math.PI-t)*i/10
    p.push([cx+r*Math.cos(u),cz+r*Math.sin(u)])
   }
   corners.push({p,cx,cz,r})
  }
 }
 return corners
}
