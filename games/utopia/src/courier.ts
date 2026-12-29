import { Matrix4 } from 'three'
import { lathe } from './pottery.ts'
import { coat } from './residents.ts'
import { wear } from './woven.ts'
import { drawFoot } from './footwear.ts'
import { head } from './portrait.ts'
import { handShape } from './personal.ts'
import type { CourierGround } from './courierGround.ts'
import { tyrePlane } from './tyrePlane.ts'
import { type Kit, cream, iron, paper } from './kit.ts'
import { clamp, lerp, pi, sin, smooth } from './math.ts'
import { offset, measured, sampleAt } from './curves.ts'
import type { Breakfast } from './breakfast.ts'
import { approach } from './venues.ts'

export const loadingBay = { x: 388.3, z: -268 }

// The landing is measured from the rear doors every time. A relocated or
// rotated cafe uses the same last few metres of pavement as its customers.
export function cratePath(b: Breakfast) {
  const c = b.truck
  const rear = offset(c, c.a, -2.09, 0.28)
  if (b.phase === 'crate') return measured([loadingBay, { x: 387.15, z: -266 }, rear])
  if (b.phase !== 'unload' || !b.shop) return
  const curb = offset(c, c.a, -2.09, 1.82)
  return measured([rear, curb, ...approach(b.shop, 0, curb)])
}

export function courierPose(b: Breakfast) {
  if (b.phase !== 'crate' && b.phase !== 'unload') return
  const path = cratePath(b)
  if (!path) return
  const loading = b.phase === 'crate',
    t = b.elapsed
  const dock = loading ? 8 : 7
  const back = t > dock
  const u = back ? clamp((t - dock) / (loading ? 3 : 5)) : clamp(t / dock)
  const d = path.span * (back ? 1 - u : u)
  const p = sampleAt(path, d)
  const pivot = smooth((t - dock + 0.42) / 0.84)
  const yaw = p.a + pi * pivot
  return { loading, p, d, yaw, back, u, t, dock, path }
}

const dockX=-2.09, hand=.353, dockZ=.28-hand, tray=.484, caseHalf=.1205
function receiver(k:Kit,b:Breakfast){
  const c=b.truck
  k.at(c.x,tyrePlane(c).y,c.z,c.a)
  k.add('round',dockX+.059,tray-.025,dockZ,.568,.05,.529,0x657c86,49)
  for(const d of [-1,1]){
    k.box(-1.926,tray-.052,dockZ+d*.18,.488,.064,.053,iron,49)
    k.rod(-1.714,.269,dockZ+d*.188,-2.137,.439,dockZ+d*.188,.04,0x56616b,49,'b')
    k.add('post',-1.722,.273,dockZ+d*.188,.062,.095,.062,iron,49,0,pi/2)
    k.box(dockX-.22,tray-.022,dockZ+d*.142,.018,.044,.156,0xffb044,48)
  }
}
function box(k:Kit,y:number){
  const vest=0x117269
  k.add('round',hand,y,0,.361,.241,.428,paper,48)
  k.add('round',hand,y+.117,0,.37,.04,.438,vest,48)
  k.box(hand,y+.033,0,.366,.053,.432,0xf7ad49,48)
  for(let i=-1;i<=1;i++)k.box(.541,y-.037,i*.09,.015,.04,.038,vest)
  k.add('round',hand,y+.139,0,.338,.009,.406,0x256457,50)
  k.box(hand,y+.146,0,.177,.009,.094,0xe6ecdd)
  for(let j=-2;j<=2;j++)k.box(hand+.023*j,y+.152,0,j<1?.009:.006,.004,.061,iron)
  for(const s of [-1,1]){
    k.box(hand,y+.022,s*.223,.133,.037,.013,0x364650,50)
    for(const j of [-1,1])k.box(hand+j*.114,y+.081,s*.221,.043,.084,.009,iron,49)
  }
}

