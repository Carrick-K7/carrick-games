import assert from 'node:assert/strict'
import {Round} from '../dist/sim.js?v=2.11.0'
import {spans,overhang} from '../dist/elevation.js?v=2.11.0'
import {deckAt} from '../dist/layout.js?v=2.11.0'
import {zones,trace} from '../dist/world.js?v=2.11.0'
const r=new Round({seed:234}),p=r.p,nav=r.nav,dt=1/60,ai=r.units[1]
r.units=[p]
function place(a,t,x,z,y,yaw){
 Object.assign(a,{x,z,y,yaw,vy:0,vx:0,vz:0,hp:100,fire:0,slideTime:0})
}
const all=nav.flow(zones[0]),walk=(frames,k)=>{for(let i=0;i<frames;i++)r.player(dt,k)}
let up=0,tunnels=0,falls=0,bots=0
for(const a of spans){
 const {x,z,h,len,name,gate,cross}=a
 assert.equal(deckAt(x,z),h)
 assert.ok(all[nav.idx(x,z)]<65535,name+' not on navmesh')
 for(const s of [-1,1]){
  const [u,v]=a.point(0,s*(len+.6))
  place(p,0,u,v,0,(s<0?Math.PI:0)-(cross?Math.PI/2:0))
  let highest=0,prev=0
  for(let i=0;i<(len+1.2)*2*60/8.6+21;i++){
   r.player(dt,{KeyW:true,ShiftLeft:true})
   highest=Math.max(highest,p.y)
   assert.ok(Math.abs(p.y-prev)<.1,name+' sudden step '+p.y+' '+prev)
   assert.ok(Math.abs(p.y-deckAt(p.x,p.z))<.02,name+' floating')
   prev=p.y
  }
  assert.equal(highest,h,name+' highest');assert.equal(p.y,0,name+' down')
  up++
  for(const t of [.14,.41,.68,.89]){
   const d=a.flat+t*a.run,[xx,zz]=a.point(0,s*d),y=deckAt(xx,zz)
   assert.ok(Math.abs((12-trace(r.boxes,xx,12,zz,0,-1,0,15))-y)<.001,name+' ray '+s+' '+d)
  }
  place(ai,0,u,v,0,0);Object.assign(ai,{goal:{x,z},plan:60,think:60,target:null,entry:null,cover:null,stance:0,duck:0})
  r.units=[ai]
  for(let i=0;i<680&&ai.y<h-.01;i++)r.bot(ai,dt)
  assert.ok(ai.y>h-.02,name+' bot '+s+' '+ai.x+' '+ai.z+' '+ai.y);bots++
  r.units=[p]
 }
 if(a.site!=='tanks'){
  place(p,0,x,z,h,cross?0:Math.PI/2)
  walk(73,{KeyW:true})
  assert.ok(p.y<h&&p.y>0,name+' should be falling '+p.y)
  walk(100,{})
  assert.equal(p.y,a.site==='lock'?2.4:0,name+' landing');falls++
 }
 if(!gate)continue
 assert.equal(overhang(x,z,0),h-.42)
 assert.equal(deckAt(x,z,0),0)
 assert.equal(deckAt(x,z,h),h)
 const [x0,z0]=a.point(-a.w/2-.61,0)
 place(p,0,x0,z0,0,cross?0:Math.PI/2)
 for(let i=0;i<Math.ceil((a.w+1.8)*60/5.45)+10;i++){r.player(dt,{KeyW:true});assert.equal(p.y,0,name+' below')}
 assert.ok((cross?z-p.z:p.x-x)>a.w/2,name+' crossing')
 assert.equal(trace(r.boxes,x0,1.6,z0,cross?0:1,0,cross?-1:0,a.w+1.11),a.w+1.11)
 assert.ok(trace(r.boxes,x,1,z,0,1,0,12)<h)
 tunnels++
}
assert.equal(new Set(spans.map(s=>s.site)).size,6)
console.log({up,bots,falls,tunnels,peak:Math.max(...spans.map(a=>a.h))})
