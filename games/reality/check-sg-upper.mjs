// Upper-floor scenery of JM16. Exercise the same car bodies and wheels as
// the rendered district without requiring WebGL or changing a driving pose.
import {db} from './qa/service-check.mjs'
import {section,streetMesh,probe} from './qa/visual/rays.mjs'
import {cameras} from './qa/visual/cameras.mjs'
import {floorOf,inside} from './dist/sg-net.js'
import {groundAt,hillsNear} from './dist/sg-relief.js'
import {deckLayout} from './dist/sg-mscp.js'
import {parkingRows,parkedVehicles} from './dist/sg-jm16-upper.js'
import {fixtures,approachDeck} from './dist/sg-jm16-light.js'
import {drawLocal} from './dist/sg-locals.js'
import {onWall,wallCoords} from './dist/sg-frontage.js'
import {openFloor} from './dist/sg-clearance.js'
import {materials} from './dist/render.js'
import {displaySlots} from './dist/sg-fleet.js'
import assert from 'node:assert/strict'

const {sin,cos,max,min,abs}=Math
const close=(x,y,eps=.001)=>assert(abs(x-y)<eps,x+' vs '+y)
const b=db.blocks[1670],cut=floorOf(b),outline=b[3].slice()
assert.deepEqual(db.blocks.flatMap((b,i)=>b.jm16?[i]:[]),[1670])
assert.equal(b.hdb.floors,5)
assert.equal(cut.ceiling,3.24)
assert(!hillsNear(b[5],b[6],80))
const layout=deckLayout(b),{edges,rise}=layout
assert.equal(edges.length,4)
close(rise,3.24)
const rows=parkingRows(edges,rise)
assert.deepEqual(rows.map(r=>r.n),[11,4,11,4])
assert.deepEqual(rows.map(r=>r.cars.filter(c=>c.level).length),[78,20,76,18])
assert.deepEqual(rows.map(r=>r.cars.filter(c=>!c.level).length),[15,4,24,5])
const cars=rows.flatMap(r=>r.cars)
assert.equal(new Set(cars.map(c=>c.id)).size,cars.length)
assert.equal(rows.flatMap(r=>r.bays.flatMap(b=>b.slots)).length,264)
assert.equal(rows.flatMap(r=>r.street.flatMap(b=>b.slots)).length,65)

