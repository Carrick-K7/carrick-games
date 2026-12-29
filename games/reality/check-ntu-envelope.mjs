// Check the final terrain-adjusted mesh against a surveyed horizontal
// datum. The campus slopes, but the glass, room floors and roof do not.
import assert from 'node:assert/strict'
import {db} from './qa/service-check.mjs'
import {section,streetMesh,probe} from './qa/visual/rays.mjs'
import {groundAt} from './dist/sg-relief.js'
import {inBlock,inside} from './dist/sg-net.js'
import {onWall} from './dist/sg-frontage.js'
import {materials,LIT} from './dist/render.js'
import {envelope as a,approachCurtain} from './dist/sg-ntu-light.js'

const close=(p,b,tol=.001)=>assert(Math.abs(p-b)<tol,p+' / '+b)
const b=db.blocks[40429],plan=b[3],initial=plan.slice(),datum=groundAt(b[5],b[6])
close(datum,41.672584535,1e-8)
const start=materials.length
for(let i=0;i<500;i++)approachCurtain(110,100)
assert.equal(materials.length,start)
for(let i=0;i<10;i++)approachCurtain(b[5]+1300-i,b[6])
assert(a.skirt&&!a.glass)
const mesh=streetMesh(b)
const end=materials.length
for(let i=0;i<1000;i++)approachCurtain(b[5]+i,b[6])
assert.equal(end,materials.length)
assert.deepEqual(plan,initial)
let points=0
for(const id of Object.values(a)){
 const d=materials[id],n=materials[d.night]
 const flags=id===a.glass?12:id===a.trim||id===a.skirt?0:2
 for(const m of [d,n]){
  assert.equal(m.flags,flags)
  for(const size of [m.c.width,m.c.height])assert(size>0&&(size&(size-1))===0)
 }
 assert.notEqual(Buffer.compare(d.c.data(),n.c.data()),0)
 const vs=mesh.get(id)
 assert(vs.length%24===0&&vs.length>0)
 for(let i=0;i<vs.length;i+=8){
  const x=vs[i],y=vs[i+1]-datum,z=vs[i+2]
  assert(y>4.59&&y<25.901,'Outside upper levels '+[id,y])
  if(!inside(plan,x,z))throw Error('Outside outline '+JSON.stringify([id,x,y,z]))
  points++
 }
}
const glass=mesh.get(a.glass)
assert.equal(glass.length,29*6*6*8)
let inner=0,outer=0,bright=0,shades=0
const insidePlanes=([j,n])=>{
 const dx=plan[j+2]-plan[j],dz=plan[j+3]-plan[j+1],w=Math.hypot(dx,dz)
 const edge={x:plan[j],z:plan[j+1],u:dx/w,v:dz/w}
 const span=w/n
 const polygon=section(mesh,edge,w/2,[-w/2,4.59,-2.2],[w/2,25.91,.01],datum)
 const trimmed=polygon.filter(f=>f.tex!==a.glass)
 for(let k=0;k<n;k++){
  const group=k+(n===11?0:11),u=(k+.5)*span-w/2
  const full=polygon.filter(({a,b,c})=>Math.min(a[0],b[0],c[0])<u+span*.5&&Math.max(a[0],b[0],c[0])>u-span*.5)
  const solid=full.filter(f=>f.tex!==a.glass)
  for(let i=0;i<6;i++){
   const y=25.9-(i+1)*3.55+.78,top=y+2.43
   const t=probe(solid,[u+.175,y+.812,.01],[0,0,-1])
   close(t.p[2],-2.169)
   assert.equal(t.tex,a.wall)
   inner++
   for(const s of [-1,1]){
    const x=u+s*span*.25
    for(const h of [.22,.74,1.61,2.16]){
     const point=[x,y+h,.01]
     const g=probe(full,point,[0,0,-1])
     assert.equal(g.tex,a.glass)
     close(g.p[2],-.209)
     outer++
    }
    const blind=probe(solid,[x,top-.37,.01],[0,0,-1])
    if(blind.tex===a.blind){
     close(blind.p[2],-.416)
     shades++
    }
    const lamp=probe(solid,[x,top-.362,-1.41],[0,1,0])
    if(lamp.tex===LIT){
     close(lamp.p[1],top-.155)
     bright++
    }else{
     close(lamp.p[1],top)
     assert.equal(lamp.tex,a.reveal)
    }
    const floor=probe(solid,[x,y+.2,-.729],[0,-1,0])
    assert.equal(floor.tex,a.reveal)
    close(floor.p[1],y)
   }
   const outside=onWall(edge,u+w/2,.12)
   assert(!inBlock(outside.x,outside.z,y+.48))
   const mullion=probe(trimmed,[u,y+1.65,.01],[0,0,-1])
   assert.equal(mullion.tex,a.trim)
   close(mullion.p[2],-.158)
   if(k===0)close(probe(trimmed,[u-span/2+.028,y+1.08,.01],[0,0,-1]).p[2],-.001)
   const post=probe(trimmed,[u-span/2+.074,y+1.08,.01],[0,0,-1])
   close(post.p[2],group%4===0?-.006:-.053)
  }
 }
}
for(const edge of [[28,11],[30,18]])insidePlanes(edge)
assert.deepEqual([outer,inner],[1392,174])
assert.deepEqual([bright,shades],[106,108])
console.log('NTU 40429 envelope', {points,outer,inner,bright,shades,datum})
