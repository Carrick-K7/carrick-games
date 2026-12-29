// Small prelit interiors. Upload individual surfaces only as their neighbourhood approaches.
import {LIT,materials,surface,uploadMaterials,meshCollector} from './render.js'

export function* shade(g,w,h,paint){
 const im=g.createImageData(w,h),p=im.data
 for(let y=0;y<h;y++){
  if(y&&(y*w)%4096===0)yield
  for(let x=0;x<w;x++){
   const [r,s,b]=paint((x+.5)/w,(y+.5)/h,x,y),i=4*(y*w+x)
   p[i]=r;p[i+1]=s;p[i+2]=b;p[i+3]=255
  }
 }
 g.putImageData(im,0,0)
}
export function* lightMap(w,h,paint,flags=2){
 // Keep the unfinished canvas private. Other dynamic textures can be
 // added between slices, so append and upload each complete map atomically.
 let day
 for(const night of [false,true]){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  const stage=paint(c.getContext('2d',{willReadFrequently:true}),night,w,h)
  if(stage)yield* stage
  const id=surface(w,h,g=>g.drawImage(c,0,0),flags)
  if(!meshCollector&&(materials[LIT].ptr||materials[LIT].handle))uploadMaterials(id)
  if(night)materials[day].night=id
  else day=id
  yield
 }
 return day
}
