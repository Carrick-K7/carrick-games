// 179 eastbound, Jurong West Street 65 at Street 63. Replay the body
// path at a signal where a stopped coach waits before a crossing car.
import assert from 'node:assert/strict'
import {coachGap} from './dist/sg-flow.js'
const curve={x:-13208.037265,z:1362.630807,a:.018304,b:-.999832,u:-.154820,v:-.987943,r:.542030}
const car={x:-13208.197279,z:1361.775043,h:-.114697,v:0,elev:.073,d:306.2755,total:370.741,
 legs:[
  {x:-13208.316020,z:1377.857463,u:.018304,v:-.999832,l:15.229207,start:290.283307,end:305.512515,outCurve:curve},
  {x:curve.x,z:curve.z,u:curve.u,v:curve.v,l:7.275444,start:305.512515,end:312.787959,inCurve:curve},
  {x:-13209.163653,z:1355.443085,u:-.141920,v:-.989878,l:57.953034,start:312.787959,end:370.740993}
 ]}
const coach={x:-13216.490666,z:1359.411687,h:1.638986,v:0,elev:.073,spec:'bus'}
assert.equal(coachGap(car,coach),Infinity,'stationary coach with 49 cm minimum clearance')
assert.equal(coachGap({...car,v:4.7},coach),0,'retain fast approach margin')
assert.equal(coachGap(car,{...coach,v:.5}),0,'retain moving bus margin')
assert.equal(coachGap(car,coach,{conflict:()=>()=>true}),0,'retain active crossing reservation')
assert.equal(coachGap(car,{...coach,x:coach.x+.85}),0,'hold if the coach projects into the swept path')
console.log('179 perpendicular slow crossing, forward reservations and physical conflict passed')
