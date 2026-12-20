// Input: OSM node references already checked against every coordinate of
// roads.bin by extract-movements.py. Only exceptional keys are needed at
// run time. Keep the complete, ordered references for offline verification.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const dir=process.argv[2]
assert(dir,'Usage: node compile-junctions.mjs <work directory>')
const load=f=>JSON.parse(gunzipSync(readFileSync(f)))
const {paths,timestamp}=load(join(dir,'movements.json.gz'))
const roads=load('dist/sg/roads.bin')[1]
const ways=load('dist/validation/lineage.json.gz').roads
assert.equal(paths.length,ways.length)
assert.equal(roads.length,ways.length)
const coords=new Map(),nodes=new Map(),aliased=new Set(),aliases=[],inner=[]
for(const [id,[refs]] of paths.entries()){
 const a=roads[id][5]
 assert.equal(refs.length*2,a.length)
 for(const [j,n] of refs.entries()){
  const key=a[j*2]+a[j*2+1]*1e6
  if(coords.has(key)&&coords.get(key)!==n)aliased.add(key)
  else coords.set(key,n)
  if(!nodes.has(n))nodes.set(n,[])
  nodes.get(n).push([id,j,key])
 }
}
let motors=0,shared=0
for(const [ref,list] of nodes){
 const key=list[0][2]
 assert(list.every(r=>r[2]===key))
 if(aliased.has(key))for(const [id,j] of list)aliases.push([id,j,ref])
 if(list.length<2)continue
 shared++
 const entries=list.filter(([id])=>roads[id][0]<=5)
 if(entries.length<2)continue
 motors++
 if(entries.some(([id,j])=>!j||j===paths[id][0].length-1))continue
 if(new Set(entries.map(r=>r[0])).size<2)continue
 inner.push(aliased.has(key)?1e12+ref:key)
}
const proof={timestamp,points:nodes.size,shared,motors,aliases:aliased.size,inner:inner.length,
 refs:paths.map(([rr])=>rr.map((r,j)=>j?r-rr[j-1]:r))}
const text='// OSM contributors, ODbL. Derived by compile-junctions.mjs.\n'+
 '// Different nodes that occupy the same decimetre square.\n'+
 'export const aliases='+JSON.stringify(aliases)+'\n'+
 '// Shared interior nodes not reached by an endpoint-only index.\n'+
 'export const interior='+JSON.stringify(inner.sort((a,b)=>a-b))+'\n'
writeFileSync(join(dir,'sg-nodes.js'),text)
writeFileSync(join(dir,'junctions.json.gz'),gzipSync(JSON.stringify(proof),{level:9}))
console.log(timestamp,nodes.size,'OSM nodes,',shared,'shared,',motors,'motor junctions,',
 aliased.size,'aliases,',inner.length,'interior')
