// Separating axes for two 12 m double deckers. Include bumper and
// body trim on both vehicles. Report the smallest separating distance.
const {cos,sin,abs,max}=Math
export function separation(a,b){
 const dx=b.x-a.x,dz=b.z-a.z
 let gap=-Infinity
 for(const axis of [a.h,b.h,a.h+Math.PI/2,b.h+Math.PI/2]){
  const span=h=>6.06*abs(cos(h-axis))+1.29*abs(sin(h-axis))
  gap=max(gap,abs(dx*sin(axis)-dz*cos(axis))-span(a.h)-span(b.h))
 }
 return gap
}
export function adjacent(t,own){
 const gaps=new Map()
 let pairs=0
 function sample(c){
  for(const p of t.stands){
   if(own===p||Math.hypot(c.x-p.x,c.z-p.z)>18)continue
   const gap=separation(c,p)
   pairs++
   const best=gaps.get(p.label)
   if(!best||best.margin>gap)gaps.set(p.label,{margin:gap,x:c.x,z:c.z})
  }
 }
 function report(){
  return {pairs,nearest:Object.fromEntries([...gaps].map(([k,p])=>[k,[p.margin,p.x,p.z].map(n=>+n.toFixed(3))]))}
 }
 return {sample,report}
}