const initial=materials.length
for(let i=0;i<700;i++)approachDeck(-15810,941)
assert.equal(materials.length,initial)
for(let i=0;i<300;i++)approachDeck(b[5]+1220,b[6]+1200)
for(let i=0;i<240;i++)approachDeck(b[5]+1100+i,b[6])
assert.equal(materials.length,initial)
for(let i=0;i<24;i++)approachDeck(b[5]+1331-i,b[6])
assert(fixtures.ceiling&&!fixtures.concrete)
const mesh=streetMesh(b)
const end=materials.length
for(let i=0;i<1000;i++)approachDeck(b[5]+i,b[6])
assert.equal(materials.length,end)
assert.deepEqual(b[3],outline)
assert.equal(floorOf(b).ceiling,3.24)
assert.deepEqual(deckLayout(b),layout)
for(const id of Object.values(fixtures)){
 const m=materials[id],n=materials[m.night]
 const flags=id===fixtures.render||id===fixtures.membrane?0:2
 assert(m.flags===flags&&n.flags===flags&&m.c.width===256)
 assert.notEqual(Buffer.compare(m.c.data(),n.c.data()),0)
 const vertices=mesh.get(id)
 assert(vertices.length>0&&vertices.length%24===0)
 for(let i=0;i<vertices.length;i+=8){
  const y=vertices[i+1]
  assert(y>=-1e-9&&y<=16.2+1e-9,'Deck boundary '+y)
  if(y<3.24-1e-9)assert(!openFloor(cut,vertices[i],vertices[i+2]),'Finish inside a live passage '+[vertices[i],y,vertices[i+2]])
 }
}
let through=0,streetSlots=0,plaques=0,wheels=0,vertices=0,minPad=Infinity,minDepth=Infinity,maxHeight=0
for(const {edge:e,w,n,bays,cars,street} of rows){
 const lower=section(mesh,e,0,[-e.w/2,.001,-5.62],[e.w/2,3.239,.15])
 for(const cell of street){
  for(const {u}of cell.slots){
   const back=probe(lower,[u,1.674,.097],[0,0,-1])
   assert.equal(back.tex,fixtures.back)
   assert(abs(back.p[2]+5.53)<.001,JSON.stringify({u,at:e.a,back}))
   for(let d=.02;d<=5.53;d+=.16){
    const p=onWall(e,u,-d)
    assert(!openFloor(cut,p.x,p.z))
   }
   streetSlots++
  }
 }
 const opening=(n-2)*w
 const t=section(mesh,e,0,[-opening/2,3.239,-7.12],[opening/2,16.202,.53])
 const ray=(x,y)=>probe(t,[x,y,.69],[0,0,-1])
 for(const {along:x,y,slots} of bays){
  for(const {u}of slots){
   // Start in front of the original facade (z=0) but behind the retained
   // address plaque. From the street, allow only the actual sign above.
   const view=probe(t,[u,y+1.674,.11],[0,0,-1])
   assert.equal(view.tex,fixtures.back)
   close(view.p[2],-7.02)
   const first=ray(u,y+1.674)
   if(first.tex!==fixtures.back){
    assert(y>12.95&&abs(u)<2.55&&first.p[2]>=.337-1e-9&&first.p[2]<.4,JSON.stringify([e.a,first]))
    plaques++
   }
   through++
  }
  const post=x+w*.107
  const floor=probe(t,[post,y+1,-3.122],[0,-1,0])
  const ceiling=probe(t,[post,y+1,-3.122],[0,1,0])
  close(floor.p[1],y+.145)
  close(ceiling.p[1],y+rise-.092)
  assert.equal(floor.tex,fixtures.slab)
  assert.equal(ceiling.tex,fixtures.ceiling)
  const parapet=ray(x,y+.49)
  assert.equal(parapet.tex,fixtures.render)
  close(parapet.p[2],.118)
  close(probe(t,[x,y+1.107,.11],[0,0,-1]).p[2],-.131)
 }
 for(const car of cars){
  const {id,x,y,z,h,u,d,level}=car
  assert(inside(outline,x,z)&&groundAt(x,z)===0)
  close(y,level*rise+.145)
  const [localX,localD]=wallCoords(e,x,z)
  close(localX,u);close(localD,-d)
  const cell=level?bays.find(b=>abs(b.y+.145-y)<.001&&abs(b.along-u)<w/2):street.find(b=>abs(b.x-u)<b.w/2)
  const half=level?w/6:cell.w/cell.slots.length/2
  assert(cell?.slots.some(s=>s.u===u&&s.occupied))
  for(const distance of [20,64,130]){
   let parts=0,contacts=0
   const inspect=(batch,X,Y,Z,a,pitch=0,spin=0)=>{
    const [cx,cz]=wallCoords(e,X,Z)
    const c=cos(a-e.a),s=sin(a-e.a)
    assert(pitch===0&&spin===0)
    let low=Infinity
    for(const vs of batch.values())for(let i=0;i<vs.length;i+=8){
     const A=cx+c*vs[i]-s*vs[i+2],D=-(cz+s*vs[i]+c*vs[i+2]),H=Y-y+vs[i+1]
     low=min(low,H)
     minPad=min(minPad,half-abs(A-u))
     minDepth=min(minDepth,D)
     maxHeight=max(maxHeight,H)
     assert(H>=-.013&&H<2.42&&D>.207&&D<5.48,'Bay envelope '+[id,distance,A,D,H])
     assert(abs(A-u)<half,'Crossed bay '+[id,distance,A-u])
     if(parts&&D<1.098)assert(H>.135,'Tyre meets stop '+[id,H,D])
     vertices++
    }
    if(parts++){
     close(low,0,.016)
     contacts++;wheels++
    }
   }
   drawLocal(id,x,y,z,h,0,distance,false,false,0,{travel:0},inspect)
   assert.equal(parts,5)
   assert.equal(contacts,4)
  }
 }
}
assert.equal(through,264)
assert.equal(streetSlots,65)
const atRoof=section(mesh,edges[0],0,[-40,16.18,-33],[40,16.21,0])
let drains=0
for(let i=-39;i<=39;i+=2)for(let j=-32;j<0;j+=2){
 const top=probe(atRoof,[i,17,j],[0,-1,0])
 close(top.p[1],16.2)
 assert.equal(top.tex,fixtures.membrane)
 drains++
}
assert.equal(drains,640)
assert.equal(plaques,8)
assert.equal(wheels,cars.length*4*3)
const ids=new Map(cars.map(c=>[c.id,c]))
const states=new Map()
for(const [name,cam]of Object.entries({...cameras('deck'),...cameras('frontage')})){
 const seen=[]
 parkedVehicles(cam,16/9,(id,x,y,z,h,travel,distance,brake,lights)=>{
  assert.deepEqual([x,y,z,h],['x','y','z','h'].map(k=>ids.get(id)[k]))
  assert(distance>=0&&!brake&&!lights&&!travel)
  seen.push(id)
 })
 assert.equal(new Set(seen).size,seen.length)
 const k=name.slice(0,-1)
 if(states.has(k))assert.deepEqual(seen,states.get(k))
 if(name.startsWith('track'))assert(seen.some(id=>ids.get(id).level===1))
 states.set(k,seen)
}
console.log('JM16 upper floor bays',through,'street bays',streetSlots,'occupied',cars.length,'wheel contacts',wheels,
 'vertices',vertices,{minPad,minDepth,maxHeight,plaques},'views',states.size)
