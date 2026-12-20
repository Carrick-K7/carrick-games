// A continuous walk is checked against both the runtime floor and all
// rendered triangles used for the coach, including signs and station rails.
import assert from 'node:assert/strict'
import {route,round,driveCheck,db,busPose,readSingapore,coachClearance,aligned} from './service-check.mjs'
import {terminal,terminalFloor,standAt} from '../dist/sg-terminals.js'
import {distTo,busTrip,inBlock,dry,walkwayAt} from '../dist/sg-net.js'
import {stopObstacle} from '../dist/sg-kerbs.js'
import {line} from '../dist/sg-stand-plan.js'
import {adjacent} from './stand-clearance.mjs'
export function checkTerminal(id,count,runs,checks={}){
 const site=terminal(id),sweep=coachClearance(),calls=[],walks=[],drives=[]
 const walkEdges=[],visited=new Set(),platforms=[]
 let migrations=0,walking=0
 function path(key,points){
  const flag=([x,z])=>[round(x),round(z)].join(',')
  if(!points||points.length<2)return
  let metres=0
  for(const s of line(points)){
   const n=Math.ceil(s.length/.13),graph=[flag(s.at(0,0))]
   for(let i=0;i<=n;i++){
    const [x,z]=s.at(i*s.length/n,0)
    const y=terminalFloor(x,z,0)
    assert(Number.isFinite(y)&&Math.abs(y)<.4&&dry(x,z)&&!inBlock(x,z,y)&&!stopObstacle(x,z,y),[id,key,x,z,y].join(' '))
    sweep.walk(x,z,y,metres+i*s.length/n,key)
    walking++
   }
   metres+=s.length
   graph.push(flag(s.at(s.length,0)));walkEdges.push([s,graph])
  }
  walks.push({key,points:points.map(p=>p.map(round)),metres:round(metres)})
 }
 for(const [j,p] of site.paths.entries())path('entrance '+j,p)
 if(site.bridge){
  // This edge exists only after the entire stair, span and second
  // stair have been traversed from both ends without changing layers.
  for(const [dir,points]of [site.bridge,site.bridge.toReversed()].entries()){
   let y=points[0][2],metres=0
   for(let j=1;j<points.length;j++){
    const [x,z,h]=points[j-1],[X,Z,H]=points[j],len=Math.hypot(X-x,Z-z),n=Math.ceil(len/.065)
    for(let k=0;k<=n;k++){
     const u=k/n,a=x+u*(X-x),b=z+u*(Z-z)
     y=walkwayAt(a,b,y)
     assert(Number.isFinite(y)&&Math.abs(y-h-u*(H-h))<.25&&!inBlock(a,b,y),[id,dir,a,b,y].join(' '))
     sweep.walk(a,b,y,metres+len*u,'bridge '+dir)
     walking++
    }
    metres+=len
   }
   assert(y<.16)
   walks.push({key:'bridge '+dir,points,metres:round(metres)})
  }
 }
 for(const s of site.stands){
  assert.equal(standAt(s.wait),s)
  assert(!standAt({...s.wait,y:-5.53}))
  path(s.label+' door',[[s.front.x,s.front.z],[s.wait.x,s.wait.z],[s.exit.x,s.exit.z]])
  path(s.label,s.access)
  platforms.push({label:s.label,services:s.services,centre:[round(s.x),round(s.z)],heading:+s.h.toFixed(4),wait:[round(s.wait.x),round(s.wait.z)]})
 }
 // Link walking lines at junctions that occur between sampled vertices.
 // Each leg on both sides has already passed the entire body test above.
 const links=new Map()
 const join=(a,b)=>{
  if(!links.has(a))links.set(a,new Set())
  if(!links.has(b))links.set(b,new Set())
  links.get(a).add(b);links.get(b).add(a)
 }
 for(const [s,[a,b]]of walkEdges)for(const k of [a,b]){
  join(a,b)
  for(const [t,[c,d]]of walkEdges){
   const [u,v]=t.uv(...k.split(',').map(Number))
   if(u>-.08&&u<t.length+.08&&Math.abs(v)<.08){
    join(k,c);join(k,d)
   }
  }
 }
 const origin=[round(site.entry.x),round(site.entry.z)].join(',')
 if(site.bridge)join(...[site.bridge[0],site.bridge.at(-1)].map(([x,z])=>[round(x),round(z)].join(',')))
 for(const s of site.stands){
  const start=[round(s.wait.x),round(s.wait.z)].join(','),queue=[start],seen=new Set(queue)
  for(const k of queue)for(const next of links.get(k)||[])if(!seen.has(next)){seen.add(next);queue.push(next)}
  assert(seen.has(origin),s.key+' does not connect to '+origin)
 }
 for(const l of db.lines){
  if(!l[3].includes(id))continue
  const t=busTrip(l)
  for(const [i,q] of t.list.entries()){
   if(q.id!==id)continue
   const s=q.stand
   assert(s&&s.services.includes(t.no)&&!!q.alight===(i===t.list.length-1),[t.no,t.dir,i,q.id].join(' '))
   const c=busPose(t,q.d)
   assert(aligned(c,q)&&!aligned({...c,h:c.h+Math.PI},q)&&!aligned({...c,elev:-7.128},q))
   for(const other of site.stands)if(other!==s)assert(!aligned(c,{stand:other}))
   const u=q.alight?-.14:4.95,p=q.alight?s.exit:s.front
   const door={x:c.x-1.29*Math.cos(c.h)+u*Math.sin(c.h),z:c.z-1.29*Math.sin(c.h)-u*Math.cos(c.h)}
   const gap=distTo(door,p)
   assert(gap<2.25,s.key+' '+gap)
   const row={no:t.no,dir:t.dir,index:i,stand:s.label,pinGap:round(distTo(c,q)),door:round(gap),level:round(c.elev-.072)}
   calls.push(row);visited.add(s.key)
   for(const auto of [true,false]){
    const car={...c,x:c.x+12,h:0,spec:'bus',route:t.no,door:1,open:true}
    const b={no:t.no,dir:t.dir,rev:32,index:i,stopId:q.id,at:q.d+20,auto,wait:auto?5:0,served:auto?null:i,finished:s.arrival}
    const foot={x:car.x-1,z:car.z+2,y:1.67,h:0}
    const restored=readSingapore({read:()=>JSON.stringify({car,b,foot,roadRev:29})})
    assert.equal(restored.bus.index,i)
    assert(Math.abs(restored.bus.at-q.d)<.001&&aligned(restored.car,q))
    assert(distTo(restored.foot,s.exit)<.01)
    migrations++
   }
   checks.call?.(row,s,c)
  }
 }
 assert.equal(visited.size,site.stands.length)
 assert.equal(calls.length,count)
 for(const [no,dir,mode='both',side,length=1]of runs){
  const t=route(no,dir),from=typeof side==='number'?side:t.list[0].id===id&&side!=='arrival'?0:t.list.length-2
  for(const auto of mode==='both'?[false,true]:[mode==='auto']){
   const through=from+length
   const stand=t.list.slice(from,through+1).find(q=>q.id===id)?.stand
   const near=checks.adjacent&&stand?adjacent(site,stand):null
   const scene=near?{sample(c,label){sweep.sample(c,label);near.sample(c)}}:sweep
   const row=driveCheck(scene,route(no,dir),from,through,auto,auto)
   if(near)row.neighbours=near.report()
   assert.deepEqual(row.calls.map(c=>c.id),t.list.slice(from,through+1).map(c=>c.id))
   drives.push(row)
  }
 }
 const geometry=sweep.measure()
 console.log(id,calls.length,'stops',drives.length,'drives',walking,'walk',migrations,'restores',geometry.samples,'poses',geometry.contacts.length,'contacts')
 return {id,platforms,calls,walks,drives,migrations,walking,geometry}
}
