import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {indexData,junctionKey} from './dist/sg-net.js'

const read=k=>JSON.parse(gunzipSync(readFileSync('dist/'+k)))
const road=k=>read('sg/'+k+'.bin')
const proof=read('validation/junctions.json.gz')
assert.equal(proof.timestamp,'2026-12-16T21:21:18Z')
assert.equal(proof.refs.length,143584)
assert.equal(proof.aliases,8)
assert.equal(proof.inner,64)
const db=indexData(...['roads','blocks','land','transit','places'].map(road),[],road('streets'),road('volumes'))
const idsByKey=new Map(),byId=new Map()
for(const [i,refs] of proof.refs.entries()){
 const w=db.roads[i]
 assert.equal(refs.length*2,w[5].length)
 let node=0
 for(const [j,delta] of refs.entries()){
  node+=delta
  const key=junctionKey(w,j*2)
  if(idsByKey.has(key))assert.equal(idsByKey.get(key),node,'False connection '+i+'/'+j)
  else idsByKey.set(key,node)
  let n=byId.get(node)
  if(!n)byId.set(node,n={key,first:i,count:0})
  assert.equal(n.key,key)
  n.count++
  if(w[0]>5)continue
  ;(n.arms??=[]).push([i,j])
 }
}
assert.equal(byId.size,369049)
let connected=0,shared=0
for(const [node,n] of byId){
 if(n.count>1)shared++
 if(!n.arms)continue
 const actual=db.joints.get(n.key)
 if(n.arms.length===1){assert(!actual);continue}
 const expected=[]
 for(const [i,j] of n.arms){
  expected.push(i)
  if(j>0&&j<proof.refs[i].length-1)expected.push(i)
 }
 assert.deepEqual(actual?.slice().sort(),expected.sort(),'Approaches at '+node)
 connected++
}
assert.equal(shared,111634)
assert.equal(connected,65213)
assert.equal(db.joints.size,connected)
// Two Bedok North Street 3 vertices are coincident at decimetre resolution
// but are different OSM nodes. Do not permit an artificial turn.
assert.notEqual(junctionKey(db.roads[26021],2),junctionKey(db.roads[80068],2))
assert(!db.joints.get(junctionKey(db.roads[26021],2))?.includes(80068))
console.log('SG topology',byId.size,'nodes,',shared,'shared,',connected,'motor joins,',proof.inner,'interior')
