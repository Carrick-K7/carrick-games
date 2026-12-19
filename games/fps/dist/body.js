// Adapted from the V62 actor volume. Two game hit regions share one floor.
// Use distance to the first visible surface, never to the visual mesh centre.
function interval(x,z,ox,oz,vx,vz,oy,vy,r,lo,hi,limit){
 const a=vx*vx+vz*vz,dx=ox-x,dz=oz-z,b=dx*vx+dz*vz,c=dx*dx+dz*dz-r*r
 let first=0,last=limit
 if(a<1e-10){if(c>0)return Infinity}
 else{
  const h=b*b-a*c
  if(h<0)return Infinity
  const s=Math.sqrt(h)
  first=Math.max(first,(-b-s)/a);last=Math.min(last,(-b+s)/a)
 }
 if(Math.abs(vy)<1e-9){if(oy<lo||oy>hi)return Infinity}
 else{
  const t=(lo-oy)/vy,u=(hi-oy)/vy
  first=Math.max(first,Math.min(t,u));last=Math.min(last,Math.max(t,u))
 }
 return first<=last&&first<limit-1e-7?first:Infinity
}
export function firstContact(a,x,y,z,d,limit){
 const crown=a.y+1.5-.41*(a.duck||0)
 const body=interval(a.x,a.z,x,z,d.x,d.z,y,d.y,.395,a.y+.04,crown,limit)
 const top=interval(a.x,a.z,x,z,d.x,d.z,y,d.y,.235,crown,crown+.42,limit)
 if(!Number.isFinite(Math.min(body,top)))return null
 return {distance:Math.min(body,top),head:top<body}
}
