// Decode production bytes independently of the runtime renderer. Model space
// here is right/up/front, units in millimetres. No baked gradient is a normal.
import assert from 'node:assert/strict'
import {callPanel} from '../../dist/sg-lift-panel.js'
import {mailFittings} from '../../dist/sg-cassette.js'
import {fittings} from '../../dist/sg-pull.js'
import {vertexCount,jacket} from '../../dist/sg-jacket.js'
import {counter} from '../../dist/cloud-counter.js'
import {pastries} from '../../dist/cloud-pastries.js'

function unpack(data,{header=2,n,vertex=6,face=6,tick=.1}={}){
 const b=Buffer.from(data,'base64')
 assert.equal(b.toString('base64'),data)
 n??=b.readUInt16LE(0)
 const first=header+n*vertex, count=(b.length-first)/face
 assert(n>=3&&Number.isInteger(count)&&count>0)
 if(header===4)assert.equal(b.readUInt16LE(2),count)
 const xyz=Array.from({length:n},(_,j)=>[0,2,4].map(k=>b.readInt16LE(header+j*vertex+k)*tick))
 const tri=Array.from({length:count},(_,j)=>[0,2,4].map(k=>b.readUInt16LE(first+j*face+k)))
 return {xyz,tri}
}

const map=(table,decode)=>Object.fromEntries(Object.entries(table).map(([key,d])=>[key,decode(d)]))
export function solids(){
 return {
  'sg.621.panel':map(callPanel,([xyz,faces])=>({xyz,tri:faces.map(f=>f.slice(0,3))})),
  'sg.621.cassette':map(mailFittings,b=>unpack(b,{tick:.01})),
  'sg.78.pull':map(fittings,b=>unpack(b)),
  'sg.78.jacket':{suit:unpack(jacket,{header:0,n:vertexCount,face:10,tick:.5})},
  'sz.b203.bread':map(pastries,b=>unpack(b,{vertex:7,face:7})),
  'sz.3b.counter':map(counter,b=>unpack(b,{header:4}))
 }
}

const axes=[0,1,2]
export function bounds(xyz){
 assert(xyz.length)
 const min=[Infinity,Infinity,Infinity],max=min.map(v=>-v)
 for(const p of xyz){
  assert.equal(p.length,3)
  for(const j of axes){
   assert(Number.isFinite(p[j]))
   min[j]=Math.min(min[j],p[j])
   max[j]=Math.max(max[j],p[j])
  }
 }
 const round=v=>Math.round(v*1e6)/1e6
 return {min:min.map(round),max:max.map(round),size:axes.map(i=>round(max[i]-min[i]))}
}
export const sub=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]]
export const dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2]
export const cross=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]]

// Weld only exact coordinate duplicates for topology. UV and normal seams
// are intentionally retained by the renderer. Count each shell separately:
// a small inside-out cap must not hide inside a larger positive volume.
export function inspect({xyz,tri}){
 const box=bounds(xyz),weld=new Map(),faces=new Set(),edges=new Map(),used=new Set()
 const ids=xyz.map(p=>{
  const key=p.join('/')
  if(!weld.has(key))weld.set(key,weld.size)
  return weld.get(key)
 })
 const adj=tri.map(()=>[]),det=[],open=new Set()
 let degenerate=0,duplicate=0,nonManifold=0,inconsistent=0,boundary=0
 for(const [i,t] of tri.entries()){
  assert(t.length===3&&t.every(p=>Number.isSafeInteger(p)&&p>=0&&p<xyz.length),'index')
  const [a,b,c]=t.map(k=>xyz[k])
  const normal=cross(sub(b,a),sub(c,a))
  if(!dot(normal,normal))degenerate++
  det.push(dot(sub(a,box.min),normal))
  const face=t.map(k=>{used.add(k);return ids[k]})
  for(let j=0;j<3;j++){
   const x=face[j],y=face[(j+1)%3],key=x<y?x+':'+y:y+':'+x
   if(!edges.has(key))edges.set(key,[])
   edges.get(key).push([i,x<y])
  }
  const key=face.sort((a,b)=>a-b).join(':')
  if(faces.has(key))duplicate++
  faces.add(key)
 }
 for(const incident of edges.values()){
  const [[i,s],next]=incident
  if(!next){boundary++;open.add(i);continue}
  if(incident.length!==2)nonManifold++
  if(s===next[1])inconsistent++
  for(const [j] of incident.slice(1)){adj[i].push(j);adj[j].push(i)}
 }
 let shells=0,reversed=0,hollow=0,sheets=0
 const seen=new Set()
 for(let i=0;i<tri.length;i++){
  if(seen.has(i))continue
  let signed=0,closed=true
  const stack=[i]
  while(stack.length){
   const j=stack.pop()
   if(seen.has(j))continue
   seen.add(j)
   if(open.has(j))closed=false
   signed+=det[j]
   stack.push(...adj[j])
  }
  if(!closed)sheets++
  else if(signed<0)reversed++
  else if(!signed)hollow++
  shells++
 }
 return {box,vertices:xyz.length,faces:tri.length,shells,unused:xyz.length-used.size,
  degenerate,duplicate,nonManifold,inconsistent,boundary,reversed,hollow,sheets}
}
