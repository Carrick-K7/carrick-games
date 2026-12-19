import assert from 'node:assert/strict'
import {Confirmation,confirmationDuration} from '../dist/confirmation.js?v=2.7.0'

const marks=new Confirmation(),blank=new Proxy({},{get(){throw Error('Drawing outside feedback lifetime')}})
const lines=[],centres=[]
let depth=0,flashes=0
const c={
 save(){depth++},restore(){depth--},translate(x,y){centres.push([x,y])},rotate(){},scale(){},
 beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){flashes++},fillRect(){},
 createRadialGradient(){return {addColorStop(){}}},measureText(s){return {width:s.length*8}},
 strokeText(){},fillText(s,x,y){lines.push([s,y])},globalAlpha:1
}
const ev={head:false,v:{name:'Aster'},points:100,source:0}
marks.draw(blank,0,0,1)
marks.register(1,ev)
marks.draw(c,300,200,1.08)
assert.equal(depth,0)
assert.equal(flashes,1)
assert.deepEqual(lines.map(v=>v[0]),['+100'])
assert.equal(new Set(lines.map(v=>v[1])).size,1)
lines.length=0;centres.length=0
marks.register(1.4,{...ev,head:true,points:125,v:{name:'Nova'}})
marks.draw(c,300,200,1.62,true,115)
assert.deepEqual(lines.map(v=>v[0].trim()),['+225'])
assert.equal(flashes,1)
assert.deepEqual(centres[0],[300,315])
assert.equal(depth,0)
assert.equal(confirmationDuration,5)
marks.register(5.9,{points:50})
marks.draw(c,300,200,6)
assert.equal(lines.at(-1)[0],'+275')
assert.equal(flashes,1)
marks.register(10.899,{points:350})
assert.equal(marks.total,625)
marks.register(15.899,ev)
assert.equal(marks.count,1)
assert.equal(marks.total,100)
marks.draw(blank,0,0,15.899+confirmationDuration)
assert.equal(marks.total,0)
console.log('Verified anonymous scoring, kill-only flash and five-second chain boundary.')
