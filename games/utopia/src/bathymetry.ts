import { clamp, cos, sin } from './math.ts'

export const seaLevel=-.87
export const bedGap=.067
export const coastSize=2048
export const coastSpan=1120
export const coastWest=-490
export const coastNorth=-677

// Height of the actual diving terrain (world Y). The same ripples place
// coral and shells, colour the lagoon and limit the optical path on top.
// The two gullies meet well below the observation paths. The chart and
// reef use the same height function, including every rippled sand bar.
const lagoonY = (x: number, z: number) =>{
  const c=x-88.4-6.52*sin(.161*z)-.35*(z-244)
  const b=z-252.25+4.05*sin(.133*x)+.24*(x-106)
  const cut=.642/(1+.121*c*c)+.497/(1+.201*b*b)
  return -6 - cut +
  0.13 * sin(0.37 * x + 0.26 * z) +
  0.1 * sin(0.61 * z - 0.09 * x) +
  0.047 * cos(2.4 * x + 0.41 * sin(z) + 0.52 * z)
}

export const smoothWater=(x:number)=>{
  const t=clamp(x)
  return t*t*(3-2*t)
}
const deep=12.75
// The outer reef breaks into lobes and channels. Its depth and the actual
// seabed both reach open water before the rectangular mesh runs out.
function apron(x:number,z:number){
  const u=Math.abs(x-100)*.8,v=Math.abs(z-256)
  const r=Math.cbrt(u*u*u+v*v*v)
  if(r<=44.1)return 1
  if(r>=65.5)return 0
  const fold=.74*sin(.152*z+.114*x+2.9)+.49*cos(.186*x-.047*z)+.28*sin(.28*z-.105*x)
  const outer=61.48+2.64*fold
  const inner=47.66+2.31*fold
  return smoothWater((outer-r)/(outer-inner))
}
export function sandY(x:number,z:number){
  const weight=apron(x,z)
  const bottom=seaLevel-deep
  return weight===1?lagoonY(x,z):bottom+(lagoonY(x,z)-bottom)*weight
}
// Depth beyond the modelled lagoon is an art-directed shelf profile.
// Type masks are continuous distance fields. Never interpolate type IDs.
export function waterDepth(x:number,z:number,bank:number,sand:number,rock:number,river:number){
  const port=.672+.593*bank
  const beach=.114+.278*bank
  const slope=.214+.398*bank
  const channel=.318+.184*bank
  const natural=port+(slope-port)*rock
  const alluvium=natural+(channel-natural)*river
  const depth=Math.min(deep,alluvium+(beach-alluvium)*sand)
  if(Math.abs(x-99)>=84||Math.abs(z-255)>=68)return depth
  const reef=apron(x,z)*smoothWater((bank-.829)/11.81)
  return reef>0?depth+(seaLevel-lagoonY(x,z)-depth)*reef:depth
}
