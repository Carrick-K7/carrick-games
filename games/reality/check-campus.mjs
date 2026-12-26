// Check all three 179 workings on the rendered road and walk each public
// route in both directions. Coordinates of the stop signs are OSM nodes
// (see campusBays) independent of the source route and timetable.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {campusDay} from './qa/campus-day.mjs'
import {biologyDay} from './dist/sg-biology.js'
import {createCanvas} from '@napi-rs/canvas'
import {busTrip,distTo,inBlock,dry,worldStop} from './dist/sg-net.js'
import {kerb,atKerb,atBay,platformAt,stopObstacle} from './dist/sg-kerbs.js'
import {campusBays,coveredPlatforms} from './dist/sg-ntu-bays.js'
import {hallWalks,hallWalkGrade,atHall} from './dist/sg-ntu-walk.js'
import {groundAt} from './dist/sg-relief.js'
import {footBlock} from './dist/sg-boon.js'
import {arcBarrier,arcGrade,arcWalk} from './dist/sg-arc.js'
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const {residences}=await import('./dist/sg-halls.js')
const {facultyPaths,flights,stairGrade,faculties}=await import('./dist/sg-faculties.js')
const {busPose,aligned}=await import('./dist/sg-service.js')
const {busApproach,busPreview}=await import('./dist/sg-approach.js')
const {readSingapore}=await import('./dist/sg-journey.js')
const {coachClearance}=await import('./qa/coach-clearance.mjs')
const added=process.argv.includes('--biology')
const db=campusDay(masks,added?biologyDay:undefined)
const source=JSON.parse(gunzipSync(readFileSync('dist/validation/lineage.json.gz'))).blocks
const poles={
 27321:[-14307.99,654.44],27281:[-14709.81,482.96],27291:[-14858.21,255.97],
 27311:[-14958.57,133.01],27061:[-15151.87,13.22],27221:[-15742.05,427.04],
 27111:[-15721,601.55],27231:[-15663.91,874.02],27241:[-15384.61,1096.93],27251:[-15173.53,979.37],
 27261:[-14816.91,691.38],27329:[-14255.29,662.45]
}
const sweep=coachClearance(),routes=[],walks=[],migrations=[]
for(const [block,osm] of faculties)assert.equal(source[block],osm)
const round=n=>+n.toFixed(2)
let walking=0,approaches=0
for(const [block,osm,hall] of residences){
 assert.equal(source[block],osm)
 assert.equal(db.blocks[block].sg.levels,({1:3,2:2,6:4})[hall])
}
for(const [block,[id,osm]] of coveredPlatforms){
 assert.equal(source[block],osm)
 const b=db.blocks[block]
 assert(distTo({x:b[5],z:b[6]},kerb(id))<4)
 assert(!inBlock(b[5],b[6],.15))
}
function walk(id,x,z,d){
 const arc=arcWalk(x,z)
 const y=platformAt(x,z,0)??arcGrade(arc)??stairGrade(x,z)??hallWalkGrade(x,z)??0
 assert(!arcBarrier(arc))
 assert(!inBlock(x,z,y)&&dry(x,z)&&!footBlock(x,z)&&!stopObstacle(x,z,y),[id,x,z,y].join(' '))
 sweep.walk(x,z,y,d,id)
 walking++
 return y+groundAt(x,z)
}
for(const w of hallWalks){
 const {x,z,id,path}=w
 assert.equal(atHall(x,z),w)
 assert.equal(hallWalkGrade(x,z),.103)
 assert.equal(atKerb(kerb(id).exit)?.id,id)
 let length=0,rise=0
 for(const forward of [true,false]){
  const line=forward?path:[...path].reverse()
  let last,first,distance=0
  for(let j=1;j<line.length;j++){
   const [a,b]=line[j-1],[c,d]=line[j],L=Math.hypot(c-a,d-b),count=Math.ceil(L/.05)
   for(let i=0;i<=count;i++){
    const y=walk(id,a+(c-a)*i/count,b+(d-b)*i/count,distance+L*i/count)
    first??=y
    assert(Math.abs(y-(last??y))<.17)
    last=y
   }
   distance+=L
  }
  if(forward){length=distance;rise=last-first}
  else assert(Math.abs(last-first+rise)<.001&&Math.abs(distance-length)<.001)
 }
 assert.equal(w.metres,Math.round(length))
 walks.push({id,label:w.label,building:source[w.block],metres:round(length),rise:round(rise)})
}
const facultiesWalked=[]
for(const [j,id] of ['27061','27211','27221'].entries()){
 const k=kerb(id),path=j?[[k.exit.x,k.exit.z],[k.x,k.z],...facultyPaths[j],...flights[j-1].path.slice(1)]:facultyPaths[0]
 let metres=0,rise=0
 for(const line of [path,path.toReversed()]){
  let distance=0,first,last
  for(let i=1;i<line.length;i++){
   const [u,v]=line[i-1],[a,b]=line[i],length=Math.hypot(a-u,b-v),count=Math.ceil(length/.05)
   for(let n=0;n<=count;n++){
    const y=walk(id,u+(a-u)*n/count,v+(b-v)*n/count,distance+length*n/count)
    assert(Math.abs(y-(last??y))<.18)
    first??=y
    last=y
   }
   distance+=length
  }
  if(line===path){metres=distance;rise=last-first}
  else assert(Math.abs(distance-metres)<.001&&Math.abs(last-first+rise)<.001)
 }
 facultiesWalked.push({id,metres:round(metres),rise:round(rise)})
}
const lines=db.lines.filter(l=>l[3].some(id=>campusBays[id]))
assert.deepEqual(lines.map(l=>l[0]),['179','179A','179B'])
for(const l of lines){
 const b=busTrip(l),stops=[]
 for(const s of b.list){
  const {id}=s,anchor=campusBays[id]
  if(!anchor)continue
  const k=kerb(id),[x,z]=poles[id],c=busPose(b,s.d)
  const gap=distTo(c,{x:anchor[0],z:anchor[1]}),pole=distTo(k.wait,{x,z})
  assert(gap<.14&&pole<6,id+' '+gap+' '+pole)
  assert.equal(atKerb(k.wait),k)
  assert(aligned(c,s)&&atBay(c,s)&&!atBay({...c,h:c.h+Math.PI},s))
  assert.equal(s.platform,k.wait)
  assert(distTo(worldStop(id),s)===0)
  for(const [d,key] of [[4.95,'front'],[-.14,'exit']]){
   const door={x:c.x-1.29*Math.cos(c.h)+d*Math.sin(c.h),z:c.z-1.29*Math.sin(c.h)-d*Math.cos(c.h)}
   const p=k[key]
   assert(distTo(door,p)<2.1)
   for(let j=0;j<=50;j++){
    const a=p.x+(k.wait.x-p.x)*j/50,b=p.z+(k.wait.z-p.z)*j/50
    assert.equal(platformAt(a,b,0),.15)
    walk(id,a,b,j/50)
   }
  }
  for(let d=Math.max(s.d-45,0);d<=Math.min(s.d+45,b.total)+.001;d+=.25){
   sweep.sample({...busPose(b,d),travel:d-s.d},l[0]+' '+id)
   approaches++
  }
  stops.push({id,node:anchor[4],way:anchor[5],gap:round(gap),waitToPole:round(pole),
   waitToTimetable:round(distTo(s,k.wait)),rise:round(groundAt(c.x,c.z))})
 }
 routes.push({line:l[0],stops})
 for(const id of ['27311','27241']){
  const index=b.list.findIndex(s=>s.id===id),stop=b.list[index]
  // Revision 30 stopped at the original end of the link. A waiting
  // passenger on the old pavement is moved only with an automatic bus.
  const link=db.links[b.list[index-1].id+'-'+id]
  const [u,v,x,z]=link.slice(-4).map(n=>n/10)
  for(const wait of [0,4])for(const auto of [true,false]){
   const h=Math.atan2(x-u,v-z),distance=wait?0:29
   const car={x:x-distance*Math.sin(h),z:z+distance*Math.cos(h),h,elev:.072,spec:'bus'}
   const foot=wait?{x:x-3*Math.cos(h),z:z-3*Math.sin(h),h,y:1.67}:null
   const state={no:b.no,dir:b.dir,rev:30,index,wait,auto,at:stop.d-distance-7,stopId:id}
   const loaded=readSingapore({read:()=>JSON.stringify({car,foot,b:state,roadRev:29})})
   assert.equal(loaded.bus.index,index)
   const at=loaded.bus.at
   assert(at>=b.list[index-1].d&&at<=stop.d)
   if(wait)assert.equal(at,stop.d)
   if(auto){
    assert(distTo(busPose(b,at),loaded.car)<.01)
    if(wait)assert.equal(atKerb(loaded.foot)?.id,id)
   }else{
    assert.equal(distTo(car,loaded.car),0)
    assert.equal(loaded.car.h,car.h)
    if(wait)assert.equal(distTo(foot,loaded.foot),0)
   }
   migrations.push([l[0],id,auto,wait])
  }
 }
}
assert.equal(routes.flatMap(row=>row.stops).length,added?32:29)
// A stopped pair used to wait for each other forever at ADM. Check the
// bend at arbitrary relative arrivals, independently of the timetable.
const approaching=['179','199'].map(id=>{
 const b=busTrip(db.lines.find(l=>l[0]===id&&l[1]===0)),poses=[]
 b.auto=true
 for(const {x,z,l,start} of b.seg){
  if(Math.hypot(x+15075,z-6)>l+33)continue
  for(let d=start;d<start+l;d+=.35){
   const p=busPose(b,d)
   if(p.x>=-15099&&p.x<=-15052&&p.z>=-4&&p.z<=25)poses.push({...p,d,v:0,spec:'bus'})
  }
 }
 assert(poses.length>=120,id+' ADM')
 return {b,poses}
})
let pairs=0,margin=Infinity
for(const [i,{b,poses}] of approaching.entries())for(const p of poses){
 b.at=p.d
 const preview=busPreview(p,b),free=busApproach(p,b,[],0,preview)
 for(const q of approaching[1-i].poses){
  if(distTo(p,q)>18)continue
  assert(Math.cos(p.h-q.h)<-.6)
  // Separating axis test for two 12 x 2.55 m buses.
  const dx=p.x-q.x,dz=p.z-q.z
  let clear=-Infinity
  for(const axis of [p.h,q.h,p.h+Math.PI/2,q.h+Math.PI/2]){
   const span=h=>6*Math.abs(Math.cos(h-axis))+1.275*Math.abs(Math.sin(h-axis))
   clear=Math.max(clear,Math.abs(dx*Math.sin(axis)-dz*Math.cos(axis))-span(p.h)-span(q.h))
  }
  margin=Math.min(margin,clear)
  assert(clear>0,[p.d,q.d,clear].join(' '))
  assert.equal(busApproach(p,b,[q],0,preview),free,[p.d,q.d].join(' '))
  pairs++
 }
}
const adm={pairs,margin:round(margin)}
assert(pairs>18000)
const geometry=sweep.measure()
const result={walks,facultiesWalked,routes,walking,approaches,migrations:migrations.length,adm,geometry}
console.log('NTU',walks.length,walking,approaches,geometry.triangles,geometry.contacts.length)
const out=process.argv.slice(2).find(s=>!s.startsWith('--'))
if(out)writeFileSync(out,JSON.stringify(result,null,1)+'\n')
assert.equal(geometry.samples,walking+approaches)
assert(geometry.triangles>1700000&&geometry.checked>100000)
assert.deepEqual(geometry.contacts,[])
