import {plinth} from './tanks.js?v=2.22.20'
import * as T from './vendor/three.module.js'
import {rand,dist} from './world.js?v=2.22.20'
import {texture} from './geo.js?v=2.22.20'
const V=(...v)=>new T.Vector3(...v)
const materials={
 metal:[0xffbe71,0x514c46,7,0xffba66],
 stone:[0xaaa697,0x6e6358,8,0xcebfa4],
 timber:[0xcd985c,0x8b5c41,9,0xcb985d],
 dirt:[0x7d756d,0x4e4537,5,0x817667],
 fabric:[0x9b9885,0x373b36,5,0xb5b199]
}
const normal=V(0,0,1),mat=new T.Matrix4(),rot=new T.Quaternion(),v=V(),p=V(),sc=V()
export class Contacts{
 constructor(scene){
  const geom=new T.BoxGeometry(),mark=new T.PlaneGeometry()
  this.spray=[];this.marks=[];this.batch={}
  for(const [k,colors] of Object.entries(materials)){
   this.batch[k]=colors.slice(0,2).map(color=>{
    const mesh=new T.InstancedMesh(geom,new T.MeshBasicMaterial({color}),60)
    mesh.count=0;mesh.frustumCulled=false;scene.add(mesh);return mesh
   })
  }
  const chip=texture(128,128,c=>{
   for(const [r,col] of [[53,'#38332e'],[42,'#9f9385'],[36,'#312c27'],[20,'#100f0f']]){
    c.fillStyle=col;c.beginPath()
    for(let i=0;i<25;i++){
     const a=Math.PI*i*.08,t=r*(.95+.12*Math.sin(i*7.6)+.11*Math.cos(i*3.2))
     c.lineTo(64+t*Math.cos(a),64+t*Math.sin(a))
    }
    c.closePath();c.fill()
   }
  })
  this.stamps=new T.InstancedMesh(mark,new T.MeshBasicMaterial({map:chip,alphaTest:.63,side:T.DoubleSide}),52)
  this.stamps.count=0;this.stamps.frustumCulled=false;scene.add(this.stamps)
 }
 reset(){this.marks.length=this.spray.length=0}
 emit(r,e,fx){
  if(!e.at)return
  const k=e.surface||'fabric',hit=k==='fabric',a=e.at,b=e.box,t=r.time
  const d=dist(a,r.p)
  if(d>83)return
  const [, ,n,dust]=materials[k],hot=k==='metal',wood=k==='timber'
  const N=V(0,1,0)
  if(hit)N.set(r.p.x-a.x,0,r.p.z-a.z).normalize()
  else if(b&&Math.abs(a.y-b.top)>.004){
   if(b.type==='tank'&&a.y>b.y+plinth+.004)N.set(a.x-b.x,0,a.z-b.z).normalize()
   else if(b.type==='tank'&&Math.abs(a.y-b.y-plinth)<=.004)N.set(0,1,0)
   else if(Math.min(Math.abs(a.x-b.minX),Math.abs(a.x-b.maxX))<.006)N.set(Math.sign(a.x-b.x),0,0)
   else N.set(0,0,Math.sign(a.z-b.z))
  }
  const origin=V(a.x,a.y,a.z).addScaledVector(N,hit?.34:.092)
  if(!hit){
   rot.setFromUnitVectors(normal,N).multiply(new T.Quaternion().setFromAxisAngle(normal,rand(0,6.28)))
   const size=rand(.078,.132)*(r.gun.bolt?1.49:1)
   const spot=V(a.x,a.y,a.z).addScaledVector(N,k==='dirt'?.014:.041)
   this.marks.push({b,t,m:new T.Matrix4().compose(spot,rot,sc.set(size,size,1))})
   if(this.marks.length>52)this.marks.shift()
  }
  if(hot)fx(origin.x,origin.y,origin.z,.46,0xffae50,.072)
  const strength=hit?.29:hot?.37:wood?.46:.71
  fx(origin.x,origin.y,origin.z,strength*(r.gun.bolt?1.6:1),dust,hit?.17:.333,true)
  for(let i=0;i<n&&this.spray.length<147;i++){
   const dir=V(rand(-1,1),rand(-.3,1.15),rand(-1,1)).normalize().addScaledVector(N,rand(.34,1.1))
   const speed=rand(1.6,hot?7.2:4.1)
   this.spray.push({origin,t,k,life:rand(.107,hot?.236:.354),drift:dir.multiplyScalar(speed),length:rand(.035,.097)*(hot?1.63:wood?1.24:.68),width:rand(.008,.022),batch:this.batch[k][hot?+(i%4===0):i%2]})
  }
 }
 draw(t){
  for(const group of Object.values(this.batch))for(const mesh of group)mesh.count=0
  let j=0
  for(const s of this.spray){
   const h=t-s.t+.013,u=h/s.life
   if(u>1||s.batch.count>=60)continue
   this.spray[j++]=s
   p.copy(s.origin).addScaledVector(s.drift,h*(1-h*.68));p.y-=h*h*6.5
   v.copy(s.drift);v.y-=h*13;v.normalize()
   rot.setFromUnitVectors(normal,v)
   mat.compose(p,rot,sc.set(s.width,s.width*.89,s.length*(1-u*.68)))
   s.batch.setMatrixAt(s.batch.count++,mat)
  }
  this.spray.length=j
  for(const group of Object.values(this.batch))for(const mesh of group){
   mesh.visible=mesh.count>0;if(mesh.visible)mesh.instanceMatrix.needsUpdate=true
  }
  this.stamps.count=0
  for(const a of this.marks)if(!a.b?.dead&&t-a.t<32)this.stamps.setMatrixAt(this.stamps.count++,a.m)
  this.stamps.visible=this.stamps.count>0;if(this.stamps.visible)this.stamps.instanceMatrix.needsUpdate=true
 }
}
