import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {confirmationDuration} from '../dist/confirmation.js?v=2.22.39'
import {Interface} from '../dist/hud.js?v=2.22.39'

let layers=0
globalThis.document={createElement:()=>{layers++;return createCanvas(1,1)}}
const hud=new Interface(createCanvas(96,96),false),c=hud.c,fx=hud.confirmation
const p={hp:100},v={}
function event(time,k,e={}){hud.event(k,{a:p,v,...e},{time,p})}
function sample(t){
 c.clearRect(0,0,96,96)
 fx.draw(c,48,48,t)
 assert(c.getTransform().isIdentity)
 assert.equal(c.globalAlpha,1)
 assert.equal(c.lineWidth,1)
 const data=c.getImageData(0,0,96,96).data
 const marks={white:0,red:0,gold:0,ink:0,top:0,bottom:0,alpha:0}
 const arms=new Set()
 for(let i=0;i<data.length;i+=4){
  const a=data[i+3]
  if(!a)continue
  const x=i/4%96-47.5,y=Math.floor(i/384)-47.5
  // All visible pixels belong to the four strokes, with room for the sight.
  assert(Math.hypot(x,y)>4)
  assert(Math.abs(Math.abs(x)-Math.abs(y))<6)
  arms.add((x>0?1:0)+(y>0?2:0))
  marks.alpha+=a
  marks.top=Math.max(marks.top,-y);marks.bottom=Math.max(marks.bottom,y)
  if(a<190)continue
  const r=data[i],g=data[i+1],b=data[i+2]
  if(r>200&&g>200&&b>200)marks.white++
  if(r>200&&g<145&&b<120)marks.red++
  if(r>200&&g>170&&b<150)marks.gold++
  if(r<75&&g<80&&b<90)marks.ink++
 }
 if(marks.alpha)assert.equal(arms.size,4)
 return marks
}
fx.register(0,{points:200});assert.equal(sample(.01).alpha,0)
event(1,'hit')
const hit=sample(1.08)
assert(hit.white>=90&&hit.top>=18&&hit.ink&&!hit.red)
assert(sample(1.16).alpha<hit.alpha)
assert(sample(1.19).alpha>0)
assert.equal(sample(1.25).alpha,0)
event(2,'hit',{head:true})
const precise=sample(2.08)
assert(precise.gold&&precise.top>precise.bottom&&!precise.red)
event(3,'hit',{kill:true});event(3,'kill')
const start=sample(3),kill=sample(3.1)
assert(kill.red&&kill.white&&kill.ink)
assert(start.top>kill.top&&kill.top>hit.top)
assert(sample(3.3).alpha<kill.alpha)
assert.equal(sample(3+confirmationDuration+.001).alpha,0)

// One blast hits several targets. A following bullet must replace the kill,
// without an overlap or a stale kill returning after the hit has faded.
event(4,'kill',{head:true});event(4,'hit')
const headshot=sample(4.04)
assert(headshot.gold&&headshot.red&&headshot.top>headshot.bottom)
event(4.06,'hit')
assert(sample(4.07).red)
const next=sample(4.1)
assert(next.white&&!next.red&&!fx.live(4.1))
assert.equal(sample(4.31).alpha,0)
event(5,'kill')
assert(!fx.head&&fx.live(5.01))
event(5.02,'death')
assert.equal(sample(5.03).alpha,0)
event(6,'hit');fx.reset();assert.equal(sample(6.04).alpha,0)
console.log('Hit and kill contrast, sight clearance, headshots, overlapping impacts and expiration passed')

const screen=createCanvas(320,320).getContext('2d')
Object.assign(p,{x:0,z:0})
const hurt=(time,x,z)=>event(time,'hurt',{a:{x,z}})
function incoming(t,yaw=0){
 screen.clearRect(0,0,320,320)
 hud.damage.draw(screen,160,160,t,yaw)
 assert(screen.getTransform().isIdentity)
 assert.equal(screen.globalAlpha,1)
 const data=screen.getImageData(0,0,320,320).data
 const light={front:0,right:0,back:0,left:0,peak:0,tip:0,rim:0}
 for(let i=0;i<data.length;i+=4){
  const a=data[i+3]
  if(!a)continue
  const x=i/4%320-159.5,y=Math.floor(i/1280)-159.5
  assert(Math.hypot(x,y)>86,'the damage cue must not cover the target')
  if(Math.abs(x)>Math.abs(y))light[x>0?'right':'left']+=a
  else light[y>0?'back':'front']+=a
  if(y<0&&Math.abs(x)<5){
   light.peak+=a
   if(a>200&&data[i+1]>130)light.rim++
  }
  if(y<0&&Math.abs(x)>35&&Math.abs(x)<40)light.tip+=a
 }
 return light
}
hurt(7,0,0);assert.equal(incoming(7.01).front,0)
hurt(8,0,-10)
const flash=incoming(8),peak=incoming(8.1)
assert(peak.front>flash.front&&peak.rim&&peak.peak>peak.tip*3)
assert(peak.front>incoming(8.7).front)
assert(hud.damage.overlaps(0,-105,8.1,0))
assert(!hud.damage.overlaps(0,-174,8.1,0))
const turn=incoming(8.2,Math.PI/2)
assert(turn.left>0&&!turn.front&&!turn.right&&!turn.back)
hurt(8.6,10,0)
const crossfire=incoming(8.8)
assert(crossfire.right>crossfire.front&&crossfire.front>0)
assert.equal(incoming(9).front,0)
assert.equal(incoming(9.61).right,0)
hurt(10,.1,10);hurt(10.1,-.1,10)
assert.equal(hud.damage.directions.length,1)
assert(incoming(10.2).back>0)
event(10.3,'death');assert.equal(incoming(10.4).back,0)
assert.equal(layers,1,'Rotating and fading a hit must reuse the direction cue')
assert.equal(hud.damage.cue.width,300)
assert.equal(hud.damage.cue.height,120)
console.log('Damage cues follow rotation, fade independently and refresh across the angle seam')
