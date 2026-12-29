import { ExtrudeGeometry, Path, Shape } from 'three'
import { type Kit, custom, cream, gold, ink, iron } from './kit.ts'
import { pair, rounded, cord } from './streetCast.ts'
import { elevation as m } from './facadeSurface.ts'
import { finish } from './finishes.ts'

const blue=0x156186, teal=0x188074, dark=0x283440
const flex=cord([[-.234,.849,12.137],[-.303,.771,12.135],[-.403,.51,12.111],[-.512,.474,12.044],
                 [-.559,.582,11.983],[-.526,.854,11.969],[-.412,1.028,11.97],[-.298,1.166,12.066]],.021)
const marker=(()=>{
  const p=new Shape()
  p.moveTo(-.281,-.462);p.lineTo(-.281,.467);p.lineTo(.059,.467)
  p.bezierCurveTo(.447,.467,.447,-.123,.059,-.123)
  p.lineTo(-.105,-.123);p.lineTo(-.105,-.462);p.closePath()
  const hole=new Path()
  hole.moveTo(-.105,.033);hole.lineTo(.034,.033)
  hole.bezierCurveTo(.227,.033,.227,.308,.034,.308)
  hole.lineTo(-.105,.308);hole.closePath()
  p.holes.push(hole)
  const make=(n:number)=>custom(new ExtrudeGeometry(p,{depth:.027,bevelSize:.006,bevelThickness:.006,
    bevelSegments:n,curveSegments:n*4}))
  return pair(make(3),make(1))
})()

export function parkingSign(k:Kit,x:number){
  k.cyl(x,1.17,4.56,.098,2.13,iron,m.steel)
  k.cyl(x,.256,4.56,.271,.073,ink,m.dark)
  k.cyl(x,.371,4.56,.16,.161,blue,m.steel)
  k.add('round',x,2.29,4.56,1.31,1.36,.17,0x1871a1,finish.enamel)
  for(const s of [-1,1]){
    k.add(rounded,x,2.29,4.56+s*.091,1.211,1.254,.026,cream,finish.enamel)
    k.add(rounded,x,2.29,4.56+s*.108,1.146,1.189,.019,blue,finish.enamel)
    k.add(marker,x,2.29,4.56+s*.12,1,1,1,cream,3,s===1?0:Math.PI)
    for(const a of [-1,1])k.rod(x+.49*a,2.819,4.56+.111*s,x+.49*a,2.819,4.56+.13*s,.037,iron,m.steel)
  }
}

export function chargeBay(k:Kit,x:number){
  const near=k.near
  // Same pedestal position as the simulation stop. Keep the front face
  // behind the rubber bumper even at the widest point of the return cable.
  k.add('round',x,.98,12.18,.48,1.36,.31,0xeaf5f0,finish.enamel)
  k.add('round',x,1.31,12,.32,.38,.055,ink,m.dark)
  k.add(rounded,x,.444,12.182,.503,.129,.337,teal,m.steel)
  k.add(rounded,x,1.564,12.105,.507,.078,.369,teal,m.steel)
  k.box(x,1.37,11.96,.22,.081,.04,0x46ffdd,10)
  k.add(flex,x,0,0,1,1,1,dark)
  k.rod(x-.317,1.14,12.04,x-.243,1.239,12.155,.084,ink,m.dark,'pole')
  k.rod(x-.262,1.236,12.154,x-.227,1.236,12.154,.138,iron,m.steel,'pole')
  k.add(rounded,x,.258,11.84,1.02,.137,.19,0xf6c468,finish.enamel)
  for(const s of [-1,1]){
    k.add(rounded,x+s*.29,.323,11.84,.18,.019,.195,ink,m.dark)
    k.box(x+s*.29,.26,11.744,.18,.108,.014,ink,m.dark)
    k.near=true
    k.cyl(x+s*.431,.327,11.84,.048,.014,iron,m.steel)
    k.box(x+s*.29,.265,11.731,.113,.047,.015,cream,3)
    k.rod(x+s*.078,1.218,11.956,x+s*.078,1.218,11.978,.05,s===1?gold:teal,m.steel)
    k.near=near
  }
  k.near=true
  for(let i=0;i<5;i++)k.box(x,.644+i*.052,12.022,.247,.019,.019,iron,m.dark)
  k.rod(x,1.008,12.025,x,1.008,11.99,.105,dark,m.steel)
  k.rod(x,1.008,11.997,x,1.008,11.98,.068,teal,m.steel)
  k.near=near
}
