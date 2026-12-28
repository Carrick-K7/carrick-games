import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {Round} from '../dist/sim.js?v=2.22.11'
import {Interface} from '../dist/hud.js?v=2.22.11'

Object.assign(globalThis,{innerWidth:1330,innerHeight:820,devicePixelRatio:1,Path2D})
let bands=0
globalThis.document={createElement:()=>{bands++;return createCanvas(1,1)}}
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
assert.equal(bands,1,'all personal kills reuse a single background')
const paint=c.drawImage,alpha=[]
c.drawImage=function(image,...args){
 if(image.width===256&&image.height===1)alpha.push(this.globalAlpha)
 paint.call(this,image,...args)
}
r.time+=3.9;draw()
assert.equal(alpha.length,1)
assert(alpha[0]>.35&&alpha[0]<.45)
hud.event('kill',{a:v,v:a,source:5},r)
draw()
assert.equal(bands,2,'team feed has its own tint')
assert.equal(alpha[1],1)
for(let i=0;i<7;i++)hud.event('kill',{a,v,source:i},r)
assert.equal(hud.killfeed.length,4)
r.time+=4.6;draw()
assert.equal(hud.killfeed.length,0)
assert.equal(bands,2)
console.log('Four compact rows, distinct silhouettes, grenade, launcher aliases and timeout passed.')
