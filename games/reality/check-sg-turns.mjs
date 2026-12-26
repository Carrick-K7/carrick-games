// The four signal heads on Jurong West Street 64 × Jurong West Central 3
// stand by two separated carriageways. A signal at a kink is nearest to
// the vertex itself and projects onto neither of its neighbouring pieces.
import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {busTrip,onTrack} from './dist/sg-net.js'
import {busPose} from './dist/sg-service.js'
import {stopLines,lightLimit,busPreview} from './dist/sg-approach.js'
import {prepareFlow} from './dist/sg-flow.js'
import {signalPhase,signalGroup} from './dist/sg-signals.js'

const {abs,sin,cos}=Math
const approaches=[
 // Run, approximate distance, first mapped node, heading into the box.
 ['187',23861,-12910.4,1138,-.25],['251',13207,-12910.4,1138,-.25],
 ['179',9332,-12910.4,1138,-.25],['258',8523,-12902.4,1126.5,3.03],
 ['192',419,-12900.3,1135,-1.86],['193',400,-12900.3,1135,-1.86]
]
prepareFlow()
const cluster=signalGroup(-12911.2,1130.1)
assert(cluster)
for(const [no,near,x,z,h] of approaches){
 const row=db.lines.find(r=>r[0]===no&&!r[1]),b=busTrip(row)
 const vertex=onTrack(b.seg,{x,z},near-200,near+200)
 assert(vertex?.dist<9,no+' missed Jurong West St 64')
 const lines=stopLines(b).filter(q=>abs(q.d-vertex.d)<37)
 assert.equal(lines.length,1,no+' acquired more than one stop line in a single junction')
 const [line]=lines
 assert.equal(signalGroup(x,z),cluster)
 assert(abs(line.x-x)<.01&&abs(line.z-z)<.01,no+' chose the far side of the junction')
 assert(abs(line.d-vertex.d)<1&&cos(line.h-h)>.995,no+' used a mid-turn signal heading')
 b.at=line.d-10.5-(line.back||0)
 const c={...busPose(b,b.at),v:0}
 const room=(x-c.x)*sin(c.h)-(z-c.z)*cos(c.h)-6.25
 assert(room>2.72&&room<5,no+' nose obstructs the crossing')
 let red=0,green=0
 for(let t=0;t<46;t++){
  const phase=signalPhase(line.x,line.z,line.h,t)
  const limit=lightLimit({...b},c,t)
  if(phase===0){assert.equal(limit,0);red++}
  if(phase===2){assert.equal(limit,Infinity);green++}
 }
 assert.equal(red,25)
 assert.equal(green,18)
 console.log(no,'entry head',x,z,'nose clearance',room.toFixed(2),'m')
}

// A saloon crossing behind the coach at Nanyang Drive was entering the
// tail swing on a tightening hand-steered turn. Anchor the test to the
// measured road coordinates so a station inserted upstream is harmless.
const bus=busTrip(db.lines.find(r=>r[0]==='179'&&!r[1]))
bus.at=onTrack(bus.seg,{x:-15336.9,z:114.11},3900,4450).d
const coach={...busPose(bus,bus.at),v:4.9}
const h=2.42546
const carAt=d=>({x:-15355.0162+d*sin(h),z:121.67442-d*cos(h),h,elev:.073})
const crossing=busPreview(coach,{...bus,auto:false}).conflict(carAt(-14))
assert(crossing,'saloon approach must yield')
assert(!crossing(carAt(-2.5)),'do not block the approach needlessly')
assert(crossing(carAt(-.72)),'preserve clearance before the rear corner swings out')
assert(!crossing({...carAt(-.72),elev:4}),'respect a crossing on another deck')
