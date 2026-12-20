import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {areaIndex} from './dist/sg-areas.js'
import {clipAreas} from './qa/area-clip.mjs'

const load=k=>JSON.parse(gunzipSync(readFileSync('dist/sg/'+k+'.bin')))
const zones=load('land')[3],districts=areaIndex(load('areas'))
assert.equal(districts.areas.length,332)
assert.equal(new Set(districts.areas.map(d=>d.code)).size,332)
assert.equal(new Set(districts.areas.map(d=>d.area)).size,55)
assert.equal(districts.areas.flatMap(d=>d.shapes).length,374)
for(const [n,a,x,z] of zones){
 const d=districts.at(x,z)
 assert.equal(d?.name,n,n+' centre')
 assert.equal(d.area,a)
}
for(const [x,z,name] of [[-15290,970,'MURAI'],[-3563,-9467,'WOODLANDS REGIONAL CENTRE'],
 [-12773,1192,'JURONG WEST CENTRAL'],[18739,-936,'CHANGI AIRPORT']])assert.equal(districts.at(x,z)?.name,name)
assert.equal(districts.at(0,30000),null)

const square=(x,y,s)=>[100*x,100*y,100*s,0,0,100*s,-100*s,0]
const example=areaIndex([
 ['A','A','A','A',[[square(0,0,10),square(4,4,2)],[square(-5,4,2)]]],
 ['B','B','B','B',[[square(10,0,10)]]]
])
assert.equal(example.at(5,5),null)
assert.equal(example.at(10,5).code,'A')
assert.equal(example.at(-4,5).code,'A')
const pieces=clipAreas(example)
for(const [x,z,u,v,expected] of [
 [-6,5,21,5,{'-':7,A:10,B:10}],
 [10,-2,10,11,{'-':3,A:10}],
 [0,0,20,0,{A:10,B:10}],
 [0,0,10,10,{'-':2*Math.SQRT2,A:8*Math.SQRT2}],
 [-2,-2,0,0,{'-':2*Math.SQRT2}]
]){
 for(const segment of [[x,z,u,v],[u,v,x,z]]){
  const result={}
  pieces(...segment,(d,l)=>{const k=d?.code||'-';result[k]=(result[k]||0)+l})
  assert.deepEqual(Object.keys(result).sort(),Object.keys(expected).sort())
  for(const k in expected)assert(Math.abs(result[k]-expected[k])<1e-7)
 }
}
// Independently conserve the unrounded lengths of every individual link,
// including coast crossings. No chord is assigned using its midpoint alone.
const clip=clipAreas(districts),areas=new Set()
let length=0,outside=0,links=0,crossings=0
for(const w of load('roads')[1]){
 if(w[0]>5||w[3]&16)continue
 const path=w[5]
 for(let i=2;i<path.length;i+=2){
  const a=path[i-2]/10,b=path[i-1]/10,c=path[i]/10,d=path[i+1]/10
  if(a===c&&b===d)continue
  let total=0
  const seen=new Set()
  clip(a,b,c,d,(p,l)=>{
   total+=l
   if(p)areas.add(p.code)
   else outside+=l
   seen.add(p?.code)
  })
  if(seen.size>1)crossings++
  assert(Math.abs(total-Math.hypot(c-a,d-b))<1e-6)
  length+=total;links++
 }
}
assert(areas.size>300&&crossings>1000)
assert(outside>5000&&outside<5300)
assert(Math.abs(length-4613718.8)<.1)
console.log('URA MP2019',zones.length,'centres',links,'motor edges',crossings,'crossings',areas.size,'served',Math.round(outside),'m outside')
