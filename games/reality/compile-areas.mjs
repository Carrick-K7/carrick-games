// Convert the URA Master Plan 2019 Subzone Boundary (No Sea) GeoJSON.
// Dataset d_8594ae9ff96d0c708bc2af633048edfb, Singapore Open Data Licence.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

const [source,target]=process.argv.slice(2)
assert(source&&target,'Expected public GeoJSON and a new .bin path')
const {features}=JSON.parse(readFileSync(source))
const zones=JSON.parse(gunzipSync(readFileSync('dist/sg/land.bin')))[3]
assert.equal(features.length,zones.length)
assert.equal(zones.length,332)
function encode(ring){
 assert.deepEqual(ring.at(-1),ring[0])
 let x=0,z=0
 const encoded=[]
 for(const [lon,lat] of ring.slice(0,-1)){
  // A Jurong Port polygon collapses at the 10 cm precision of the road net.
  const a=Math.round((lon-103.82)*11129000),b=Math.round((1.35-lat)*11057500)
  assert(Number.isFinite(a+b)&&Math.abs(a)<4000000&&Math.abs(b)<2500000)
  if(a!==x||b!==z||!encoded.length)encoded.push(a-x,b-z)
  x=a;z=b
 }
 assert(encoded.length>=6)
 return encoded
}
const packed=features.map(({properties,geometry})=>{
 const {SUBZONE_C:code,SUBZONE_N:name,PLN_AREA_N:area,REGION_N:region}=properties
 assert(zones.some(([n,a])=>name===n&&area===a))
 assert(['MultiPolygon','Polygon'].includes(geometry.type))
 const polys=geometry.type==='MultiPolygon'?geometry.coordinates:[geometry.coordinates]
 return [code,name,area,region,polys.map(rings=>rings.map(encode))]
}).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)
assert.equal(new Set(packed.map(r=>r[0])).size,332)
assert.equal(new Set(packed.map(r=>r[2])).size,55)
const data=gzipSync(JSON.stringify(packed),{level:9})
writeFileSync(target,data)
console.log(packed.length,'subzones',packed.reduce((n,r)=>n+r[4].length,0),'polygons',data.length,'bytes')
