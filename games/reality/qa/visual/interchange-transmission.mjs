// Review the eight earlier revisions in the same driver's seat. Change
// the screens, then the two-sided signs, then material preparation. A high
// edge count alone is not acceptance. Check the cabin and UV tests too.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {readFileSync as read,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import capture from './interchange-cab.cjs'

const [closed,single,eager,idle,atlas,tree,roof,boxTest,final,out]=process.argv.slice(2)
const file=p=>new URL(p,import.meta.url),sha=b=>createHash('sha256').update(b).digest('hex')
const archive=file('interchange-transmission.json.gz')
const open=p=>JSON.parse(gunzipSync(read(file(p+'.json.gz'))))
const wall='sg-boon-hall.js',fixture='sg-boon-fixtures.js'
const originalRadar={'sg-map.js':'37f8d753c3b41097a7a059ba298320081b030eff38947c7ed06669baeea81f2d'}
const glassView={...originalRadar,'render.js':'2e1fb577f6bf169f6311a18b0236b7c65e4d749faf045b83a32a06eb40a5502e'}
const full={...glassView,'sg-world.js':'1ec80a9e92aa8cbc13a626a083313e771ff17bef48e947b05d29f70a8ccc9999',
 [wall]:'82fdb57d694b4c3196773b12120424e562d2ce041ceb832647509c430e3488ed',
 [fixture]:'dd88bfae053c79fe0754005a20ad5a95e7b31a7dddca609028a22441ece8e929'}
const oldWorld={...glassView,'sg-world.js':'88e7e5371d4db79093b6138ceeec56661c4455d6a3d33e1be3c83c3810b35a5a'}
const signs={...oldWorld,[fixture]:'9aaacfbf6e1758ff98c446cd191c785ecee8c47a03de7b30281c791609b0802e'}
const before=[
 {digest:'ad61596801ec6f9fb5f2bc8eab1985fb4b126dd7b1383566dc77142af1c9e055',
  override:{...full,[wall]:'e66078ab43558c28c5d234f9f905d7b65f30c03ccad930f860ed7b7821a3c765',
   [fixture]:'ce5e405aba575d08396dce60cb5bc6fd0acb4b8c67f1decaf261a8fb594bb10d'}},
 {digest:'5f45632dbab5d5c978335b47a4221d552f00b8afc2e68078e00904cee51457da',
  override:{...full,[wall]:'63bf6ef7620700746c3d3236a1af81c82c1894b76d84a5fd16e64925be77446d'}},
 {digest:'ca81743e24ee462c0dd2cf185b20c63bc2a7e3affe8a9d368aab11200db95a3b',override:full},
 {digest:'39f24b48a63d2540ec04286879ead24ab7fa30da2ec7a258e1beec8bbcc9c7d0',
  override:{...signs,[wall]:'4df12f5c9fca45dd923d414144b6d9f878fbf98b183b7e391901fc6ac2453e27'}},
 {digest:'a71cb6c6e4576c012e8e7f8a3cbd32c9f99e64d9ff0fe38ad12d300e49932b38',
  override:{...signs,[wall]:'c31a9dfa10a049d344f01b55586bb01fa6cf189ce1ddb5caf06c6217baf8584d'}},
 {digest:'d0d13a3450eb0d44266f6a9f56887618907830833393bbf918e106e1e4bd2b37',override:oldWorld},
 {digest:'127635950feecbcfcac50486c1c06a7eeb0a25c9261c098db0c69cc3f82229bb',override:{...glassView,'sg-world.js':'17dfbd6bfc524395c342bc226f5eed74d06da6ea5bfeee1a15f6dd91982cd856'}},
 {digest:'10537d286f9000f6d51c0880665d7f68c4ae08bbaebf08d614b66863f3318345',override:originalRadar}]
