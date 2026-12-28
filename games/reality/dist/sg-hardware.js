// Mount the same cast pulls on either side of the glass. Curved surfaces
// use a continuous warm edge reflection and a soft dark bounce at the foot.
import {fittings} from './sg-pull.js'
import {bakedTriangle} from './geo.js'
import {LIT} from './render.js'

const {max,abs,hypot,exp}=Math
const finish={rubber:0x282724,rosette:0xd7ae73,neck:0xc99a55,grip:0xe1b871,ferrule:0xecc98a}
let assembly
function decode(){
 const parts={}
 for(const [name,data]of Object.entries(fittings)){
  const raw=Uint8Array.from(atob(data),c=>c.charCodeAt(0)),b=new DataView(raw.buffer)
  const count=b.getUint16(0,true),mm=i=>b.getInt16(i,true)*.0001
  const points=Array.from({length:count},(_,i)=>[mm(2+6*i),mm(4+6*i),mm(6+6*i)])
  const triangles=[]
  for(let j=count*6+2;j<raw.length;j+=6){
   const ids=[0,2,4].map(k=>b.getUint16(j+k,true))
   const [a,c,d]=ids.map(k=>points[k])
   const p=c.map((v,i)=>v-a[i]),q=d.map((v,i)=>v-a[i])
   const n=p.map((v,i)=>p[(i+1)%3]*q[(i+2)%3]-p[(i+2)%3]*q[(i+1)%3])
   const length=hypot(...n)
   triangles.push([...ids,...n.map(v=>v/length)])
  }
  parts[name]={points,triangles}
 }
 return parts
}

export function doorPull(x,y,z,metal){
 assembly??=decode()
 function draw(name,along,ys,zs){
  const {points,triangles}=assembly[name]
  const upright=name==='grip'||name==='ferrule'
  const pos=points.map(([a,b,c])=>[x+a,y+along+ys*b,z+zs*c,a/.062,(b+along+c*.37)/.197])
  const tint=finish[name],tex=name==='rubber'?LIT:metal
  for(const [i,j,k,nx,ny,nz]of triangles){
   const side=upright?ny:nz
   const light=id=>{
    const [a,b,c]=points[id],d=upright?c-.065:b
    const streak=(-.51*a+.86*d)/max(.0001,hypot(a,d))
    const glint=max(0,streak)**18
    const contact=upright?.24*exp(-abs(abs(b)-.229)*67):.18*exp(-c*26)
    const ambient=.55+.23*ys*ny+.18*nz-.13*nx
    return ambient+.22*ys*ny+.6*glint*(1-abs(side))-contact+.075*streak
   }
   bakedTriangle(pos[i],pos[j],pos[k],tex,tint,light(i),light(j),light(k))
  }
 }
 for(const zs of [-1,1]){
  draw('grip',0,1,zs)
  for(const ys of [-1,1]){
   draw('ferrule',0,ys,zs)
   for(const key of ['rubber','rosette','neck'])draw(key,ys*.229,1,zs)
  }
 }
}
