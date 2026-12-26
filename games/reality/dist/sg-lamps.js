// Use the actual lens locations. A low beam follows the player's road
// deck, including its grade. Never project across gaps to a lower road.
import {C,S,T,model,patch,face,wall,plane,WHITE} from './geo.js'
import {surface,LIT,draw} from './render.js'
import {db,drivingDeck,inBlock} from './sg-net.js'
import {groundAt} from './sg-relief.js'
import {runningLights} from './sg-wipers.js'

let flare,pools,streak
function softSpot(ctx,w,h){
 const soft=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2)
 for(const [t,colour] of [[0,'#ffffffd7'],[.16,'#ffffff81'],[.41,'#ffffff3f'],[1,'#ffffff00']])soft.addColorStop(t,colour)
 ctx.fillStyle=soft;ctx.fillRect(0,0,w,h)
}
const depth=3.4,rows=6
function lowBeam(strong){
 const id=surface(128,256,(ctx,w,h)=>{
  // Two overlapping pools widen towards the far edge. Keep the near
  // cut-off soft, with a longer throw on the left kerb side.
  for(const direction of [-1,1]){
   ctx.save()
   ctx.translate(w*(.5+direction*.14),h*.66)
   ctx.scale(1,direction<0?3.52:2.94)
   const glow=ctx.createRadialGradient(0,0,0,0,0,w*.367)
   glow.addColorStop(0,strong?'#fffad62d':'#fffbd41b')
   glow.addColorStop(.5,strong?'#fffbd818':'#fffbd30e')
   glow.addColorStop(1,'#fffcf000')
   ctx.fillStyle=glow;ctx.fillRect(-w,-h,2*w,2*h)
   ctx.restore()
  }
  ctx.globalCompositeOperation='destination-in'
  const fade=ctx.createLinearGradient(0,0,0,h)
  for(const [v,alpha] of [[0,0],[.23,1],[.79,1],[1,0]])fade.addColorStop(v,'rgba(0,0,0,'+alpha+')')
  ctx.fillStyle=fade;ctx.fillRect(0,0,w,h)
 },6)
 return Array.from({length:rows},(_,i)=>model(()=>{
  const pt=(s,k)=>[s*(2.18+(i+k)*.715),0,depth*(.5-k),.5+s*.5,1-(i+k)/rows]
  patch(pt(-1,1),pt(1,1),pt(1,0),pt(-1,0),id)
 }))
}
export function lamps(L,front,tail,taxi=false){
 flare??=surface(64,64,softSpot,6)
 pools??=[lowBeam(false),lowBeam(true)]
 const mesh=model(()=>{
  for(const s of [-1,1]){
   const [x,y,z]=front
   const lens=t=>[s*x+.045*C(t),y+.024*S(t),z]
   for(let i=0;i<12;i++)face(lens(i*T/12),lens((i+1)*T/12),[s*x,y,z],null,WHITE,LIT)
   wall(s*x,y,z-.006,.646,.423,0,0xfff6da,flare)
   if(typeof tail==='function'){
    tail(s,flare)
    continue
   }
   const [X,Y,Z]=tail
   if(taxi){
    const a=[s*.426,.983,2.31],b=[s*.709,.876,2.312],d=[s*.805,.417,2.186]
    const rail=(p,q)=>face(p,q,[q[0]-s*.021,q[1]-.025,q[2]],[p[0]-s*.021,p[1]-.025,p[2]],0xff352d,LIT)
    rail(a,b);rail(b,d)
   }else wall(s*X,Y,Z,.117,.029,0,0xff352d,LIT)
   wall(s*X,Y,Z+.006,.447,.249,0,0xff3320,flare)
  }
 })
 // Short, broken reflections at each rear lens on wet asphalt. They
 // follow the vehicle's current deck, never the ground below a flyover.
 streak??=surface(64,128,(ctx,w,h)=>{
  const grad=ctx.createRadialGradient(32,64,0,32,64,32)
  grad.addColorStop(0,'#fff9');grad.addColorStop(1,'#fff0')
  ctx.save();ctx.translate(0,-64);ctx.scale(1,2)
  ctx.fillStyle=grad;ctx.fillRect(0,32,w,64);ctx.restore()
  ctx.globalCompositeOperation='destination-out'
  for(let j=0;j<h;j+=3){
   ctx.fillStyle='rgba(0,0,0,'+(.37+.23*S(j*4.12))+')';ctx.fillRect(0,j,w,1.64)
  }
 },6)
 const x=typeof tail==='function'?1.016:tail[0]
 const wet=model(()=>{
  for(const sign of [-1,1])plane(sign*x,0,0,.66,2.25,0xff4123,streak)
 })
 return {L,mesh,wet}
}
export function drawLights(c,light,first,base){
 if(!runningLights(c))return
 if(!first)base(light.mesh)
 if(!db||!Number.isFinite(c.elev))return
 const h=c.h||0,s=S(h),co=C(h)
 if(!first&&c.rain>.05&&(c.night||c.dusk||c.brake)&&!c.garage){
  const back=light.L+1.13,x=c.x-s*back,z=c.z+co*back
  const y=c.elev-.073-Math.tan(c.pitch||0)*back
  const deck=drivingDeck(x,z,y,h)
  if(deck&&Math.abs(deck.elev-y)<.18&&!deck.w?.tunnel&&!inBlock(x,z,deck.elev+.15)){
   draw(light.wet,x,deck.elev+groundAt(x,z)+.092,z,h,c.pitch||0)
  }
 }
 if(!c.clock||c.runKey)return
 let y=c.elev-.073+Math.tan(c.pitch||0)*light.L,previous
 for(let i=0;i<=rows;i++){
  const d=light.L+.08+i*depth,x=c.x+s*d,z=c.z-co*d
  const road=drivingDeck(x,z,y,h)
  if(!road||Math.abs(road.elev-y)>.47||inBlock(x,z,road.elev+.15))break
  y=road.elev
  const height=y+groundAt(x,z)+.102
  if(previous){
   const pitch=Math.atan2(height-previous.height,depth)
   draw(pools[+(c.night||c.elev<-.42)][i-1],(x+previous.x)*.5,(height+previous.height)*.5,(z+previous.z)*.5,h,pitch)
  }
  previous={x,z,height}
 }
}