function rect(w,h,gate){
 const [a,b,c,d]=gate<7?[.078,.06,.303,.399]:[.16,.06,.49,.435]
 const x=Math.floor(w*a),y=Math.floor(h*b)
 return [x,y,Math.floor(w*c)-x,Math.floor(h*d)-y]
}
async function windowLight(data,box){
 const [x,y,w,h]=box
 const g=createCanvas(w,h).getContext('2d')
 g.drawImage(await loadImage(data),-x,-y)
 const p=g.getImageData(0,0,w,h).data
 // Keep integer sums in units of 1/256 so the thresholds can be checked
 // with the same arithmetic as the original luminance differences.
 const light=k=>p[k]*54+p[k+1]*183+p[k+2]*19
 let total=0,sq=0,edges=0
 for(let k=0;k<p.length;k+=4){
  const v=light(k)
  total+=v;sq+=v*v
  if((k>>2)%w>0&&Math.abs(v-light(k-4))>25*256)edges++
 }
 return {total,sq,edges}
}
async function collect(){
 const stages=[]
 for(const dir of [closed,single,eager,idle,atlas,tree,roof,boxTest,final]){
  const {details,rows}=JSON.parse(read(join(dir,'cab-trial/cab.json')))
  const {variant,digest,hash}=JSON.parse(read(join(dir,'cab-trial-server.log'),'utf8').split('\n')[0])
  assert.equal(variant,'trial')
  assert.equal(digest,sha(JSON.stringify(hash)))
  if(dir===final)for(const {digest,override}of before)assert.equal(sha(JSON.stringify({...hash,...override})),digest)
  const views=[]
  for(const row of rows){
   const {w,h,name}=row
   const data=read(join(dir,'cab-trial',name+'.png'))
   assert.equal(sha(data),row.hash)
   if(name.endsWith('-straight')){
    const box=rect(w,h,+name.split('-')[1].slice(1))
    views.push({...row,box,...await windowLight(data,box)})
   }else views.push(row)
  }
  stages.push({device:details,digest,views})
 }
 return stages
}
const stages=closed?await collect():open('interchange-transmission')
const {views,device}=stages.at(-1)
assert.ok(stages.length===9&&stages.every(g=>g.views.length===64))
for(const [i,item]of stages.entries()){
 if(i<before.length)assert.equal(item.digest,before[i].digest)
 assert.deepEqual(item.device,device)
}
if(!closed||out){
 const {source,data,device:tested}=open('interchange-cab')
 assert.equal(stages.at(-1).digest,source[1])
 assert.deepEqual(tested,device)
 assert.deepEqual(views.map(v=>v.hash),data.map(v=>v.after))
 const {files}=open('../materials/interchange')
 const parked=open('../materials/interchange-still')
 assert.equal(parked.kind,'interchange-jm16')
 assert.deepEqual(parked.device,device)
 assert.deepEqual(parked.files.base,files.base)
 assert.equal(parked.files.trial.digest,stages[3].digest)
 assert.deepEqual(parked.files.trial.hash,{...files.trial.hash,...before[3].override})
 const cleared=open('../materials/interchange-roof')
 assert.equal(cleared.kind,'interchange-jm16')
 assert.deepEqual(cleared.device,device)
 assert.deepEqual(cleared.files.base,files.base)
 assert.equal(cleared.files.trial.digest,stages[6].digest)
 assert.deepEqual(cleared.files.trial.hash,{...files.trial.hash,...before[6].override})
 const clipped=open('../materials/interchange-box')
 assert.equal(clipped.kind,'interchange-jm16')
 assert.deepEqual(clipped.device,device)
 assert.deepEqual(clipped.files.base,files.base)
 assert.equal(clipped.files.trial.digest,stages[7].digest)
 assert.deepEqual(clipped.files.trial.hash,{...files.trial.hash,...before[7].override})
 const previous=open('../materials/interchange-atlas')
 assert.deepEqual(previous.files.base,files.base)
 assert.equal(previous.files.trial.digest,stages[4].digest)
 assert.deepEqual(previous.files.trial.hash,{...files.trial.hash,...before[4].override})
 const rejected=open('../materials/interchange-eager')
 assert.deepEqual(rejected.files.base,files.base)
 assert.deepEqual(rejected.files.trial.hash,{...files.trial.hash,...full})
 assert.equal(rejected.files.trial.digest,stages[2].digest)
 for(const {digest,override} of before){
  assert.ok(Object.keys(override).every(p=>override[p]!==files.trial.hash[p]))
  assert.equal(sha(JSON.stringify({...files.trial.hash,...override})),digest)
 }
}
const results=[]
let i=0
for(const cpu of [false,true])for(const [gate,bus,dir]of capture.stops)for(const time of ['day','night']){
 for(const [view]of capture.views){
  const rows=stages.map(t=>t.views[i])
  const name=[cpu?'wasm':'webgl','b'+gate,time,view].join('-')
  const {actor,w,h}=views[i++]
  assert.equal(actor.model,gate===8?'A22':'B9TL')
  for(const row of rows){
   assert.equal(row.name,name)
   assert.match(row.hash,/^[a-f0-9]{64}$/)
   assert.deepEqual(row.actor,actor)
   capture.validate(row,gate,bus,dir,time,view,cpu)
  }
  if(view!=='straight')continue
  const samples=rows.map(({box,total,sq,edges})=>{
   assert.deepEqual(box,rect(w,h,gate))
   const n=box[2]*box[3]
   assert([total,sq,edges].every(v=>v>0&&Number.isSafeInteger(v)))
   assert(total<=65280*n&&sq<=total*65280&&edges<=n-box[3])
   return {dev:Math.sqrt(sq/n-(total/n)**2)/256,edge:100*edges/n}
  })
  const [old,...clear]=samples
  for(const c of clear){
   assert.ok(c.dev>40&&c.dev>old.dev+8,name)
   assert.ok(c.edge>1.8&&c.edge>old.edge+1.3,name)
  }
  results.push(samples)
 }
}
assert.equal(results.length,16)
for(const [j,stage]of ['opaque','clear','signed','finishes','hold','signs','clear-roof','street-frustum','radar'].entries()){
 const range=k=>[Math.min,Math.max].map(f=>f(...results.map(r=>r[j][k])).toFixed(2)).join('–')
 console.log(stage,'16 fixed views, luminance deviation',range('dev'),'horizontal edges %',range('edge'))
}
if(out)writeFileSync(out,gzipSync(JSON.stringify(stages),{level:9}),{flag:'wx'})
