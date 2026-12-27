// Jurong West St 65, block 659 (OSM way 97801932). Origin at the
// midpoint of the wall facing St 63. +u right, +v into the car park.
// The three driveway mouths and the two pedestrian doors are mapped.
// The connecting ground aisle and practice bays are game geometry.
const {abs,hypot}=Math
const width=hypot(80.4,6.5),c=-80.4/width,s=6.5/width
export const jm16={x:-13120.2,z:1396.15,c,s,h:Math.atan2(s,c),clearance:2.15,soffit:3.24}
export function jmPoint(u,v){
 return {x:jm16.x+u*c+v*s,z:jm16.z+u*s-v*c,h:jm16.h}
}
export function jmLocal(x,z){
 x-=jm16.x;z-=jm16.z
 return {u:x*c+z*s,v:x*s-z*c}
}
export const jmLot=jmPoint(0,22)
export const jmApproach=jmPoint(18.81,-5.35)
export const jmGates=[
 {id:143087,u:25.48,inbound:false},
 {id:143088,u:18.76,inbound:true},
 {id:143089,u:-24.58,inbound:false}
]
export const jmDoors=[[-13159.2,1414.6],[-13090.2,1427.1]].map(p=>jmLocal(...p))
export function jmPlan(b){
 if(b.sg?.street!=='Jurong West Street 65'||b.sg.number!=='659'||b.sg.type!=='garage'||
    b[3].length!==8||abs(b[3][0]+13160.4)>.01||abs(b[3][1]-1399.4)>.01)return
 const [west,south]=jmDoors
 const pass=(a,b,w)=>[a.x,a.z,b.x,b.z,w,jm16.soffit]
 // End at the surveyed doors, never extend an aisle through the far wall.
 b.jm16=true
 b.entrances=[
  pass(jmPoint(-31,16.6),jmPoint(31,16.6),21.8),
  pass(jmPoint(30,west.v),jmPoint(width/2+.1,west.v),2.68),
  pass(jmPoint(south.u,26),jmPoint(south.u,33.55),2.68)
 ]
}
export function inJM16(x,z,pad=0){
 if(abs(x-jm16.x)>45+pad||z<1392-pad||z>1433+pad)return false
 const {u,v}=jmLocal(x,z)
 return abs(u)<width/2+pad&&v> -pad&&v<33.25+pad
}

// The pedestrian doors share the same collision shell. A driver must not
// be able to use a pedestrian opening as a third vehicle exit.
export function jmStep(car,x,z,h,halfWidth,halfLength,blocked){
 if(abs(car.elev-.073)>.35||!inJM16(x,z,halfLength+halfWidth))return
 const a=jmLocal(car.x,car.z),b=jmLocal(x,z)
 const entering=a.v<=0&&b.v>0,leaving=a.v>=0&&b.v<0
 if(entering||leaving){
  const gate=jmGates.find(g=>abs(g.u-b.u)<2.9)
  if(!gate)return 'kerb'
  if(gate.inbound!==entering)return 'direction'
 }
 const dx=Math.sin(h),dz=-Math.cos(h)
 // Check the leading edge only when moving away from a wall. This also
 // lets a car from an older save reverse away from an old driveway end.
 const sign=(x-car.x)*dx+(z-car.z)*dz>=0?1:-1
 for(let i=-2;i<=2;i++){
  const w=halfWidth*i/2
  const u=x+dx*sign*halfLength-dz*w,v=z+dz*sign*halfLength+dx*w
  if(blocked(u,v))return 'kerb'
  const p=jmLocal(u,v)
  if(p.v>27.45&&p.v<33.4&&abs(p.u-jmDoors[1].u)<1.48||
     p.u>31.42&&p.u<40.46&&abs(p.v-jmDoors[0].v)<1.48)return 'kerb'
 }
}
