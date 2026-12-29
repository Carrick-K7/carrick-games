// Original, seeded optical-density stamps. Shared between both cameras
// and the software path. No launch-time requests, randomness or readback.
import * as T from './vendor/three.core.js'
const side=128
const sat=x=>Math.max(0,Math.min(1,x))
export function densityArt(seed){
 const v=new Float32Array(side*side),rgba=new Uint8ClampedArray(4*v.length)
 let n=seed*431+103
 const rand=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
 function stamp(x,y,r,w){
  const d=1/(r*r)
  for(let j=Math.max(0,Math.ceil(y-r));j<=Math.min(side-1,y+r);j++){
   const h=(j-y)**2*d
   for(let i=Math.max(0,Math.ceil(x-r));i<=Math.min(side-1,x+r);i++){
    const q=1-h-(i-x)**2*d
    if(q>0)v[j*side+i]+=w*q*q
   }
  }
 }
 const puff=seed>=5,white=seed===0
 if(puff){
  // Hollow expanding rolls, swept sideways by the harbour wind.
  for(let k=0;k<8;k++){
   const a=rand()*6.28,o=rand()*25,cx=64+Math.cos(a)*o,cy=67+Math.sin(a)*o
   const s=7+12*rand(),w=.035+.097*rand()
   for(let i=0;i<44;i++){
    const t=i/44,b=a+t*5,r=s*(1-.69*t)
    const x=cx+Math.cos(b)*r,y=cy+Math.sin(b)*r
    stamp(x,y,(.29+.42*rand())*s,w*(1-t*.7))
    stamp(x+rand()*5,y+rand()*4,1+4*rand(),w*1.5)
   }
  }
 }else{
  stamp(64,64,63,white?.19:.074)
  stamp(64,64,37,white?.57:.22)
  stamp(64,64,19,1.08)
  const rays=white?21:8+Math.floor(rand()*6)
  for(let k=0;k<rays;k++){
   const a=k*6.283/rays+rand()*.47+seed*2.4,turn=(rand()-.42)*.75
   const length=(white?18:22)+rand()*(white?16:32),size=2+rand()*8
   const w=.09+.46*rand()
   for(let i=0;i<27;i++){
    const t=(i+rand())/27,b=a+turn*t*t+.068*(rand()-.5)
    const x=64+Math.cos(b)*t*length,y=64+Math.sin(b)*t*length
    stamp(x,y,(.57+.87*rand())*size*(1.22-.98*t),w*(1.22-t))
    if(rand()<.23)stamp(x+rand()*7-3,y+rand()*7-3,rand()*2+1,.23)
   }
  }
 }
 for(let i=0;i<v.length;i++){
  const x=i%side-63.5,y=(i>>7)-63.5
  const u=v[i]*sat((3969-x*x-y*y)/930)
  if(!(u>0))continue
  const g=1-Math.exp(-u)
  rgba[4*i]=puff?141+g*109:255
  rgba[4*i+1]=puff?146+g*102:67+g*120+(white?62:0)
  rgba[4*i+2]=puff?161+g*89:14+g*g*(white?185:79)
  rgba[4*i+3]=255*g
 }
 return rgba
}
const sheets=[]
function texture(seed){
 if(sheets[seed])return sheets[seed]
 const c=document.createElement('canvas')
 c.width=c.height=side
 const ctx=c.getContext('2d')
 const image=ctx.createImageData(side,side)
 image.data.set(densityArt(seed))
 ctx.putImageData(image,0,0)
 const map=new T.CanvasTexture(c)
 map.colorSpace=T.SRGBColorSpace
 return sheets[seed]=map
}
export function mistSheet(index){return texture(5+index)}
export function discharge(age,seed,scale,aim){
 if(!(age>=0&&age<.32&&scale>0))return null
 const t=sat(age/.072),v=age/.32
 const w=Math.sin(seed*7.149)*.103
 const burn=(1-t)**1.41
 const glare=scale*burn*(1-.73*aim)
 return {
  kernel:glare*1.16,crown:glare*(.68+1.42*Math.sin(t*3.14)),
  cloud:Math.sqrt(scale)*(.31-.19*aim)*Math.sin(Math.PI*v**.63)*(1-.68*v),
  energy:scale*burn*(1+w),
  reach:(.061+.206*t+w*.19)*Math.sqrt(scale),
  span:(.206+.122*Math.sin(2.81*t)+w*.38)*Math.sqrt(scale),
  drift:.028*v+.063*v*v,lift:.116*v**1.53,
  phase:1+((seed+Math.floor(3.3*t))&3),roll:seed*2.39996+t*.66
 }
}
function layers(scene){
 function layer(slot){
  const smoke=slot===2
  const o=new T.Sprite(new T.SpriteMaterial({map:texture(smoke?5:slot),transparent:true,depthWrite:false,
   blending:smoke?T.NormalBlending:T.AdditiveBlending}))
  o.visible=false;o.renderOrder=smoke?1:2
  scene.add(o)
  return o
 }
 const core=layer(0),tongue=layer(1),mist=layer(2)
 function hide(){core.visible=tongue.visible=mist.visible=false}
 function draw(p,axis,age,seed,scale,aim,size){
  const h=discharge(age,seed,scale,aim)
  if(!h){hide();return 0}
  const put=(o,sheet,d,r,a,rotation)=>{
   o.visible=a>.009
   if(!o.visible)return
   o.material.map=texture(sheet);o.material.rotation=rotation
   o.material.opacity=a
   o.position.copy(p).addScaledVector(axis,d*size)
   o.scale.set(r*size,r*size,1)
  }
  put(core,0,h.reach*.38,h.span*.57,h.kernel,h.roll*.8)
  put(tongue,h.phase,h.reach,h.span,h.crown,h.roll)
  put(mist,5+(seed&1),.07+age*.59,.114+age*.94,h.cloud,h.roll*.4+age*2)
  if(mist.visible){mist.position.x+=size*h.drift;mist.position.y+=size*h.lift}
  return h.energy
 }
 return {core,hide,draw}
}
export function ignition(view){
 const first=layers(view.vm),remote=Array.from({length:12},()=>layers(view.s))
 const pool=[],axis=new T.Vector3(),port=new T.Vector3()
 const pulse={position:new T.Vector3(),energy:0}
 let index=0
 return {
  flare:first.core,
  reset(){
   first.hide();view.muzzle.intensity=0;pool.length=index=0
   for(const rig of remote)rig.hide()
  },
  local(gun,r){
   const id=r.visualKit,arm=r.visualGun,age=r.time-r.lastShot
   if(!gun||arm.melee||r.lastArm!==id||!(age>=0&&age<.32)){
    first.hide();view.muzzle.intensity=0;return null
   }
   const d=gun.userData,size=id===5?1.36:id===2?1.19:id===1?.79:1
   port.set(0,d.bore||0,-d.L).applyMatrix4(gun.matrixWorld)
   axis.set(0,0,-1).transformDirection(gun.matrixWorld)
   const e=first.draw(port,axis,age,r.shots,arm.flashScale??1,r.ads,size)
   view.muzzle.position.copy(port).addScaledVector(axis,.045)
   view.muzzle.intensity=.082*e
   if(e<.002)return null
   // Preserve the on-screen bore location when crossing the two lenses.
   const ratio=Math.tan(view.cam.fov*Math.PI/360)/Math.tan(view.lens.fov*Math.PI/360)
   pulse.position.copy(view.muzzle.position)
   pulse.position.x*=ratio;pulse.position.y*=ratio
   pulse.position.applyMatrix4(view.cam.matrixWorld)
   pulse.energy=.161*e
   return pulse
  },
  shoot(p,dir,time,voice){
   const i=index++%remote.length
   pool[i]={p,dir,time,seed:Math.floor(time*163)+voice}
  },
  draw(t){
   for(let i=0;i<pool.length;i++){
    const q=pool[i]
    if(!q)continue
    const a=t-q.time
    if(a>=.32){remote[i].hide();pool[i]=null;continue}
    remote[i].draw(q.p,q.dir,a,q.seed,1,0,1.41)
   }
  }
 }
}
