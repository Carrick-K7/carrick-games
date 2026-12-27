// Track signed odometer corrections across a turn, including reversing.
// Keep the scalar odometer for saved journeys and straight-line replay.
export function recordArc(c,metres,angle,base){
 if(!metres||!angle)return
 c.sweep=(c.sweep||0)+angle
 c.frontExtra=(c.frontExtra||0)+Math.sign(metres)*(Math.hypot(metres,angle*base)-Math.abs(metres))
}
// Ackermann geometry: the inner tyre turns farther than the outer tyre.
// x is the signed distance from the vehicle centreline, positive right.
export function wheelAngle(steer,base,x){
 const k=Math.tan(steer||0)
 return Math.atan2(k*base,base-x*k)
}
export function wheelRoll(c,x,radius,front){
 const d=(c.travel??c.d??0)-x*(c.sweep||0)+(front?c.frontExtra||0:0)
 return (c.pitch||0)-d/radius
}
export function drawPedals(c,meshes,column,offset,draw){
 const [x,y,z]=column
 for(let i=0;i<2;i++){
  const pressed=i?c.brake?0:Math.min(1,Math.max(0,c.throttle||0)):Number(!!c.brake)
  const near=c.spec==='bus'?.092:c.spec==='taxi'?.04:-.014
  draw(meshes[i],...offset(c,x+(i?.109:-.049),y-.458,z+near-pressed*.042),c.h||0,-.617+pressed*.264+(c.pitch||0))
 }
}
