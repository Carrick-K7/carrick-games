import { type Kit, gold, ink, iron, cream } from './kit.ts'
import { halfCycle, liftY, type Shaft, gates, gateLayout, shafts } from './stationAccess.ts'
import { mod, smooth, pi } from './math.ts'
import { transitPane } from './transitGlass.ts'

// Street cabins have an entrance from the pavement and an exit towards
// the footbridge. The riverside interchange turns through 90 degrees.
// Platform lifts load from the south end of the approach at both floors.
const entries=gates.map(gateLayout)
export function orientation(id:number){
  const g=entries[id]
  return g ? {yaw:g.entryYaw,lower:-pi/2,upper:g.central?0:pi/2} : {yaw:0,lower:pi,upper:pi}
}
export function liftDoor(l:Shaft,t:number){
  const half=halfCycle(l),u=mod(t+l.offset,2*half)
  const hold=u%half
  const open=smooth(hold/.137)*smooth((1.8-hold)/.19)
  return {open,high:u>=half}
}

function face(k:Kit,open:number,door:boolean,fine:boolean){
  if(!door){
    k.box(0,.212,.723,1.449,.341,.046,0x59969e,48)
    if(fine){
      k.add(transitPane,0,.794,.729,1.401,.836,1,0x7bb8ba)
      k.box(0,.531,.67,1.358,.035,.037,0xd0b076,49)
      for(const x of [-.519,.519])k.box(x,.531,.692,.031,.031,.067,iron,49)
    }
    return
  }
  if(!fine)return
  k.box(0,.01,.721,1.302,.018,.054,0xbccdcc,49)
  k.box(0,1.184,.727,1.355,.072,.049,0x2e5659,49)
  k.box(0,1.186,.757,.239,.027,.016,open>.91?0x62e8ad:0xfaa953,10)
  // Each leaf is two sections on parallel tracks. Both stay between the
  // uprights at full travel, leaving an opening of 0.94 world units.
  for(const side of [-1,1]){
    k.box(side*.644,.582,.723,.074,1.154,.058,0x65878a,49)
    for(const i of [0,1]){
      const start=.119+.236*i
      const x=side*(start+(.59-start)*open),z=.681+i*.037
      k.box(x,.579,z,.235,1.137,.026,0xa4bcbd,49)
      k.box(x,.563,z+.016,.232,.044,.01,0x286563,48)
      k.box(x-side*.116,.588,z+.011,.006,1.126,.018,ink,50)
    }
  }
}

export function liftCars(k:Kit,t:number,x:number,z:number){
  for(let id=0;id<shafts.length;id++){
    const l=shafts[id],d2=(x-l.x)**2+(z-l.z)**2
    if(d2>150**2)continue
    const y=liftY(l,t),{yaw,lower,upper}=orientation(id)
    const {open,high}=liftDoor(l,t)
    const fine=d2<37**2
    k.at(l.x,y,l.z,yaw)
    k.box(0,-.069,0,1.506,.135,1.51,ink)
    k.box(0,1.302,0,1.529,.116,1.531,0x146e67,48)
    k.box(0,1.232,0,1.442,.039,1.448,0xffeda9,9)
    if(fine)k.box(0,-.009,0,1.482,.022,1.48,0x8b9394,49)
    for(const side of [-1,1]){
      for(const j of [-1,1])k.box(.711*j,.616,.714*side,.051,1.228,.05,gold,49)
      const dh=l.top+1.875-y-1.341
      k.cyl(side*.331,1.341+dh/2,0,.032,dh,ink,49)
      if(fine)k.cyl(side*.331,1.368,0,.115,.053,cream,49)
    }
    for(const direction of [-pi/2,0,pi/2,pi]){
      k.at(l.x,y,l.z,yaw+direction)
      face(k,direction===(high?upper:lower)?open:0,direction===lower||direction===upper,fine)
    }
  }
  k.at()
}
