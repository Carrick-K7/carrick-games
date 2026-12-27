// The A22's steering axle has a dished steel rim. The projecting hub turns
// on X with the original tyre. Brake backing sits behind the punched web.
import {face,model,T,C,S} from './geo.js'
import {surface} from './render.js'
import {profile,shoulder,vents,nuts,hex,plate} from './sg-a22-centre.js'

const size=256,span=744
function steel(ctx){
 ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size)
 ctx.translate(size/2,size/2)
 ctx.scale(size/span,size/span)
 const disc=(x,y,r,fill)=>{
  ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,T);ctx.fill()
 }
 const [[seat],[lip],[well],[boss],[crown],[hub]]=profile
 const paint=ctx.createRadialGradient(0,0,0,0,0,seat)
 for(const [r,color] of [
  [0,'#8e949a'],[hub-6,'#686e75'],[hub,'#b9bbc0'],[hub+4,'#494f53'],
  [shoulder-4,'#333b41'],[shoulder,'#20262b'],[shoulder+3,'#d9d9d3'],
  [crown-4,'#a3a7a6'],[crown,'#d0d0c8'],[boss-3,'#666d72'],[boss,'#444b51'],
  [boss+7,'#83898d'],[(well+boss)/2,'#b3b6b3'],[well-6,'#83888c'],[well,'#454b51'],
  [lip-9,'#8b9094'],[lip-5,'#3c4246'],[lip,'#d8dbd7'],[lip+8,'#f0f1e9'],
  [seat-13,'#91969a'],[seat-10,'#d4d5cf'],[seat-5,'#51555a'],[seat,'#2b2d31']
 ])paint.addColorStop(r/seat,color)
 disc(0,0,seat+6,paint)
 for(const [x,y,r] of vents){
  disc(x,y,r+6,'#ced0cc')
  disc(x,y,r+3,'#535a5e')
  disc(x,y,r,'#21242a')
  ctx.save();ctx.beginPath();ctx.arc(x,y,r-5,0,T);ctx.clip()
  ctx.clearRect(x-r,y-r,2*r,2*r);ctx.restore()
 }
 for(const [x,y] of nuts){
  disc(x,y,hex[0]+5,'#575a5b')
  disc(x,y,hex[0]+2,'#33363b')
  for(const r of hex){
   ctx.fillStyle=r===hex[0]?'#ece9da':'#9e9d91'
   ctx.beginPath()
   for(let i=0;i<6;i++)ctx.lineTo(x+r*C(i*T/6),y+r*S(i*T/6))
   ctx.fill()
  }
  disc(x,y,9,'#4a4946')
 }
}

export function a22FrontRims(sides,tyre){
 const tex=surface(size,size,steel)
 return sides.map(side=>frontRim(side,tyre,tex))
}
function frontRim(side,tyre,tex){
 const point=([r,d],a)=>[d*side/1000,r*C(a)/1000,r*S(a)/1000]
 return model(()=>{
  tyre(side)
  for(let i=0;i<24;i++){
   const a=i*T/24,b=(i+1)*T/24
   face(point(plate,a),point(plate,b),[side*plate[1]/1000,0,0],null,0x171b21)
   for(let j=1;j<profile.length;j++){
    const p=profile[j-1],q=profile[j]
    face(point(p,a),point(p,b),point(q,b),point(q,a),0xffffff,tex,.94+.055*C(a*2))
   }
   const cap=profile.at(-1)
   face(point(cap,a),point(cap,b),[side*cap[1]/1000,0,0],null,0xffffff,tex)
  }
 },batch=>{
  // Project the web and nuts in axle coordinates. Tyre and backing sample
  // the unpainted corner, keeping one material and one draw per wheel.
  const solid=batch.get(0),rim=batch.get(tex)
  for(let i=0;i<solid.length;i+=8)solid[i+3]=solid[i+4]=0
  for(let i=0;i<rim.length;i+=8){
   rim[i+3]=.5+rim[i+1]*1000/span
   rim[i+4]=.5+rim[i+2]*1000/span
  }
  batch.delete(0)
  batch.set(tex,solid.concat(rim))
 })
}
