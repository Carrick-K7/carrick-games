// Verify two independent exports and retain a single compressed copy.
// Validate using the delivered triangles and recipe, not the CAD kernel.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync as read,writeFileSync as write,realpathSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {inspect,dot,cross} from '../visual/parts.mjs'
const sha=b=>createHash('sha256').update(b).digest('hex')
const source=name=>read(new URL(name,import.meta.url))
const provenance=['sections.py','hardware.json'].map(name=>sha(source(name)))
const settings=JSON.parse(source('hardware.json'))
export function evaluate(rows){
 assert.deepEqual(Object.keys(rows),['tube.body','channel.body','nut.body','hub.body',
  'hinge.lower','hinge.moving','hinge.upper','hinge.pin','clamp.body',
  'railing.left','railing.right','railing.top'])
 const sizes={}
 let triangles=0,worst=0
 for(const [name,part] of Object.entries(rows)){
  const {xyz,tri,volume}=part
  const {box,vertices,faces,shells,...errors}=inspect(part)
  assert.equal(shells,1,name)
  for(const [test,n] of Object.entries(errors))assert.equal(n,0,name+'/'+test)
  const measured=tri.reduce((s,[i,j,k])=>s+dot(xyz[i],cross(xyz[j],xyz[k]))/6,0)
  const error=Math.abs(measured/volume-1)
  assert(vertices>0&&faces>0&&volume>0&&error<.0005,name)
  worst=Math.max(worst,error)
  triangles+=faces
  sizes[name]=box
 }
 const near=(a,b,tolerance=.00001)=>assert(Math.abs(a-b)<tolerance,a+' vs '+b)
 // An actual through-bore has both rims and a clear passage all the way
 // along the axis. Test triangle interiors, including faces spanning a hole.
 const bore=(id,x,y,radius)=>{
  const {xyz,tri}=rows[id]
  const hit=xyz.filter(([u,v])=>Math.abs(Math.hypot(u-x,v-y)-radius)<.00001)
  assert(hit.length>=100&&Math.max(...hit.map(p=>p[2]))-Math.min(...hit.map(p=>p[2]))>1,id)
  for(const face of tri){
   let outside=false,plus=0,minus=0
   for(let k=0;k<3;k++){
    const [ax,ay]=xyz[face[k]],[bx,by]=xyz[face[(k+1)%3]]
    const u=ax-x,v=ay-y,dx=bx-ax,dy=by-ay
    const t=Math.max(0,Math.min(1,-(u*dx+v*dy)/(dx*dx+dy*dy||1)))
    if(Math.hypot(u+dx*t,v+dy*t)<radius-.015)outside=true
    const s=u*dy-v*dx
    if(s>0)plus++
    if(s<0)minus++
   }
   assert(!outside&&plus!==3&&minus!==3,id+' obstructed bore')
  }
 }
 const {tube,channel,nut,hub,clamp,hinge,railing}=settings
 near(sizes['tube.body'].size[2],tube.length)
 near(sizes['tube.body'].size[0],tube.diameter)
 bore('tube.body',0,0,tube.diameter/2-tube.wall)
 assert.deepEqual(sizes['channel.body'].size,[channel.width,channel.depth,channel.length])
 near(sizes['nut.body'].size[1],nut.flat)
 near(sizes['nut.body'].size[2],nut.height)
 bore('nut.body',0,0,nut.bore/2)
 bore('clamp.body',0,0,clamp.bore/2)
 assert(clamp.bore>tube.diameter&&clamp.bore-tube.diameter<.5)
 near(sizes['hub.body'].size[0],hub.radius*2)
 bore('hub.body',0,0,hub.bore/2)
 for(let i=0;i<hub.count;i++){
  const a=i*2*Math.PI/hub.count
  bore('hub.body',hub.pitch*Math.cos(a),hub.pitch*Math.sin(a),hub.hole/2)
 }
 assert(hub.hole>nut.bore&&hub.hole<nut.flat)
 for(const key of ['lower','moving','upper'])bore('hinge.'+key,0,0,hinge.pin/2+hinge.clearance)
 const q=k=>sizes['hinge.'+k]
 near(q('moving').min[2]-q('lower').max[2],hinge.clearance)
 near(q('upper').min[2]-q('moving').max[2],hinge.clearance)
 near(q('upper').max[2],hinge.length)
 const rail=sizes['railing.top']
 near(rail.size[0],railing.span)
 near(rail.max[2],railing.height+railing.diameter/2)
 for(const sign of [-1,1]){
  const part=sign<0?'railing.left':'railing.right',p=sizes[part]
  near((p.min[0]+p.max[0])/2,sign*(railing.span/2-railing.offset))
  near(p.min[2],0)
  const dist=([,y,z])=>Math.hypot(y,z-railing.height)-railing.diameter/2
  const gaps=rows[part].xyz.map(dist)
  near(Math.min(...gaps),.08)
  assert(gaps.filter(d=>Math.abs(d-.08)<.0001).length>100)
 }
 return {solids:Object.keys(rows).length,triangles,worst}
}
export function verify(data=JSON.parse(gunzipSync(source('sections.json.gz')))){
 assert.deepEqual(data.provenance,provenance)
 const raw=Buffer.from(data.cad,'base64')
 assert.deepEqual(data.runs,[sha(raw),sha(raw)])
 const {parts,version,unit}=JSON.parse(raw)
 assert.deepEqual([version,unit],['0.15.0','mm'])
 return evaluate(parts)
}
export function capture(a,b,target){
 assert.notEqual(realpathSync(a),realpathSync(b))
 const first=read(a),second=read(b)
 assert(first.equals(second))
 const sample={provenance,cad:first.toString('base64'),runs:[sha(first),sha(second)]}
 const stats=verify(sample)
 write(target,gzipSync(JSON.stringify(sample),{level:9}),{flag:'wx'})
 return stats
}
