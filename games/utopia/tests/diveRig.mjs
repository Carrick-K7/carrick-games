// The dive action can be invoked from anywhere, even from the other side
// of the island. Never interpolate a viewing ray through the amusement park.
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { CameraRig, viewpoints } from '../src/camera.ts'
import { Simulation } from '../src/simulation.ts'
import { sample } from '../src/city.ts'
import { spots } from '../src/leisure.ts'

const w = new Simulation(sample())
const [,x,z] = spots.dive
let runs=0, minimum=Infinity, maximum=-Infinity
for (const aspect of [16/9, 9/16]) {
  const cam = new PerspectiveCamera(39, aspect, .16, 2100)
  const rig = new CameraRig(cam)
  for (const i of viewpoints.keys()) for (const dt of [0, 1/120, 1/60, 1/30, .16]) {
    rig.fly(i)
    rig.update(0,w,true)
    w.t = (i+1)*1.87
    rig.startActivity('dive', w)
    const diver=w.rides.breakers
    rig.update(dt,w)
    const eye=cam.position
    assert(eye.y>=-4.6 && eye.y<=-1.19 && Math.hypot(eye.x-diver.x,eye.z-diver.z)<3.43,
      [i,aspect,dt,eye.toArray()])
    // Returning from either side of the permitted swimming area keeps
    // the landing point inside the frame, regardless of player heading.
    diver.x=[66,125,77,88][i%4]
    diver.z=[228,266,228,266,233][i%5]
    diver.a=w.t
    rig.update(0,w,true)
    rig.stop()
    rig.update(dt,w)
    assert.equal(w.rides.mode,'')
    assert(eye.y>1 && eye.z>diver.z)
    const landing = new Vector3(x,.12,z).project(cam)
    assert(landing.z>0 && landing.z<1 && Math.abs(landing.x)<.01 && Math.abs(landing.y)<.8, [aspect,i,landing.toArray()])
    minimum=Math.min(landing.y,minimum)
    maximum=Math.max(landing.y,maximum)
    runs++
  }
}
console.log('PASS dive camera starts at the reef and returns facing the beach',{runs,minimum,maximum})
