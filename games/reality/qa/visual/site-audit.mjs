// Verify archived site measurements independently of the image generator.
// Optional input folder: compare-* output, material board metadata, device
// logs and original PNG/JPEG files. Only write to a new file.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import {readBrass,validateBrass} from './interchange-series.mjs'
import {checkInterchange} from './interchange-audit.mjs'
import {cameras} from './cameras.mjs'
import {auditFoyer} from './foyer-proof.mjs'
import {readSeries,validateSeries} from './repeat.mjs'

const native=process.argv[2]==='--display'
const [site,root,out]=process.argv.slice(native?3:2)
const dual=['interchange','cloud','foyer','geometry'].includes(site)
assert(!native||dual)
const scenes={
 interchange:{previous:'tarmac',version:'2.16.1',groups:['boon','rail','tailor'],control:'tailor',maps:9},
 foyer:{previous:'cloud',version:'2.17.1',groups:['foyer','portico','b203'],maps:10,control:'b203'},
 geometry:{previous:'foyer',version:'2.18.0',groups:['mail','hinges','tailor'],maps:9,control:'tailor'},
 cloud:{previous:'interchange',version:'2.17.0',groups:['b203','walkway','neighbours'],maps:7,control:'neighbours'},
 tarmac:{previous:'axle',version:'2.16.0',groups:['paving','flow','bore'],maps:2,control:'bore'},
 axle:{previous:'medicine',version:'2.15.0',groups:['axle','rotation','medicine'],maps:1,control:'medicine',same:['partner0','partner2','cockpit0','cockpit2']},
 medicine:{previous:'deck',version:'2.14.0',groups:['medicine','driveby','deck'],maps:6,control:'deck'},
 window:{previous:'lobby',version:'2.12.0',groups:['tailor','arcade','hall'],maps:10,control:'hall'},
 deck:{previous:'window',version:'2.13.0',groups:['deck','frontage','tailor'],maps:6,control:'tailor',same:['marked0','marked2']}
}
const spec=scenes[site]
assert(spec&&!!out===!!root)
const sha=b=>createHash('sha256').update(b).digest('hex')
const valid=h=>/^[0-9a-f]{64}$/.test(h)
const load=name=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.json.gz',import.meta.url))))
const {files,device}=load('../materials/'+site)
const previous=load('../materials/'+spec.previous)
const origin=site==='axle'?(await import('./berth.mjs')).release:
 site==='tarmac'?(await import('./park-return.mjs')).release:previous.files.trial
