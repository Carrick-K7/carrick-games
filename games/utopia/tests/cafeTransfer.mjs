import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, shapes } from '../src/kit.ts'
import { cafeArm, cafeMotion, cafePose } from '../src/cafeArt.ts'
import { cafeFinish } from '../src/cafeSurface.ts'

const service = new Kit(null), arms = new Kit(null)
const mat = new T.Matrix4(), vertex = new T.Vector3()
let samples = 0, pillar = 0, ceramic = 0, leftHand = 0, rightHand = 0, tray = 0
let worst = 0, sideHits = 0, handleHits = 0, innerWall = 0
const positions = []
let minGrip = Infinity, maxGrip = -Infinity
for (const stage of ['brew', 'serve']) {
  for (let i = 0; i <= 120; i++) {
    const state = { stage, u: i / 120, lot: 19, stock: 0, seats: [], wet: false, worker: 3, t: i / 40, sandwich: true }
    const pose = cafePose(state)
    service.reset()
    cafeMotion(service, state)
    const cups = [...service.buckets.values()].filter(b => b.mat.length > 0 && b.fx[0] === cafeFinish.cup[0] && b.fx[1] === 1)
    assert.equal(cups.length, 1)
    const [cx, cy, cz] = cups[0].mat.slice(12, 15)
    positions.push([cx,cy,cz])
    let checkedJoint = false
    for (const b of service.buckets.values()) {
      const points = shapes[b.kind].attributes.position
      for (let j = 0; j < b.fx.length; j += 4) {
        if (b.fx[j] !== cafeFinish.porcelain || b.mat[4*j+13] < cy-.001) continue
        mat.fromArray(b.mat, 4*j)
        for (let v = 0; v < points.count; v++) {
          vertex.fromBufferAttribute(points, v).applyMatrix4(mat)
          const { x, y, z } = vertex
          const h=y-cy
          if (b.fx[j+1] !== 1) checkedJoint = true
          if(h>.03&&h<.133) {
            const inner=h<.041?.056+(h-.03)*1.273:h<.057?.07+(h-.041)*.625:h<.077?.08+(h-.057)*.3:h<.11?.086+(h-.077)*.1212:.09+(h-.11)*.1818
            if(b.fx[j+1]!==1 && Math.hypot(x-cx,z-cz)<inner-.0002) innerWall++
          }
          // Both uprights, above the drip well. Also reject a cup that
          // moves longitudinally through the barista to avoid a post.
          if (Math.abs(Math.abs(x-.205)-.342)<.0295 && z > -1.1515 && z < -.6985 && y<1.3285 && y>.8455) pillar++
          if (Math.abs(x-pose.x)<.12 && z<pose.z+.106) ceramic++
          if (x>-.149 && x<.569 && z> -1.178 && z<-.689 && y < .876-1e-6) tray++
        }
      }
    }
    assert(checkedJoint, 'Handle is missing')
    for (const height of [.923, 1, 1.038]) {
      for (const side of [-1, 1]) {
        let gripDistance = Infinity
        arms.reset()
        arms.at(pose.x,pose.y,pose.z,pose.a).base.scale(new T.Vector3(height,height,height))
        cafeArm(arms, pose.hands, side, 0xffdab1, 0x225544)
        for (const b of arms.buckets.values()) {
          const points = shapes[b.kind].attributes.position
          for (let j=0; j<b.mat.length; j+=16) {
            mat.fromArray(b.mat,j)
            for (let v=0; v<points.count; v++) {
              vertex.fromBufferAttribute(points,v).applyMatrix4(mat)
              const h=vertex.y-cy
              const {x,y,z} = vertex
              if(Math.abs(Math.abs(x-.205)-.342)<.0295 && z> -1.1515 && z<-.6985 && y<1.3285 && y>.8455) sideHits++
              if(Math.hypot(x-cx-.146,h-.077,z-cz)<.009) handleHits++
              if (h<=.002 || h>=.136) continue
              const r=h<.015?.059:h<.056?.059+(h-.015)*.78:.091+(h-.056)*.17
              const overlap=r-Math.hypot(vertex.x-cx,vertex.z-cz)
              gripDistance=Math.min(gripDistance,-overlap)
              if (overlap>.002) {
                if (side===1) leftHand++
                else rightHand++
                worst = Math.max(worst,overlap)
              }
            }
          }
        }
        if (stage==='serve' && state.u>=.1 && state.u<=.51) {
          minGrip = Math.min(minGrip, gripDistance)
          maxGrip = Math.max(maxGrip, gripDistance)
        }
      }
    }
    samples++
  }
}
console.log({samples, pillar, ceramic, tray, leftHand, rightHand, worst, sideHits, handleHits, innerWall, minGrip, maxGrip})
assert.equal(pillar + ceramic + tray + leftHand + rightHand + sideHits + handleHits + innerWall, 0, 'Interference during coffee service')
assert(minGrip >= -.001 && maxGrip < .0015,'Cup must stay within the barista’s grasp')
let maxStep=0
for (let i=1; i<positions.length; i++) {
  const a=positions[i-1], b=positions[i]
  maxStep=Math.max(maxStep,Math.hypot(...a.map((x,j)=>x-b[j])))
}
assert(maxStep<.035, 'Cup teleports')
console.log('PASS coffee transfer through the rear opening and skin clearance at three heights', maxStep)

// User time changes rebuild visits. The engine may remain paused for the
// whole transition, so no step() may be required to place an active worker.
const { Simulation } = await import('../src/simulation.ts')
const { sample } = await import('../src/city.ts')
const world = new Simulation(sample(),572)
const breakfast = world.breakfast
world.locked = true
world.t=0
world.setTime(572)
world.step(1.68)
world.speed=0
const before = { t:world.t, sold:breakfast.receipt, cold:breakfast.cold, cook:breakfast.cook }
for (const time of [1066,1215]) {
  world.setTime(time)
  const scene=breakfast.scene(world)
  assert.equal(scene.stage,'brew')
  assert.equal(scene.worker,breakfast.worker.id)
  const visit=breakfast.worker.visit, pose=cafePose(scene)
  assert.equal(visit.phase,'制作咖啡')
  assert.deepEqual([visit.x,visit.z,visit.a],[pose.x,pose.z,pose.a])
  assert.deepEqual({t:world.t,sold:breakfast.receipt,cold:breakfast.cold,cook:breakfast.cook},before)
}
console.log('PASS paused seek, on-shift cafe worker stays with the in-progress order')