// Approaching the car park changes the distance ranking of signs. Keep
// the existing 22-sign order and the original reflection level. A sign
// that remains selected must retain a private surface even after a swap.
{
 const {assignLabels}=await import('./dist/sg-world.js')
 const {signLight}=await import('./dist/sg-weather.js')
 const markers=Array.from({length:70},(_,i)=>({
  x:Math.sin(i)*17,z:-6*Math.floor(i/2),h:.7*(i%4),
  name:'Jurong West '+Math.floor(i/2),info:i%5===0,services:[i%2?'179':'199']
 }))
 const pool=Array.from({length:22},()=>({}))
 const byRank=[]
 let visits=0,prior=0,uploads=0,retained=0
 for(const mode of [0,1,2]){
  for(let j=0;j<=240;j++){
   const cam=[3,1.47,-.6*j,.01,.07,mode]
   const d=m=>Math.hypot(m.x-cam[0],m.z-cam[2])
   const entries=markers.map(q=>({q,d:d(q)})).sort((p,q)=>p.d-q.d).slice(0,j%29===0?j%19:40)
   const expected=entries.slice(0,pool.length).map(e=>e.q)
   const occupied=new Set(),drawn=[]
   const old=new Map(pool.map(p=>[p.last,p]))
   assignLabels(pool,entries,cam,true,(q,slot,view,lights)=>{
    const reflect=signLight(q,view,lights),i=drawn.length
    assert.equal(view,cam)
    assert.equal(lights,true)
    assert(pool.includes(slot)&&!occupied.has(slot))
    if(old.has(q)){assert.equal(old.get(q),slot);retained++}
    if(slot.last!==q||reflect!==slot.reflect)uploads++
    if(byRank[i]?.q!==q||byRank[i]?.reflect!==reflect)prior++
    slot.last=q;slot.reflect=reflect
    byRank[i]={q,reflect};visits++
    occupied.add(slot);drawn.push(q)
   })
   assert.equal(drawn.length,expected.length)
   for(let i=0;i<expected.length;i++)assert.equal(drawn[i],expected[i])
  }
 }
 assert(retained>13000&&uploads<prior*.32)
 console.log('Moving signs',visits,'retained',retained,'rank uploads',prior,'cached uploads',uploads)
}

// A layer parked off-screen may return once, at exactly the same detail.
// Returning it must leave enough room for another full layer. Only the
// current tile's owner can reuse the buffer, never the next LOD or a mirror.
{
 const {recentDistricts}=await import('./dist/sg-world.js')
 const freed=[]
 const reserve=recentDistricts(layer=>{
  assert(!freed.includes(layer))
  freed.push(layer)
 },32*90,3)
 const layer=(lod,size)=>({lod,mesh:{parts:[{count:3},{count:size-3}]}})
 const tile={},other={},last={}
 const a=layer(2,60),b=layer(1,33),c=layer(2,57)
 reserve.retire(tile,a)
 assert.equal(reserve.take({},2),undefined)
 assert.equal(reserve.take(tile,2),a)
 assert.equal(reserve.take(tile,2),undefined)
 reserve.retire(tile,a)
 reserve.retire(other,b)
 assert.deepEqual(freed,[a])
 reserve.retire(last,c)
 assert.deepEqual(freed,[a])
 assert.equal(reserve.take(other,2),undefined)
 assert.deepEqual(freed,[a,b])
 assert.equal(reserve.take(last,2),c)
 const large=layer(2,93)
 reserve.retire(tile,large)
 assert.deepEqual(freed,[a,b,large])
 assert.equal(reserve.take(tile,2),undefined)
 const keys=Array.from({length:4},()=>({}))
 const small=keys.map((t,i)=>layer(1,3+i*3))
 keys.forEach((t,i)=>reserve.retire(t,small[i]))
 assert.equal(reserve.take(keys[0],1),undefined)
 assert.equal(freed.length,4)
 assert.equal(freed[3],small[0])
 for(let i=1;i<keys.length;i++)assert.equal(reserve.take(keys[i],1),small[i])
 const zero=recentDistricts(t=>freed.push(t),0)
 zero.retire(tile,c)
 assert.equal(zero.take(tile,2),undefined)
 assert.equal(freed[4],c)
 console.log('Static tile reuse, ownership, LOD mismatch, byte and entry limits verified')
}

