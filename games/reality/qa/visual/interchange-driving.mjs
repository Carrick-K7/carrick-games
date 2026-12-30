// Compare complete first-person game frames, including the active mirrors.
// The two paths read PNG so a 4-code threshold applies to both.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync as read,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import capture from './interchange-cab.cjs'
const {validate,stops,views}=capture,sha=a=>createHash('sha256').update(a).digest('hex')
const file=name=>new URL(name,import.meta.url)
const archive=file('interchange-cab.json.gz')
const root=process.argv[2],out=process.argv[3]
const inputs=Object.fromEntries(['interchange-cab.cjs'].map(id=>[id,sha(read(file(id)))]))
const json=data=>JSON.parse(data)
function session(side){
 const dir=join(root,'cab-'+side)
 const {hash,digest,variant}=json(read(dir+'-server.log','utf8').split('\n')[0])
 assert.equal(variant,side)
 assert.equal(digest,sha(JSON.stringify(hash)))
 const {details,rows}=json(read(join(dir,'cab.json')))
 const [origin,...events]=read(dir+'.log','utf8').trim().split('\n').map(json)
 assert.deepEqual([origin,events],[details,rows])
 return {details,digest,rows}
}
async function compare(a,b){
 const {w,h,name}=a
 const g=createCanvas(w,h).getContext('2d')
 const pixels=async(side,row)=>{
  const data=read(join(root,'cab-'+side,name+'.png'))
  assert.equal(row.hash,sha(data))
  const img=await loadImage(data)
  assert.deepEqual([img.width,img.height],[w,h])
  g.drawImage(img,0,0)
  return g.getImageData(0,0,w,h).data
 }
 const left=await pixels('base',a),right=await pixels('trial',b)
 // Store all cells, including the dash, adjacent seats and the ceiling.
 const map=Array.from({length:8*6},()=>[0,0,0,0,0])
 const {abs,max}=Math
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
  const row=map[Math.floor(y*6/h)*8+Math.floor(x*8/w)]
  const d=max(abs(left[i]-right[i]),abs(left[i+1]-right[i+1]),abs(left[i+2]-right[i+2]))
  const v=(54*right[i]+183*right[i+1]+19*right[i+2]+128)>>8
  row[0]++
  if(d>=4){row[1]++;if(v<1||v>254)row[2]++}
  row[3]+=v;row[4]+=v*v
 }
 return map
}
async function collect(){
 const base=session('base'),trial=session('trial')
 const data=[]
 for(const [i,a] of base.rows.entries()){
  const b=trial.rows[i]
  const {hash,...head}=a,{hash:after,...tail}=b
  assert.deepEqual(head,tail)
  data.push({...head,before:hash,after,map:await compare(a,b)})
 }
 assert.deepEqual(base.details,trial.details)
 return {inputs,device:base.details,source:[base.digest,trial.digest],data}
}
const proof=root?await collect():json(gunzipSync(read(archive)))
if(!root||out){
 const {device,files}=json(gunzipSync(read(file('../materials/interchange.json.gz'))))
 assert.deepEqual(proof.device,device)
 assert.deepEqual(proof.source,[files.base.digest,files.trial.digest])
}
assert.deepEqual(proof.inputs,inputs)
const {data}=proof
const hashes=new Set(),stats=[]
let i=0
for(const cpu of [false,true])for(const [gate,bus,dir]of stops)for(const time of ['day','night']){
 const query='bus='+bus+'&dir='+dir+'&stop=0&ride=0&view=cab&time='+time+(cpu?'&cpu':'')
 for(const [view]of views){
  const row=data[i++],{name,before,after,map,w,h}=row
  const count=w*h
  assert.equal(name,[cpu?'wasm':'webgl','b'+gate,time,view].join('-'))
  assert.equal(row.query,query)
  validate(row,gate,bus,dir,time,view,cpu)
  for(const digest of [before,after]){
   assert.match(digest,/^[a-f0-9]{64}$/);hashes.add(digest)
  }
  assert.equal(map.length,48)
  const sums=map.reduce((a,v)=>{
   const [n,changed,clip,total,squares]=v
   assert.ok(v.length===5&&v.every(t=>Number.isSafeInteger(t)&&t>=0))
   assert.ok(n===count/48&&clip<=changed&&changed<=n)
   assert.ok(total<=255*n&&squares<=255*total&&squares*n>=total**2)
   return a.map((t,j)=>t+v[j])
  },[0,0,0,0,0])
  const [,changed,clip]=sums
  stats.push({name,model:row.actor.model,changed:changed/count,clipped:clip/count,map})
 }
}
assert.equal(data.length,64)
assert.equal(hashes.size,128)
for(const group of ['webgl','wasm'])for(const [view]of views){
 const rows=stats.filter(r=>r.name.startsWith(group)&&r.name.endsWith(view))
 const limit=k=>rows.map(r=>r[k]*100)
 const range=k=>[Math.min(...limit(k)),Math.max(...limit(k))].map(x=>x.toFixed(3)).join('–')
 const shade=rows.map(r=>r.map.slice(16,32).map(([n,c,b,s,sq])=>Math.sqrt((sq*n-s*s)/(n*n))).sort((a,b)=>a-b)[7])
 console.log(group,view,rows.length,'pairs, change %',range('changed'),'clip %',range('clipped'),'centre contrast',Math.min(...shade).toFixed(2))
}
for(const {name,changed,clipped,map} of stats){
 assert.ok(changed>.015&&clipped<.006&&clipped<changed*.025,name)
 // At least two of the central cells on the head turn show the scene.
 if(name.endsWith('-gate')||name.endsWith('-side')){
  const aisle=map.slice(16,32).filter(([n,c,b,total,sq])=>c>.025*n&&sq*n-total**2>(12*n)**2)
  assert.ok(aisle.length>=2,name)
 }
}
console.log('Four terminal departures, driver views',data.length,'pairs,',hashes.size,'unique PNGs',Array.from(new Set(stats.map(s=>s.model))))
if(out)writeFileSync(out,gzipSync(JSON.stringify(proof),{level:9}),{flag:'wx'})
