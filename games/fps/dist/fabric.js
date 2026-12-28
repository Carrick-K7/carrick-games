// A fixed time step keeps the hoist pinned and the fabric stable at both frame-rate extremes.
import * as T from './vendor/three.module.js'
import {texture} from './geo.js?v=2.22.15'
const {sin,cos,min,max,sqrt}=Math
const NX=18,NY=10,ROW=NX+1,dt=1/60
const width=2.55,height=1.45
export class Banner{
 constructor(phase=0){
  const geo=this.geo=new T.PlaneGeometry(width,height,NX,NY)
  this.p=geo.attributes.position.array
  this.rest=this.p.slice()
  this.prior=this.p.slice()
  this.time=phase
  this.acc=0
  const links=[]
  const add=(i,j,rigidity)=>{
   const a=3*i,b=3*j
   const length=Math.hypot(this.p[a]-this.p[b],this.p[a+1]-this.p[b+1])
   const wa=i%ROW?1:0,wb=j%ROW?1:0,inv=rigidity/(wa+wb||1)
   if(wa+wb)links.push(a,b,length,wa*inv,wb*inv)
  }
  const c=new Float32Array(this.p.length)
  for(let y=0;y<=NY;y++)for(let x=0;x<=NX;x++){
   const i=y*ROW+x
   if(x)add(i,i-1,.97)
   if(y)add(i,i-ROW,.96)
   if(x&&y){add(i,i-ROW-1,.38);add(i-1,i-ROW,.38)}
   if(x>=2)add(i,i-2,.21)
   if(y>=2)add(i,i-2*ROW,.22)
   const value=.75+sin(y*.52+x*.9)*.05+sin(x*3.36+y*.59)*.088
   c.fill(value,i*3,i*3+3)
  }
  geo.setAttribute('color',new T.BufferAttribute(c,3));geo.userData.forge=true
  geo.attributes.position.setUsage(T.DynamicDrawUsage)
  this.links=Float32Array.from(links)
  for(let i=0;i<36;i++)this.step()
  this.advance(0)
 }
 step(){
  const p=this.p,last=this.prior,links=this.links
  const t=this.time+=dt,pressure=1+.27*sin(2.1*t)+.16*sin(.94*t)
  for(let y=0;y<=NY;y++)for(let x=1;x<=NX;x++){
   const i=3*(y*ROW+x),u=x/NX,v=y/NY
   let X=p[i],Y=p[i+1],Z=p[i+2]
   const wave=sin(t*7-u*8+v*.87)+.47*cos(t*12-u*15-v*1.56)
   p[i]=X+(X-last[i])*.956+dt*dt*(16.5*pressure+wave*2.6)
   p[i+1]=Y+(Y-last[i+1])*.952+dt*dt*(-7.15+2.4*sin(t*3.6-4*u)+2.1*wave)
   p[i+2]=Z+(Z-last[i+2])*.95+dt*dt*(19*pressure*wave+3.3*cos(2.6*t)-5*Z)
   last[i]=X;last[i+1]=Y;last[i+2]=Z
  }
  for(let k=0;k<4;k++){
   for(let l=(k&1)?links.length-5:0;l>=0&&l<links.length;l+=(k&1)?-5:5){
    const i=links[l],j=links[l+1],x=p[i]-p[j],y=p[i+1]-p[j+1],z=p[i+2]-p[j+2]
    const s=1-links[l+2]/sqrt(x*x+y*y+z*z+1e-12)
    const a=s*links[l+3],b=s*links[l+4]
    p[i]-=x*a;p[i+1]-=y*a;p[i+2]-=z*a;p[j]+=x*b;p[j+1]+=y*b;p[j+2]+=z*b
   }
  }
  // Limit tensile strain along each warp yarn, with the fixed edge as a reference.
  const limit=width/NX*1.025
  for(let row=0;row<=NY;row++)for(let u=1;u<=NX;u++){
   const a=3*(row*ROW+u),b=a-3
   const x=p[a]-p[b],y=p[a+1]-p[b+1],z=p[a+2]-p[b+2],d=x*x+y*y+z*z
   if(d<=limit*limit)continue
   const k=limit/sqrt(d)
   p[a]=p[b]+k*x;p[a+1]=p[b+1]+k*y;p[a+2]=p[b+2]+k*z
  }
 }
 advance(elapsed){
  this.acc+=min(.1,max(0,elapsed))
  while(this.acc>=dt){this.acc-=dt;this.step()}
  this.geo.attributes.position.needsUpdate=true
  this.geo.computeVertexNormals()
 }
}
let canvas
function weave(){
 if(!canvas)canvas=texture(512,288,(c,w,h)=>{
  c.fillStyle='#bebebc';c.fillRect(0,0,w,h)
  c.fillStyle='#4d4f50';c.fillRect(0,0,25,h);c.fillRect(44,0,8,h)
  c.fillRect(0,14,w,5);c.fillRect(0,h-19,w,5)
  c.fillStyle='#fff'
  for(let i=0;i<3;i++){
   c.beginPath();c.moveTo(169+i*57,210);c.lineTo(207+i*57,210)
   c.lineTo(274+i*57,78);c.lineTo(236+i*57,78);c.fill()
  }
  c.strokeStyle='#faf8e0aa';c.lineWidth=1.3;c.setLineDash([4,2]);c.strokeRect(6,6,w-12,h-12)
  for(let v=0;v<h;v+=2){c.fillStyle='rgba(25,27,29,'+(.054+.045*Math.sin(v*1.127))+')';c.fillRect(0,v,w,1)}
  for(let u=0;u<w;u+=3){c.fillStyle='#fff1';c.fillRect(u,0,1,h)}
 })
 return canvas
}
export function marker(offset){
 const cloth=new Banner(offset)
 const mat=new T.MeshLambertMaterial({map:weave(),vertexColors:true,side:T.DoubleSide})
 const o=new T.Mesh(cloth.geo,mat)
 o.advance=dt=>cloth.advance(dt)
 o.castShadow=o.receiveShadow=true
 return o
}
