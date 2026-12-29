// Estimated swing clearance for surveyed-in-game bus links. Lane counts
// often change halfway through a taper, and OSM widths don't include the
// widened pavement around a turn. Keep the original centreline and stop pins.
import {busTrip,db,point,nearby,junctionKey} from './sg-net.js'
import {terminal} from './sg-terminals.js'
import {nanyangFlare} from './sg-ntu-turns.js'
import {bayWidth} from './sg-pioneer-bays.js'
const {abs,floor,max,min,hypot}=Math
const cells=new Map(),key=(x,z)=>floor(x/12)+65536*floor(z/12)
let profiles=new WeakMap()
// Only sample each shared section once. Retain the empty run from Gali
// Batu, including the turn back onto the other side of Woodlands Road.
const sections=new Map([
 ['75/0',['44989',0,'44069',70]],
 ['75/1',['43991',70,'43991',0]],
 ['5/1',['50051',18,'52071',18]],
 ['129/1',['50169',18,'52071',18]],
 ['130/1',['50169',18,'51021',18]],
 ['851/1',['01112',18,'07531',18,'50051',18,'51021',18]],
 ['21/0',['52049',10,'52119',15]],
 // Each distinct path from the previous stop protects its turn into
 // Boon Lay. The 79 continues past B4 rather than finishing there.
 ['79/0',['22491',12,'22499',12]],
 ['179A/0',['27261',12,'22009',0]],
 ['192/1',['22259',12,'22009',0]],
 ['181/1',['22449',12,'22009',0]],
 ['241/0',['22509',12,'22009',0]],
 // The Kranji Loop right turn, the last bend of the return and the
 // counterflow through Bukit Purmei use the same measured swept width.
 ['925A/0',['49111',24,'49259',35]],
 ['925/1',['49251',25,'49119',25]],
 ['123/0',['14389',28,'14381',45]],
 ['647/0',['28229',440,'28229',55]],
 ['174e/0',['06029',52,'06029',48]],
 ['36/0',['02159',65,'02159',55]],
 ['676/0',['63059',43,'63059',48,'03501',40,'03501',52]],
 ['95/0',['18309',50,'18309',50]],
 ['123/1',['09059',62,'09059',50,'06159',48,'06159',51]],
 ['169A/0',['46271',62,'46271',64]],
 ['668/1',['54299',65,'54299',45]],
 ['960e/1',['46499',70,'46499',75]],
 ['502/0',['09048',60,'09048',48]],
 ['32/1',['11379',0,'11189',25]],
 ['74/0',['11389',35,'11379',0]],
 ['74/1',['11379',0,'11381',38]],
 ['502A/0',['22609',0,'22191',37]],
 ['185/1',['22199',40,'22609',0]],
 ['48/0',['84299',0,'84431',39,'01541',18,'07531',18]],
 ['48/1',['84439',40,'84299',0]]
])

