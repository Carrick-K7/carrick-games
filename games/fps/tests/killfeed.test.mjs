import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {Round} from '../dist/sim.js?v=2.16.0'
import {Interface} from '../dist/hud.js?v=2.16.0'

Object.assign(globalThis,{innerWidth:1330,innerHeight:820,devicePixelRatio:1,Path2D})
const hud=new Interface(createCanvas(1,1),false),c=hud.c,r=new Round({seed:85})
const view={project:()=>[0,0,false]},draw=()=>hud.draw(r,view,16,{})
const log=[],icons=[],text=c.fillText,fill=c.fill
const feed=m=>m.e>900&&m.f<170
c.fillText=function(s,...args){
 if(feed(c.getTransform()))log.push(s)
 text.call(this,s,...args)
}
c.fill=function(...args){
 if(args[0] instanceof Path2D&&feed(c.getTransform()))icons.push(args[0])
 fill.apply(this,args)
}
const v=r.units.at(-1),a=r.p
r.time=8
for(const source of [0,1,2,3,4,5,6,7,8,9,10,11,13,14,15,16,17,18,19,20,'frag','rpg',12,'rpgBlast']){
 hud.reset();log.length=0
 hud.event('kill',{a,v,source,head:true},r)
 r.time+=.34;draw()
 assert.deepEqual(log,[a.name,v.name])
}
assert.equal(icons.length,24)
assert.equal(new Set(icons).size,22)
assert.equal(icons.at(-1),icons.at(-3))
for(let i=0;i<7;i++)hud.event('kill',{a,v,source:i},r)
assert.equal(hud.killfeed.length,4)
r.time+=4.6;draw()
assert.equal(hud.killfeed.length,0)
console.log('Four compact rows, distinct silhouettes, grenade, launcher aliases and timeout passed.')
