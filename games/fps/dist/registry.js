import * as T from './vendor/three.core.js'
import {PI,texture} from './geo.js?v=2.22.16'

// Share one sign sheet across every static object. Per-object numbers live
// on the sheet so crates, gates and container fittings can remain instanced.
const prefixes={crate:'BX',panel:'F',container:'DH',depot:'DOCK',customs:'YD',wagon:'SR'}
export function register(boxes){
 const order={},labels=[]
 for(const b of boxes){
  if(!prefixes[b.type]||b.type==='crate'&&b.area!==undefined)continue
  const i=order[b.type]=(order[b.type]||0)+1
  const num=b.type==='container'?String(216700+i*21):String(i).padStart(2,'0')
  labels.push({b,code:prefixes[b.type]+'  '+num,large:b.type==='depot'||b.type==='customs'||b.type==='wagon'})
 }
 return labels
}

export function markPort(g,m,boxes){
 const entries=register(boxes),nx=8,ny=Math.ceil(entries.length/nx)
 const map=texture(128*nx,32*ny,c=>{
  c.textAlign='center';c.textBaseline='middle'
  for(const [i,{code,large,b}] of entries.entries()){
   const x=i%nx*128,y=Math.floor(i/nx)*32
   c.fillStyle=large?b.z>90?'#334f52':b.z<-90?'#635044':'#354754':'#cfc5ae'
   c.fillRect(x,y,128,32)
   c.fillStyle=large?'#f2e8cd':'#2a3232'
   c.font='bold 23px monospace'
   c.fillText(code,x+64,y+17,114)
   for(const s of [-1,1])c.fillRect(x+63+58*s,y+15,2,2)
  }
 })
 map.anisotropy=4
 m.registration=new T.MeshLambertMaterial({map,vertexColors:true})
 for(const [i,{b}] of entries.entries()){
  const can=b.type==='container',u=(i%nx+.012)/nx,v=ny-1-Math.floor(i/nx)+.035
  g.at(b.x,b.y,b.z,can&&b.d>b.w?PI/2:0)
  for(const s of [-1,1]){
   function plate(x,y,z,w,h,side=false){
    g.add('plane',x,y,z,w,h,1,0xffffff,'registration',0,side?s*PI/2:s===1?0:PI,0,.976/nx,ny,v,.93,u)
   }
   switch(b.type){
    case 'crate':plate(.271*s,.48,.832*s,.47,.13);break
    case 'panel':plate(.271*s,1.55,(b.d/2+.04)*s,.59,.16);break
    case 'container':
     plate(4.76*s,2.31,1.493*s,1.51,.38)
     plate(6.059*s,2.322,.703*s,.81,.207,true)
     break
    case 'depot':plate(b.w*.372*s,2.92,(b.d/2+.29)*s,Math.min(b.w*.214,2.8),.681);break
    case 'customs':plate((b.w/2+.058)*s,b.h-1.37,0,2.89,.746,true);break
    case 'wagon':plate(1.855*s,2.98,3.416*s,2.13,.551,true);break
   }
  }
  g.reset()
 }
}