const woodStop=id=>id==='46008'||id==='46009'
export function prepareBusway(){
 cells.clear()
 profiles=new WeakMap()
 if(!db.links)return
 const segments=new Set(),sampled=new Set()
 for(const line of db.lines){
  const section=sections.get(line[0]+'/'+line[1])
  const full=line[0]==='179'||line[0]==='199'
  if(!section&&!full&&!line[3].some(id=>terminal(id)||woodStop(id)))continue
  const trip=busTrip(line)
  if(!trip)continue
  if(full)sample(trip,0,trip.total)
  for(let i=0;i<(section?.length||0);i+=4){
   const first=trip.list.find(p=>p.id===section[i]),last=trip.list.find(p=>p.id===section[i+2]&&p.d>=first?.d)
   if(first&&last)sample(trip,first.d-section[i+1],last.d+section[i+3])
  }
  // Each direction of a loop may have a different entrance. Include a
  // common section once even when many services share the same stand.
  for(let i=1;i<trip.list.length;i++){
   const a=trip.list[i-1],b=trip.list[i]
   // Protect the approach to each Woodlands portal. Bus bays and
   // turns in the underground hall do not occupy the street overhead.
   const leaving=woodStop(a.id)
   if(leaving||woodStop(b.id)){
    const grade=trip.wood.find(([start,end])=>leaving?start===a.d:end===b.d)
    const key='B1/'+a.id+'/'+b.id
    if(grade&&!sampled.has(key)){
     sampled.add(key)
     sample(trip,leaving?grade[1]-16:a.d,leaving?b.d:grade[0]+16,true)
    }
    continue
   }
   if(!a.stand&&!b.stand)continue
   const key=[a.stand?.key||a.id,b.stand?.key||b.id,Math.round(10*(b.d-a.d))].join('-')
   if(sampled.has(key))continue
   sampled.add(key)
   sample(trip,a.d-20,b.d+20)
  }
 }
 prepareShoulders(segments)
 function sample(trip,from,to,exact=false){
  const start=max(0,exact?from:floor(from/100)*100),end=min(trip.total,to)
  let tile=start
  for(let next=start;next<end+1.25;next+=1.25){
   const d=min(next,end)
   const p=point(trip.seg,d),ahead=point(trip.seg,d+5.1),back=point(trip.seg,d-4.7)
   if(next>=tile){
    nearby(p.x,p.z,t=>{for(const s of t.r)segments.add(s)},1)
    tile+=100
   }
   // The coach is centred on its last stop. Clamping just the forward
   // axle would leave the final metre out of the pier clearance test.
   const half=min(d,trip.total-d,4.9)
   const a=point(trip.seg,d+half),b=point(trip.seg,d-half)
   const x=p.x*.61+(a.x+b.x)*.195,z=p.z*.61+(a.z+b.z)*.195
   const length=hypot(ahead.x-back.x,ahead.z-back.z)
   if(length<.01)continue
   const u=(ahead.x-back.x)/length,v=(ahead.z-back.z)/length
   const pose={x,z,u,v}
   for(let i=floor((x-10)/12);i<=floor((x+10)/12);i++)
    for(let j=floor((z-10)/12);j<=floor((z+10)/12);j++){
     const id=i+j*65536
     if(!cells.has(id))cells.set(id,[])
     cells.get(id).push(pose)
    }
  }
 }
}

// Includes forward mirrors. Used for uprights, the entire face of a sign
// and the outer edge of an approaching shelter, never just its centre.
export function coachPath(x,z,pad=0){
 const list=cells.get(key(x,z))
 if(!list)return false
 for(const p of list){
  const dx=x-p.x,dz=z-p.z
  if(abs(dx*p.v-dz*p.u)<1.91+pad&&abs(dx*p.u+dz*p.v)<6.82+pad)return true
 }
 return false
}

// Project tyre positions onto the outward normal. The triangular falloff
// tapers the extra asphalt over the approach to a narrow lane or a bend.
function shoulder(x,z,nx,nz){
 const list=cells.get(key(x,z))
 if(!list)return 0
 let out=0
 for(const p of list){
  const dx=p.x-x,dz=p.z-z,across=p.u*nx+p.v*nz,along=p.u*nz-p.v*nx
  if(abs(along)<.57)continue
  const offset=dx*nx+dz*nz,station=dx*nz-dz*nx
  // Do not join parallel carriageways across a median.
  if(offset>1.7||offset< -5.7)continue
  for(const d of [-3.5,3.4]){
   const clearance=offset+d*across+abs(along)*1.63
   out=max(out,clearance-max(0,abs(station+d*along)-1.35)*.39)
  }
 }
 return min(3.35,out)
}

