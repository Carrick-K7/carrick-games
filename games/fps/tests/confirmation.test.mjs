import assert from 'node:assert/strict'
import {Confirmation,contact,confirmationDuration} from '../dist/confirmation.js?v=2.9.0'
let strokes=0,arcs=0,depth=0
const c={globalAlpha:1,save(){depth++},restore(){depth--},translate(){},rotate(){},scale(){},
 beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){strokes++},rect(){},arc(){arcs++},
 bezierCurveTo(){},quadraticCurveTo(){},stroke(){},createLinearGradient(){return {addColorStop(){}}}}
const fx=new Confirmation()
fx.register(0,{points:200});fx.draw(c,0,0,.01);assert.equal(strokes,0)
contact(c,0,0,.08,false);assert.equal(strokes,1);assert.equal(arcs,0)
fx.register(1,{v:{name:'Nova'},head:true,source:5});assert(fx.head)
for(const t of [1,1.15,1.3,1.5])fx.draw(c,0,0,t)
assert.equal(arcs,4);assert.equal(depth,0)
fx.draw(c,0,0,1+confirmationDuration+.001);assert.equal(arcs,4)
fx.register(2,{v:true});assert(!fx.head&&fx.live(2.01))
fx.reset();assert(!fx.live(2.1))
console.log('Text-free contacts and distinct confirmations expire and reset cleanly')
