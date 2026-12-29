import { type Kit, cream, paper, ink, iron } from './kit.ts'
import { pi, cos, sin, smooth } from './math.ts'
import { mix, paired, skin } from './aeroLoft.ts'
import { pavement } from './undercarriage.ts'

const navy=0x23455b,rail=0x9db0b4,amber=0xffbe5a
const arm=4.19,dz=1.034,yaw=Math.atan2(dz,arm)
export const cabFace=1.826,contactX=217.29
export const hinge=213.1
export const tunnelLength=Math.hypot(arm,dz)
export function coupling(e:number){
  const length=mix(1.904,tunnelLength,e)
  return {length,x:hinge+length*cos(yaw),z:2.86-length*sin(yaw),seal:smooth((e-.884)/.116)}
}
// The bellows are expressed relative to the open end. A curved gasket
// seats on the passenger door at full extension. Its returns follow the
// taper just ahead of the door, preventing a gap at the sill.
export function pad(x:number,y:number){
  const dx=5.71-x
  const centre=skin(dx,pi/2,1)[1]+skin(dx,-pi/2,1)[1]
  const dy=y-.126-.5*centre
  const r=skin(dx,0,1)[2]
  return Math.sqrt(r*r-dy*dy)+.003
}
export const gasket=paired('bridge-gasket',(g,h)=>{
  const side=(u:number,v:number)=>{
    const a=u*4,j=Math.min(Math.floor(a),3),w=a-j
    const x=[-.412,.412,.412,-.412,-.412],y=[1.309,1.309,2.523,2.523,1.309]
    const X=mix(x[j],x[j+1],w),Y=mix(y[j],y[j+1],w)
    const fold=.018*sin(v*pi*10)
    const z=mix(1.291,pad(X,Y),v)-cabFace
    return [X*(1+fold),Y+(Y-1.916)*fold,z] as [number,number,number]
  }
  g.patch(h?96:48,h?40:20,side,true)
})

export function boarding(k:Kit,z:number,e:number){
  const {length:l,x,z:b,seal}=coupling(e)
  k.at(hinge,0,z+2.86,yaw)
  // Three sleeves, each of fixed length, overlap even at full reach.
  for(let j=0;j<3;j++){
    const c=.958+(l-1.552)*j*.5,d=1.411-.084*j
    k.box(c,2.044,0,1.655,1.149,d,0x457287,[1,3,1,31+j])
    k.box(c,2.665-.023*j,0,1.696,.139,d+.062,paper)
    k.box(c,1.406+.02*j,0,1.701,.153,d+.061,navy)
    for(const side of [-1,1]){
      k.box(c+.759,2.061,side*d*.5,.113,1.321,.067,rail,49)
      k.box(c,2.431,side*d*.502,1.65,.061,.054,cream)
      k.box(c,1.51,side*d*.502,1.658,.182,.052,rail,49)
    }
  }
  const truck=l-.531
  k.box(truck,.301,0,.401,.153,1.06,ink)
  for(const s of [-1,1]){
    k.cyl(truck,.609,.39*s,.182,.669,iron,49)
    k.cyl(truck,1.113,.39*s,.124,.633,0xbdcdce,49)
    k.add('c',truck,pavement+.143,.591*s,.286,.158,.286,0x283038,[50,0,-1],0,pi/2)
    k.add('c',truck,pavement+.143,.672*s,.142,.021,.142,iron,49,0,pi/2)
    k.box(truck,.352,.516*s,.444,.061,.358,amber)
  }
  k.at(x,0,z+b)
  k.add('round',0,1.949,0,1.208,1.379,1.15,navy)
  k.add('round',0,2.669,0,1.272,.152,1.209,cream)
  k.add('round',0,1.299,0,1.251,.119,1.182,rail,49)
  k.cyl(.196,2.759,.158,.438,.064,iron)
  k.cyl(.196,2.824,.158,.284,.103,navy)
  k.box(.596,2.089,0,.035,.644,.887,0x38627a,52)
  k.box(.605,2.089,0,.045,.664,.038,rail,49)
  for(const s of [-1,1])k.box(.46*s,1.413,-.541,.079,.092,.109,amber,9)
  k.add(gasket,0,0,0,1,1,.643+.357*seal,ink,50)
}
export function rotunda(k:Kit){
  k.cyl(hinge,.153,2.86,.969,.152,ink)
  for(const j of [0,1,2,3,4,5,6,7]){
    const a=pi*j/4
    k.cyl(hinge+.389*cos(a),.253,2.86+.389*sin(a),.074,.061,iron,49)
  }
  for(const s of [-1,1]) {
    for(let j=0;j<8;j++)
      k.box(209.389+.403*j,2.141,2.86+s*.874,.041,1.554,.061,cream)
    k.box(210.71,1.715,2.86+s*.876,3.122,.188,.063,rail,49)
  }
  k.box(211.926,1.323,4.099,.781,.166,.876,ink)
  k.box(211.913,2.016,3.735,.599,1.208,.047,navy)
  k.box(211.913,2.178,3.764,.487,.549,.016,0x6f9aa3,52)
  for(let j=0;j<14;j++)k.box(211.479-.133*j,1.287-.088*j,4.087,.158,.048,.637,0xc1cbca,49)
  for(const s of [3.792,4.382]){
    k.rod(211.513,1.223,s,209.694,.041,s,.077,iron,49)
    k.rod(211.491,1.841,s,209.728,.675,s,.039,amber)
    for(let j=0;j<=13;j+=j===12?1:3)
      k.cyl(211.479-.133*j,1.514-.088*j,s,.041,.681,iron,49)
  }
}
