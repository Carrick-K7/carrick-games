// Mount the same cast pulls on either side of the glass. Curved surfaces
// use a continuous warm edge reflection and a soft dark bounce at the foot.
import {detailMesh} from './detail-mesh.js'
import {fittings} from './sg-pull.js'
import {bakedTriangle} from './geo.js'
import {LIT} from './render.js'

const {max,abs,hypot,exp}=Math
const finish={rubber:0x282724,rosette:0xd7ae73,neck:0xc99a55,grip:0xe1b871,ferrule:0xecc98a}
let assembly

export function doorPull(x,y,z,metal){
 assembly??=detailMesh(fittings,.0001)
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
