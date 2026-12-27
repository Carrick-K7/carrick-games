// M068. Stratify by building use, not by the legibility of the render.
// Keep the draw independent of iteration order and of the wall material.
import {createHash} from 'node:crypto'
import {db} from './service-check.mjs'
import {dry,inBlock,nearRoad} from '../dist/sg-net.js'
import {onWall} from '../dist/sg-frontage.js'
const {streetDetails}=await import('../dist/sg-streets.js')
const {parkingDeck,deckLayout}=await import('../dist/sg-mscp.js')
const {prepareBusway}=await import('../dist/sg-busway.js')
prepareBusway()
const {abs,min,max}=Math
const seed=process.argv[2]||'M068-2026-12-27'
const pools=[[],[],[]]
for(const [i,b] of db.blocks.entries()){
 if(!b.hdb&&!b.conserved)continue
 const f=streetDetails(b)
 if(!f||!b.sg?.number||!b.sg.street)continue
 const kind=f.old&&b.conserved&&f.business.length?0:f.home&&b.hdb&&!f.business.length?1:parkingDeck(b)?2:-1
 if(kind===-1)continue
 const e=kind===2?deckLayout(b).edges.filter(e=>e.doors.length).sort((a,b)=>b.w-a.w)[0]:f.edges[0]
 if(!e||e.w<4||!e.doors.length&&kind!==0)continue
 const door=e.doors[0]?.along??f.business[0].x
 const road=nearRoad(e.x,e.z,1,false,0)
 if(!road||abs(road.elev)>.4||road.d>30)continue
 const side=door<0?-1:1,range=max(7,min(17,road.d+3.3))
 const frames=[]
 for(const [along,depth,height]of [[-side*range*.79,range,kind===2?min(7.2,b[1]*.042):4.1],[door*.5,range*.72,3.1],[door,4.8,2.4]]){
  const p=onWall(e,along,depth)
  if(!dry(p.x,p.z)||inBlock(p.x,p.z))break
  const t=onWall(e,frames.length===2?door:0,0)
  frames.push([p.x,p.z,t.x,t.z,1.67,height,1.08])
 }
 if(frames.length!==3)continue
 const key=createHash('sha256').update(seed+'-'+i).digest('hex')
 pools[kind].push({key,i,address:b.sg.number+' '+b.sg.street,road:road.name,door,shops:f.business.map(q=>q.p[0]),frames})
}
const samples=pools.map(pool=>{
 if(!pool.length)throw Error('Missing street category')
 return {choices:pool.length,...pool.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0)[0]}
})
// Compatible with the existing RECORD mode of render-sg.mjs.
const cameras={}
for(const [i,sample]of samples.entries())for(const [j,frame]of sample.frames.entries()){
 const [x,z,X,Z,eye,target,fov]=frame
 const yaw=Math.atan2(X-x,z-Z),pitch=Math.atan2(eye-target,Math.hypot(X-x,z-Z))
 for(const mode of [0,2])cameras['ABC'[i]+(j+1)+mode]=[x,eye,z,yaw,pitch,mode,fov,.65]
}
console.log(JSON.stringify({seed,samples,cameras}))
