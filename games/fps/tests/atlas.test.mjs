import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from '../dist/vendor/three.core.js'
import {loadArt} from '../tools/framebench.cjs'
import {paint} from '../dist/geo.js?v=2.22.43'
import {dress} from '../dist/collection.js?v=2.22.43'
import {finish} from '../dist/finish.js?v=2.22.43'
import {collapsedAtlas,refineScorch,rollAtlas,wheelRadius} from '../dist/fleet.js?v=2.22.43'
import {rover} from '../dist/models.js?v=2.22.43'

Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
const art=await loadArt(),m=dress(paint(art),art)
finish(m)
const cast=new T.Raycaster()
function first(objects,from,dir){
 cast.set(new T.Vector3(...from),new T.Vector3(...dir))
 return cast.intersectObjects(objects,false)[0]?.object
}
const roverModel=rover(m,false),wreck=collapsedAtlas(m)
assert(Math.abs(wheelRadius-.579195)<1e-8)
const {min,max}=new T.Box3().setFromObject(wreck,true)
assert(Math.abs(min.y)<.0002&&Math.abs(max.y-1.63)<.004)
const burned=wreck.children.find(part=>part.material.name==='scorch')
assert.equal(burned.name,'buckled')
assert.equal(burned.material.map.image.width,64)
assert.equal(burned.material.normalMap.channel,1)
assert.equal(burned.material.roughnessMap.channel,1)
assert.equal(burned.material.map.channel,0)
assert(wreck.children.every(part=>part.receiveShadow&&part.castShadow))
const sheet=burned.material.map
refineScorch(m,art.scorch)
assert.equal(burned.material.map,sheet)
assert.equal(sheet.image,art.scorch)
assert(sheet.image.width===1024&&sheet.image.height===512)

// The old side-wall photograph includes the fasteners of the proxy.
// Check the decoded outside surface at all six axles. A raised nut
// alternates with an unbroken pressed-steel seat every 15 degrees.
let rays=0,ghosts=0,nuts=0
const gaps=[]
roverModel.updateMatrixWorld(true)
// Inspect the first surface seen through the cages. Both lamp clusters
// used to disappear behind solid trim in the resident model. Cast through
// the openings and through the rods, on both sides at all three distances.
for(const [level,{object}] of roverModel.levels.entries()){
 function sample(x,y,side){
  cast.set(new T.Vector3(x*.0111,(342.5-y)*.00915,side*4),new T.Vector3(0,0,-side))
  const hit=cast.intersectObjects(object.children,true)[0]
  const label='level '+level+' at '+x+','+y
  assert(hit,label)
  const colors=hit.object.geometry.attributes.color
  const ids=[hit.face.a,hit.face.b,hit.face.c]
  const [r,g,b]=[0,1,2].map(c=>ids.reduce((v,i)=>v+colors.getComponent(i,c),0)/3)
  return {r,g,b,mat:hit.object.material.name,distance:hit.distance,label}
 }
 for(const s of [-1,1]){
  const rearBar=sample(s*86,198,1),frontBar=sample(s*65,201,-1)
  for(const dx of [-4,4])for(const y of [198,204,214,220]){
   const {r,g,b,mat,distance,label}=sample(s*(86+dx),y,1)
   assert.equal(mat,'painted',label)
   assert(rearBar.distance<distance,label)
   assert(y<209?r>.16&&r>4*g:g>.23&&b>.15&&g>.7*r,label)
  }
  for(const x of [57.4,62.2,63.9,74.4,79.2,81.6])for(const y of [201,207]){
   const {r,g,b,mat,distance,label}=sample(s*x,y,-1)
   assert.equal(mat,level===0?'glass':'painted',label)
   assert(frontBar.distance<distance,label)
   assert(x<70?g>.22&&b>.16:r>.1&&r>1.4*g&&g>1.5*b,label)
  }
  for(const y of [132,200]){
   const {mat,label}=sample(s*65,y,1)
   assert.equal(mat,level===0?'silver':'metal',label)
  }
 }
}

