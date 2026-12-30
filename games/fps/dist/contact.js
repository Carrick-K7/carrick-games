import * as T from './vendor/three.module.js'
import {dist} from './world.js?v=2.22.41'
import {roomAt} from './layout.js?v=2.22.41'
import {yardSample} from './raster.js?v=2.22.41'
import {impressions} from './impact-art.js?v=2.22.41'
import {Receivers,faceAt,updateMarks} from './receivers.js?v=2.22.41'
const V=(...v)=>new T.Vector3(...v)
const materials={
 metal:[0xffcc7e,0x6f706e,10,0xaaa191],
 stone:[0xc4bdae,0x807b70,11,0xc4b8a0],
 timber:[0xe1b879,0x935c34,11,0xd6a260],
 dirt:[0x998368,0x5d5243,7,0x887b6a],
 pool:[0xc6deeb,0x6a7c80,10,0x9cb2ba],
 fabric:[0xb2b19b,0x525448,7,0xb9b499]
}
const normal=V(0,0,1),mat=new T.Matrix4(),rot=new T.Quaternion(),v=V(),p=V(),sc=V(),twist=new T.Quaternion()

// Use the road shader's actual waterline. Damp asphalt still throws grit.
export function groundKind(x,z,data){
 if(roomAt(x,z)>=0)return 'stone'
 if(data){
  const fill=.68*yardSample(data,x/13.5,z/18.7)+.32*yardSample(data,(.88*z-.47*x)/5.73,(.47*z+.88*x)/5.73)-
   .035*(yardSample(data,x/1.22,z/1.22,2)-.5)
  if(fill>.6395)return 'pool'
 }
 return 'dirt'
}

