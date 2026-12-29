// Unchanged foreground / mirror coverage while vehicle submission is
// optimised. Use full PNG equality for cabs, private cars and coach signs.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {cameras} from './cameras.mjs'
const wheel=process.argv[2]==='--wheels'
const isolated=wheel||process.argv[2]==='--traffic-only'
const service=isolated||process.argv[2]==='--service'
const [root,out]=process.argv.slice(service?3:2)
const site=wheel?'axle':service?'medicine':'deck'
const sha=b=>createHash('sha256').update(b).digest('hex')
const saved=file=>JSON.parse(gunzipSync(readFileSync(new URL(file+'.json.gz',import.meta.url))))
const {device,files:input}=saved('../materials/'+(wheel?'axle-screen':site))
const files={...input}
if(isolated){
 const prototype=saved(wheel?'../materials/axle-berth':'../materials/medicine-first')
 assert.deepEqual(prototype.device,device)
 assert.deepEqual(prototype.files.base,files.base)
 files.base=prototype.files.trial
 assert.deepEqual(Object.keys(files.base.hash),Object.keys(files.trial.hash))
 assert.deepEqual(Object.keys(files.trial.hash).filter(k=>files.base.hash[k]!==files.trial.hash[k]),[wheel?'sg-fleet.js':'sg-traffic.js'])
}
const groups=service?['serviceedge']:['lane','cabedge','fleetedge']
function read(){
 const rows=groups.map(group=>JSON.parse(readFileSync(join(root,site+'-'+group+'.json'))))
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
const q=root?read():saved(site+(isolated&&!wheel?'-traffic':'-edge'))
for(const side of ['base','trial']){
 const {hardware,digest,frames}=q[side]
 assert.deepEqual(hardware,device)
 assert.equal(digest,files[side].digest)
 assert.deepEqual(frames.map(r=>[r.group,r.j]),groups.flatMap(g=>Array.from({length:17},(_,i)=>[g,i*4])))
 for(const f of frames)assert.deepEqual([f.renderer,f.w,f.h,f.err],[device.gl,1920,1080,0])
 if(service)for(const f of frames){
  assert.deepEqual([f.msaa,f.samples],[false,0])
  assert.equal(f.stop??13,isolated?13:0)
 }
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
if(service){
 const before=[0,0],after=[0,0]
 for(const [n,f]of q.base.frames.entries()){
  const paired=q.trial.frames[n]
  const frames=Object.keys(cameras(f.group)).slice(f.j,f.j+4)
  for(const r of [f,paired])assert.deepEqual(Object.keys(r.calls),frames)
  for(const id of frames){
   const a=f.calls[id],b=paired.calls[id]
   assert.equal(a.length,2)
   assert.equal(b.length,2)
   for(let i=0;i<2;i++){
    assert(Number.isSafeInteger(a[i])&&Number.isSafeInteger(b[i]))
    assert(b[i]>0&&b[i]<=a[i],id)
    before[i]+=a[i]
    after[i]+=b[i]
   }
  }
 }
 // The same pictures must cost fewer draw calls AND vertices. No mock
 // GPU counters or substitution of visible-only vehicle statistics.
 assert(before[0]>after[0]&&before[1]>after[1])
 console.log('Main and two mirrors, drawArrays calls and vertices',before,after)
}
if(out)writeFileSync(out,gzipSync(JSON.stringify(q),{level:9}),{flag:'wx'})
