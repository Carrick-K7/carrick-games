import { garages, entranceRun, entranceStart, lotTop, roadTop } from './parking.ts'
import { localPoint } from './curves.ts'
import { fleet } from './fleet.ts'
import { clamp } from './math.ts'

type Pose = {x:number,y:number,z:number,a:number,slope:number,kind?:number,delivery?:boolean}

// Traffic paths have always measured .108 above the road datum. Only the
// rendered car and its lights need the top of the actual asphalt ribbon.
// A local turntable or object-space test at y=0 already sits on its origin.
export function tyrePlane(c:Pose){
  if(c.y<.106)return {y:c.y,slope:c.slope}
  if(c.delivery&&(c.y===.157||c.y===.119)){
    // The packing loop is modelled separately from the street network.
    // Use its actual deck, transverse spur, longitudinal spur and yard.
    const height=(x:number,z:number)=>{
      if(x<279.8)return roadTop
      if(x<342.42)return .154
      if(z<-325.123)return .157
      return z<-264.4665?.1425:.148
    }
    const axle=fleet[c.kind??10][1]*.317
    const dx=axle*Math.cos(c.a),dz=axle*Math.sin(c.a)
    const front=height(c.x+dx,c.z-dz),back=height(c.x-dx,c.z+dz)
    return {y:.5*(front+back),slope:Math.atan2(front-back,2*axle)}
  }
  if(c.y<.25) for(const g of garages){
    if(Math.abs(g.p.x-c.x)>21||Math.abs(g.p.z-c.z)>21)continue
    const p=localPoint(c,g.p,g.p.a), limit=g.finish-g.mid
    if(Math.abs(p.x)>limit+.49 || p.z<1.4 || p.z>12.34)continue
    if(p.z<5.18 && Math.abs(Math.abs(p.x)-limit+1.37)>1.81)continue
    // At a ramp transition use both axles. This handles entry in either
    // direction, including reverse, without changing the saved path pose.
    const axle=c.kind===undefined ? .531 : fleet[c.kind][1]*(c.kind===9 ? .344 : .317)
    const dz=axle*Math.sin(g.p.a-c.a)
    const front=roadTop+(lotTop-roadTop)*clamp((p.z+dz-entranceStart)/entranceRun)
    const back=roadTop+(lotTop-roadTop)*clamp((p.z-dz-entranceStart)/entranceRun)
    return {y:(front+back)*.5,slope:Math.atan2(front-back,2*axle)}
  }
  return {y:c.y-.108+roadTop,slope:c.slope}
}
