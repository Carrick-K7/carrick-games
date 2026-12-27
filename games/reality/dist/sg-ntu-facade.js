// Experimental Medicine Building. The two street edges share a reflection
// field, but do not repeat the same rooms. Dimensions are in game metres.
import {materials,surface} from './render.js'
import {db} from './sg-net.js'
import {reflection} from './sg-ntu-glass.js'

export function facadeColumns(b,j,i){
 if(b!==db.blocks[40429]||b.sg?.levels!==7||i!==j+2)return 0
 return j===28?11:j===30?18:0
}

export function prepareFacade(){
 const field=atob(reflection)
 const textures={}
 for(const n of [11,18]){
  const w=n===11?256:512
  const id=surface(w,256,g=>curtain(g,n,w,false,field))
  materials[id].night=surface(w,256,g=>curtain(g,n,w,true,field),2)
  textures[n]=id
 }
 return textures
}

function curtain(g,n,w,night,field){
 const start=n===11?0:11
 const frame=(x,y,a,b,color)=>{g.fillStyle=color;g.fillRect(x,y,a,b)}
 const image=g.createImageData(w,256),c=image.data
 const left=Math.floor(start*128/29),span=n*128/29
 for(let y=0;y<256;y++)for(let x=0;x<w;x++){
  const p=(y>>1)*128+left+Math.floor(x*span/w)
  const v=((field.charCodeAt(p>>1)>>(4*(p&1)))&15)/15
  const i=(y*w+x)*4
  c[i]=night?12+v*18:19+v*122
  c[i+1]=night?22+v*29:46+v*137
  c[i+2]=night?33+v*35:52+v*150
  c[i+3]=255
 }
 g.putImageData(image,0,0)
 // Six upper levels above the existing lobby frontage.
 for(let level=0;level<7;level++){
  const y=level*35
  for(let col=0;col<n;col++){
   const x=Math.round(col*w/n),a=Math.round((col+1)*w/n)-x
   const room=col+start,key=(room*97+level*211+room*level*7)%113
   const lit=night&&level>0&&level<6&&((Math.floor(room/3)*19+level*13)%17)<6
   if(lit){
    frame(x,y+3,a,22,key<40?'#87b5c27a':'#eac99082')
    frame(x+2,y+6,a-4,1,'#fae9bc9c')
    frame(x,y+18,a,6,'#10243250')
   }else frame(x,y+3,a,23,key<41?'#152b403d':'#9ec4cf0f')
   if(key<38){
    const height=5+key%10
    frame(x+1,y+4,a-2,height,lit?'#68584284':'#c3d4d62d')
    frame(x+1,y+4+height,a-2,1,'#162a3b54')
   }
   frame(x,y,a,4,'#071b2b55')
   frame(x,y+4,a,1,'#0a213660')
   frame(x,y+21,a,1,'#20374c81')
   frame(x,y,2,level===6?44:35,night?'#142831':'#304652')
   frame(x+2,y,1,32,night?'#476372':'#a1bec6')
   frame(x+Math.floor(a/2),y+4,1,22,'#172a3fa4')
   if(room%4===0){
    frame(x+2,y,3,34,'#071c3054')
    frame(x,y,2,34,night?'#476273':'#c6d3d4')
   }
  }
  if(level===6)break
  // Opaque spandrel, a projecting aluminium lip and the shadow below it.
  frame(0,y+25,w,8,night?'#1c3649e0':'#224053cb')
  frame(0,y+25,w,1,'#10202ec0')
  frame(0,y+31,w,1,night?'#4f6574':'#a0bbc3')
  frame(0,y+32,w,2,night?'#364b5b':'#79909c')
  frame(0,y+34,w,1,'#14252f')
 }
 frame(0,0,w,2,night?'#415467':'#b0c1c4')
}
