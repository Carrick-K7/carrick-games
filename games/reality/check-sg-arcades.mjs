// M060. Walk complete chains in both directions. Compare the pre-upload
// facade mesh with the player's collision and height queries.
import assert from 'node:assert/strict'
import {db} from './qa/service-check.mjs'
import {floorOf,nearby,dry,inBlock} from './dist/sg-net.js'
import {onWall,wallCoords} from './dist/sg-frontage.js'
import {groundAt} from './dist/sg-relief.js'
const {prepareBusway,coachPath}=await import('./dist/sg-busway.js')
const {streetDetails,streetFacade,prepareStreets}=await import('./dist/sg-streets.js')
const {walkStep}=await import('./dist/sg-walk.js')
const {model}=await import('./dist/geo.js')
const {setCollector}=await import('./dist/render.js')
prepareBusway()
prepareStreets()
setCollector(batch=>batch)

const {min,max,abs,ceil,hypot,floor,atan2}=Math
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const near=(a,b)=>abs(a-b)<.001
const rows=[],grid=new Map,roads=new Map
const key=(x,z)=>floor(x/8)+65536*floor(z/8)
const conserved={rows:0,wide:0,wideShared:0,doors:0}
const totals={wide:0,narrow:0,timber:0,units:0,doors:0,shopSteps:0,shopLips:0,withPosts:0,columns:0,split:0,shared:0,bends:0,offsets:0,
 corners:0,chains:0,linked:0,longest:0,approaches:0,lipOnly:0,joins:0,seams:0,fanSamples:0,steps:0,up:0,down:0,maxRise:0}

// Inspect triangles in the wall's own coordinates, including all nearby posts
// at body height. Keep the visual profile independent of arcadeGrade.
for(const [i,b]of db.blocks.entries()){
 if(b[1]<57||b[1]>165)continue
 const f=streetDetails(b)
 if(!f?.old)continue
 if(f.wood){totals.timber++;continue}
 const e=f.edges[0],w=e.w/2,h=b[1]*.1,cut=floorOf(b),d=min(1.58,e.d)
 assert(!b.terminalRoof&&(!cut||cut.ceiling<h),i+' hidden facade')
 const mesh=model(()=>streetFacade(b)),walls=[],entries=[],columns=[],upper=[],tiles=[],roof=[],fans=[]
 for(const v of mesh.values())for(let j=0;j<v.length;j+=24){
  let l=Infinity,r=-Infinity,z=Infinity,Z=-Infinity,y=Infinity,Y=-Infinity
  for(let k=j;k<j+24;k+=8){
   const [a,d]=wallCoords(e,v[k],v[k+2])
   l=min(l,a);r=max(r,a);z=min(z,d);Z=max(Z,d)
   y=min(y,v[k+1]);Y=max(Y,v[k+1])
  }
  if(y<=1.95&&Y>=.25)walls.push({l,r,z,Z})
  if(y===Y&&near(y,.078)){
   if(near(l,-w)&&near(r,w))tiles.push({z,Z})
   else fans.push([0,8,16].map(k=>wallCoords(e,v[j+k],v[j+k+2])))
  }
  if(near(z,.068)&&near(Z,.068)&&near(y,3.65)&&near(v[j+9],Y))upper.push({l,r,Y})
  if(near(z,.129)&&near(Z,.129)&&near(y,.09)&&near(Y,2.41)&&near(v[j+9],Y)){
   assert(f.business.some(p=>l>p.x-p.span/2&&r<p.x+p.span/2),i+' door beyond panel')
   entries.push((l+r)/2)
  }
  // Use a single upper edge of each pillar's front face.
  if(near(y,.02)&&near(Y,3.06)&&near(v[j+9],Y)&&near(r-l,.334)&&near(z,d-.0325)&&near(Z,z)){
   columns.push((l+r)/2)
  }
  if(near(Y,h+.44))roof.push({l,r,y})
 }
 assert.equal(tiles.length,2,i+' floor')
 assert.equal(columns.length,d>=1.18?f.cuts.length:0,i+' columns')
 assert(tiles.every(t=>near(t.z,0)&&near(t.Z,d)),i+' tiled span')
 assert(fans.length<=1,i+' repeated join')
 totals.joins+=fans.length
 assert(roof.some(t=>near(t.l,-w)&&near(t.r,w)&&near(t.y,h-.04)),i+' eaves')
 upper.sort((a,b)=>a.l-b.l)
 assert.equal(upper.length,f.cuts.length-1,i+' bays')
 for(const [j,t]of upper.entries()){
  assert(near(t.l,f.cuts[j])&&near(t.r,f.cuts[j+1])&&near(t.Y,h-.06),i+' bay '+j)
 }
 totals[d>1.3?'wide':'narrow']++
 totals.units+=upper.length
 if(upper.length>1)totals.split++
 if(b.conserved){
  conserved.rows++
  conserved.doors+=e.doors.length
  if(d>1.3)conserved.wide++
 }
 // On a very narrow strip, follow the pavement immediately outside it.
 const row={i,e,w,d,walls,entries,columns,upper,fan:fans[0],conserved:!!b.conserved,
  l:onWall(e,-w,0),r:onWall(e,w,0),lane:min(.58,max(.48,d-.05),d+.22)}
 rows.push(row)
 for(let a=floor((min(row.l.x,row.r.x)-2)/8);a<=floor((max(row.l.x,row.r.x)+2)/8);a++){
  for(let b=floor((min(row.l.z,row.r.z)-2)/8);b<=floor((max(row.l.z,row.r.z)+2)/8);b++){
   const k=a+65536*b
   if(!grid.has(k))grid.set(k,[])
   grid.get(k).push(row)
  }
 }
}