for(const s of [-1,1])for(const [i,z] of [373,593,739].entries()){
 const key='wheel_'+(s<0?'L':'R')+'_'+i
 const parts=roverModel.levels[0].object.userData.parts[key].children
 const distances=[]
 for(let j=0;j<24;j++)for(const r of [0,.036,.067,.084,.108,.131,.152,.177,.192,.213,.234,.26]){
  const a=j*Math.PI/12
  cast.set(new T.Vector3(s*1.6,wheelRadius+r*Math.cos(a),(z-543.5)*.00915+r*Math.sin(a)),
   new T.Vector3(-s,0,0))
  const hit=cast.intersectObjects(parts,false)[0]
  assert(hit,'open hub '+key)
  if(hit.object.material===m.rescue)ghosts++
  if(r===.192)distances.push(hit.distance)
  rays++
 }
 for(let j=0;j<24;j+=2){
  gaps.push(distances[j+1]-distances[j])
  nuts++
 }
}
const dish={rays,ghosts,nuts,low:Math.min(...gaps),high:Math.max(...gaps)}
console.log(dish)
assert.equal(ghosts,0)
assert(dish.low>.028&&dish.high<.037,JSON.stringify(dish))

// Look straight down through the seven raised louvres and the six
// channels between them. Compare against the stamped proxy at precisely
// the same world coordinates, including both ends of the sloping panel.
const heights=[]
for(const s of [-1,1])for(let j=-6;j<=6;j++){
 const x=s*41*.0111,z=(355+j*3.52-543.5)*.00915
 cast.set(new T.Vector3(x,3,z),new T.Vector3(0,-1,0))
 const [face,plate]=roverModel.levels.slice(0,2).map(({object})=>cast.intersectObjects(object.children,true)[0])
 assert(face&&plate)
 assert.equal(plate.object.material.name,'metal')
 assert.equal(face.object.material.name,j%2?'rubber':'silver')
 const rise=plate.distance-face.distance
 heights.push(rise)
 assert(rise>0&&rise<.02,[s,j,rise])
}
console.log('Vent samples',heights.length,Math.min(...heights),Math.max(...heights))

const stats=[]
for(const level of [0,1,2,'wreck']){
 const fixed=level==='wreck'
 const model=fixed?wreck:roverModel.levels[2-level].object
 const wheels=[]
 for(const side of ['L','R'])for(let i=0;i<3;i++){
  const key='wheel_'+side+'_'+i
  const objects=fixed?model.children.filter(o=>o.name===key):model.userData.parts[key].children
  assert(objects.length>0)
  wheels.push(objects)
 }
 // Real rig matrices and the decoded tyre vertices. Measure the swept
 // polygon, including the shoulder lugs at the edge of the tyre.
 let low=1,high=-1,samples=0
 for(let j=0;j<(fixed?1:128);j++){
  if(!fixed)rollAtlas(roverModel,2*Math.PI*.579195*j/128)
  model.updateMatrixWorld(true)
  for(const set of wheels){
   let height=1
   for(const part of set){
    const p=part.geometry.attributes.position.array,e=part.matrixWorld.elements
    for(let i=0;i<p.length;i+=3)height=Math.min(height,e[1]*p[i]+e[5]*p[i+1]+e[9]*p[i+2]+e[13])
   }
   low=Math.min(low,height);high=Math.max(high,height);samples++
  }
 }
 assert(low>-.0001&&high<((level===2||fixed) ? .0002 : .0051),[level,low,high])
 const items=[]
 model.traverse(o=>{if(o.isMesh)items.push(o)})
 let glass=0,total=0
 if(level===1||level===2){
  for(const s of [-1,1]){
   for(const y of [1.968,2.044,2.116,2.178]){
    for(const x of [.14,.274,.394,.54,.652,.75]){
     const hit=first(items,[x*s,y,-4],[0,0,1])
     assert(hit,'gap in front plate')
     glass+=Number(hit.material===m.ballisticGlass);total++
    }
    for(const z of [-.833,-.767,-.692,-.608,-.541]){
     const hit=first(items,[s*3.4,y,z],[-s,0,0])
     assert(hit,'gap in side plate')
     glass+=Number(hit.material===m.ballisticGlass);total++
    }
   }
  }
  assert(m.ballisticGlass.userData.laminate)
  assert(!m.ballisticGlass.transparent&&m.ballisticGlass.depthWrite)
  assert(glass>=82,[glass,total])
 }
 stats.push({level,samples,low,high,glass,total})
}
console.log(stats)
