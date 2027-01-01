import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from '../tools/framebench.cjs'
import * as T from '../dist/vendor/three.core.js'
import {Round} from '../dist/sim.js?v=2.22.63'
import {viewmodel,Carriage,poseHands} from '../dist/models.js?v=2.22.63'
import {galleryItems,groupIndex,blades} from '../dist/loadout.js?v=2.22.63'
import {pickAttachment} from '../dist/attachments.js?v=2.22.63'
import {cast} from '../dist/handling.js?v=2.22.63'
import {paint} from '../dist/geo.js?v=2.22.63'
import {dress} from '../dist/collection.js?v=2.22.63'

globalThis.document={createElement:()=>createCanvas(1,1)}
const r=new Round({format:0,team:0,seed:2017})
const art=await loadArt(),m=dress(paint(art),art),carrier=new Carriage()
r.time=10;r.swap=0
let poses=0
const dt=1/240
for(const id of [...galleryItems,...blades]){
 r.items[r.slot=groupIndex(id)]=id
 const {mag}=r.gun
 const checkGrip=![3,9,...blades].includes(id)
 for(const level of [1,2])for(const grip of level===1&&checkGrip?[null,'vertical','grip']:[null]){
  const gun=viewmodel(id,m,false,level,grip?pickAttachment(id,0,4,grip):0)
  const d=gun.userData,wrist=[d.right,d.left]
  const anchors=[new T.Vector3(.055,-.122,.057),d.small?new T.Vector3(-.052,-.136,.037):new T.Vector3(-.1,-.087,.048)]
  if(d.cuff){
   wrist.push(d.cuff)
   anchors.push(new T.Vector3(.055,-.122,.057))
  }
  const tip=new T.Vector3(),last=wrist.map(()=>new T.Vector3())
  const rot=wrist.map(()=>new T.Quaternion()),q=new T.Quaternion()
  function run(seconds,label,sample){
   let worst=0,turn=0,moment=0
   const frames=Math.ceil(seconds/dt)
   for(let k=0;k<=frames;k++){
    sample(k/frames)
    r.time+=dt;carrier.advance(r,dt)
    poseHands(gun,r,carrier,1.78)
    for(let i=0;i<wrist.length;i++){
     const hand=wrist[i]
     tip.copy(anchors[i]).applyMatrix4(hand.matrixWorld)
     q.setFromRotationMatrix(hand.matrixWorld)
     assert(Number.isFinite(tip.length()+q.length()))
     if(k>0&&hand.visible){
      const delta=tip.distanceTo(last[i])
      if(delta>worst){worst=delta;moment=k/frames}
      turn=Math.max(turn,q.angleTo(rot[i]))
     }
     last[i].copy(tip);rot[i].copy(q)
    }
    if(d.newPack)assert(!(d.parts.pack.visible&&d.newPack.visible&&d.newPack.position.length()<.001))
    if(!r.throwTime)assert(!d.ball.visible)
    poses++
   }
   assert(worst<.068&&turn<.4,JSON.stringify({id,level,grip,label,moment,worst,turn}))
  }
  carrier.reset()
  r.supply[r.slot]=mag
  run(.65,'sprint',u=>{r.p.moving=u<.55?1:0;r.sprint=Math.max(0,Math.min(1,5*u,(.91-u)*4))})
  if(!d.melee){
   run(.59,'sight',u=>{r.ads=Math.sin(u*Math.PI)**2})
   if(d.cuff){
    if(r.gun.bolt)run(r.gun.interval,'bolt',u=>{r.cycleLeft=r.gun.interval*(1-u)})
    r.inspection.begin(id)
    run(r.inspection.duration,'inspect',u=>{r.inspection.time=u*r.inspection.duration})
    r.inspection.stop()
   }
   for(const empty of [true,false]){
    r.supply[r.slot]=empty?0:Math.ceil(.3*mag);r.reserve[r.slot]=mag*2
    r.refill()
    assert(r.reload>0)
    const span=r.reload
    run(span,empty?'empty':'tactical',u=>{r.reload=span*(1-u)})
    assert(d.parts.pack.visible&&!d.newPack?.visible)
    assert(d.parts.pack.position.length()<1e-6)
   }
  }else{
   r.inspection.begin(id)
   run(r.inspection.duration,'inspect',u=>{r.inspection.time=u*r.inspection.duration})
   r.inspection.stop()
  }
  if(level===1)run(cast.duration,'throw',u=>{r.throwTime=(1-u)*cast.duration})
 }
}
console.log(poses,'quarter-speed samples of field and portrait hands passed.')
