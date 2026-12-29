// Cross-check separately captured evidence. This verifier never invokes the
// DCC programs, refreshes the reference images or writes a new receipt.
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {assets,kinds,classes,issues,grades,focus} from './qa/visual/register.mjs'
import {cameras} from './qa/visual/cameras.mjs'
const source=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const checkFile=path=>{
 assert(/^(DATA\.md|(?:qa|dist)\/[\w./-]+|check-[\w-]+\.mjs)$/.test(path)&&!path.includes('..'),path)
 const file=statSync(new URL(path,import.meta.url))
 assert(file.isFile()&&file.size>0,path)
}
const ids=new Set(),used=new Set()
for(const {id,kind,label,source:path,claims}of assets){
 assert(/^(sg|sz|qa)\.[a-z0-9-]+\.[a-z0-9-]+$/.test(id)&&!ids.has(id),id)
 ids.add(id)
 assert(label&&kinds.includes(kind))
 used.add(kind)
 checkFile(path)
 assert(claims.some(r=>r.grade==='simulated'&&r.path===path))
 for(const r of claims){
  checkFile(r.path)
  assert(Object.hasOwn(grades,r.grade)&&r.claim.length>1,id)
  if(r.grade!=='simulated')assert(r.anchor&&source(r.path).includes(r.anchor),id+' '+r.anchor)
  if(r.grade==='measured')assert(r.date&&r.instrument&&r.errorMM>0,id)
 }
}
assert.deepEqual(used,new Set(kinds))
const fit=JSON.parse(source('qa/visual/studio-mm.json'))
const fleet=assets.filter(a=>a.kind==='vehicle').map(a=>a.label)
assert.equal(fleet.length,27)
assert.deepEqual(fleet.sort(),Object.keys(fit).sort())
const issueIds=new Set()
for(const [key,id,category,version,group,pose,priority,resolved,evidence,detail]of issues){
 assert(/^R\d{2,}$/.test(key)&&!issueIds.has(key))
 issueIds.add(key)
 assert(ids.has(id)&&classes.includes(category)&&/^P[012]$/.test(priority),key)
 assert(/^\d+\.\d+\.\d+(-draft\d+)?$/.test(version),key)
 if(resolved)assert(/^\d+\.\d+\.\d+$/.test(resolved),key)
 assert(detail.length>10)
 checkFile(evidence)
 if(group==='desktop'){
  assert(source('qa/desktop-frames.cjs').includes(pose+":'"+focus[pose]+"'"))
 }else if(group==='deck'){
  assert.equal(pose,'front0')
  assert.deepEqual(cameras(group)[pose],focus[pose])
  assert.equal(focus[pose].length,8)
  assert(focus[pose].every(Number.isFinite))
 }else if(group==='axle'){
  const frame=cameras(group)[pose]
  assert.equal(frame.length,10,key)
  assert(frame.slice(0,8).every(Number.isFinite))
  // Require the original Pioneer pose and its complete live vehicle
  // record, including steering. The control must be outside the cab.
  const {spec,model,route,steer,door,travel,h,x,z,elev}=frame[8]
  assert.deepEqual([pose,spec,model,route,steer,door,travel,frame[9]],
   ['leftTurn0','bus','A22','179',-.59,0,0,false])
  assert.deepEqual([h,x,z,elev],[-1.5719375709554044,-13595.199997702426,1385.4020953896984,.072])
  assert.deepEqual(frame.slice(0,8),cameras(group).rim0.slice(0,8))
 }else{
  assert.equal(cameras(group)[pose].length,8,key)
 }
}
console.log(assets.length,'registered assets,',used.size,'classes,',fleet.length,'vehicles,',issues.length,'visual records')
for(const name of ['datum','swatch-verify']){
 execFileSync(process.execPath,['qa/visual/'+name+'.mjs'],{stdio:'inherit'})
}
