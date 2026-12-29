import assert from 'node:assert/strict'
import {roofs} from '../dist/roofs.js?v=2.22.38'
import {deckAt} from '../dist/layout.js?v=2.22.38'
import {Navigation,clear,free,makePort,move,trace,zones} from '../dist/world.js?v=2.22.38'
import {positions} from '../dist/spawn.js?v=2.22.38'
import {control} from '../dist/control.js?v=2.22.38'

const boxes=makePort(),nav=new Navigation(boxes)
for(const b of boxes)if(b.type==='freight')b.dead=true
const starts=[...zones.flatMap(q=>[q.south,q.north]),...control.bases].flatMap(positions)
assert.deepEqual(roofs.map(({ladder:{x,z,s}})=>[x,z,s]),[[-43,26,1],[43,-6,-1]])
for(const roof of roofs){
 const {x,z,s,h}=roof.ladder,foot=z+.84*s,landing=z-1.05*s
 assert.equal(h,roof.h)
 assert.equal(deckAt(x,foot,0),0)
 assert.equal(deckAt(x,landing,h),h)
 // Approach below the hood, climb its shaft and cross the opening at roof height.
 for(let i=0;i<=32;i++)assert(free(boxes,x,foot+s*i/10,.47,0),roof.name+' approach')
 for(let i=0;i<=60;i++)assert(free(boxes,x,foot,.47,h*i/60),roof.name+' shaft')
 const p={x,z:foot,y:h}
 for(let i=0;i<21;i++)move(boxes,p,0,-.09*s)
 assert(Math.abs(p.z-landing)<1e-6,roof.name+' lip')
 const node=nav.idx(x,landing,h)
 assert.equal(nav.height[node],h)
 assert(nav.flow(roof.goal,24)[node]<65535,roof.name+' route to upper yard lookout')
 for(let i=0;i<21;i++)move(boxes,p,0,.09*s)
 assert(Math.abs(p.z-foot)<1e-6,roof.name+' return to ladder')

 // The lip and shaft lie outside the integer roof samples in roof.test.mjs.
 // The three-sided shield must stop fire, even after the crane load drops.
 for(const [dx,dz] of [[-1,0],[1,0],[0,s]]){
  const hit={}
  trace(boxes,x,h+1.61,foot,dx,0,dz,1.2,hit)
  assert.equal(hit.box?.type,'guard',roof.name+' upper shield')
 }
 for(let y=0;y<=h;y+=.25)for(const pad of starts)for(const eye of [1.61,2.96]){
  assert(!clear(boxes,{x,z:foot},pad,y+1.61,eye),roof.name+' exposed shaft at '+y)
 }
 for(const at of [{x,z:foot},{x,z},{x,z:landing}]){
  for(const pad of starts)for(const eye of [1.61,2.96]){
   assert(!clear(boxes,at,pad,h+1.61,eye),roof.name+' exposed spawn at '+pad.x+','+pad.z)
  }
 }
}
console.log('Both ladder approaches, shafts, screened exits and routes to roof lookouts verified.')
