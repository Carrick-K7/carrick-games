// A recessed lift is decorative. Test the shipped street mesh separately
// from the walk mask and the original ground-floor road cut.
import assert from 'node:assert/strict'
import {db} from './qa/service-check.mjs'
import {floorOf,inBlock,inside} from './dist/sg-net.js'
import {onWall} from './dist/sg-frontage.js'
import {lowerWalls,openFloor} from './dist/sg-clearance.js'
import {liftOpening,approachLift} from './dist/sg-vestibule.js'
import {callPanel} from './dist/sg-lift-panel.js'
import {finish} from './dist/sg-lift-art.js'
import {materials,LIT,setCollector} from './dist/render.js'
import {model} from './dist/geo.js'
import {wallOpening} from './dist/sg-aperture.js'
import {section,streetMesh,probe} from './qa/visual/rays.mjs'
import {cameras} from './qa/visual/cameras.mjs'

const close=(a,b,why)=>assert(Math.abs(a-b)<.001,why+' '+a+' vs '+b)
const b=db.blocks[1912],outline=b[3].slice(),cut=floorOf(b)
assert.deepEqual(db.blocks.flatMap((b,i)=>liftOpening(b)?[i]:[]),[1912])
assert.equal(cut.ceiling,6.48)
const planes=structuredClone(lowerWalls(outline,cut,inside))
const {edge,centre}=liftOpening(b)
assert.equal(b.sg.street,'Jurong West Street 65')
assert.equal(b.sg.number,'621')
const door=onWall(edge,centre,0)
close(door.x,-13406.49442,'door X')
close(door.z,993.53061,'door Z')
for(const u of [-1.43,0,1.43])for(const d of [.44,-.06,-1.4,-2.61]){
 const {x,z}=onWall(edge,centre+u,d)
 assert.equal(inside(outline,x,z),d<0)
 assert.equal(inBlock(x,z,1),d<0)
 assert(!openFloor(cut,x,z))
}
const initial=materials.length
for(let i=0;i<400;i++)approachLift(3890,7000)
assert.equal(materials.length,initial)
assert.deepEqual(finish,{})
// Drive towards the block but skip ahead halfway through preparation.
for(let i=0;i<72;i++)approachLift(b[5]+1260-i,b[6])
assert(finish.tile&&!finish.board)
const mesh=streetMesh(b),t=section(mesh,edge,centre,[-1.56,0,-2.67],[1.56,2.39,.32])
const complete=materials.length
assert.equal(Object.values(finish).flat().length,9)
for(let i=0;i<400;i++)approachLift(door.x,door.z)
assert.equal(materials.length,complete)
assert.deepEqual(outline,b[3])
assert.deepEqual(lowerWalls(b[3],floorOf(b),inside),planes)
for(const id of Object.values(finish).flat()){
 const day=materials[id],night=materials[day.night]
 assert(day.c&&night.c&&day!==night&&day.flags===2&&night.flags===2)
 assert.equal(day.c.width,night.c.width)
 assert.equal(day.c.height,night.c.height)
 assert.notEqual(Buffer.compare(day.c.data(),night.c.data()),0)
}
const front=(x,y)=>probe(t,[x,y,.41],[0,0,-1])
for(let i=-13;i<=13;i++)for(let j=2;j<=22;j++){
 const hit=front(i/10,j/10)
 assert(hit&&hit.p[2]<-.3&&hit.p[2]>=-2.57,'unclosed or obstructed '+i+','+j)
}
for(const s of [-1,1]){
 const p=front(-.132+s*.362,1.1)
 assert.equal(p.tex,finish.steel[s>0?1:0])
 close(p.p[2],-2.527,'leaf depth')
 close(front(-.132+s*.769,1).p[2],-2.376,'jamb')
 const lamp=probe(t,[0,1,s<0?-.357:-2.001],[0,1,0])
 assert.equal(lamp.tex,LIT)
}
assert.equal(probe(t,[0,1,-1.32],[0,-1,0]).tex,finish.tile)
assert.equal(probe(t,[0,1.42,-1.138],[1,0,0]).tex,finish.board)
for(let i=0;i<4;i++)for(let j=0;j<7;j++){
 const y=1.23+(j-3)*.171,z=-1.046+(i-1.5)*.335
 const slot=probe(t,[0,y+.036,z],[-1,0,0]),front=probe(t,[0,y-.028,z],[-1,0,0])
 assert.equal(slot.tex,finish.mail)
 assert.equal(front.tex,finish.mail)
 close(slot.distance-front.distance,.020,'mail slot depth')
}
assert.deepEqual(Object.keys(callPanel),['plate','seat','ring','lamp','button'])
for(const [points,faces] of Object.values(callPanel)){
 assert(points.every(([x,y,z])=>Math.abs(x)<=68&&Math.abs(y)<=154&&z>=0&&z<=29))
 for(const [a,b,c,k] of faces)assert(new Set([a,b,c]).size===3&&points[a]&&points[b]&&points[c]&&k>0)
}
close(front(.892,1.132).p[2],-2.407,'up arrow')
for(const cam of Object.values(cameras('slide'))){
 const [x,y,z,yaw,pitch]=cam
 assert(!inBlock(x,z)&&y===1.6)
 const a=(x-door.x)*edge.u+(z-door.z)*edge.v
 const sight=probe(t,[a,y,2.44],[0,-Math.tan(pitch),-1])
 assert(sight&&sight.p[2]<-2.35&&sight.p[2]>-2.57)
 close(Math.sin(yaw),edge.v,'tracking heading')
}
// The same opening can meet a split or reversed original segment. UVs
// still run from 0 to 4 across the whole length and 0 to 2 top to bottom.
for(const [x,d] of [[-2,4],[2,-4],[-2,2],[2,-2]]){
 setCollector(a=>a)
 const parts=model(()=>assert(wallOpening({centre:0,half:1,head:2},x,.093,d,0,0,4,0,.8,4,2,true)))
 setCollector(null)
 const v=parts.get(0)
 for(let k=0;k<v.length;k+=8){
  close(v[k+3],4*(v[k]-x)/d,'wall U')
  close(v[k+4],(4-v[k+1])/2,'wall V')
 }
}
console.log('Jurong West 621: 567 opening probes, 28 recessed slots, two leaves, CAD call panel, 50 tracking poses, unchanged footprint and road cut')
