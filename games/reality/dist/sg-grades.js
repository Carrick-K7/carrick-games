import {roadProfile} from './sg-grade-cache.js'
// OSM layer numbers give ordering, not measured road elevations. Resolve
// the profile once for the road mesh, lane lookup, buildings and traffic.
const {min,max,hypot}=Math
const slope=1/11
// The garage drive crosses zero between a raised return and a tunnel.
// Retain 3 m sampling across both parts of its vertical curve.
export const fineGrade=id=>id===43905
// Low service spirals at the industrial and hospital car parks. Model
// headroom for passenger cars only, not a field measurement.
export const lowSpans=new Set([39378,128187,21583,136555])
// These short crossings have raised decks carrying greenery at Hillview
// and pedestrian access at Canberra. The approach streets stay at grade.
export const raisedRoofs=new Set([131335,135038,109538,109540])
// Service roads used by public buses at Changi and Beach View.
// These need a full-height portal, unlike ordinary car park entrances.
export const busAccess=new Set([10446,6453,129817,129818,129819,34757,143672])
// A side entrance can share the ceiling of the through lane even though
// the bus may not turn into it. Keep the low ceiling beyond the merge.
// At Mandai, driveway 139139 also passes beneath 140968 at the far end.
const sideEntrances=new Set([10450,142148,113131,113132,113133,113134,113135,113136,113137,
 133712,137743,137742,139139,140964,140984,140988,23390,140970,140971,140972,140981,140982,140983])
// Interior soffit above the road profile. These clearances include the
// pavement and lighting. They are model dimensions, not measured heights.
export function tunnelHeight(w,s){
 if(w[0]<4)return 5.36
 if(w[0]<6||busAccess.has(w[8]))return 4.79
 if(sideEntrances.has(w[8])&&(w[8]!==139139||s&&Math.min(s[6],s[7])< -4.9))return 4.79
 return 2.43
}
// Approach nodes on either side of an intermediate pedestrian deck.
// IDs from the dated road register. See validation/footbridges.json.gz.
// Narrow OSM layer-2 tags sometimes cover only the width of the crossing.
// Maintain enough space there for the path, roof and the top girders,
// then taper the lift along the approach graph at no more than 4.5%.
const overhead=new Set([57358,7611,138009,3426,134776,26135,26137,112389])
export function roadProfiles(roads,names,joints,key){
 const profiles=new Map(),nodes=new Map(),ramps=new Map(),raised=[]
 for(const [id,w] of roads.entries()){
  if(!(w[3]&2))continue
  const a=w[5],height=names[w[4]]==='Sentosa Gateway'?4:overhead.has(id)?11:min(16.5,5.5*max(1,w[6]))
  const line=[]
  for(let i=0;i<a.length;i+=2){
   const k=key(w,i)
   let n=nodes.get(k)
   if(!n)nodes.set(k,n={height,edges:[]})
   n.height=min(n.height,height)
   if(overhead.has(id)){n.lift=11;raised.push(n)}
   if(i){
    const prev=line.at(-1),rise=hypot(a[i]-a[i-2],a[i+1]-a[i-1])*slope
    prev.edges.push([n,rise]);n.edges.push([prev,rise])
   }
   line.push(n)
  }
  profiles.set(w,{line,height})
 }
 for(let i=0;i<raised.length;i++){
  const n=raised[i]
  n.height=max(n.height,n.lift)
  for(const [next,rise] of n.edges){
   const lift=n.lift-rise*(.045/slope)
   if(lift>(next.lift||0)){next.lift=lift;raised.push(next)}
  }
 }
 // A short flyover may need its approach to start on the preceding way.
 // Only use uninterrupted, two-way joins. Always meet junctions at grade.
 for(const [k,n]of nodes){
  const ids=joints.get(k)||[]
  const ground=ids.filter(id=>!(roads[id][3]&2))
  if(!ground.length&&n.edges.length>1)continue
  const w=roads[ground[0]]
  if(!w||ids.length!==2||ground.length!==1||n.edges.length!==1||w[0]>3||w[3]&20){
   n.height=0;continue
  }
  const a=w[5],first=key(w,0)===k,step=first?2:-2
  let room=0
  for(let j=first?2:a.length-4;j>=0&&j<a.length;j+=step){
   room+=hypot(a[j]-a[j-step],a[j+1]-a[j+1-step])
   if(joints.has(key(w,j))||room*slope>=n.height)break
  }
  n.height=min(n.height,room*slope)
  if(!ramps.has(w))ramps.set(w,{})
  ramps.get(w)[first?'start':'end']=n
 }
 // Propagate a low end across short sections instead of jumping to a full
 // layer at the next way. Height is shared even if that way changes layer.
 const queue=[...nodes.values()]
 for(let i=0;i<queue.length;i++){
  const n=queue[i]
  for(const [b,rise]of n.edges)if(b.height>n.height+rise){
   b.height=n.height+rise;queue.push(b)
  }
 }
 for(const [w,{line,height}]of profiles){
  const heights=line.map(n=>n.height)
  // Distance is accumulated over many decimal coordinates. Clamp the
  // last ulp so the renderer cannot classify a ramp end as underground.
  profiles.set(w,(i,d,len)=>{
   const cap=max(height,(line[i].lift||0)-d*.045,(line[i+1].lift||0)-(len-d)*.045)
   return max(0,min(cap,heights[i]+d*slope,heights[i+1]+(len-d)*slope))
  })
 }
 for(const [w,{start,end}]of ramps){
  const a=start?.height||0,b=end?.height||0
  if(a||b)profiles.set(w,(_i,_d,_len,at,total)=>max(0,a-at*slope,b-(total-at)*slope))
 }
 return profiles
}

