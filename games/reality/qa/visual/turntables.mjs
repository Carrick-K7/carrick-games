// Check every angle of every vehicle against the previous revision.
// Geometry, lighting and vehicle time use studio.mjs at both endpoints.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const [site,base,trial,out]=process.argv.slice(2)
assert(['axle','tarmac'].includes(site))
assert.equal(!!out,!!base&&!!trial)
const read=dir=>{
 const views={}
 for(const city of ['sg','sz']){
  const list=JSON.parse(readFileSync(join(dir,city+'-studio.json')))
  assert.equal(Object.keys(list).length,city==='sg'?12:15)
  for(const [key,v]of Object.entries(list)){
   assert(key.startsWith(city+'-')&&v.label)
   for(const r of v.rows){
    assert(/^[\w-]+\.jpg$/.test(r.file))
    const bytes=readFileSync(join(dir,r.file))
    assert.equal(createHash('sha256').update(bytes).digest('hex'),r.sha256)
   }
   views[key]=v
  }
 }
 return views
}
const proof=out?{site,before:read(base),after:read(trial)}:
 JSON.parse(gunzipSync(readFileSync(new URL(site+'-studio.json.gz',import.meta.url))))
const {before,after}=proof
assert.equal(proof.site,site)
assert.equal(Object.keys(before).length,27)
assert.deepEqual(Object.keys(before),Object.keys(after))
const refs=JSON.parse(readFileSync(new URL('studio-mm.json',import.meta.url)))
const changes=[]
let total=0
for(const key of Object.keys(before)){
 assert(Object.hasOwn(refs,key))
 const a=before[key],b=after[key]
 assert.equal(a.label,b.label)
 assert.equal(a.rows.length,8)
 assert.equal(b.rows.length,8)
 for(let i=0;i<8;i++){
  const l=a.rows[i],r=b.rows[i]
  assert.deepEqual(l.cam,r.cam)
  assert.equal(l.file,key+'-'+i+'.jpg')
  assert.equal(r.file,l.file)
  for(const {n,bounds,sha256}of [l,r]){
   const [x,y,X,Y]=bounds
   assert(x>3&&y>3&&X<1276&&Y<716&&n>1280*720*.038)
   assert(/^[0-9a-f]{64}$/.test(sha256))
  }
  if(l.sha256!==r.sha256){
   assert(site==='axle'&&key==='sg-A22')
   changes.push(l.file)
  }else assert.deepEqual(l,r)
  total++
 }
}
assert.equal(changes.length,site==='axle'?6:0)
console.log(site,total,'studio pairs, changed',changes)
if(out)writeFileSync(out,gzipSync(JSON.stringify(proof),{level:9}),{flag:'wx'})
