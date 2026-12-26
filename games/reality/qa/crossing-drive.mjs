// Drive through both levels of each bridge or tunnel crossing. The constraints
// used for compilation are checked on game strips and on their triangles.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createCanvas} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {indexData,tiles,nearby,inBlock,roadPitch,lowRoof,atDeck} from '../dist/sg-net.js'
import {personalCar,personalCars} from '../dist/sg-cars.js'
import {crossings,decodeRefs} from './crossings.mjs'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('../dist/sg-world.js')
const {drive}=await import('../dist/sg-service.js')
const {chase}=await import('../dist/sg-chase.js')
const {initPaint}=await import('../dist/paint.js')
const {setCollector}=await import('../dist/render.js')
const {model,meshOffsets}=await import('../dist/geo.js')
const {roadStrip,edgeIndex,prepareRoad}=await import('../dist/sg-road.js')
const {intersects}=await import('./coach-clearance.mjs')
const {tunnelStrip,trimTunnels,prepareTunnels}=await import('../dist/sg-tunnels.js')
export function evaluate(tunnels,output,expanded=false){
 const load=k=>JSON.parse(gunzipSync(readFileSync('dist/'+k)))
 const raw=k=>load('sg/'+k+'.bin')
 const db=indexData(...['roads','blocks','land','transit','places'].map(raw),masks,raw('streets'),raw('volumes'))
 db.links=raw('links')
 const read=k=>JSON.parse(gunzipSync(readFileSync('qa/roads-'+k+'.json.gz')))
 const refs=decodeRefs(load('validation/junctions.json.gz'),expanded?read('open'):null)
 const name=tunnels?'tunnels':'decks'
 const proof=expanded?read(name):load('validation/'+name+'.json.gz')
 if(tunnels){
  assert.deepEqual(proof.errors,[])
  assert.deepEqual(proof.joins,[])
  assert.deepEqual(proof.raised,[])
  assert.deepEqual(proof.flat,[])
  assert.equal(proof.tapers.length,2)
 }else assert.deepEqual(proof.conflicts,[])
 const {min,max,abs,round,sin,cos,atan2,floor}=Math
 const spec=personalCar('e200'),W=max(...personalCars.map(v=>v.W)),L=max(...personalCars.map(v=>v.L)),H=max(...personalCars.map(v=>v.H))
 const body=[-W,W,-L,L,.15,H],mirror=[-W-.16,W+.16,.36,1.36,.82,1.29]
 const data=new Map(),find=(i,j,x,z)=>[min(i,j),max(i,j),x,z].join('/')
 if(tunnels)for(const row of proof.details){
  assert(row[5]>=row[4])
  data.set(find(...row),row)
 }
 else for(const row of proof.bridges){
  assert(row[5]>=row[6]&&[2720,5500].includes(row[6]))
  data.set(find(...row),row)
 }
 const grid=new Map(),bin=x=>floor(x/6),key=(x,z)=>x+65536*z
 const failures=new Map(),covered=new Set()
 let crossingsRun=0,directions=0,frames=0,triangles=0,checks=0,peak=0,limited=0,lowest=Infinity,underpasses=0
 const sections=new Map()
 for(const tile of tiles.values())for(const s of tile.r){
  const id=s[0]
  if(!sections.has(id))sections.set(id,[])
  sections.get(id).push(s)
 }
 const problem=(id,issue)=>{if(!failures.has(id))failures.set(id,issue)}
 function test(id,at,r,other,upper,limit){
  const w=db.roads[id],list=sections.get(id)
  const start=at-r-1,end=at+r+1
  const off=w[2]===1?0:max(0,min(w[1]*.05-W-.1,w[1]*.05*(1-1/w[2])))
  let passed=0
  for(const s of list){
   const [,x,z,u,v,len,h0,h1,d]=s
   const l=max(0,start-d),a=min(len,end-d)
   if(l>=a)continue
   const y=t=>h0+(h1-h0)*t/len
   for(const sign of w[3]&1?[1]:[1,-1]){
    const from=sign>0?l:a,h=atan2(u*sign,-v*sign)
    const c={spec:spec.id,x:x+u*from+v*sign*off,z:z+v*from-u*sign*off,h,
     pitch:roadPitch(s,h),elev:y(from)+.073,travel:0,v:24/3.6,steer:0,door:0}
    const tag=[id,other,sign,round(at*10)].join(':')
    passed++;directions++
    for(;;){
     const expected=y(from+sign*c.travel),gap=abs(c.elev-.073-expected)
     peak=max(peak,gap)
     const p={tag,id,other,upper,x:c.x,z:c.z,y:c.elev,c:cos(c.h),s:sin(c.h),cp:cos(c.pitch),sp:sin(c.pitch),
      clearance:limit<5500?2.2:4.5}
     if(gap>.051)problem(tag+'level',{p,gap,expected})
     if(inBlock(c.x,c.z,expected))problem(tag+'solid',{p})
     const k=key(bin(c.x),bin(c.z))
     if(!grid.has(k))grid.set(k,[])
     grid.get(k).push(p)
     frames++
     const remaining=a-l-c.travel
     if(remaining<.00001)break
     const throttle=.08,acc=throttle*spec.acceleration*(1-(c.v/spec.max)**2),before=c.travel
     const dt=min(.072,2*remaining/(c.v+Math.sqrt(c.v*c.v+4*acc*remaining)))
     drive(c,dt,throttle,0,false)
     if(c.travel<=before){problem(tag+'blocked',{p});break}
    }
   }
  }
  assert(passed)
 }
 const tally=crossings(db,tiles,nearby,refs,(type,r)=>{
  if(type!==(tunnels?'tunnels':'bridges'))return
  const {i,j,X,Z,a,b,di,dj,y,Y}=r,k=find(i,j,round(X*10),round(Z*10))
  const row=data.get(k)
  assert(row,k)
  assert(!covered.has(k),k);covered.add(k)
  if(tunnels){
   const first=i===row[0],gap=first?Y-y:y-Y
   const bottom=db.roads[row[0]]
   if(row[4]===-100000){
    assert(proof.tapers.some(t=>find(...t)===k))
    assert(abs(gap)<.02)
   }else{
    const span=bottom[0]===6?2720:bottom[0]<4?5720:5060
    if(span<5000)limited++
    lowest=min(lowest,gap)
    if(gap+.001<span*.001)problem(k+' spacing',{i,j,X,Z,gap,span})
   }
   const height=bottom[0]===6?2720:5500
   test(i,a,di,j,!first,height);test(j,b,dj,i,first,height)
   crossingsRun++
   return
  }
  const first=i===row[0],gap=first?y-Y:Y-y
  if(row[6]<5500){
   limited++
   const ground=first?Y:y
   assert.equal(db.roads[row[1]][0],6)
   assert(lowRoof(X,Z,ground))
   assert(!lowRoof(X,Z,ground+gap))
   const way=sections.get(row[1]).find(s=>s[8]+s[5]+1e-4>=(first?b:a)&&s[8]-.0001<=(first?b:a))
   const h=atan2(way[3],-way[4])
   for(const sign of [-1,1]){
    const end=sign*6.04
    const bus={spec:'bus',x:X-sin(h)*end,z:Z+cos(h)*end,h,v:sign*.1,elev:ground+.073,travel:0,steer:0,door:0}
    assert.equal(drive(bus,.012,sign,0,false),'height')
    assert.equal(bus.travel,0)
    const car={x:X,z:Z,h:sign<0?h+Math.PI:h,elev:ground+.073,spec:spec.id}
    const [cx,cy,cz]=chase(car,0,0,1,0,false,[])
    assert(cy-car.elev<2.2&&!atDeck(cx,cz,cy,car.elev),JSON.stringify({row,car,cx,cy,cz}))
   }
  }
  lowest=min(lowest,gap)
  assert(gap+.001>=row[6]*.001,k+' upper deck too low')
  test(i,a,di,j,first,row[6]);test(j,b,dj,i,!first,row[6])
  crossingsRun++
 })
 assert.equal(covered.size,data.size)
 assert.equal(crossingsRun,tunnels?tally.tunnels:tally.bridges)
 assert.equal(crossingsRun,expanded?(tunnels?667:1396):tunnels?650:1383)
 if(!tunnels)assert.equal(limited,5)
 console.log({crossingsRun,directions,frames,limited,lowest,peak,failures:failures.size})
 // Centreline heights alone miss oblique guard rails and the end of a
 // cantilever. Inspect every triangle of each nearby road in its own tile.
 function hit(p,t,id){
  let left=Infinity,right=-Infinity,front=-Infinity,back=Infinity,top=-Infinity,base=Infinity
  const local=[]
  for(const v of t){
   const dx=v[0]-p.x,dz=v[2]-p.z,dy=v[1]-p.y
   const a=dx*p.c+dz*p.s,f=dx*p.s-dz*p.c
   const b=f*p.cp+dy*p.sp,h=dy*p.cp-f*p.sp
   left=min(left,a);right=max(right,a);front=max(front,b);back=min(back,b);top=max(top,h);base=min(base,h)
   local.push([a,b,h])
  }
  if(!p.upper&&id===p.other&&front>=-.25&&back<=.25&&top>=.15&&left<=1.28&&right>=-1.28){
   underpasses++
   if(base<=p.clearance&&intersects(local,[-1.28,1.28,-.25,.25,.15,p.clearance]))return 'overhead'
  }
  if(left>W+.16||right< -W-.16||front< -L||back>L||top<.15||base>H)return
  if(intersects(local,body))return 'body'
  if(intersects(local,mirror))return 'mirror'
 }
 function inspect(mesh,id){
  for(const [tex,v] of mesh){
   const pt=i=>[v[i],v[i+1],v[i+2]]
   for(let j=0;j<v.length;j+=24){
    triangles++
    const a=pt(j),b=pt(j+8),c=pt(j+16),triangle=[a,b,c]
    const x0=min(a[0],b[0],c[0])-3,x1=max(a[0],b[0],c[0])+3
    const z0=min(a[2],b[2],c[2])-3,z1=max(a[2],b[2],c[2])+3
    const y0=min(a[1],b[1],c[1])-6.2,y1=max(a[1],b[1],c[1])+.27
    for(let x=bin(x0);x<=bin(x1);x++)for(let z=bin(z0);z<=bin(z1);z++){
     const poses=grid.get(key(x,z))
     if(!poses)continue
     for(const p of poses){
      if(p.x<x0||p.x>x1||p.z<z0||p.z>z1||p.y<y0||p.y>y1)continue
      checks++
      const issue=hit(p,triangle,id)
      if(issue)problem(p.tag+' '+id+' '+issue,{id,issue,p,triangle,tex})
     }
    }
   }
  }
 }
 function nearPose([id,x,z,u,v,l]){
  const X=x+u*l,Z=z+v*l,pad=db.roads[id][1]*.05+24
  for(let a=bin(min(x,X)-pad);a<=bin(max(x,X)+pad);a++)
   for(let b=bin(min(z,Z)-pad);b<=bin(max(z,Z)+pad);b++)if(grid.has(key(a,b)))return true
  return false
 }
 let strips=0
 initPaint(true);prepareRoad()
 setCollector(batch=>batch)
 prepareTunnels(0)
 try{
  for(const tile of tiles.values()){
   let overlaps
   for(const s of tile.r){
    const under=min(s[6],s[7])<0
    if(db.roads[s[0]][0]>6||under&&!db.roads[s[0]].tunnel||!nearPose(s))continue
    overlaps??=edgeIndex(tile)
    const mesh=model(()=>{
     roadStrip(s,true,[],()=>{},overlaps)
     if(under){
      const start=meshOffsets()
      tunnelStrip(s,true,overlaps)
      trimTunnels(start,overlaps)
     }
    })
    inspect(mesh,s[0]);strips++
   }
  }
 }finally{setCollector(null)}
 const summary={crossingsRun,directions,frames,limited,lowest,peak,strips,triangles,checks,underpasses,failures:failures.size}
 console.log(summary)
 for(const k of [...failures.keys()].slice(0,12))console.log(k)
 if(output)writeFileSync(output,JSON.stringify({summary,issues:Object.fromEntries(failures)},null,1)+'\n')
 if(failures.size)process.exitCode=2
 return summary
}
