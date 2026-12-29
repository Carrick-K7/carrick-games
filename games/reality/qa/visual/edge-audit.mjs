// Unchanged foreground / mirror coverage while vehicle submission is
// optimised. Use full PNG equality for cabs, private cars and coach signs.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {cameras} from './cameras.mjs'
const [root,out]=process.argv.slice(2)
const sha=b=>createHash('sha256').update(b).digest('hex')
const saved=file=>JSON.parse(gunzipSync(readFileSync(new URL(file+'.json.gz',import.meta.url))))
const {device,files}=saved('../materials/deck')
const groups=['lane','cabedge','fleetedge']
function read(){
 const rows=groups.map(group=>JSON.parse(readFileSync(join(root,'deck-'+group+'.json'))))
 const take=(side,index)=>{
  const f=join(root,'edge-'+side)
  const [hardware,...frames]=readFileSync(f+'.log','utf8').trim().split('\n').map(r=>JSON.parse(r))
  const {variant,hash,digest}=JSON.parse(readFileSync(f+'-server.log','utf8').split('\n')[0])
  assert.equal(variant,side)
  assert.equal(digest,sha(JSON.stringify(hash)))
  assert.deepEqual({hash,digest},files[side])
  for(const q of rows)for(const row of q.rows){
   const png=readFileSync(join(f,row.id+'.png'))
   assert.equal(sha(png),row[index])
   assert.equal(png.readUInt32BE(16),1920)
   assert.equal(png.readUInt32BE(20),1080)
  }
  return {hardware,digest,frames}
 }
 return {rows,base:take('base','before'),trial:take('trial','after')}
}
assert.equal(!!root,!!out)
const q=root?read():saved('deck-edge')
for(const side of ['base','trial']){
 const {hardware,digest,frames}=q[side]
 assert.deepEqual(hardware,device)
 assert.equal(digest,files[side].digest)
 assert.deepEqual(frames.map(r=>[r.group,r.j]),groups.flatMap(g=>Array.from({length:17},(_,i)=>[g,i*4])))
 for(const f of frames)assert.deepEqual([f.renderer,f.w,f.h,f.err],[device.gl,1920,1080,0])
}
assert.deepEqual(q.rows.map(r=>r.group),groups)
for(const record of q.rows){
 const {rows,group,w,h,ext}=record
 assert.deepEqual([w,h,ext,rows.length],[1920,1080,'png',68])
 assert.deepEqual(rows.map(r=>[r.id,r.cam]),Object.entries(cameras(group)))
 for(const {id,before,after,count,diff,region}of rows){
  assert(/^[a-f0-9]{64}$/.test(before))
  assert.equal(before,after,id)
  assert.deepEqual([count,diff,region],[0,0,null])
 }
 console.log(group,rows.length,'identical pairs, including mirrors')
}
if(out)writeFileSync(out,gzipSync(JSON.stringify(q),{level:9}),{flag:'wx'})