// Include all carriageways on this level. The nearest line can be a
// footpath, so it cannot rule out an overlapping lane on its own.
function laneAt(x,z){
 const k=key(x,z)
 if(!roads.has(k)){
  const list=[]
  nearby(x,z,o=>{
   for(const s of o.r){
    const [id,a,b,u,v,len,lo,hi]=s,w=db.roads[id]
    if(w[0]>6||min(lo,hi)>2.2||max(lo,hi)<-2.2)continue
    const along=min(len,max(0,(x-a)*u+(z-b)*v))
    // 12 m covers this entire 8 m square and the 22 cm buffer.
    if((x-a-u*along)**2+(z-b-v*along)**2<=(w[1]*.05+12)**2)list.push(s)
   }
  })
  roads.set(k,list)
 }
 for(const [id,a,b,u,v,len,lo,hi] of roads.get(k)){
  const d=min(len,max(0,(x-a)*u+(z-b)*v))
  if(abs(lo+(hi-lo)*d/len)<2.2&&(x-a-u*d)**2+(z-b-v*d)**2<(db.roads[id][1]*.05+.22)**2)return true
 }
}
function triangle(points,a,d){
 return points.every(([u,v],j)=>{
  const [s,t]=points[(j+1)%3]
  return (s-u)*(d-v)-(t-v)*(a-u)>=-1e-8
 })
}
function surface(x,z){
 let height=0
 for(const row of grid.get(key(x,z))||[]){
  const [a,d]=wallCoords(row.e,x,z)
  const onTile=abs(a)<=row.w+1e-7&&d>=-1e-7&&d<=row.d+1e-7
  if(onTile||row.fan&&triangle(row.fan,a,d))height=.078
  for(const q of row.walls){
   if(a<q.l-.22||a>q.r+.22||d<q.z-.22||d>q.Z+.22)continue
   if(max(q.l-a,0,a-q.r)**2+max(q.z-d,0,d-q.Z)**2<.22**2)assert.fail('Facade '+row.i+' at '+[x,z])
  }
 }
 return height
}
function walk(path,seam=false){
 // A fresh foot only at the origin, then turn around without resetting
 // position or eye height. 5.4 m/s at 60 Hz gives at most 9 cm per step.
 const foot={...path[0],y:1.67}
 let prev,transitions=0
 for(const p of path.concat(path.slice(0,-1).reverse())){
  const n=seam&&dist(foot,p)>0?24:max(1,ceil(dist(foot,p)/.09)),a=foot.x,b=foot.z
  for(let j=1;j<=n;j++){
   const x=a+(p.x-a)*j/n,z=b+(p.z-b)*j/n
   if(!dry(x,z)||laneAt(x,z)||coachPath(x,z,.22))assert.fail('Unsafe at '+[x,z])
   const tile=surface(x,z)
   if(seam&&!tile)assert.fail('Missing floor between shops at '+[x,z])
   if(!walkStep(foot,x,z)||!near(foot.x,x)||!near(foot.z,z))assert.fail('Blocked at '+[x,z])
   if(!near(foot.y,1.67+tile))assert.fail('Foot height '+foot.y+' vs '+(1.67+tile)+' at '+[x,z])
   const h=foot.y+groundAt(x,z)
   if(prev!=null){
    const delta=h-prev
    totals.maxRise=max(totals.maxRise,abs(delta))
    if(abs(delta)>.079)assert.fail('Step '+delta+' at '+[x,z])
    if(abs(delta)>.07){totals[delta>0?'up':'down']++;transitions++}
   }
   prev=h;totals.steps++
  }
 }
 return transitions
}