// Bus links store horizontal paths. At a multi-level crossing the closest
// centreline alone can put an entire bus on the perpendicular flyover. Match
// a sequence of plausible decks by direction, lane distance and continuity.
export function serviceProfile(trip,point,nearby,roads){
 const saved=roadProfile(roads,trip)
 if(saved)return saved
 const count=Math.ceil(trip.total/4),step=trip.total/count
 const heights=new Float32Array(count+1)
 let previous=null
 for(let i=0;i<=count;i++){
  const {x,z,i:j}=point(trip.seg,i*step),leg=trip.seg[j]
  const options=[{y:0,score:36}]
  for(const s of nearby(x,z)){
   const [id,X,Z,u,v,len,lo,hi]=s,w=roads[id]
   if(w[0]>6||(lo<0||hi<0)&&(!w.tunnel||w[0]===6&&!busAccess.has(id)))continue
   const along=(x-X)*u+(z-Z)*v,d=max(0,min(len,along))
   const gap=(x-X-u*d)**2+(z-Z-v*d)**2
   const half=w[1]*.05
   if(gap>(half+4.2)**2)continue
   const dot=u*leg.u+v*leg.v
   // A bus lane can be ten metres from the centre of a wide carriageway.
   // Inside the road edge, the lateral penalty must stay below the cost
   // of assuming an unrelated surface street under the bridge.
   // A narrow slip lane beside the CTE may have a closer centre even
   // though one set of tyres is already outside its edge.
   const overhang=max(0,Math.sqrt(gap)+1.24-half)
   // A wide exit can have a cheaper lateral score several metres
   // before the deck joint. Discount its end cap progressively so the
   // bus remains on the preceding grade until it actually reaches it.
   const beyond=along-d
   const score=gap*min(.55,13/(half*half))+32*(1-dot*dot)+(dot<0&&w[3]&1?14:0)+overhang*overhang*4+min(12,beyond*beyond)
   const y=lo+(hi-lo)*d/len
   if(Math.abs(y)<.012){options[0].score=min(options[0].score,score);continue}
   const found=options.find(q=>q.y&&Math.abs(q.y-y)<.12)
   if(!found)options.push({y,score})
   else if(score<found.score){found.y=y;found.score=score}
  }
  if(previous)for(const q of options){
   let best=Infinity
   for(const p of previous){
    const change=Math.abs(q.y-p.y)
    // Parallel expressways can be directly above a stop on a local road.
    // A change of level needs a connecting ramp, however long the overlap.
    if(change>step*.19)continue
    const cost=p.score+change*.4+12*max(0,change-step*.12)**2
    if(cost<best){best=cost;q.prev=p}
   }
   q.score+=best
  }
  previous=options.filter(q=>Number.isFinite(q.score))
 }
 let q=previous.reduce((a,b)=>a.score<b.score?a:b)
 for(let i=count;i>=0;i--){heights[i]=q.y;q=q.prev}
 // Fill small offset errors on curves within a bounded gradient. Read the
 // same profile for random seeks, boarding midway and resuming a saved bus.
 const rise=step*.125
 for(let i=1;i<=count;i++)heights[i]=min(heights[i],heights[i-1]+rise)
 for(let i=count-1;i>=0;i--)heights[i]=min(heights[i],heights[i+1]+rise)
 return {heights,step}
}