// Join the samples on both sides of each segment before any tile is drawn.
// Otherwise an isolated tight turn widens an entire 150 m section, with a
// step at the following tile. Curbs, stripes and pavements share the profile.
function prepareShoulders(segments){
 const ends=new Map(),sections=[]
 const connect=(x,z,side,index)=>{
  const id=Math.round(x*10)+1e6*Math.round(z*10)
  if(!ends.has(id))ends.set(id,[])
  ends.get(id).push({side,index})
 }
 for(const s of segments){
  const [id,x,z,u,v,len,sy,ey,,m0,m1]=s,way=db.roads[id]
  if(way[0]>6||sy<0||ey<0||sy+ey>.07)continue
  const w=way[1]*.05,n=Math.ceil(len/1.8),step=len/n
  // Discard distant sections before creating sample arrays.
  let near=false
  for(let i=0;i<=n&&!near;i++){
   const cx=x+u*i*step,cz=z+v*i*step
   near=cells.has(key(cx+v*w,cz-u*w))||cells.has(key(cx-v*w,cz+u*w))
  }
  if(!near)continue
  for(const d of [-1,1]){
   const nx=-v*d,nz=u*d,offsets=new Float32Array(n+1)
   for(let i=0;i<=n;i++){
    const a=i*step,cx=x+u*a,cz=z+v*a
    const bend=(m0*(n-i)+m1*i)/n
    const shift=min(.48*len,max(-.48*len,d*w*bend))
    // Jurong West St 63 opens from two lanes into three, then
    // the left-hand slip takes one lane away. The measured half
    // widths are 3.25 and 4.9 m. Taper both verges into the fork.
    // The 179 approach at 900 m also gains a lane. Carry the verge to
    // the next 9.8 m ribbon, retaining any wider swept coach profile.
    const flare=id===93256?max(0,1-(way[7]-s[8]-a)/24):0
    const taper=flare?1.65*flare*flare*(3-2*flare):
     id===11955?1.65*max(0,1-(way[7]-s[8]-a)/34):
     id===105688?1.65*max(0,1-(s[8]+a)/(d>0?28:7)):0
    offsets[i]=max(taper,d<0?bayWidth(id,cx+shift*u,cz+shift*v,nx,nz,w):0,nanyangFlare(cx,cz,-u*d,-v*d,id),
     shoulder(cx+w*nx+shift*u,cz+w*nz+shift*v,nx,nz))
   }
   const side={s,d,w,nx,nz,step,offsets}
   sections.push(side)
   connect(x,z,side,0);connect(x+len*u,z+len*v,side,n)
  }
 }
 // Limit the taper to 18 cm per metre. Propagate over short consecutive
 // segments, including OSM way boundaries with matching tangent and width.
 for(let pass=0;pass<12;pass++){
  for(const {offsets:a,step} of sections){
   for(let i=1;i<a.length;i++)a[i]=max(a[i],a[i-1]-.18*step)
   for(let i=a.length-2;i>=0;i--)a[i]=max(a[i],a[i+1]-.18*step)
  }
  let changed=false
  for(const group of ends.values())for(const {side:p,index:i} of group){
   if(p.offsets[i]<.001)continue
   for(const {side:q,index:j} of group){
    if(p===q||abs(p.w-q.w)>.06||p.nx*q.nx+p.nz*q.nz<.76)continue
    if(q.offsets[j]<p.offsets[i]){
     q.offsets[j]=p.offsets[i]
     changed=true
    }
   }
  }
  if(!changed)break
 }
 // A change in width at a bend leaves a wedge between two square-ended
 // ways. Join only consecutive sections of the same street at a shared
 // OSM node. Never bridge a median or an unrelated crossing.
 for(const group of ends.values())for(const {side:p,index:i} of group){
  if(!i||p.s[10]||p.s[8]+p.s[5]<db.roads[p.s[0]][7]-.01)continue
  const w=db.roads[p.s[0]]
  if(!w[4])continue
  for(const {side:q,index:j} of group){
   if(j||q.s[8]>.01||p.d!==q.d||q.s[0]===p.s[0]||p.nx*q.nx+p.nz*q.nz<.76)continue
   const next=db.roads[q.s[0]]
   if(w[4]!==next[4]||junctionKey(w,w[5].length-2)!==junctionKey(next,0))continue
   const r=q.w+q.offsets[0]
   p.corner=[q.s[1]+q.nx*r,q.s[2]+q.nz*r]
   break
  }
 }
 for(const side of sections){
  if(!side.corner&&!side.offsets.some(n=>n>.001))continue
  if(!profiles.has(side.s))profiles.set(side.s,{})
  profiles.get(side.s)[side.d]=side
 }
}

export const shoulderProfile=(s,d)=>profiles.get(s)?.[d]
export function widening(profile,a){
 if(!profile)return 0
 const {offsets,step}=profile
 const t=min(offsets.length-1,max(0,a/step)),i=min(offsets.length-2,floor(t))
 return profile.d*(offsets[i]+(offsets[i+1]-offsets[i])*(t-i))
}
