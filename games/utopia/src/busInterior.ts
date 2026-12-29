import * as T from 'three'
import { type Kit, custom, gold, cream, iron, ink } from './kit.ts'
import { transitPane } from './transitGlass.ts'
import { pi } from './math.ts'
import type { Car } from './simulation.ts'

const jamb=0x20333f
const seatShape=new T.Shape()
seatShape.moveTo(.093,.038).lineTo(-.052,.038)
  .quadraticCurveTo(-.089,.038,-.096,.071)
  .lineTo(-.124,.237).quadraticCurveTo(-.119,.265,-.091,.248)
  .lineTo(-.059,.099).quadraticCurveTo(-.056,.076,-.017,.077)
  .lineTo(.087,.079).quadraticCurveTo(.111,.073,.093,.038)
const cushion=new T.ExtrudeGeometry(seatShape,{depth:.206,bevelEnabled:false,curveSegments:5})
  .translate(0,0,-.103)
cushion.name='bus seat'
const seat=custom(cushion)

function occupant(k:Kit,x:number,y:number,z:number,id:number,clothes:number,driver=false){
  const hair=id%2?0x443531:0x182b39
  const skin=[0xc68660,0x9b6e52,0xe6b382,0xc79873][id%4]
  k.add('round',x+.021,y+.156,z,.112,.177,.153,clothes)
  k.add('leaf',x+.011,y+.294,z,.148,.163,.142,skin)
  k.add('leaf',x-.009,y+.343,z,.149,.101,.157,hair)
  for(const s of [-1,1]){
    k.box(x+.078,y+.304,z+s*.031,.015,.011,.01,ink)
    k.rod(x+.018,y+.201,z+s*.068,x+.108,y+.122,z+s*.081,.042,clothes,0,'post')
    k.rod(x+.108,y+.122,z+s*.081,x+.193,y+(driver?.196:.089),z+s*.056,.036,skin,0,'post')
  }
}

function saloon(k:Kit,c:Car,l:number,w:number,y:number,h:number,upper:boolean){
  const half=l/2,z=w/2
  k.box(0,y-.01,0,l-.082,.033,w-.047,0x475760,50)
  for(const s of [-1,1]){
    k.add(transitPane,0,y+h*.5,s*(z-.011),l-.102,h+.006,1,0x234760,0,s<0?pi:0)
    k.add(transitPane,s*(half-.014),y+h*.5,0,w-.084,h+.008,1,0x37617a,0,s*pi/2)
    k.box(0,y+h-.036,s*.21,l-.122,.038,.051,0xffefc4,c.parking?.phase==='park'?0:9)
    k.box(0,y+h-.118,s*.155,l-.201,.018,.019,gold,49)
    for(const end of [-1,1]){
      k.box(end*(half-.044),y+h*.5,s*(z-.043),.088,h+.008,.079,jamb,50)
      k.box(end*(half-.104),y+.5*h,s*.155,.017,h,.02,iron,49)
    }
    const mullions=upper?[-.341,-.169,0,.169,.341]:c.kind===13?[-.253,.008,.243]:[-.239,-.016,.168,.322]
    for(const f of mullions){
      k.box(f*l,y+.5*h,s*(z-.021),.037,h+.022,.042,jamb,50)
      k.box(f*l,y+h-.062,s*.155,.025,.117,.021,iron,49)
    }
    // Leave both door pockets and the front vestibule empty. Half-pitch
    // rear seats on the mini bus otherwise intersect its single door.
    const pitch=c.kind===13?.407:.429
    const last=half-(upper?.184:.741)
    for(let j=-5;j<=5;j++){
      const x=-.38+j*pitch
      if(x<.24-half || x>last)continue
      if(!upper&&s>0&&Math.abs(x-(c.kind===13?.393:-l*.19))<(c.kind===13?.39:.37))continue
      const a=j%2===0?0x236575:0x348b88
      k.add(seat,x,y,s*.331,1,1,1,upper?0xb95546:a,48)
      k.box(x,y+.024,s*.331,.092,.046,.121,jamb)
      k.box(x-.119,y+.209,s*.331,.019,.036,.091,0xeecc77,49)
      if(j%2===0)k.add('post',x+.164,y+.49*h,s*.155,.021,h,.021,gold,49)
      if(!upper&&s>0&&j===0&&c.onboard)
        occupant(k,x,y,s*.331,c.onboard.id,c.onboard.clothes)
    }
  }
  if(!upper){
    const x=half-.47
    k.add(seat,x,y,-.326,1,1,1,ink,50)
    k.box(x,y+.023,-.326,.14,.041,.171,jamb)
    if(c.parking?.phase!=='park')occupant(k,x,y,-.326,c.id,0x477293,true)
    k.box(half-.142,y+.094,-.213,.207,.191,.62,ink,50)
    k.add('lowring',x+.205,y+.201,-.326,.183,.183,.272,jamb,50,-1.04)
    k.rod(x+.205,y+.201,-.326,x+.284,y+.144,-.326,.031,iron,49,'post')
  }
}
export function busInterior(k:Kit,c:Car,l:number,w:number,lip:number,deck:boolean){
  saloon(k,c,l,w,.738,lip-.738,false)
  if(deck)saloon(k,c,l,w,1.35,.524,true)
  for(const s of [-1,1]){
    const h=deck?1.91:lip
    k.box(-l*.5+.048,(h+.74)/2,s*(w/2-.054),.108,h-.73,.111,cream,48)
  }
}
