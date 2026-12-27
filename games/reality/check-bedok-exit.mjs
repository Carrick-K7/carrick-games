// The exit marker faces the 854e slip road, not a through lane of PIE.
import assert from 'node:assert/strict'
import {db} from './qa/service-check.mjs'
import {nearby} from './dist/sg-net.js'
import {coachPath} from './dist/sg-busway.js'
import {createWorld,visitStreetMeshes} from './dist/sg-world.js'
import {edgeIndex} from './dist/sg-road.js'
import {setCollector} from './dist/render.js'

const [x,z]=db.roads[3987][5]
const tiles=new Set()
nearby(x,z,o=>{if(o.d.some(([a,b,k,r])=>k==='motorway_junction'&&r==='8A'&&Math.hypot(a-x,b-z)<1))tiles.add(o)})
assert.equal(tiles.size,1)
const [tile]=tiles
let panel
setCollector(a=>a)
try{
 createWorld()
 visitStreetMeshes(tiles,(mesh,kind,X,Y,Z,h)=>{
  if(kind==='street'||kind==='landmark'){mesh.clear();return}
  if(kind!=='sign'||!tile.labels.some(l=>l.x===X&&l.z===Z&&l.exit&&l.name==='EXIT  8A'))return
  const half=Math.max(...[...mesh.values()].flatMap(a=>a.filter((_,i)=>i%8===0).map(Math.abs)))
  panel={X,Z,h,half}
 })
}finally{setCollector(null)}
assert(panel)
const {X,Z,h,half}=panel
assert(half>=1.13&&Math.hypot(x-X,z-Z)<20)
const intersects=edgeIndex(tile)
for(let i=-20;i<=20;i++){
 const a=X+Math.cos(h)*half*i/20,b=Z+Math.sin(h)*half*i/20
 assert(!intersects(-1,a,0,b,.47,4)&&!coachPath(a,b,1.75),'8A overhang')
}
assert(!intersects(-1,X+Math.sin(h)*.09,0,Z-Math.cos(h)*.09,.25,3.6))
console.log('PIE exit 8A pole and panel clear of through traffic')
