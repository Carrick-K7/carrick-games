// Validate both service buildings against the same solids and roads that
// the player uses. A road end alone is not evidence for a bin centre.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/service-check.mjs'
import {floorOf,inBlock,inside} from './dist/sg-net.js'
import {wallCoords,onWall} from './dist/sg-frontage.js'
const {walkStep}=await import('./dist/sg-walk.js')
const {coachPath,prepareBusway}=await import('./dist/sg-busway.js')
const {prepareStreets,streetDetails,streetText}=await import('./dist/sg-streets.js')
const {drawBinCentre}=await import('./dist/sg-bin-centres.js')
const {model}=await import('./dist/geo.js')
const {setCollector,LIT}=await import('./dist/render.js')
const lineage=JSON.parse(gunzipSync(readFileSync('dist/validation/lineage.json.gz')))
prepareBusway()
prepareStreets()
setCollector(mesh=>mesh)

let steps=0,triangles=0
const sites=[
 [1886,98260484,148105,465458241,[-13463.85,324.95,-2.7,22.1],22.26,6.56],
 [28913,256160623,148107,465458245,[-13645.8,590.25,1.6,-13.1],13.20,8.84]
]
assert.deepEqual(db.blocks.flatMap((b,i)=>drawBinCentre(b,false)?[i]:[]),sites.map(a=>a[0]))
for(const [i,id,road,spur,[x,z,u,v],width,gap]of sites){
 const b=db.blocks[i],aisle=db.roads[road],a=b[3],w=Math.hypot(u,v)
 const e={x,z,u:u/w,v:v/w},[along,d]=wallCoords(e,...aisle[5].slice(-2))
 assert.equal(lineage.blocks[i],id)
 assert.equal(aisle.spur,spur)
 assert.equal(aisle.sg.service,'parking_aisle')
 assert(Math.abs(w-width)<.01&&Math.abs(d-gap)<.01&&Math.abs(along)<w*.5-3)
 assert(!floorOf(b)&&!b[7]&&!b.canopy&&!b.hdb&&!streetDetails(b))
 const footprint=a.slice()
 const mesh=model(()=>assert(drawBinCentre(b,true,streetText)))
 assert.deepEqual(a,footprint)
 assert(mesh.get(LIT)?.length>0)
 const ridge=[],sign=[]
 for(const [tex,values]of mesh){
  assert.equal(values.length%24,0)
  triangles+=values.length/24
  for(let j=0;j<values.length;j+=8){
   const [X,Y,Z]=values.slice(j,j+3),[s,t]=wallCoords(e,X,Z)
   assert(Y>=0&&Y<=4.201)
   assert(!coachPath(X,Z,.28))
   if(Y<.04&&t>.3)assert(t<=d+.05&&Math.abs(s-along)<=3.01)
   else{
    assert(X>=b.bounds.left-.3&&X<=b.bounds.right+.3&&Z>=b.bounds.top-.3&&Z<=b.bounds.bottom+.3)
    if(Y>4.19)ridge.push([s,t])
   }
   if(tex&&tex!==LIT&&Y>1.45&&Y<2.32&&t>.11)sign.push([s,t])
  }
 }
 assert(sign.length>=9*6&&sign.every(([s,t])=>Math.abs(s)<w*.5&&Math.abs(t-.12)<.001))
 // Ridge ends must be above midpoints of the two longer walls.
 for(const k of i===1886?[0,4]:[2,6]){
  const X=(a[k]+a[(k+2)%8])/2,Z=(a[k+1]+a[(k+3)%8])/2
  const [s,t]=wallCoords(e,X,Z)
  assert(ridge.some(([p,q])=>Math.hypot(p-s,q-t)<.05))
 }
 for(const offset of [-2.25,0,2.25]){
  const at=t=>onWall(e,along+offset,t)
  const foot={...at(d),y:1.67},n=Math.ceil((d-.4)/.18)
  for(let j=0;j<=2*n;j++){
   const p=at(.4+Math.abs(n-j)/n*(d-.4))
   assert(!inBlock(p.x,p.z)&&walkStep(foot,p.x,p.z))
   steps++
   if(j===n){
    const wall=at(-.11)
    assert(inside(a,wall.x,wall.z)&&inBlock(wall.x,wall.z)&&!walkStep(foot,wall.x,wall.z))
    assert.equal(foot.x,p.x)
    assert.equal(foot.z,p.z)
   }
  }
 }
}
assert(triangles<1500)
console.log('Singapore Jurong West bin centres',{sites:sites.length,triangles,steps})
