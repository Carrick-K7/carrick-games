// Two surveyed ways can meet on the same asphalt even where the next
// link has another ID. Compare the outgoing tangents and both lane ends.
// A perpendicular crossing or the adjacent parallel lane is not a merge.
const {abs,min,max,cos}=Math
function commonEnd(p,q){
 if(p.w===q.w)return p.j===q.j&&p.m===q.m&&p.lane===q.lane
 if(!p.crossing||p.crossing!==q.crossing||p.u*q.u+p.v*q.v<.83)return false
 const x=p.x+p.l*p.u-q.x-q.l*q.u,z=p.z+p.l*p.v-q.z-q.l*q.v
 return x*x+z*z<2.65**2
}
// Use the first common lane. The sign of the difference in arc lengths
// gives a stable order through a bend, even with cars abreast on separate
// approaches. Ordinary straight queues keep their existing start delay.
function follow(a,b,at){
 const facing=cos(a.h-b.h)
 const ring=a.w.sg[8]==='roundabout'||b.w.sg[8]==='roundabout'
 for(const p of a.legs){
  if(p.start-a.d>54)break
  if(p.end<a.d-2)continue
  for(const q of b.legs){
   if(q.start-b.d>54)break
   if(q.end<b.d-2||!commonEnd(p,q))continue
   if(!ring&&p.w.sg[8]!=='roundabout'&&facing<(a.w===b.w?.25:.62))continue
   const gap=p.end-a.d-(q.end-b.d),d=abs(gap)
   if(d>44||a.w===b.w&&a.lane===b.lane&&facing>.995&&d>8)return
   const rear=gap>0||gap===0&&a.id>b.id?a:b
   return reserve(rear,rear===a?b:a,d,at)
  }
 }
}
function reserve(rear,lead,d,at){
 const allowed=max(0,lead.v+.72*(d-6.5-.45*rear.v))
 if(allowed>rear.v+1)return
 // stepTraffic turns remaining distance into sqrt(4.65 * distance).
 // Include a moving leader's braking distance so the follower need not
 // halt if an opening is already forming. Before the paths converge,
 // keep the usable part of the approach for a progressive slowdown.
 let free=max(0,d-6.5)
 const braking=min(free+lead.v*lead.v/4.65,allowed*allowed/4.65)
 const horizon=min(52,max(15,rear.v*3.25))
 for(let s=d;s<horizon;s+=2){
  const [x,z]=at(rear,rear.d+s),[u,v]=at(lead,lead.d+s-d)
  if((x-u)**2+(z-v)**2<2.7**2)break
  free=max(free,s-4.8)
 }
 rear.giveWay=min(rear.giveWay,max(braking,free))
}
export function mergeQueues(pool,at){
 for(let i=1;i<pool.length;i++){
  const a=pool[i]
  for(let j=0;j<i;j++){
   const b=pool[j],x=a.x-b.x,z=a.z-b.z
   if(x*x+z*z<48**2&&abs(a.elev-b.elev)<2.4)follow(a,b,at)
  }
 }
}