// The local Z axis follows velocity. A hot particle has a bright head
// with a tapered tail. Timber and cloth tumble around the narrow axis.
function flake(kind,side){
 const ember=kind==='metal'&&!side,shred=kind==='fabric'||kind==='timber',drop=kind==='pool'
 const steps=drop?7:shred?4:5
 const vertices=[],index=[]
 const rim=ember?.34:drop?-.06:side?.21:-.16
 for(let i=0;i<steps;i++){
  const a=i*2*Math.PI/steps,r=i%3===0?.62:1
  vertices.push(.59*r*Math.cos(a),.46*r*Math.sin(a),rim+(shred?.14*Math.cos(a):0))
  const j=(i+1)%steps
  index.push(i,j,steps,j,i,steps+1)
 }
 vertices.push(ember||drop?0:.12,0,.5,shred?-.25:0,side?.12:0,-.5)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(vertices.length/3*2),2))
 g.setIndex(index);g.computeVertexNormals()
 return g
}
export class Contacts{
 constructor(scene,map,software){
  this.receivers=new Receivers(scene,map)
  this.yard=map.ground.material.uniforms?.yard?.value?.image.data
  this.spray=[];this.marks=[];this.batch={};this.last=0
  for(const [k,colors] of Object.entries(materials)){
   this.batch[k]=colors.slice(0,2).map((color,i)=>{
    const bright=k==='metal'&&!i
    const m=bright?new T.MeshBasicMaterial({color}):new T.MeshLambertMaterial({color})
    const mesh=new T.InstancedMesh(flake(k,i),m,60)
    mesh.count=0;mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);return mesh
   })
  }
  this.stamps=new T.Mesh(new T.BufferGeometry(),impressions(software))
  this.stamps.receiveShadow=true
  this.stamps.visible=false;this.stamps.frustumCulled=false;scene.add(this.stamps)
 }
 reset(){
  this.marks.length=this.spray.length=this.last=0
  this.dirty=true;this.draw(0)
 }
 emit(r,e,fx){
  const a=e.at
  if(!a||dist(a,r.p)>83)return
  const k=e.surface==='dirt'?groundKind(a.x,a.z,this.yard):e.surface||'fabric'
  const hit=k==='fabric',wet=k==='pool',hot=k==='metal',wood=k==='timber'
  const t=r.time,bolt=e.gun?.bolt??r.gun.bolt
  const [, ,n,dust]=materials[k]
  // Rendering never advances the simulation's random sequence.
  let seed=(Math.round(a.x*6101)^Math.round(a.y*12369)^Math.round(a.z*3107)^++this.last*0x9e3779b1)>>>0
  const rand=(lo,hi)=>lo+(hi-lo)*((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const N=faceAt(e)
  let origin=V(a.x,a.y,a.z)
  if(hit)N.set(r.p.x-a.x,0,r.p.z-a.z).normalize()
  else{
   const tile=(hot?0:k==='stone'?8:wood?16:wet?28:24)+Math.floor(rand(0,wet||k==='dirt'?4:8))
   const size=rand(.086,.139)*(bolt?1.42:1)*(wet?1.57:hot?.88:1)
   const angle=wood?(Math.abs(N.y)>.96?Math.PI/2:0)+rand(-.044,.044):rand(0,Math.PI*2)
   const shooter=e.a
   const eye=shooter===r.p?V(r.eyeX,r.eye,r.eyeZ):
    shooter?V(shooter.x,shooter.y+1.42-.41*shooter.duck,shooter.z):null
   const mark=this.receivers.stamp(e,size,angle,tile,eye)
   if(mark){
    N.copy(mark.n);origin.copy(mark.center)
    this.marks.push({...mark,t});this.dirty=true
    if(this.marks.length>52)this.marks.shift()
   }
  }
  origin.addScaledVector(N,hit?.29:.018)
  if(hot)fx(origin.x,origin.y,origin.z,.312,0xffb45d,.061)
  const strength=hit?.19:wet?.27:hot?.24:wood?.42:.64
  fx(origin.x,origin.y,origin.z,strength*(bolt?1.37:1),dust,hit||wet?.14:hot?.19:.34,true)
  for(let i=0;i<n&&this.spray.length<147;i++){
   const dir=V(rand(-1,1),rand(-.42,1.15),rand(-1,1)).normalize()
   const speed=rand(1.4,hit?2.35:hot?8.3:4.4)
   dir.addScaledVector(N,Math.max(0,-dir.dot(N))+rand(.16,.71)).normalize()
   const side=hot?+(i%4===0):i%2,glow=hot&&!side
   const length=rand(.034,.108)*(glow?1.65:wood?1.08:hit?.56:wet?.38:.41)
   const width=rand(.008,.021)*(glow?.52:hit?.39:wood?.76:wet?.85:1.41)
   const life=rand(.093,glow?.21:wet?.229:hit?.25:.363)
   this.spray.push({origin,t,life,drift:dir.multiplyScalar(speed),length,width,
    spin:glow||wet?0:rand(-26,26),angle:rand(0,6.28),flat:wood||hit?.31:.9,batch:this.batch[k][side]})
  }
 }
 draw(t){
  for(const group of Object.values(this.batch))for(const mesh of group)mesh.count=0
  let j=0
  for(const s of this.spray){
   const h=t-s.t+.009,u=h/s.life
   if(u>1||s.batch.count>=60)continue
   p.copy(s.origin).addScaledVector(s.drift,h*(1-h*.68));p.y-=h*h*6.5
   if(p.y<.002)continue
   this.spray[j++]=s
   v.copy(s.drift).multiplyScalar(1-h*1.36);v.y-=h*13;v.normalize()
   rot.setFromUnitVectors(normal,v).multiply(twist.setFromAxisAngle(normal,s.angle+h*s.spin))
   if(s.spin)rot.multiply(twist.setFromAxisAngle(axis,h*s.spin))
   const f=1-u*u
   mat.compose(p,rot,sc.set(s.width*f,s.width*s.flat*f,s.length*(1-u*.72)))
   s.batch.setMatrixAt(s.batch.count++,mat)
  }
  this.spray.length=j
  for(const group of Object.values(this.batch))for(const mesh of group){
   mesh.visible=mesh.count>0;if(mesh.visible)mesh.instanceMatrix.needsUpdate=true
  }
  updateMarks(this,t)
 }
}
const axis=V(1,0,0)