// The offline export release between foyer and geometry changed only
// the selection page. Verify both stamps and every other input.
if(site==='geometry'){
 assert.equal(origin.hash['index.html'],'dcbd03ee73a84ea9c332744c75852a7bd6501916372d26a66226433b779f1f08')
 assert.equal(sha(JSON.stringify(origin.hash)),origin.digest)
 const hash={...origin.hash,'index.html':'78eae32f421b9d1c06b70712b547cb7f94ee5dbe4148a2c686ed58f4022f268b'}
 assert.deepEqual(files.base,{hash,digest:sha(JSON.stringify(hash))})
}else assert.deepEqual(files.base,origin)
const {groups,control}=spec
const take=Object.assign({},...groups.filter(g=>g!==control).map(cameras))
const poses=Object.entries(take)
const reference=cameras(control)
const same=id=>spec.same?.includes(id)??false
const read=path=>JSON.parse(readFileSync(join(root,path)))
function collect(){
 const proofs={png:read(site+'-png.json'),jpg:read(site+'-jpg.json')}
 const guards=read(site+'-control.json')
 if(site==='tarmac')guards.wasm=read('tarmac-control-wasm.json')
 if(dual)guards.wasm=read(control+'-jpg.json')
 if(site==='deck')guards.repeat=readSeries(root)
 if(site==='interchange'&&native)guards.repeat=readBrass(root)
 const capture=side=>{
  const name=site+'-'+side+'-gpu',i=side==='trial'?2:1
  const metadata=JSON.parse(readFileSync(join(root,name+'-server.log'),'utf8').split('\n')[0])
  const {variant,digest,hash}=metadata
  assert.equal(variant,side)
  assert.equal(sha(JSON.stringify(hash)),digest)
  assert.deepEqual({digest,hash},files[side])
  const [hardware,...batches]=readFileSync(join(root,name+'.log'),'utf8').trim().split('\n').map(s=>JSON.parse(s))
  const verify=(kind,id,ext,expected)=>{
   const file=join(root,site+'-'+side+'-'+kind,id+'.'+ext)
   assert.equal(sha(readFileSync(file)),expected,file)
  }
  for(const [ext,proof]of Object.entries(proofs)){
   for(const row of proof.hashes)verify(ext==='png'?'gpu':'wasm',row[0],ext,row[i])
  }
  for(const row of guards.rows)verify('gpu',row.id,'png',i===1?row.before:row.after)
  if(site==='tarmac'||dual)for(const row of guards.wasm.rows)verify('wasm',row.id,'jpg',i===1?row.before:row.after)
  return {hardware,digest,batches}
 }
 return {version:spec.version,poses,proofs,guards,board:read(site+'-maps.json'),base:capture('base'),trial:capture('trial')}
}
const record=root?collect():load(site+(native?'-display':'-images'))
const {version,proofs,guards,board}=record
if(native){
 // Only a supplement. Require the very same inputs and the strict,
 // single-sample proof for every reference camera in the main run.
 const strict=load(site+'-images')
 for(const side of ['base','trial']){
  assert.deepEqual(record[side].hardware,strict[side].hardware)
  assert.equal(record[side].digest,strict[side].digest)
  assert.deepEqual(record[side].batches.map(b=>[b.group,b.j]),
    strict[side].batches.map(b=>[b.group,b.j]))
  assert(strict[side].batches.every(b=>b.samples===0&&b.msaa===false&&b.err===0))
 }
 assert.deepEqual(strict.poses,record.poses)
 assert.deepEqual(strict.proofs.jpg,proofs.jpg)
 assert.deepEqual(strict.board,board)
 assert.deepEqual(strict.guards.wasm,guards.wasm)
 assert.deepEqual(strict.guards.rows.map(o=>[o.id,o.cam]),Object.entries(reference))
 assert(strict.guards.rows.every(r=>valid(r.before)&&r.before===r.after&&r.count===0&&r.diff===0))
}
assert.equal(version,spec.version)
assert.deepEqual(record.poses,poses)
for(const side of ['base','trial']){
 const {hardware,digest,batches}=record[side]
 assert.deepEqual(hardware,device)
 assert.equal(digest,files[side].digest)
 const expected=groups.flatMap(group=>Array.from({length:Math.ceil(Object.keys(cameras(group)).length/4)},(_,i)=>[group,i*4]))
 assert.deepEqual(batches.map(r=>[r.group,r.j]),expected)
 for(const r of batches)assert.deepEqual([r.renderer,r.w,r.h,r.err],[device.gl,1920,1080,0])
 if(site==='axle')for(const r of batches)assert.deepEqual([r.msaa,r.samples],[false,0])
 if(site==='tarmac')for(const r of batches)assert.deepEqual([r.msaa,r.samples],[true,4])
 if(dual)for(const r of batches)assert.deepEqual([r.msaa,r.samples],native?[true,4]:[false,0])
}
assert.equal(guards.group,control)
assert.deepEqual([guards.w,guards.h,guards.ext],[1920,1080,'png'])
assert.deepEqual(guards.rows.map(r=>r.id),Object.keys(reference))
if(site==='tarmac'||dual){
 const {group,w,h,ext,changed,rows}=guards.wasm
 assert.deepEqual([group,w,h,ext,changed],[control,1280,720,'jpg',[]])
 assert.deepEqual(rows.map(o=>[o.id,o.cam]),Object.entries(reference))
 if(site==='tarmac')assert.equal(rows.length,6)
 for(const r of rows){
  assert(valid(r.before))
  assert.equal(r.before,r.after,r.id)
  assert.deepEqual([r.count,r.diff,r.region],[0,0,null])
 }
}
if(site==='interchange'&&native)validateBrass(guards.repeat,device,files,guards.rows)
if(site==='deck')validateSeries(guards.repeat,device,files,guards.rows)
for(const r of guards.rows){
 assert.deepEqual(r.cam,reference[r.id])
 assert(valid(r.before)&&valid(r.after))
 if((site==='deck'||site==='interchange'&&native)&&(r.id==='brass0'||r.id==='brass2'))continue
 if(native&&site!=='interchange'&&r.before!==r.after){
  // compare-world accumulates the per-pixel maximum channel error.
  // No more than one code value, below 1 pixel in 10000 per reference.
  assert(Number.isSafeInteger(r.count)&&r.count>0&&r.count*10000<guards.w*guards.h,r.id)
  assert.equal(r.count,r.diff,r.id)
  const [x,y,X,Y]=r.region
  assert(r.region.every(Number.isInteger)&&x>=0&&y>=0&&X<guards.w&&Y<guards.h&&X>=x&&Y>=y)
  assert(r.count<=(X-x+1)*(Y-y+1))
  console.log('4x MSAA',r.id,r.count,'one-code-value pixels')
  continue
 }
 assert.equal(r.before,r.after,r.id)
 assert.deepEqual([r.count,r.diff,r.region],[0,0,null])
}
assert.equal(board.length,spec.maps)
const mapNames=new Set(),mapDigests=new Set()
for(const {name,day,night}of board){
 mapNames.add(name)
 if(site==='interchange'){
  const dims={'地面':[1024,1024,11,18],'顶板':[512,1024,10,18],'隔屏':[256,512,9,2],
   '孔板':[512,256,9,18],'扶手':[512,128,8,18],'导盲砖':[128,256,8,18],'车道顶板':[1024,512,10,18],
   '回风百叶':[512,256,9,18],'站台玻璃':[512,1024,10,6]}
  for(const m of [day,night]){
   assert.deepEqual([m.w,m.h,m.mips,m.flags],dims[name])
   assert(valid(m.source)&&valid(m.hash)&&m.clipped===0)
   assert(m.levels[2]>m.levels[0]+20)
   if(name==='站台玻璃')assert(m.clear>.75*m.w*m.h&&m.clear<m.w*m.h&&m.alpha[0]>=25&&m.alpha[1]>=241)
  }
  assert(day.source!==night.source&&day.levels[1]>night.levels[1]+11)
  if(name==='站台玻璃')assert(day.alpha[0]>night.alpha[0]&&day.clear<=night.clear)
 }
 assert.deepEqual([day.w,day.h,day.flags],[night.w,night.h,night.flags])
 for(const m of [day,night]){
  assert(m.w>0&&m.h>0&&m.mips>=1)
  if(site==='axle'){
   assert.deepEqual([m.w,m.h,m.mips],[1024,1024,6])
   assert(valid(m.hash)&&valid(m.source)&&m.samples===513893)
   assert(m.clipped/m.samples<.01)
  }else assert(valid(m.hash)&&m.clipped/(m.w*m.h)<.01)
  if(site==='tarmac'){
   assert.deepEqual([m.w,m.h,m.flags,m.mips],[1024,2048,1,8])
   assert(valid(m.source))
   if(name==='干燥')assert.deepEqual(m.range,[255,255])
   else assert(name==='湿润'&&m.range[0]>=148&&m.range[0]<170&&m.range[1]>240)
  }
  assert(m.levels[0]>0&&m.levels[0]<m.levels[1]&&m.levels[1]<m.levels[2]&&m.levels[2]<255)
  if(m.flags&4)assert(m.alpha[0]>0&&m.alpha[0]<m.alpha[1]&&m.alpha[1]<255)
  mapDigests.add(m.hash)
 }
}
assert.equal(mapNames.size,board.length)
assert.equal(mapDigests.size,board.length*2)
for(const ext of ['png','jpg']){
 const {w,h,hashes,signs,tracks,travel}=proofs[ext],scale=ext==='png'?1.5:1
 assert.deepEqual([w,h],[1280*scale,720*scale])
 assert.deepEqual(hashes.map(r=>r[0]),Object.keys(take))
 for(const [name,before,after]of hashes){
  assert(valid(before)&&valid(after))
  assert.equal(before===after,same(name),name)
 }
 if(site==='geometry'){
  const {zones,recess}=proofs[ext]
  assert.deepEqual(zones.map(r=>r.id),Object.keys(take))
  assert.equal(zones.length,69)
  for(const {id,bounds,changed,outside}of zones){
   assert(bounds.length===4&&bounds.every(Number.isInteger))
   assert.equal(outside,0,id)
   if(id.startsWith('distant'))assert(changed<w*h*.0001,id)
   else if(id.startsWith('roadside'))assert(changed>w*h*.00015,id)
   else assert(changed>w*h*.008,id)
  }
  assert.deepEqual(recess.map(r=>r.id),['macro0','macro2'])
  for(const {slot,plug}of recess){
   assert(plug.after>110&&plug.after<200)
   assert(plug.after-slot.after>80&&slot.after<slot.before*.55)
   assert(plug.x>slot.x&&plug.y===slot.y)
  }
  console.log(site,ext,w,h,zones.length,'pairs',recess.map(r=>r.slot.after),'keyway luma')
  continue
 }
 if(site==='foyer'){
  auditFoyer(proofs[ext],scale)
  continue
 }
 if(site==='interchange'){
  checkInterchange(proofs[ext],take)
  console.log(site,ext,w,h,hashes.length,'pairs',proofs[ext].travel.map(t=>t.measured),'px')
  continue
 }
 if(site==='tarmac'){
  const {windows,paint,flow}=proofs[ext]
  assert.equal(hashes.length,90)
  // A generic invocation of the offline renderer ignores the rain
  // prefix. A before/after difference alone cannot detect this error.
  const wet=new Map(hashes.map(([id,...pair])=>[id,pair]))
  const dry=hashes.filter(([id])=>id.startsWith('dry'))
  assert.equal(dry.length,20)
  const {revisit}=proofs[ext]
  assert.deepEqual(revisit.map(r=>[r.name,r.still,r.side]),[0,2].flatMap(m=>
   ['base','trial'].map(s=>['rainWalk12-'+m,'rainWest'+m,s])))
  for(const {name,still,side,inside,pixels,peak,box}of revisit){
   const i=side==='base'?0:1
   assert.deepEqual(take[name],take[still])
   assert.equal(inside,0)
   assert.equal(wet.get(name)[i]===wet.get(still)[i],pixels===0)
   if(!pixels){assert.equal(box,null);assert.equal(peak,0);continue}
   assert.equal(ext,'jpg')
   assert(peak>0&&peak<=255&&pixels>0)
   const [x,y,X,Y]=box
   assert(x>=0&&y>=0&&x<=X&&y<=Y&&X<538*scale&&Y<542*scale)
   assert(pixels<=(X-x+1)*(Y-y+1))
  }
  for(const [name,a,b]of dry){
   const other=name.replace(/^dry/,'rain')
   assert.deepEqual(take[name],take[other])
   const [oldRain,newRain]=wet.get(other)
   assert.notEqual(a,oldRain,ext+' original '+other)
   assert.notEqual(b,newRain,ext+' candidate '+other)
  }
  assert.equal(windows.length,12)
  assert.equal(paint.length,4)
  for(const r of windows){
   assert(r.sky===0&&r.changed>w*h*.012&&r.mean>0,r.name)
  }
  for(const p of paint){
   assert(p.count>w*h*.00025&&p.lost===0&&p.difference<5,p.name)
  }
  for(const mode of [0,2]){
   const rows=flow[mode]
   assert.deepEqual(rows.map(r=>r.at),Array.from({length:25},(_,i)=>i))
   assert(rows.every(r=>r.means.every(v=>v>0&&v<255)))
   assert(rows.slice(1).every(r=>r.delta.every(v=>v>0)))
   const average=i=>rows.slice(1).reduce((s,r)=>s+r.delta[i],0)/24
   assert(average(1)<average(0),ext+' temporal change '+mode)
  }
  console.log(site,ext,w,h,hashes.length,'pairs',paint.map(r=>r.count),'marking pixels')
  continue
 }
 assert.equal(signs.length,2)
 for(const sign of signs)assert(sign.bright>w*h*.008&&sign.changed===0)
 assert.deepEqual(Object.keys(tracks),['0','2'])
 for(const [i,rows] of Object.values(tracks).entries()){
  assert.deepEqual(rows.map(r=>r.frame),Array.from({length:25},(_,j)=>j))
  const visible=site==='cloud'?rows.filter(r=>r.frame!==12):
   rows.filter(r=>r.glass===undefined||Math.abs(r.glass)>.03&&Math.abs(r.glass)<.8)
  assert.equal(visible.length,site==='window'?23:site==='cloud'?24:25)
  const direction=site==='medicine'||site==='cloud'?-1:1
  assert(visible.every((r,j)=>Number.isFinite(r.px)&&(!j||direction*(r.px-visible[j-1].px)>0)))
  const t=travel[i]
  const d=key=>visible.at(-1)[key]-visible[0][key]
  assert(Math.abs(d('px')-t.actual)<.011&&Math.abs(d('cx')-t.expected)<.011)
  assert(Math.abs(t.actual-t.expected)<4)
  if(site==='cloud'){
   assert(t.expected< -315*scale&&t.expected> -316*scale)
   assert(Math.abs(t.actual)<Math.abs(t.glassPlane)*.45&&Math.abs(t.actual-t.expected)<3)
   assert(rows[12].n<20*scale**2)
   assert(visible.every(r=>r.n>40*scale**2&&Math.abs(r.error)<2*scale))
  }
  if(site==='window'){
   assert(t.actual<t.glassPlane*.45&&t.expected>413*scale&&t.expected<416*scale)
   assert(visible.every(r=>r.n>=9&&Math.abs(r.error)<3))
  }
  if(site==='deck'){
   assert(t.actual<t.facade*.86&&t.expected>310*scale&&t.expected<312*scale)
   assert(visible.every(r=>r.count>=130*scale*scale&&Math.abs(r.error)<1.8*scale&&Math.abs(r.py-r.cy)<1.8*scale))
  }
  if(site==='medicine'){
   assert(t.actual>t.facade*.91&&t.expected< -200*scale&&t.expected> -202*scale)
   assert(visible.every(r=>r.count>100*scale*scale&&Math.abs(r.error)<3*scale&&Math.abs(r.py-r.cy)<2*scale))
  }
  if(site==='axle'){
   assert(t.rotation===90&&t.expected>291*scale&&t.expected<293*scale)
   assert(visible.every(r=>r.count>8*scale*scale&&Math.abs(r.error)<2*scale&&Math.abs(r.py-r.cy)<2*scale))
   assert(visible[12].py>visible[0].py+44*scale&&visible[12].py>visible[24].py+65*scale)
  }
 }
 console.log(site,ext,w,h,hashes.length,'pairs',travel.map(t=>t.actual),'px')
}
console.log('Same-site controls',guards.rows.length,'day/night surface pairs',board.length)
if(out)writeFileSync(out,gzipSync(JSON.stringify(record),{level:9}),{flag:'wx'})