// A frame includes both side mirrors and the main scene. Three coaches
// use two routes and two different destinations for 179. Check the actual
// lettering after every turn, including the first frame after eviction.
{
 let allocated=0,paints=0
 const choose=displaySlots(i=>{
  assert.equal(i,allocated++)
  return {paint(...args){paints++;this.letters=args}}
 })
 const buses=[['179','Boon Lay','A'],['179','NTU','B'],['97','Jurong East','C']]
 const visit=(...args)=>{
  const result=choose(...args)
  assert.deepEqual(result.letters,args)
  return result
 }
 for(let f=0;f<60;f++)for(let pass=0;pass<3;pass++)for(const b of buses)visit(...b)
 assert.deepEqual([allocated,paints],[3,3])
 const pinned=visit(...buses[0])
 assert.notEqual(pinned,visit('179','Boon Lay','D'))
 assert.notEqual(pinned,visit('179A','Boon Lay','A'))
 assert.notEqual(pinned,visit('179','NTU','A'))
 for(let i=0;i<45;i++){
  visit('95','Kent Ridge',String(i))
  assert.equal(visit(...buses[0]),pinned)
 }
 assert.deepEqual([allocated,paints],[10,51])
 visit(...buses[1])
 assert.deepEqual([allocated,paints],[10,52])
 console.log('Coach lettering: 540 views, 3 initial paints, 10 bounded slots, eviction and return checked')
}

// Use the final trimmed block, not just a box derived from road coordinates.
// A filtered pass must preserve insertion order, including transparent parts.
{
 const {districtBounds,districtView}=await import('./dist/sg-world.js')
 const source=new Map([[Symbol('empty'),[]],...mesh,[Symbol('trailing'),[]]])
 const parts=[...source.values()].filter(q=>q.length)
 const layer={mesh:{parts,handle:{}},slice:districtBounds(source)}
 const {bounds}=layer.slice
 assert.equal(bounds.length,parts.length)
 assert(parts.length>6)
 let tested=0
 for(const [i,p]of parts.entries()){
  const {x,y,z,r,hx,hy,hz}=bounds[i]
  for(let j=0;j<p.length;j+=8){
   const dx=Math.fround(p[j])-x,dy=Math.fround(p[j+1])-y,dz=Math.fround(p[j+2])-z
   if(abs(dx)>hx+.001||abs(dy)>hy+.001||abs(dz)>hz+.001)assert.fail('outside street box '+i)
   if(dx*dx+dy*dy+dz*dz>r*r)assert.fail('material '+i+' vertex '+j/8+' outside district')
   tested++
  }
 }
 for(const visible of [()=>true,x=>x<0,()=>false,(_,y)=>y<4,()=>true]){
  const kept=districtView(layer,visible)
  const expected=parts.filter((_,i)=>{
   const {x,y,z,r}=bounds[i]
   return visible(x,y,z,r)
  })
  assert.equal(kept.handle,layer.mesh.handle)
  assert.equal(kept.parts.length,expected.length)
  expected.forEach((part,i)=>assert.equal(kept.parts[i],part))
  assert.equal(parts.length,bounds.length)
 }
 assert.equal(districtView({mesh:layer.mesh},()=>false),layer.mesh)
 console.log('JM16 district bounds',tested,'vertices,',parts.length,'materials, five independent passes')
}

// Verify interpolation, elevation and winding through both paths. A short
// face is shifted over a discarded triangle before a deep split starts.
{
 const {terrainMesh}=await import('./dist/sg-hills.js')
 const x=-15480,z=120
 assert(hillsNear(x,z))
 const v=(u,w)=>[x+u,.12+.002*u,z+w,u/80,w/80,.75-.002*w,.58+.005*u,.251]
 const short=[...v(0,0),...v(1,0),...v(1,2)]
 const line=[...v(8,3),...v(8,3),...v(11,3)]
 const field=[...v(0,0),...v(75,0),...v(0,48)]
 const scene=new Map([[0,[]],[1,line.slice()],[2,[...line,...short]],
  [3,[...line,...short,...field,...short,...line]],[4,field.slice()]])
 terrainMesh(scene)
 assert.equal(scene.get(0).length+scene.get(1).length,0)
 assert.equal(scene.get(2).length,24)
 assert.deepEqual(scene.get(3),[...scene.get(2),...scene.get(4),...scene.get(2)])
 const a=scene.get(4)
 assert(a.length>24*100)
 let area=0
 for(let i=0;i<a.length;i+=24){
  const ux=a[i+8]-a[i],uz=a[i+10]-a[i+2],vx=a[i+16]-a[i],vz=a[i+18]-a[i+2]
  const signed=(ux*vz-uz*vx)*.5
  assert(signed>=-1e-8)
  area+=signed
  for(let j=i;j<i+24;j+=8){
   const p=v(a[j]-x,a[j+2]-z)
   p[1]+=groundAt(p[0],p[2])
   for(let k=0;k<8;k++)close(p[k],a[j+k],1e-8)
  }
 }
 close(area,75*48*.5,1e-6)
 console.log('NTU slope',a.length/24,'triangles, all eight vertex fields, area',area,'m²')
}
