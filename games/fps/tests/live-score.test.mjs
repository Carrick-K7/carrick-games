import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {Round} from '../dist/sim.js?v=2.22.15'
import {Interface} from '../dist/hud.js?v=2.22.15'

// The final tick can end a game before another world draw. A score or a
// respawn countdown baked into the sight would then contradict the verdict.
Object.assign(globalThis,{innerWidth:1330,innerHeight:820,devicePixelRatio:1,Path2D})
const strip=Object.assign(createCanvas(1,1),{style:{},hidden:true})
const target=createCanvas(1,1),replay={textContent:''}
const hud=new Interface(target,false,strip,replay),view={project:()=>[0,0,false]}
const text=c=>{
 const labels=[],draw=c.fillText
 c.fillText=function(s,...args){labels.push(String(s));draw.call(this,s,...args)}
 return labels
}
const live=text(strip.getContext('2d')),fixed=text(hud.c)
function frame(r){
 fixed.length=live.length=0
 hud.draw(r,view,16,{})
}
for(const format of [0,1,2,3]){
 const r=new Round({format,seed:702})
 r.time=10;r.replaying=true
 frame(r)
 assert(!strip.hidden)
 const heading=['增援','对方','第 1 回合  ·  进攻方','对方  +'][format]
 assert(live.some(x=>x.startsWith(heading)))
 hud.scores=true;frame(r);assert(strip.hidden)
 hud.scores=false;hud.map=true;frame(r);assert(strip.hidden)
 hud.map=false;frame(r);assert(!strip.hidden)
 r.p.hp=0;r.p.dead=1.9;r.ready=true;r.scores=[117,145]
 frame(r)
 assert.equal(replay.textContent,format===2?'等待下回合':'重新部署  1.9 s')
 assert(!fixed.some(line=>line.includes('重新部署')||line.includes('等待下回合')))
 if(format===3){
  assert(live.includes('117')&&live.includes('145'))
  assert(!fixed.includes('117')&&!fixed.includes('145'))
  const saved=target.toBuffer('image/png')
  r.scores[0]++
  frame(r)
  assert(live.includes('118')&&!live.includes('117'))
  assert(saved.equals(target.toBuffer('image/png')))
 }
 r.p.hp=100
 frame(r)
 assert.equal(replay.textContent,'本局回放')
}
for(const [w,h,dpr] of [[844,390,3],[390,844,2],[2560,1440,1]]){
 Object.assign(globalThis,{innerWidth:w,innerHeight:h,devicePixelRatio:dpr})
 frame(new Round({format:3,seed:703}))
 assert(parseFloat(strip.style.width)<w&&parseFloat(strip.style.height)<h/3)
 assert(strip.width*strip.height<=target.width*target.height*.22)
}
console.log('Live scores and replay countdowns stay off both frozen canvases in all modes.')