// The courier follows the original measured path, including after moving
// the shop. The package settles at the same point for loading and pickup.
// Only the body orientation and the visible handling pose change.
export function handover(b:Breakfast,pose:NonNullable<ReturnType<typeof courierPose>>,ground?:CourierGround){
  const {loading,t,dock,d,u,back}=pose
  const dockYaw=b.truck.a+pi/2
  const approach=loading?smooth((t-dock+.941)/.583):1-smooth((t-.097)/.338)
  const swivel=loading&&back?1-smooth((t-dock)/.484):approach
  const delta=dockYaw-pose.yaw
  const turn=Math.atan2(sin(delta),Math.cos(delta))
  // On pickup, turn away from the bumper even when rounding at exactly
  // half a revolution gives atan2 the other equally short arc.
  const yaw=pose.yaw+swivel*(!loading&&turn>0?turn-2*pi:turn)
  ground?.prepare(pose.path.line)
  const fallback=loading?.16:lerp(.11,.222,smooth(d/1.9))
  const step=sin(d*8.4)*.167
  const left=ground?.sole(pose.p,yaw,-step,-1)??fallback
  const right=ground?.sole(pose.p,yaw,step,1)??fallback
  const y=(left+right)*.5
  const near=loading?smooth((t-dock+1.16)/.588):1-smooth(t/.652)
  const settle=loading?smooth((t-dock+.372)/.372):1-smooth(t/.149)
  const liftY=.55+Math.abs(sin(d*8.4))*.029+.04*sin(pi*u)-(loading?0:.19*smooth((u-.86)/.14))
  const shelf=tyrePlane(b.truck).y+tray+caseHalf-y
  const height=lerp(liftY,shelf+.105*(1-settle),near)
  return {yaw,y,height,left,right}
}

// A work cap leaves room for the brow and sits above the same face and
// shoe lasts used by pedestrians. The courier remains a delivery pose.
const cap=lathe([[0,.001],[.192,.001],[.211,.009],[.208,.055],
  [.191,.092],[.144,.129],[.061,.152],[0,.154]],38)
const capBase=new Matrix4()
const uniform={id:117,age:32,action:'送货'}
export function courier(k: Kit, b: Breakfast, ground?:CourierGround) {
  const pose = courierPose(b)
  if (!pose) return
  const { loading, p, d, back, t, dock } = pose
  const {yaw,y,height:crateY,left,right}=handover(b,pose,ground)
  receiver(k,b)
  if(loading && back){
    const rear=offset(b.truck,b.truck.a,dockX,.28)
    k.at(rear.x,tyrePlane(b.truck).y,rear.z,b.truck.a+pi/2)
    box(k,tray+caseHalf)
  }
  const walk = sin(d * 8.4)
  const bounce = Math.abs(walk) * 0.029
  const vest = 0x117269,
    pants = 0x26465b,
    skin = 0xe0ae82
  const carry = 1 - smooth((t - dock + (loading?0:.29)) / .35)
  k.at(p.x, y, p.z, yaw)
  k.add(coat,0,.527+bounce,0,.251,.347,.341,vest,wear.jacket)
  k.add('disc',0,.487+bounce,0,.237,.036,.315,0xffca53,wear.webbing)
  k.add('round',.113,.571+bounce,.048,.011,.039,.062,cream,wear.cotton)
  k.add('disc',-.014,.693+bounce,0,.131,.104,.151,skin,12)
  const crown=.895+bounce
  k.base.multiply(capBase.makeTranslation(-.052,0,0))
  head(k,uniform,{skin,hair:0x392a27,accent:vest,glasses:false,style:0,senior:false},.828+bounce,t,false,true)
  k.add(cap,0,crown,0,1,1,1,vest,wear.twill)
  k.add('disc',0,crown+.014,0,.425,.014,.424,0x204f4b,wear.webbing)
  k.add('orb',.179,crown,0,.279,.031,.322,vest,wear.twill,0,0,-.063)
  k.add('orb',0,crown+.156,0,.041,.016,.041,vest,wear.cotton)
  k.add('round',.209,crown+.047,0,.011,.038,.077,0xffcf59,wear.twill)
  k.at(p.x,y,p.z,yaw)
  for (const side of [-1, 1]) {
    const knee = walk * side * 0.095,
      foot = walk * side * 0.167
    // Keep the rounded Float32 sole above its support even after the
    // model-to-world transform. The allowance is 0.02 mm in city scale.
    const ankle = (side<0?left:right)-y + 0.07801 + 0.081 * Math.max(0, sin(d * 8.4 + pi / 2) * side)
    k.rod(0, 0.4 + bounce, side * 0.085, knee + 0.026, 0.237, side * 0.085, 0.138, pants)
    k.rod(knee + 0.026, 0.237, side * 0.085, foot, ankle, side * 0.085, 0.107, pants)
    drawFoot(k,foot,ankle,side*.085,0,true,0x31535a,true)
    const grip = lerp(-side * 0.12 * walk, 0.344, carry)
    const gripY = lerp(0.363, crateY + 0.022, carry)
    k.rod(0, 0.643 + bounce, side * 0.163, 0.118, 0.48 + bounce, side * 0.214, 0.101, vest)
    k.rod(0.118, 0.48 + bounce, side * 0.214, grip, gripY, side * 0.252, 0.083, cream)
    handShape(k,grip,gripY,side*.253,side,0x596677,carry>.5,carry)
  }
  if (!back)box(k,crateY)
  k.at()
}
