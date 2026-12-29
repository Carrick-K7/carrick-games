// The two city-wide galleries supplement the near-field tests in
// site-audit. Reuse V00 poses, and do not drop one-code-value differences.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {cameras} from './cameras.mjs'

const [site,root,out]=process.argv.slice(2)
assert(['cloud','tarmac'].includes(site)&&!!root===!!out)
const load=f=>JSON.parse(gunzipSync(readFileSync(new URL(f+'.json.gz',import.meta.url))))
const {device,files}=load('../materials/'+site)
const digest=x=>createHash('sha256').update(x).digest('hex')
const names=site==='tarmac'?['sg','sz']:['sz']
function collect(){
 const result=[]
 for(const ext of ['png','jpg'])for(const name of names){
  const label=site+'-'+name+'-'+ext
  const data=JSON.parse(readFileSync(join(root,label+'.json')))
  const sessions=[]
  for(const side of ['base','trial']){
   const p=join(root,label+'-'+side)
   const hash=files[side].digest
   if(ext==='png'){
    const meta=JSON.parse(readFileSync(p+'-server.log','utf8').split('\n')[0])
    assert.deepEqual(meta.hash,files[side].hash)
    assert.equal(meta.digest,hash)
    const [hardware,...groups]=readFileSync(p+'.log','utf8').trim().split('\n').map(v=>JSON.parse(v))
    sessions.push({hash,hardware,groups})
   }
   for(const row of data.rows){
    const bytes=readFileSync(join(p,row.id+'.'+ext))
    assert.equal(digest(bytes),side==='base'?row.before:row.after)
   }
  }
  result.push({label,sessions,data})
 }
 return result
}
const proof=root?collect():load(site+'-boundary')
assert.deepEqual(proof.map(s=>s.label),['png','jpg'].flatMap(ext=>names.map(n=>site+'-'+n+'-'+ext)))
const yungu=['sz-cloud-3b-0','sz-cloud-3b-2','sz-cloud-high-0','sz-cloud-high-2']
for(const {label,sessions,data} of proof){
 const {group,rows,changed,w,h,total,ext}=data
 assert.equal(label,site+'-'+group+'-'+ext)
 const poses=cameras(group)
 assert.deepEqual([w,h],ext==='jpg'?[1280,720]:[1920,1080])
 assert.equal(total,group==='sg'?200:120)
 assert.equal(rows.length,total)
 assert.deepEqual(rows.map(t=>[t.id,t.cam]),Object.entries(poses))
 assert.deepEqual(rows.filter(r=>r.count).map(r=>r.id),changed)
 assert.equal(sessions.length,ext==='png'?2:0)
 for(const [i,{hardware,hash,groups}]of sessions.entries()){
  assert.equal(hash,files[i?'trial':'base'].digest)
  assert.deepEqual(hardware,device)
  assert.deepEqual(groups.map(r=>r.j),Array.from({length:Math.ceil(total/4)},(_,j)=>j*4))
  for(const r of groups)assert.deepEqual([r.w,r.h,r.group,r.err,r.renderer],[w,h,group,0,device.gl])
 }
 const marked=[]
 let tiny=0
 for(const r of rows){
  assert(/^[a-f0-9]{64}$/.test(r.before)&&/^[a-f0-9]{64}$/.test(r.after))
  assert.equal(r.before===r.after,r.count===0)
  assert(r.count>=0&&r.count<=w*h&&r.diff>=r.count&&r.diff<=255*r.count)
  if(!r.count){assert.equal(r.region,null);continue}
  const [x,y,X,Y]=r.region
  assert(x>=0&&y>=0&&X<w&&Y<h&&x<=X&&y<=Y)
  const inScope=site==='cloud'?yungu.includes(r.id):group==='sg'
  if(inScope)marked.push(r.id)
  else{
   assert.equal(ext,'png')
   assert.equal(r.count,r.diff)
   tiny+=r.count
  }
 }
 assert(tiny<120)
 if(site==='cloud')assert.deepEqual(marked,yungu)
 if(site==='tarmac'&&group==='sg')assert(marked.length>120)
 console.log(label,total,'views',marked.length,'changed in scope',tiny,'single-level variations outside')
}
if(out)writeFileSync(out,gzipSync(JSON.stringify(proof),{level:9}),{flag:'wx'})
