import * as T from './vendor/three.module.js'
import {texture} from './geo.js?v=2.7.0'
import {deckAt} from './layout.js?v=2.7.0'
import {dist} from './world.js?v=2.7.0'
// Render incoming fragments and settled wreckage in the same bounded pools.
// Their trajectories depend on event time so even missed frames end in the same pose.
const obj=new T.Object3D()
function layer(scene,geo,mat,size){
 const g=new T.InstancedMesh(geo,mat,size)
 g.frustumCulled=false;g.count=0;g.visible=false;g.receiveShadow=true;scene.add(g)
 return g
}
function scorch(){
 return texture(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,62)
  g.addColorStop(0,'#151313e6');g.addColorStop(.52,'#1d1918b2');g.addColorStop(1,'#33241a00')
  c.fillStyle=g;c.fillRect(0,0,128,128)
  for(let j=0;j<460;j++){
   c.fillStyle=j%3?'#13141183':'#3d2e215c'
   const a=j*2.349,r=(j*43)%61
   c.fillRect(64+Math.sin(a)*r,64+Math.cos(a)*r,1+j%3,1+(j%2))
  }
 })
}
export class Ruins{
 constructor(scene,soft){
  this.soft=soft
  const block=new T.BoxGeometry()
  this.mesh=[0x765438,0x444c4b,0x899292,0xb4864e].map(color=>layer(scene,block,new T.MeshLambertMaterial({color}),384))
  this.patches=layer(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({map:scorch(),depthWrite:false,transparent:true,opacity:.78}),96)
  this.reset()
 }
 reset(){this.broken=[]}
 collapse(b,t){
  if(!b)return
  let seed=b.index*349+992
  const rand=(lo,hi)=>lo+(hi-lo)*(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const items=[],panel=b.type==='panel',wood=b.type==='crate'
  const n=panel?23:15
  for(let i=0;i<n;i++){
   const big=panel&&i<6
   const vx=rand(-2.6,2.6),vz=rand(-3.5,3.5),vy=rand(.2,3.8),y=b.y+rand(.24,b.h)
   const x=b.x+b.w*rand(-.45,.45),z=b.z+b.d*rand(-.45,.45),life=(vy+Math.sqrt(vy*vy+25*y))/12.5
   const h=rand(.025,.076),width=big?rand(.67,1.51):rand(.1,.53)
   items.push({x,y,z,vx,vz,vy,life,h,width,depth:big?rand(.33,.77):wood?rand(.03,.108):rand(.04,.23),
    mesh:this.mesh[wood?(i%2?0:3):i%6===3?3:i%2?1:2],rot:rand(-2,2),angle:rand(-3,3),spin:rand(-6,6)})
  }
  this.broken.push({t,b,items})
  if(this.broken.length>96)this.broken.shift()
 }
 draw(t,p){
  const q=this.patches
  q.count=0
  for(const g of this.mesh)g.count=0
  for(const {t:start,b,items} of this.broken){
   const d=dist(p,b)
   if(d>(this.soft?46:85))continue
   const age=t-start+.016
   obj.position.set(b.x,b.y+.023,b.z);obj.rotation.set(-Math.PI/2,0,0)
   obj.scale.set(1.68*b.w,Math.max(3,b.d*2),1)
   obj.updateMatrix();q.setMatrixAt(q.count++,obj.matrix)
   const count=d<19?items.length:d<32?8:3
   for(let k=0;k<count;k++){
    const o=items[k],g=o.mesh
    if(g.count>=384)continue
    const dt=Math.min(o.life,age),u=Math.max(0,age-o.life)
    const along=dt*.61+Math.min(u,.33)*.31,x=o.x+o.vx*along,z=o.z+o.vz*along
    const bounce=Math.sin(Math.min(1,u/.31)*Math.PI)*.152
    const height=dt<o.life?o.y+o.vy*dt-6.25*dt*dt:0
    obj.position.set(x,o.h*.55+.012+deckAt(x,z)+height+bounce,z)
    obj.rotation.set((o.rot+o.spin*dt)*Math.max(0,1-dt/o.life)+bounce,o.angle+along*o.spin,o.rot*.048+height*.49)
    obj.scale.set(o.width,o.h,o.depth);obj.updateMatrix()
    g.setMatrixAt(g.count++,obj.matrix)
   }
  }
  for(const g of [...this.mesh,q]){g.visible=g.count>0;if(g.visible)g.instanceMatrix.needsUpdate=true}
 }
}
