// Local distances in metres. u increases in the direction of travel,
// v points to the left of a bus. Link arrays use the transit file's dm.
const {sin,cos,hypot,atan2,abs,round,PI}=Math
export function frame(x,z,h){
 const s=sin(h),c=cos(h)
 const at=(u,v)=>[x+s*u-c*v,z-c*u-s*v]
 const uv=(X,Z)=>[(X-x)*s-(Z-z)*c,-(X-x)*c-(Z-z)*s]
 return {x,z,h,at,uv}
}
export const dm=points=>points.flatMap(([x,z])=>[round(x*10),round(z*10)])
export function curved(f,points){
 const local=dm(points)
 const path=turns(local,points.flatMap(([x,z,r])=>r?[[round(x*10),round(z*10),r]]:[]))
 const out=[]
 for(let i=0;i<path.length;i+=2)out.push(f.at(path[i]/10,path[i+1]/10))
 return dm(out)
}
export function reverseLink(call,back,out){
 // Keep one copy of the gear change. The trip controller stops and
 // selects forward gear here before it can apply positive throttle.
 call.changeGear=back.length/2-1
 return back.concat(out.slice(2))
}
// Round listed bus turns with a circular arc tangent to the two roads.
// Samples closer than the tangent distance belong to the corner itself.
export function turns(link,sites){
 let points=link.slice()
 for(const [x,z,radius]of sites){
  const i=points.findIndex((p,j)=>!(j%2)&&p===x&&points[j+1]===z)
  if(i<2||i+2>=points.length)continue
  const distance=j=>hypot(points[j]-x,points[j+1]-z)
  let first=i-2,last=i+2,heading,delta,cut,tan
  for(;;){
   heading=atan2(z-points[first+1],x-points[first])
   const angle=atan2(points[last+1]-z,points[last]-x)-heading
   delta=atan2(sin(angle),cos(angle))
   tan=Math.tan(abs(delta)/2)
   cut=radius*10*tan
   if(distance(first)<cut&&first>0)first-=2
   else if(distance(last)<cut&&last+2<points.length)last+=2
   else break
  }
  if(abs(delta)<.07||abs(delta)>2.6)continue
  cut=Math.min(distance(first)-1,distance(last)-1,cut)
  const r=Math.sign(delta)*cut/tan,arc=[]
  const X=x-cut*cos(heading)-r*sin(heading),Z=z-cut*sin(heading)+r*cos(heading)
  const n=Math.ceil(abs(r*delta)/21)
  for(let j=0;j<=n;j++){
   const a=heading+j*delta/n
   arc.push(round(X+r*sin(a)),round(Z-r*cos(a)))
  }
  points.splice(first+2,last-first-2,...arc)
 }
 return points
}
export function strip(x,z,X,Z){
 const a=frame(x,z,atan2(X-x,z-Z))
 a.length=hypot(X-x,Z-z)
 return a
}
export function line(points){
 return points.slice(1).flatMap(([x,z],i)=>{
  const s=strip(...points[i],x,z)
  return s.length>.07?[s]:[]
 })
}
export function nearLine(segments,x,z,width){
 for(const s of segments){
  const [u,v]=s.uv(x,z)
  if(abs(v)<width&&u> -width&&u<s.length+width)return true
 }
 return false
}
export function stand(id,label,services,x,z,h,options={}){
 const f=frame(x,z,h),{depth=3.65,height=.15}=options
 const place=(u,v,angle)=>{
  const [x,z]=f.at(u,v)
  return {x,z,h:h+angle,y:height+1.67}
 }
 const arrival=label.startsWith('A')
 return {...f,id,label,services:services.split(' ').filter(Boolean),height,arrival,
  wait:place(3.98,depth,PI/2),front:place(4.95,options.doorDepth??2.86,PI/2),
  exit:place(-.14,options.doorDepth??2.98,-PI/2),...options}
}
// A platform measured relative to the interchange, linked to its public
// concourse by a sequence of points in the same metre grid.
export function hallStand(id,f,label,services,u,v,turn,path,options={}){
 const a=stand(id,label,services,...f.at(u,v),f.h+turn*Math.PI/2,{u,v,covered:true,...options})
 const p=a.arrival?a.exit:a.wait
 a.access=[[p.x,p.z],...path.map(([x,z])=>f.at(x,z))]
 return a
}
export const gridWalk=(f,points)=>points.map(([u,v])=>f.at(u,v))
export function finishPlan(site){
 site.lines=site.paths.map(line)
 for(const s of site.stands){
  s.key=site.id+'/'+s.label
  s.apron=line(s.access||[])
 }
 const {x,z}=site.entry
 site.close=(X,Z)=>abs(X-x)<site.radius&&abs(Z-z)<site.radius
 site.walk=(x,z)=>{
  if(!site.close(x,z))return
  for(const s of site.stands){
   const [u,v]=s.uv(x,z)
   if(u>=(s.endOn?-.86:-6.8)&&u<=7.5&&v>=(s.curb??1.86)&&v<(s.outerEdge??(s.endOn?3.86:6.1))||nearLine(s.apron,x,z,s.outerEdge ? .6 : 1.03))return s.height
  }
  if(site.lines.some(path=>nearLine(path,x,z,1.23)))return .15
 }
 return site
}
export function put(call,stand,no){
 if(!stand)return
 call.stand=stand;call.platform=stand.wait;call.berth=stand.label
 if(stand.arrival)call.alight=true
 else call.service=no
}
