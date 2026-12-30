import * as T from './vendor/three.core.js'

// Frustum support in the four edge directions. An axle, main rotor or
// vertical tail rotor sweeps a cylinder, even when its current angle happens
// to hide the outermost tip. The view therefore stays fixed during rotation.
const block=(x,y,z,a,b,c,axis=0)=>({x,y,z,a,b,c,axis})
export function exhibitVolume(subject,model){
 if(subject===0)return [
  block(0,1.55,0,.34,.344,.3),block(0,1.19,-.17,.45,.434,.57),
  block(0,.43,0,.358,.451,.68),block(.04,1.28,-.54,.34,.22,.53)]
 const bounds=[]
 model.updateMatrixWorld(true)
 const sectors=new Map(),point=new T.Vector3()
 const step=subject===1?.26:subject===2?.42:.042
 const parts=model.userData.parts
 const support=object=>{
  if(!object.isMesh)return
  const p=object.geometry.attributes.position
  for(let j=0;j<p.count;j++){
   point.fromBufferAttribute(p,j).applyMatrix4(object.matrixWorld)
   const i=Math.floor(point.x/step)+128*Math.floor(point.y/step)+16384*Math.floor(point.z/step)
   let box=sectors.get(i)
   if(!box){box=new T.Box3();sectors.set(i,box)}
   box.expandByPoint(point)
  }
 }
 if(subject===2){
  parts.body.traverseVisible(support)
  bounds.push(block(0,2.215,0,7.46,.24,7.46,2),block(.28,3.15,9.24,.052,1.21,1.21,1))
 }else if(subject===1){
  parts.body.traverseVisible(support)
  for(const part of wheels)bounds.push(block(part[0],.579,part[1],.293,.59,.59,1))
 }else model.traverseVisible(support)
 for(const box of sectors.values()){
  const {min:p,max:q}=box
  bounds.push(block((p.x+q.x)*.5,(p.y+q.y)*.5,(p.z+q.z)*.5,
   (q.x-p.x)*.5,(q.y-p.y)*.5,(q.z-p.z)*.5))
 }
 return bounds
}
function support(bounds,x,y,z){
 let bound=-Infinity
 for(const p of bounds){
  const a=Math.abs(x*p.a),b=Math.abs(y*p.b),c=Math.abs(z*p.c)
  const reach=p.axis===2?b+Math.sqrt(a*a+c*c):p.axis===1?a+Math.sqrt(b*b+c*c):a+b+c
  bound=Math.max(bound,x*p.x+y*p.y+z*p.z+reach)
 }
 return bound
}
// Solve for the closest balanced view at the chosen safe area, without
// projecting a world-axis bounding box onto a nearly edge-on subject.
export function fullView(bounds,yaw,pitch,camera,target,center,margin=.906){
 const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch)
 const x=s*a,y=b,z=-c*a,vertical=Math.tan(camera.fov*Math.PI/360)*margin,horizontal=vertical*camera.aspect
 const left=support(bounds,x+c/horizontal,y,z+s/horizontal)
 const right=support(bounds,x-c/horizontal,y,z-s/horizontal)
 const high=support(bounds,x-s*b/vertical,y+a/vertical,z+c*b/vertical)
 const low=support(bounds,x+s*b/vertical,y-a/vertical,z-c*b/vertical)
 const u=(right-left)*horizontal*.5,v=(high-low)*vertical*.5
 const d=Math.max(right+left,high+low)*.5
 const depth=x*center.x+y*center.y+z*center.z
 target.set(-c*u-s*b*v+x*depth,a*v+y*depth,-s*u+c*b*v+z*depth)
 return d-depth
}

export const wheels=[-.864,.864].flatMap(x=>[-1.56,.453,1.789].map(z=>[x,z]))
export const landing=[[-.125,-2.7],[.125,-2.7],[-1.48,1.56],[1.48,1.56]]

// Project each wheel contact onto the model's own ground plane, not the
// viewport centre. A broad shadow under the chassis joins the narrow
// pressure patches. A raised helicopter belly leaves a much softer mark.
export function footprint(r,camera,n,pitch){
 if((n!==1&&n!==2)||pitch<-.11)return
 const truck=n===1,fade=Math.min(1,(pitch+.11)*7)
 const floor=truck?0:-2.053,c=r.ctx
 const p=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3()
 c.save();c.globalCompositeOperation='destination-over'
 const contact=(x,z,a,b,amount)=>{
  p.set(x,floor,z).project(camera)
  if(p.z>1||p.z<0)return
  u.set(x+a,floor,z).project(camera).sub(p)
  v.set(x,floor,z+b).project(camera).sub(p)
  const width=r.w*.5,height=r.h*.5
  c.save()
  c.transform(u.x*width,-u.y*height,v.x*width,-v.y*height,(1+p.x)*width,(1-p.y)*height)
  const light=c.createRadialGradient(0,0,0,0,0,1)
  light.addColorStop(0,'rgba(2,6,10,'+amount*fade+')')
  light.addColorStop(.54,'rgba(2,6,10,'+amount*fade*.54+')')
  light.addColorStop(1,'rgba(2,6,10,0)')
  c.fillStyle=light;c.fillRect(-1,-1,2,2);c.restore()
 }
 for(const [x,z] of truck?wheels:landing){
  contact(x,z,truck?.446:.245,truck?.365:.212,.89)
  contact(x,z,truck?.91:.51,truck?.91:.45,.38)
 }
 if(truck){
  for(const z of [-1.45,0,1.32])contact(0,z,1.78,2.24,.48)
 }else contact(.16,.14,2.93,5.63,.36)
 c.restore()
}
