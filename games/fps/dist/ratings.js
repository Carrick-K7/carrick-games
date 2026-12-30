import {aimRate} from './attachments.js?v=2.22.48'
import {loadPlan} from './handling.js?v=2.22.48'
import {clamp} from './world.js?v=2.22.48'

export const ratingNames=['单发威力','射速','弹量','后坐控制','换弹速度','开镜速度','放大能力']

// Calibrated offline in ratings.test.mjs. Factory medians score 50 and the
// best legal build for each stat scores 100, across all firearm classes.
const median=[30,1/.097,30,1/.027,1/1.94,33,1]
const best=[138,1/.062,150,1/.00753984,1/1.1644,49.0776,8]
function points(value,i){
 const mid=median[i]
 const score=value<=mid?50*value/mid:50+50*(value-mid)/(best[i]-mid)
 return clamp(Math.round(score),0,100)
}

export function weaponRatings(id,gun){
 // Invert intervals and recoil so higher is always better. Only an optical
 // scope adds magnification; the slight FOV change on iron sights is 1×.
 return [gun.damage,1/gun.interval,gun.mag,1/gun.kick,1/loadPlan(id,gun).span,
  aimRate(gun),gun.scope?gun.zoom:1].map(points)
}
