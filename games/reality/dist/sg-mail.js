// One set of fittings, attached in the local frame of each door. The
// photograph-free atlas underneath supplies the distant representation.
import {model,face} from './geo.js'
import {onWall} from './sg-frontage.js'
import {groundAt} from './sg-relief.js'
import {LIT,sphereVisible} from './render.js'
import {detailMesh} from './detail-mesh.js'
import {mailFittings} from './sg-cassette.js'

const colours={hood:0xacc3b8,frame:0x96a9a3,paper:0xede3bc,seal:0x2c4248,collar:0xced0bf,plug:0xc5ab72}
const {hypot,max,min}=Math
let source
function stamp(){
 source??=detailMesh(mailFittings,.00001)
 for(const [name,{points,triangles}]of Object.entries(source)){
  for(const [a,b,c,nx,ny,nz]of triangles){
   const p=points[a],q=points[b],r=points[c],top=max(p[2],q[2],r[2])
   // Discard mating caps at the base, retaining the recess at the bottom
   // of the keyway. The rear of the stamp is already a steel door.
   if(top<.0001)continue
   const lo=min(p[2],q[2],r[2])
   const key=name==='plug'&&lo>.003&&lo<.004
   const matte=name==='paper'||name==='seal'
   const glint=matte?0:max(0,-.36*nx+.58*ny+.73*nz)**12
   const value=key?.24:(.57+.24*ny+.275*nz-.095*nx+.56*glint)
   const shade=top<.006&&!matte?value*.88:value
   face(p,q,r,null,key?0x382f24:colours[name],LIT,shade)
  }
 }
}
export function mailCells(cb){
 for(let i=0;i<4;i++)for(let j=0;j<7;j++)cb(-1.046+(i-1.5)*.335,1.23+(j-3)*.171,j)
}
export function buildMail({edge,centre,half}){
 const along=centre-half+.207,{x,z}=onWall(edge,along,-1.046)
 return {edge,along,x,y:1.23+groundAt(x,z),z,mounts:null,mesh:null}
}
function mount(bank){
 const {edge,along}=bank,mounts=[]
 mailCells((d,y)=>{
  const {x,z,h}=onWall(edge,along,d)
  mounts.push([x,y+groundAt(x,z),z,h-Math.PI/2])
 })
 bank.mesh=model(stamp)
 bank.mounts=mounts
}
export function showMail(bank,cam,show,visible=sphereVisible){
 // At 28 m the largest stand-off subtends < 1 px at the default 1080p
 // field of view. The support, label, slot and its 20 mm return stay.
 // A district can be built hundreds of metres before the first sight
 // of the bank. Only upload once it enters a main or mirror view.
 if(cam){
  const {x,y,z}=bank
  if(hypot(cam[0]-x,cam[1]+groundAt(cam[0],cam[2])-y,cam[2]-z)>28||!visible(x,y,z,1.05))return
 }
 if(!bank.mesh)mount(bank)
 for(const args of bank.mounts)show(bank.mesh,...args)
}
