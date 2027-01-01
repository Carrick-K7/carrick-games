import * as T from './vendor/three.module.js'
import {texture} from './geo.js?v=2.22.56'
import {deckAt} from './layout.js?v=2.22.56'
import {dist} from './world.js?v=2.22.56'
import {copyMarks} from './receivers.js?v=2.22.56'
import {mistSheet} from './ignition.js?v=2.22.56'
import {deposits} from './deposits.js?v=2.22.56'
import {chip,flight,scatter} from './spall.js?v=2.22.56'

const obj=new T.Object3D()
function layer(scene,geo,mat,size){
 const g=new T.InstancedMesh(geo,mat,size)
 g.frustumCulled=false;g.count=0;g.visible=false;g.receiveShadow=true;scene.add(g)
 return g
}
function shade(){
 return texture(64,64,c=>{
  const g=c.createRadialGradient(32,32,0,32,32,32)
  g.addColorStop(0,'#130f0be3');g.addColorStop(.47,'#221910ac');g.addColorStop(1,'#241f1b00')
  c.fillStyle=g;c.fillRect(0,0,64,64)
 })
}
function lowMip(){
 return texture(192,192,c=>deposits(c,96))
}
function dustLine(scene){
 return Array.from({length:18},(_,i)=>{
  const map=mistSheet(i%4)
  const m=new T.SpriteMaterial({map,transparent:true,depthWrite:false,color:0xd1baa1})
  const cloud=new T.Sprite(m)
  cloud.visible=false;scene.add(cloud)
  return cloud
 })
}
function sweep(cloud,i,b,t){
 const side=i%3!==1,sign=i%2?-1:1
 const slow=i%4===0,life=slow?2.27:1.56
 const u=(t-.023*(1+Math.sin(i*2.7)))/life
 if(!(u>0&&u<1))return
 const front=1-(1-u)**4,v=i*2.39996
 const d=(slow?.63:1.67)*front*(.83+.19*Math.cos(v))
 const x=side?sign*(b.w*.5+d):Math.sin(v)*.39*b.w
 const z=side?Math.sin(v)*.42*b.d:sign*(b.d*.5+d*.72)
 const y=.117+front*(slow?.42:.19)+u*u*(slow?1.38:.55)
 const size=.49+1.8*front+u*1.37
 cloud.visible=true
 cloud.position.set(b.x+x+u*u*.78,y,b.z+z+u*u*.24)
 cloud.scale.set(size*1.48,size*(slow?.91:.56),1)
 cloud.material.rotation=.51*Math.cos(v)+sign*u*.39
 cloud.material.opacity=.64*Math.min(1,18*u)*(1-u)**1.42
}
export class Ruins{
 constructor(scene,soft,receivers){
  this.soft=soft;this.receivers=receivers
  this.dust=dustLine(scene)
  this.mesh=[0,1,2].map(i=>layer(scene,chip(i),new T.MeshStandardMaterial({
   vertexColors:true,roughness:i===1?.47:.88,metalness:i===1?.49:.031
  }),27))
  this.shade=layer(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({
   map:shade(),transparent:true,depthWrite:false,opacity:.66
  }),27)
  this.patches=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({
   map:lowMip(),depthWrite:false,transparent:true,opacity:.87
  }))
  this.patches.frustumCulled=false;this.patches.renderOrder=-2
  this.shade.renderOrder=-1
  scene.add(this.patches)
  this.reset()
 }
 reset(){
  this.broken=[];this.marks=[];this.patches.visible=false
  for(const o of this.dust)o.visible=false
  this.shade.visible=false
  for(const g of this.mesh)g.visible=false
 }
 refine(img){
  const m=this.patches.material
  if(img?.width!==1024||img.height!==1024||m.map.image===img)return
  const tex=new T.Texture(img)
  tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true
  m.map.dispose();m.map=tex
 }
 deposit(x,z,t,side,angle,k){
  // Clip onto the apron AND the two paint planes, never the roof above.
  const a=this.receivers.stamp({surface:'dirt',at:{x,y:0,z}},side,angle,0)
  if(!a)return
  for(let i=0;i<a.uv.length;i+=2){
   a.uv[i]=(8*a.uv[i]+(k&1))*.5
   a.uv[i+1]=(4*a.uv[i+1]-2-(k>>1))*.5
   a.points[i*1.5+1]-=.00047
  }
  a.expires=k===3?Infinity:t+84;a.shown=true
  if(this.marks.length>=18)this.marks.splice(this.marks.findIndex(o=>Number.isFinite(o.expires)),1)
  this.marks.push(a)
  copyMarks(this.patches,this.marks)
 }
 burn(e,t,wet){
  const {x,y,z}=e
  if(wet||y>1.16||deckAt(x,z,0)>.021)return
  const seed=Math.abs(Math.floor(t*253+x*664-z*671))
  this.deposit(x,z,t,(e.source===4?2.87:4.14)/(1+.49*y),seed*.223,seed%3)
 }
 collapse(b,t){
  if(!b)return
  this.deposit(b.x,b.z,t,8.2,0,3)
  const items=scatter(b)
  // Settle on any raised stripe at the final resting point, never on
  // the mezzanine spanning this bay. Geometry is in world coordinates.
  for(const o of items){
   const x=o.x+o.dx,z=o.z+o.dz
   o.base=this.receivers.stamp({surface:'dirt',at:{x,y:0,z}},.05,0,0)?.center.y||0
  }
  this.broken=[{t,b,items}]
 }
 draw(t,p){
  if(this.marks.some(o=>o.expires<=t)){
   this.marks=this.marks.filter(o=>o.expires>t)
   copyMarks(this.patches,this.marks)
  }
  for(const o of this.dust)o.visible=false
  const q=this.shade
  q.count=0
  for(const g of this.mesh)g.count=0
  for(const {t:start,b,items} of this.broken){
   const d=dist(p,b)
   if(d>(this.soft?46:85))continue
   if(t-start<2.34)for(let i=0;i<this.dust.length;i++)sweep(this.dust[i],i,b,t-start)
   const count=d<19?items.length:d<32?15:6
   for(let k=0;k<count;k++){
    const o=items[k],g=this.mesh[o.kind]
    const pose=flight(o,g.geometry.userData.support,t-start)
    if(!pose)continue
    const {matrix,lift}=pose,m=matrix.elements
    m[13]+=o.base
    g.setMatrixAt(g.count++,matrix)
    if(lift>.28||d>32)continue
    const fade=1-lift/.28
    obj.position.set(m[12],o.base+.00133,m[14])
    obj.rotation.set(-Math.PI/2,Math.atan2(-m[2],m[0]),0,'YXZ')
    obj.scale.set((o.width+.053)*1.57*fade,(o.depth+.042)*1.74*fade,1)
    obj.updateMatrix();q.setMatrixAt(q.count++,obj.matrix)
   }
  }
  for(const g of [...this.mesh,q]){g.visible=g.count>0;if(g.visible)g.instanceMatrix.needsUpdate=true}
 }
}
