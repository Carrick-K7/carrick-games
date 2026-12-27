import {garages,garageAt,localPoint,sitePoint,garageFloor,floorContains} from './sg-garages.js'

const {abs,cos,sin,hypot,min,max}=Math
const stairs=(u,v)=>u>8.65&&u<12.35&&v>=43.7&&v<=55.5
export function pedestrianExit(car){
 const g=garageAt(car)
 if(!g)return
 const p=localPoint(g,car)
 if(p.v<0||abs(car.pitch)>.045)return
 for(const side of [1,-1]){
  const x=car.x+side*cos(car.h)*1.62,z=car.z+side*sin(car.h)*1.62
  const {u,v}=localPoint(g,{x,z})
  if(!floorContains(g,u,v,true)||abs(garageFloor(g,u,v)+.073-car.elev)>.3)continue
  return {x,z,y:car.elev-.073+1.67,h:car.h,ok:true,base:0,garage:{id:g.id},name:g.tag}
 }
}
// Crossing the sill and climbing the 20 risers keep world coordinates.
// A half landing between flights also makes it possible to turn back.
export function stairHeight(g,v){
 const a=min(10,max(0,Math.floor((v-44.45)/.36)+1))
 const b=min(10,max(0,Math.floor((v-49.65)/.36)+1))
 return g.height*(1-(a+b)/20)
}
export function garageWalk(foot,x,z){
 let g=garageAt(foot)
 if(!g){
  if(abs(foot.y-1.67)>.45)return
  for(const t of [garages.PGL,garages.W57]){
   if(abs(x-t.x)>9||abs(z-t.z)>9)continue
   const {u,v}=localPoint(t,{x,z})
   if(v<-.4||v>.6||abs(u)>4.8)continue
   g=t;break
  }
 }
 if(!g)return
 const {u,v}=localPoint(g,{x,z})
 if(v<-.45||!g.height&&(v>41||abs(u)>13)){
  delete foot.garage
  return
 }
 const upper=g.id==='PGL'&&v>=54&&abs(foot.y-1.67)<.6&&u> -12&&u<13.3&&v<69.5
 let y=upper?0:garageFloor(g,u,v)
 if(!upper){
  if(!floorContains(g,u,v,true))return false
  if(g.height&&u>8.45&&v>43.75){
   if(!stairs(u,v))return false
   y=stairHeight(g,v)
  }
  if(g.height&&abs(u)<.48&&abs(v-5)<1.22)return false
 }
 if(abs(y+1.67-foot.y)>.35)return false
 const mall=upper&&v>55,from=!!foot.mall
 const name=mall?'Waterway Point · 一层商廊':g.tag+' · '+(abs(y)<.1?'地面':g.level)
 Object.assign(foot,{x,z,y:y+1.67,garage:{id:g.id},name,mall})
 return mall!==from?name:true
}
export function nearParked(foot,car){
 return !!foot&&hypot(foot.x-car.x,foot.z-car.z)<4.45&&abs(foot.y-1.67-car.elev+.073)<.45
}
export function parkingDirections(car,foot){
 const g=garageAt(car)
 if(!g||garageAt(foot)!==g||!foot)return
 const p=localPoint(g,foot)
 if(foot.mall||p.v>=44&&p.v<=55.5&&stairs(p.u,p.v)){
  if(g.id==='PGL')return {...sitePoint(g,10.5,foot.mall?54:43),label:'沿楼梯返回 B1'}
 }
}