// A straight line between offset doors may cut a column or a party wall.
// Where a whole bay is set back, leave the first row between pillars,
// walk outside the outermost posts, then approach the next bay head-on.
function align(t,s,u,v,clearance){
 const p=onWall(t.e,u,v)
 if(clearance==null)return p
 const [,depth]=wallCoords(s.e,p.x,p.z)
 const dot=t.e.u*s.e.u+t.e.v*s.e.v
 return onWall(t.e,u,v+max(0,(clearance-depth)/dot))
}
function around(a,b){
 const x=a.w-.78,y=.78-b.w,posts=min(a.d,b.d)>=1.18
 return [onWall(a.e,x,a.lane),align(a,b,x,a.d+.24,posts?b.d+.24:null),
  align(b,a,y,b.d+.24,posts?a.d+.24:null),onWall(b.e,y,b.lane)]
}
for(const a of rows)for(const b of grid.get(key(a.r.x,a.r.z))){
 if(a===b||abs(a.r.x-b.l.x)>1.58)continue
 const gap=dist(a.r,b.l)
 if(gap>1.58)continue
 if(gap<=.01&&a.conserved&&b.conserved&&min(a.d,b.d)>1.3)conserved.wideShared++
 assert(!a.next&&!b.prev,'Ambiguous ends '+[a.i,b.i])
 const angle=abs(atan2(a.e.u*b.e.v-a.e.v*b.e.u,a.e.u*b.e.u+a.e.v*b.e.v)*180/Math.PI)
 if(angle>15)totals.corners++
 const [,offset]=wallCoords(a.e,b.l.x,b.l.z)
 if(abs(offset)>1&&angle<45){
  a.join=around(a,b)
  totals.offsets++
 }else{
  // Stay inside the shallower lip until both shops meet.
  const inset=gap<=.01&&min(a.d,b.d)>.48?min(a.lane,b.lane):null
  a.join=[onWall(a.e,a.w-.34,inset??a.lane)]
  if(gap>.01){
   // At a shallow setback, do not cut the corner of the next wall.
   const shallow=max(a.d,b.d)<1.18&&angle<45
   a.join.push(align(a,b,a.w,a.lane,shallow?b.lane:null),align(b,a,-b.w,b.lane,shallow?a.lane:null))
  }
  a.join.push(onWall(b.e,.34-b.w,inset??b.lane))
  totals[gap>.01?'bends':'shared']++
  // Include the exact midpoint. An ordinary stride can skip a small
  // crack and conceal the one-frame drop in eye height.
  if(inset!=null){walk(a.join,true);totals.seams++}
 }
 a.next=b;b.prev=a
}
let visited=0
for(const row of rows){
 const {i,e,d,w,lane}=row
 if(row.fan){
  const [[u,v],[U,V],[s,t]]=row.fan
  const n=ceil(8*max(hypot(U-u,V-v),hypot(s-u,t-v),hypot(U-s,V-t)))
  for(let j=0;j<=n;j++)for(let k=0;k<=j;k++){
   const {x,z}=onWall(e,u+((U-u)*k+(s-u)*(j-k))/n,v+((V-v)*k+(t-v)*(j-k))/n)
   if(!dry(x,z)||laneAt(x,z)||coachPath(x,z,.22)||(j>0&&inBlock(x,z)))assert.fail('Unsafe tile '+i)
   totals.fanSamples++
  }
 }
 if(!row.prev){
  let t=row,length=1
  const points=[onWall(e,.34-w,lane)]
  while(t.next){points.push(...t.join);t=t.next;length++}
  points.push(onWall(t.e,t.w-.34,t.lane))
  walk(points)
  visited+=length
  if(length>1){
   totals.chains++;totals.linked+=length;totals.longest=max(totals.longest,length)
  }
 }
 function approach(u){
  // Keep a 22 cm radius clear of the actual jamb or glass, whichever
  // projects further at this position. A narrow lip may have no such pad.
  let stand=.36
  for(const q of row.walls)if(q.Z<.25&&q.l-.22<=u&&q.r+.22>=u)stand=max(stand,q.Z+.23)
  if(d<=stand){
   // The lip alone is too narrow. Approach the bay on the pavement
   // without treating the thin strip as a separate place to stand.
   walk([onWall(e,u-.35,lane),onWall(e,u,lane),onWall(e,u,stand)])
   return false
  }
  const n=walk([onWall(e,u,stand),onWall(e,u,d+.22)])
  assert.equal(n,2,i+' step at '+u)
  return true
 }
 for(const {l,r}of row.upper)totals[approach((l+r)/2)?'approaches':'lipOnly']++
 // A shop panel may be off-centre relative to the conserved plot.
 for(const u of row.entries){
  if(e.doors.some(door=>near(door.along,u)))continue
  totals[approach(u)?'shopSteps':'shopLips']++
 }
 for(const door of e.doors){
  assert(approach(door.along),i+' unreachable mapped entrance')
  totals.doors++
 }
 if(row.columns.length)totals.withPosts++
 for(const u of row.columns){
  // A 17 cm move into the post must fail without advancing the player.
  const p=onWall(e,u,d-.19),foot={...onWall(e,u,d-.36),y:1.748}
  const before={...foot}
  assert(!walkStep(foot,p.x,p.z),i+' crossed a post')
  assert.deepEqual(foot,before)
  totals.columns++
 }
}
assert.equal(visited,rows.length,'Untraced loops')
console.log('Singapore shop rows',totals,'with conservation data',conserved)
// The pre-change 39138f7c baseline already has 2,614 wide tiled rows,
// 1,826 pairs with a common endpoint, and four mapped entrances.
assert(conserved.rows>=3182&&conserved.wide>=2614&&conserved.wideShared>=1826&&conserved.doors>=4)
const byId=new Map(rows.map(row=>[row.i,row]))
// Keep the previously blocked entrances and representative bends in scope.
for(const i of [22664,22700,33604])assert(byId.has(i),'Missing frontage '+i)
for(const [a,b]of [[8537,8571],[17058,17068],[18581,18547],[21803,21804],[22842,22837]]){
 assert.equal(byId.get(a)?.next?.i,b,'Broken corner after '+a)
}
assert.equal(totals.up,totals.down)
