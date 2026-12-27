import {C,S,T,box,model,patch} from './geo.js'
import {surface,materials,refreshTexture} from './render.js'
import {bladeAt,linkage,sweptAt,wiperState} from './sg-wipers.js'
const {abs,atan2,floor,hypot,min}=Math
const width=1024,height=512,black=0x12191f,steel=0x33424b

// Only the active driver's screen carries a live droplet texture. The
// pane and linkages are part of the 3D vehicle, so looking at the door
// or turning around never projects windscreen rain over the side windows.
export function rainSurface(){
 const id=surface(width,height,()=>{},4,1)
 return {id,canvas:materials[id].c}
}
export function windscreen(w,bottom,front,top,roof,taper,bus,texture){
 const slope=atan2(roof-front,top-bottom),h=hypot(roof-front,top-bottom)
 const p=linkage(bus,w,h)
 const glass=model(()=>{
  const point=(x,y)=>[x,y,0,.5+x/(2*w),1-y/h]
  patch(point(-w*taper,h),point(w*taper,h),point(w,0),point(-w,0),texture.id)
 })
 const arm=model(()=>{
  if(bus){
   box(p.arm*.5,0,0,p.arm,.012,.014,black)
   box(.021,0,0,.062,.031,.021,steel)
  }else{
   box(-.29*p.arm,0,-.014,.58*p.arm,.012,.018,black)
   box(-.076,0,0,.127,.023,.018,steel)
   box(-(p.arm+p.inner)*.5,0,0,p.arm-p.inner,.016,.016,black)
   box(-.57*p.arm,0,-.01,.048,.028,.031,steel)
  }
 })
 const blade=bus?model(()=>{
  box(0,p.blade*.5,0,.019,p.blade,.018,black)
  box(.001,p.blade*.34,-.011,.022,p.blade*.626,.012,steel)
  box(0,.107,-.021,.034,.115,.023,black)
 }):null
 return {...p,glass,armMesh:arm,bladeMesh:blade,slope,bottom,front,taper,texture}
}
function droplets(p){
 const drops=[]
 // Keep the simulation's taxi and traffic random streams independent.
 let seed=1936
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<975;i++){
  const u=rand(),v=rand(),x=(u-.5)*2*p.w,y=(1-v)*p.h
  if(abs(x)>p.w*(1-(1-p.taper)*y/p.h))continue
  drops.push({x:u*width,y:v*height,t:sweptAt(p,x,y,0),second:p.bus?null:sweptAt(p,x,y,1),r:.79+rand()**3*2.05,
   delay:.42+rand()*2.27,chance:rand(),clear:0})
 }
 return drops
}
function rainFilm(p,s){
 const texture=p.texture
 const {canvas}=texture,g=canvas.getContext('2d')
 const now=s.cycles+s.turn
 if(texture.driver!==s){
  texture.driver=s;texture.last=-1;texture.turn=now
  texture.drops=droplets(p)
 }
 if(s.time-texture.last<1/30)return
 g.clearRect(0,0,width,height)
 const crossed=t=>floor(now-t)>floor(texture.turn-t)
 const wiped=t=>t!=null&&(crossed(t)||crossed(1-t))
 const wet=s.wet**.66
 for(const d of texture.drops){
  if(wiped(d.t)||wiped(d.second))d.clear=s.time
  const age=s.time-d.clear
  if(d.chance>wet||age<d.delay*(d.clear?.82:.37))continue
  const x=d.x,y=d.y+min(6,(age%d.delay)*d.r*.71),r=d.r
  g.fillStyle='#25374759';g.beginPath();g.ellipse(x,y,r*.87,r*1.16,0,0,T);g.fill()
  // Offset catchlight and a lower crescent stay soft at the driver's
  // near plane, including the software rasteriser's nearest sample.
  g.fillStyle='#edfaffa3';g.beginPath()
  g.ellipse(x-r*.32,y-r*.58,r*.44,r*.23,-.36,0,T);g.fill()
  if(r>1.39){
   g.strokeStyle='#aed4ec91';g.lineWidth=.69;g.beginPath()
   g.ellipse(x,y,r*.66,r*.94,0,.52,1.91);g.stroke()
  }
 }
 texture.turn=now;texture.last=s.time
 refreshTexture(texture.id,canvas)
}
export function drawWindscreen(c,p,first,draw,offset){
 if(c.studio)return
 const s=wiperState(c)
 const pitch=(c.pitch||0)+p.slope
 const show=(mesh,x,y,z,angle=0)=>draw(mesh,...offset(c,x,p.bottom+y*C(p.slope)-z*S(p.slope),
  p.front+y*S(p.slope)+z*C(p.slope)),c.h||0,pitch,angle)
 if(first&&s?.wet>.001){
  rainFilm(p,s)
  show(p.glass,0,0,-.003)
 }
 for(let i=0;i<2;i++){
  const v=bladeAt(p,i,s?.sweep||0)
  show(p.armMesh,v.pivot,p.y+(p.bus?.074:0),-.022,v.angle)
  if(p.bus){
   show(p.armMesh,v.pivot,p.y+.143,-.022,v.angle)
   show(p.bladeMesh,v.x,v.y,-.012)
  }
 }
}
