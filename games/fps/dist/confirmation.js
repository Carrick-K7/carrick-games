import {clamp,kits} from './world.js?v=2.22.54'
export const sourceName=id=>kits[id]?.name??(id==='frag'?'手雷':id==='rpg'?'RPG-7':'')
export const confirmationDuration=.35
const easeOut=u=>1-(1-clamp(u))**3

// Draw four tapered facets with an open centre. The two upper cuts extend
// on a headshot so its silhouette stays distinct without relying on colour.
function mark(c,x,y,gap,end,alpha,head,kill,flash){
 c.save();c.translate(x,y);c.globalAlpha*=alpha
 const width=kill?4.1:3.15+flash*.7,half=width/2
 const inner=gap*Math.SQRT2,outer=end*Math.SQRT2
 const base=head?'#ffce59':'#f8fcff'
 const face=c.createRadialGradient(0,0,inner,0,0,outer+(head?5:0))
 face.addColorStop(0,head?'#fff0af':'#ffffff')
 face.addColorStop(kill?.19:.48,base)
 face.addColorStop(kill?.23:.8,kill?'#ff6842':head?'#ffc440':'#e5f7ff')
 face.addColorStop(1,kill?'#ef3824':head?'#ffcb45':'#b5d6e9')
 c.beginPath()
 for(const sx of [-1,1])for(const sy of [-1,1]){
  const length=outer+(head&&sy<0?5:0)
  const edge=length-(kill?4+flash*2:0)
  const line=(u,v)=>c.lineTo(sx*(u+v)*Math.SQRT1_2,sy*(u-v)*Math.SQRT1_2)
  c.moveTo(sx*(inner-half)*Math.SQRT1_2,sy*(inner+half)*Math.SQRT1_2)
  line(edge+half,-half*.61);line(edge-half,half*.61);line(inner,half);c.closePath()
  if(kill){
   const from=edge+1.8+flash*1.8
   c.moveTo(sx*(from+half*.39)*Math.SQRT1_2,sy*(from+half*1.61)*Math.SQRT1_2)
   line(length+half+flash*3,-half*.47);line(length-half+flash*3,half*.47)
   line(from-half,half*.61);c.closePath()
  }
 }
 c.lineJoin='round';c.lineWidth=2.3;c.strokeStyle='#070e16eb';c.stroke()
 c.fillStyle=face;c.fill()
 if(kill&&flash>.02){
  c.globalAlpha*=flash*.75;c.fillStyle=head?'#fff1b1':'#ffe5cb'
  c.fill()
 }
 c.restore()
}
export function contact(c,x,y,u,head){
 if(u<0||u>=1)return
 const snap=easeOut(u*2.75)
 mark(c,x,y,10-3.8*snap,21.5-5*snap,clamp((1-u)*2.15),head,false,1-snap)
}

export class Confirmation{
 constructor(){this.reset()}
 reset(){this.killAt=this.hitAt=-10;this.head=this.precise=false}
 register(t,e){if(e.v){this.killAt=t;this.head=!!e.head}}
 hit(t,e){if(!e.kill){this.hitAt=t;this.precise=!!e.head}}
 live(t){
  const age=t-this.killAt
  // A blast can hit several targets in one tick. Show only the kill, then
  // let the next shot replace it after the initial snap, never stack both.
  return age>=0&&age<confirmationDuration&&(this.hitAt<=this.killAt||age<.08)
 }
 draw(c,x,y,t){
  if(!this.live(t)){
   if(this.hitAt>this.killAt)contact(c,x,y,(t-this.hitAt)/(this.precise?.275:.245),this.precise)
   return
  }
  const age=t-this.killAt,snap=easeOut(age/.1),fade=clamp((age-.16)/(confirmationDuration-.16))
  mark(c,x,y,11.8-5.4*snap,24-5.4*snap-1.6*fade,1-fade*fade,this.head,true,1-snap)
 }
}

// Rasterize the static gradients once in a small buffer. The full HUD stays
// accelerated. Rotating and pulsing the result needs no new gradient programs.
export function cueLayer(w,h,paint){
 const buffer=document.createElement('canvas')
 buffer.width=w;buffer.height=h
 paint(buffer.getContext('2d',{willReadFrequently:true}))
 return buffer
}
const damageRadius=112
function damageCue(c){
 c.scale(3,3);c.translate(50,20)
 const band=c.createLinearGradient(-48,0,48,0)
 band.addColorStop(0,'#ff221000');band.addColorStop(.22,'#ed211382')
 band.addColorStop(.5,'#ff351eef');band.addColorStop(.78,'#ed211382');band.addColorStop(1,'#ff221000')
 const rim=c.createLinearGradient(-32,0,32,0)
 rim.addColorStop(0,'#ff603200');rim.addColorStop(.5,'#ffead6');rim.addColorStop(1,'#ff603200')
 const glow=c.createRadialGradient(0,0,0,0,0,45)
 glow.addColorStop(0,'#ff4223ab');glow.addColorStop(.4,'#fa23144b');glow.addColorStop(1,'#e0230c00')
 c.save();c.scale(1,.39);c.fillStyle=glow;c.fillRect(-45,-45,90,90);c.restore()
 c.beginPath();c.moveTo(-48,11);c.quadraticCurveTo(-26,.8,-7,-1)
 c.lineTo(0,-6);c.lineTo(7,-1);c.quadraticCurveTo(26,.8,48,11)
 c.quadraticCurveTo(0,-1,-48,11)
 c.fillStyle=band;c.fill()
 c.beginPath();c.moveTo(-32,7.67);c.quadraticCurveTo(0,2.33,32,7.67)
 c.strokeStyle=rim;c.lineWidth=1.54;c.stroke();
}
export class DamageIndicator{
 constructor(){this.directions=[]}
 reset(){this.directions.length=0}
 register(t,p,a){
  const dx=a.x-p.x,dz=p.z-a.z
  if(!dx&&!dz)return
  const angle=Math.atan2(dx,dz)
  // Refresh sustained fire on the same bearing, including across ±π.
  this.directions=this.directions.filter(d=>Math.cos(d.angle-angle)<.99)
  this.directions.push({angle,t})
 }
 overlaps(dx,dy,t,yaw){
  // Reserve the bright part of each incoming cue for HUD label placement.
  return this.directions.some(d=>t-d.t<1&&
   Math.abs(dx-damageRadius*Math.sin(d.angle-yaw))<64&&
   Math.abs(dy+damageRadius*Math.cos(d.angle-yaw))<44)
 }
 draw(c,x,y,t,yaw){
  while(this.directions.length&&t-this.directions[0].t>=1)this.directions.shift()
  if(!this.directions.length)return
  const cue=this.cue??=cueLayer(300,120,damageCue)
  for(const d of this.directions){
   const age=t-d.t
   if(age<0)continue
   const snap=easeOut(age/.095),fade=clamp((age-.12)/.88)
   c.save();c.translate(x,y);c.rotate(d.angle-yaw);c.translate(0,-damageRadius-7*(1-snap))
   c.globalAlpha*=(.72+.28*easeOut(age/.05))*(1-fade*fade*(3-2*fade))
   c.scale(.85+.15*snap,1.18-.18*snap)
   c.drawImage(cue,-50,-20,100,40);c.restore()
  }
 }
}
