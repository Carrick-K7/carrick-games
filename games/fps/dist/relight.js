// Camera-local light transport for the apron. Red records soft projected
// silhouettes, green is diffuse firelight, blue is its rippled reflection.
import * as T from './vendor/three.module.js'
import {halls,roomAt} from './layout.js?v=2.22.13'
import {overhang} from './elevation.js?v=2.22.13'
import {trace} from './world.js?v=2.22.13'
import {bind} from './motion.js?v=2.22.13'
const {hypot,abs,min,max,sin,cos}=Math
const N=512,S=16,HALF=N/2
const p=new T.Vector3(),q=new T.Vector3()
function posed(out,j,key,x=0,y=0,z=0){
 const b=bind[key]
 return out.set(b.x+x,b.y+y,b.z+z).applyMatrix4(j[key])
}
const bones=[
 ['pelvis','chest',.23],['chest','neck',.244],['chest','pack',.185],['neck','head',.13],
 ['upper-1','upper1',.123],['upper-1','elbow-1',.092],['upper1','elbow1',.092],
 ['elbow1','hand1',.077],['elbow-1','hand-1',.077],
 ['thigh1','shin1',.114],['shin1','foot1',.086],['thigh-1','shin-1',.114],['shin-1','foot-1',.086]
]
export class LightField{
 constructor(){
  this.data=new Uint8Array(N*N*4)
  this.atlas=new T.DataTexture(this.data,N,N,T.RGBAFormat,T.UnsignedByteType)
  this.atlas.minFilter=this.atlas.magFilter=T.LinearFilter;this.atlas.needsUpdate=true
  this.offset=new T.Vector2()
  this.sources=[];this.flash=[];this.local=0
 }
 burst(x,z,life,power){
  this.flash.push({x,z,left:life,life,power})
  if(this.flash.length>9)this.flash.shift()
 }
 begin(r,dt,fires){
  const a=r.p
  this.x=Math.round((a.x+sin(a.yaw)*6)*S)/S-N/(2*S)
  this.z=Math.round((a.z-cos(a.yaw)*6)*S)/S-N/(2*S)
  this.offset.set(this.x,this.z);this.data.fill(0);this.sources.length=0
  for(const fire of fires){
   const {x,z}=fire,t=r.time
   const f=.91+.14*sin(t*12+x)+.09*sin(t*26+z)+.077*sin(t*6.2)
   if((x-a.x)**2+(z-a.z)**2<900)this.emitter(x,z,4.5,f,a)
  }
  for(let i=this.flash.length-1;i>=0;i--){
   const s=this.flash[i];s.left-=dt
   if(s.left<=0){this.flash.splice(i,1);continue}
   this.emitter(s.x,s.z,2.4+s.power,s.power*(s.left/s.life)**1.6,a)
  }
  this.sources.sort((x,y)=>x.d-y.d)
  this.local=this.light(a.x,a.z)
  this.atlas.needsUpdate=true
 }
 light(x,z){
  const u=(x-this.x)*S|0,v=(z-this.z)*S|0
  if(u<0||u>=N||v<0||v>=N)return 0
  return this.data[4*(v*N+u)+1]*.00392
 }
 emitter(x,z,r,power,player){
  let dx=player.x-x,dz=player.z-z,d=Math.sqrt(dx*dx+dz*dz)
  this.sources.push({x,z,d,power})
  const R=r*S,cx=(x-this.x)*S,cz=(z-this.z)*S
  if(cx< -R||cx>N+R||cz< -R||cz>N+R)return
  dx/=d+.001;dz/=d+.001
  const data=this.data,rr=1/(R*R),I=min(power,2.2)
  for(let b=max(0,cz-R|0);b<min(N,cz+R);b++){
   const v=b-cz
   for(let a=max(0,cx-R|0);a<min(N,cx+R);a++){
    const u=a-cx,r2=(u*u+v*v)*rr
    if(r2>=1)continue
    const i=(b*N+a)*4,bounce=I*(1-r2)*(1-r2),along=(u*dx+v*dz),cross=(u*dz-v*dx)
    data[i+1]=min(255,data[i+1]+bounce*207/(1+5*r2))
    if(along>0)data[i+2]=min(255,data[i+2]+bounce*255/(1+cross*cross*.052))
   }
  }
 }
 segment(a,b,r,strength){
  const ax=(a.x+a.y*.74-this.x)*S,az=(a.z+a.y*1.42-this.z)*S
  const bx=(b.x+b.y*.74-this.x)*S,bz=(b.z+b.y*1.42-this.z)*S
  const dx=bx-ax,dz=bz-az,rr=r*S
  const pen=1.19+.37*(a.y+b.y),m=rr+pen
  const den=1/(dx*dx+dz*dz+.0001),data=this.data
  const left=max(0,min(ax,bx)-m|0),right=min(N,max(ax,bx)+m+1|0)
  for(let z=max(0,min(az,bz)-m|0);z<min(N,max(az,bz)+m);z++)for(let x=left;x<right;x++){
   const u=x+.5-ax,v=z+.5-az,t=min(1,max(0,(u*dx+v*dz)*den))
   const d=Math.sqrt((u-t*dx)**2+(v-t*dz)**2)
   const level=strength*min(1,max(0,(m-d)/(pen*1.56)))
   const k=4*(z*N+x)
   if(level>data[k])data[k]=level
  }
 }
 person(a,j,coverage=1){
  const fade=coverage*min(1,(15-max(abs(a.x-this.x-16),abs(a.z-this.z-16)))*.32)
  if(fade<=0)return
  for(const [first,last,r] of bones)this.segment(posed(p,j,first),posed(q,j,last),r,fade*113)
  this.segment(posed(p,j,'head',0,.073,-.022),posed(q,j,'head',0,.15,-.035),.133,fade*114)
  this.segment(posed(p,j,'arms',0,0,-.08),posed(q,j,'arms',0,-.04,-.73),.057,fade*104)
  for(const s of [-1,1]){
   const name='foot'+s
   posed(p,j,name,0,-.089,.021);posed(q,j,name,0,-.105,-.168)
   const contact=min(1,max(.13,1-p.y*2.8))
   p.y=q.y=.025;this.segment(p,q,.115,fade*188*contact)
  }
  posed(p,j,'pelvis');p.y=.021
  this.segment(p,p,.31,fade*60)
 }
}
// Sample the light path around the hands rather than the centre of a
// room. Doorways and the edges of cover can expose part of the weapon.
const probes=[[0,0],[-.22,-.17],[-.17,.22],[.22,.17],[.17,-.22]]
export function shadeAt(boxes,x,y,z,source){
 let hits=0
 for(const [dx,dz] of probes)if(trace(boxes,x+dx,y-.19,z+dz,source.x,source.y,source.z,.36)<.36)hits++
 return hits/probes.length
}
// Broad sky access falls off with depth inside either pair of openings.
// Keep the outside of a lintel and the floor above a bridge distinct.
export function enclosure(x,y,z,feet){
 const a=halls[roomAt(x,z)]
 if(!a||y>=a.h)return overhang(x,z,feet)<Infinity?.63:0
 const u=abs(x-a.x),v=abs(z-a.z)
 const front=max(0,1-(a.d*.5-v)/6)*(1-min(1,max(0,u-a.gap*.5)/3))
 const side=max(0,1-(a.w*.5-u)/5)*(1-min(1,max(0,v-2.5)/3))
 return 1-.81*max(front,side)*min(1,max(0,(4.6-y)*.59))
}
const direct=new T.Color(0xffd9aa),diffuse=new T.Color(0xc9ddf6)
export function lightHands(view,r,dt){
 const {x,y,z}=view.cam.position
 const key=view.viewKey
 const source=p.copy(view.sun.position).sub(view.sun.target.position)
 const block=shadeAt(r.boxes,x,y,z,source),depth=enclosure(x,y,z,r.p.y)
 // The first frame of a new deployment has no previous light history.
 if(view.sunBlock===undefined){view.roof=depth;view.sunBlock=block}
 view.roof+=(depth-view.roof)*(1-Math.exp(-dt*7))
 view.sunBlock+=(block-view.sunBlock)*(1-Math.exp(-dt*12))
 const roof=view.roof,shadow=view.sunBlock
 key.intensity=2.8-shadow*2.36
 key.color.copy(direct).lerp(diffuse,shadow)
 view.ambient.intensity=1.91-roof*.24+shadow*.23
 view.bounce.intensity=.51+shadow*.48
 view.vm.environmentIntensity=1.39-roof*.21+shadow*.14
}
// The weapon scene has a fixed camera. Move the world lights into that
// space and send reflected rays back through the field camera. The bundled
// WebGL renderer negates all three environment angles in their given order.
export function orientLights(view,inverse){
 const cam=view.cam
 inverse.copy(cam.quaternion).invert()
 const key=view.viewKey.position.copy(view.sun.position).sub(view.sun.target.position).applyQuaternion(inverse)
 view.ambient.position.set(0,1,0).applyQuaternion(inverse)
 view.bounce.position.set(30,22,32).applyQuaternion(inverse)
 const r=cam.rotation
 view.vm.environmentRotation.set(-r.x,-r.y,-r.z,r.order)
 if(view.soft){
  view.gl.viewSun=key.normalize()
  view.gl.viewWorld=cam.matrixWorld.elements
 }else{
  // Rotate the shadow camera's up axis with the hemisphere. This avoids
  // flipping the shadow grid when the sun passes near the lens up axis.
  const lamp=view.viewKey
  lamp.shadow.camera.up.copy(view.ambient.position)
  lamp.shadow.intensity=.9-.65*(view.sunBlock||0)
  key.add(lamp.target.position)
 }
}
// Keep static silhouettes on the same shadow texels when the 24 m
// neighbourhood changes. Snap the anchor in light space, not at eye level.
const sunward=new T.Vector3(-43,58,-82)
const across=new T.Vector3(0,1,0).cross(sunward).normalize()
const above=sunward.clone().cross(across).normalize()
export function anchorSun(sun,x,z){
 const sx=Math.round(x/24)*24,sz=Math.round(z/24)*24
 const target=sun.target.position,{camera,mapSize}=sun.shadow
 if(sun.userData.snapX===sx&&sun.userData.snapZ===sz&&sun.userData.grid===mapSize.x)return false
 sun.userData.snapX=sx;sun.userData.snapZ=sz;sun.userData.grid=mapSize.x
 target.set(sx,0,sz)
 const dx=(camera.right-camera.left)/mapSize.x,dy=(camera.top-camera.bottom)/mapSize.y
 const a=target.dot(across),b=target.dot(above)
 target.addScaledVector(across,Math.round(a/dx)*dx-a).addScaledVector(above,Math.round(b/dy)*dy-b)
 sun.position.copy(target).add(sunward)
 return true
}
// WebGL render targets keep their initial allocation until explicitly
// resized. Lowering the preset must also release the old depth buffer.
export function sizeDepth(key,quality,limit){
 const sh=key.shadow
 if(quality===0){
  sh.map?.dispose()
  sh.map=null
  return
 }
 const size=min(limit,quality===2?3072:1536)
 if(sh.mapSize.x===size)return
 sh.mapSize.set(size,size)
 sh.map?.setSize(size,size)
}
// The player's hands are drawn through a second, stationary lens. Give
// their moving geometry a depth map in that space, independent of the
// much larger port projection and its slower refresh cadence.
export function contactLight(vm,key){
 const sh=key.shadow
 const z=key.position.length()
 key.target.position.set(0,-.15,-.58)
 vm.add(key.target)
 key.castShadow=true
 Object.assign(sh.camera,{left:-1.02,right:1.02,top:1.02,bottom:-1.02,near:z-1.65,far:z+1.65})
 sh.camera.updateProjectionMatrix()
 sh.mapSize.set(1536,1536)
 sh.bias=-.00015;sh.normalBias=.0008
}
export function createLights(view){
 const inverse=new T.Quaternion()
 view.bounce=view.vm.children.find(o=>o.isDirectionalLight&&o!==view.viewKey)
 view.lightfield=new LightField()
 const field=view.lightfield
 const u=view.map.ground.material.uniforms
 u.motionMap={value:field.atlas};u.localBase={value:field.offset}
 const sources=Array.from({length:3},()=>{
  const l=new T.PointLight(0xff792c,0,10,1.8)
  view.s.add(l);return l
 })
 const hands=new T.PointLight(0xff9250,0,3.1,1.25)
 hands.position.set(-.6,.21,-.72);view.vm.add(hands)
 return function(r,dt){
  field.begin(r,dt,view.pillars)
  lightHands(view,r,dt)
  orientLights(view,inverse)
  if(view.soft){
   view.gl.sunBlock=view.sunBlock
   view.gl.field=field;view.gl.roof=view.roof;view.gl.flash=r.p.flash;view.gl.clock=r.time
  }else{
   const flashing=field.flash.length>0
   for(let i=0;i<sources.length;i++){
    const o=field.sources[i],lamp=sources[i]
    if(!o||o.d>24){lamp.intensity=0;continue}
    lamp.position.set(o.x,1.45,o.z)
    lamp.intensity=(flashing?47:39)*o.power
   }
   hands.intensity=1.4*field.local
   if(view.quality>0&&view.frame%(view.quality===2?2:5)===0)view.gl.shadowMap.needsUpdate=true
  }
 }
}
