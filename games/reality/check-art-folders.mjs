import assert from 'node:assert/strict'
import {existsSync,linkSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {captureFolder} from './qa/production/frames.mjs'

// Synthetic data only. Simulate the same shot in two releases plus one
// changed image and one externally owned inode that must be left intact.
const area=mkdtempSync(join(tmpdir(),'reality-folders-'))
try{
 const {root,frame,report}=captureFolder(area),from=join(root,'base'),to=join(root,'trial')
 mkdirSync(from);mkdirSync(to)
 const put=(dir,name,text)=>{
  const path=join(dir,name)
  writeFileSync(path,text,{flag:'wx'})
  return path
 }
 const a=put(from,'a.png','one'),b=put(to,'b.png','one'),c=put(to,'c.png','two')
 const s=put(to,'source.blend','one'),external=put(area,'old.png','one')
 const held=join(root,'copy.png')
 linkSync(external,held)
 assert.equal(frame(a),frame(b))
 assert.equal(lstatSync(a).ino,lstatSync(b).ino)
 frame(c)
 assert.notEqual(lstatSync(a).ino,lstatSync(c).ino)
 assert.throws(()=>frame(s))
 assert.throws(()=>frame(external))
 assert.throws(()=>frame(held))
 assert.deepEqual(report(),{frames:3,shared:1,saved:3})
 for(const path of [a,b,s,held,external])assert.equal(readFileSync(path,'utf8'),'one')
 assert.equal(readFileSync(c,'utf8'),'two')
 // Equal content alone does not prove that the first file is still
 // ours. Fail closed if another link appears or a path changes hands.
 const extra=put(to,'extra.png','one')
 frame(extra)
 assert.deepEqual(report(),{frames:4,shared:2,saved:6})
 const pending=put(to,'pending.png','one')
 const original=lstatSync(pending)
 const checkHeld=()=>{
  assert.throws(()=>frame(pending))
  assert.equal(lstatSync(pending).ino,original.ino)
  assert.equal(readFileSync(pending,'utf8'),'one')
  assert.deepEqual(report(),{frames:4,shared:2,saved:6})
 }
 const outside=join(area,'referenced.png')
 linkSync(a,outside)
 checkHeld()
 unlinkSync(outside)
 // Keep the same link count but move one of the siblings outside.
 renameSync(extra,outside)
 checkHeld()
 renameSync(outside,extra)
 renameSync(a,join(from,'previous.png'))
 put(from,'a.png','one')
 checkHeld()
 const redir=join(root,'redirect')
 symlinkSync(to,redir,'junction')
 assert.throws(()=>frame(join(redir,'pending.png')))
 assert.throws(()=>frame(put(to,'empty.png','')))
 const saved=join(root,'replaced.png')
 renameSync(c,saved)
 put(to,'c.png','two')
 const replacement=put(to,'replacement.png','two')
 assert.throws(()=>frame(replacement))
 assert.notEqual(lstatSync(c).ino,lstatSync(replacement).ino)
 assert.deepEqual(report(),{frames:4,shared:2,saved:6})
 console.log('Scoped QA media sharing, original sources and unrelated links protected')
}finally{
 rmSync(area,{recursive:true})
}
assert(!existsSync(area))
