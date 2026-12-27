import {nearRoad,walkwayAt,hubZone,tunnelAt,dry,inBlock} from './sg-net.js'
import {terminalFloor} from './sg-terminals.js'
import {platformAt,stopObstacle} from './sg-kerbs.js'
import {garageWalk} from './sg-garage-walk.js'
import {footBlock} from './sg-boon.js'
import {arcWalk,arcGrade,arcBarrier,arcClose} from './sg-arc.js'
import {atHall,hallWalkGrade} from './sg-ntu-walk.js'
import {stairGrade} from './sg-faculties.js'
import {arcadeGrade} from './sg-street-plan.js'
import {cargoZone} from './sg-airline.js'

// Use the same walkable surfaces for the player, route previews and
// end-to-end journeys. A rejected step must leave the pedestrian in place.
export function walkStep(foot,x,z,notify=()=>{}){
 const inside=garageWalk(foot,x,z)
 if(inside!=null)return inside
 const inHall=foot.y<0&&Math.abs(x-96)<36&&Math.abs(z-10315)<36
 const w=nearRoad(x,z,1,false,foot.y-1.67,foot.y<0&&hubZone(x,z))
 const arc=arcWalk(x,z)
 if(arcBarrier(arc))return
 const span=walkwayAt(x,z,foot.y-1.67),on=w&&w.d<w.w[1]*.05+1.3
 const below=foot.y<1.43&&!hubZone(x,z)
 const passage=below&&tunnelAt(x,z,foot.y-1.67,-.2)
 const apron=terminalFloor(x,z,foot.y-1.67)??platformAt(x,z,foot.y-1.67)
 if(below&&!passage&&apron==null)return
 let y=apron??(below?passage.y:inHall?-7.2:arcGrade(arc)??stairGrade(x,z)??span??hallWalkGrade(x,z)??(on?w.elev:0))
 if(apron==null&&span==null&&Math.abs(y)<.01){
  const grade=arcadeGrade(x,z)
  if(grade===false)return
  y=grade??y
 }
 if(span==null&&foot.y>2.05&&walkwayAt(foot.x,foot.z,foot.y-1.67)!=null)return
 if(cargoZone(x,z)){notify('机场货运区　·　限制通行',2500,true);return}
 if(Math.abs(y+1.67-foot.y)>1.85||apron==null&&((span==null&&!on&&!dry(x,z))||inBlock(x,z,y))||
    y<2.3&&(footBlock(x,z)||stopObstacle(x,z,y)))return
 if(arcClose(arc)&&!foot.reachedArc){
  foot.reachedArc=true;notify('The Arc · 北区教学楼入口'+(foot.fromArcBus?'　沿原路返回 27211 站可继续行程':''),4900)
 }
 const residence=atHall(x,z)
 const sign=residence?.label||''
 if(sign&&foot.name!==sign)notify(sign+'　沿原路返回 '+residence.id+' 站可继续行程',4300)
 Object.assign(foot,{x,z,y:y+1.67,name:arcClose(arc)?'NTU · The Arc':sign});return true
}
