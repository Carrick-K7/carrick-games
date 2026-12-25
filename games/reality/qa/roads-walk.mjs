// Validate mapped footways against the same ground triangles, building
// tiers, gates, overpasses and stops as the actual player. Do not invent
// connectors by snapping separate ways to each other.
import {db} from './vehicles-scene.mjs'
import {inBlock,dry,walkwayAt} from '../dist/sg-net.js'
import {stairways} from '../dist/sg-walk-data.js'
import {arcWalk,arcBarrier} from '../dist/sg-arc.js'
import {footBlock} from '../dist/sg-boon.js'
import {stopObstacle,shelters} from '../dist/sg-kerbs.js'
import {cargoZone} from '../dist/sg-airline.js'
import {gunzipSync,gzipSync} from 'node:zlib'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const dir=process.argv[2]
assert(dir,'node qa/roads-walk.mjs <working directory>')
const read=p=>JSON.parse(gunzipSync(readFileSync(p)))
const {source,date,rows,gates,windows,excluded}=read(join(dir,'walk-source.json.gz'))
const spans=new Map(read('dist/validation/footbridges.json.gz').details.map(([,osm,,,h])=>[osm,h]))
const stairs=new Map(stairways.map(r=>[r[0],r]))
const {min,max,ceil,round,hypot,floor,abs}=Math
// Spatial hash of the real ground mesh, including individual holes.
// Check stratified samples against dry() during the same run.
const cells=new Map(),scale=1/60,base=65536
const address=(x,z)=>floor(x*scale)+floor(z*scale)*base
for(const [id,a,t]of db.ground){
 if(id!==0&&id!==5)continue
 for(let j=0;j<t.length;j+=3){
  const k=2*t[j],l=2*t[j+1],m=2*t[j+2]
  const x=a[k],z=a[k+1],X=a[l],Z=a[l+1],u=a[m],v=a[m+1]
  const tri=[id,x,z,X,Z,u,v]
  for(let b=floor(min(z,Z,v)*scale);b<=floor(max(z,Z,v)*scale);b++){
   for(let c=floor(min(x,X,u)*scale);c<=floor(max(x,X,u)*scale);c++){
    const i=b*base+c
    if(!cells.has(i))cells.set(i,[])
    cells.get(i).push(tri)
   }
  }
 }
}
function onLand(x,z){
 let land=false
 for(const [id,a,b,c,d,e,f]of cells.get(address(x,z))||[]){
  if(!id&&land)continue
  const p=(c-a)*(z-b)-(d-b)*(x-a),q=(e-c)*(z-d)-(f-d)*(x-c),r=(a-e)*(z-f)-(b-f)*(x-e)
  if((p>=0&&q>=0&&r>=0)||(p<=0&&q<=0&&r<=0)){
   if(id)return false
   land=true
  }
 }
 return land
}
const stops=new Set()
for(const {x,z} of [...shelters,{x:3834,z:5321}]){
 for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)stops.add(address(x,z)+a+b*base)
}
let sampled=0,compared=0
function obstruction(x,z,y,kind){
 sampled++
 if(cargoZone(x,z))return 'cargo'
 if(arcBarrier(arcWalk(x,z)))return 'fence'
 if(y<2.3&&(footBlock(x,z)||stops.has(address(x,z))&&stopObstacle(x,z,y)))return 'shelter'
 if(inBlock(x,z,y))return 'wall'
 if(kind>=3){
  const level=walkwayAt(x,z,y)
  if(level==null||abs(y-level)>.27)return 'grade'
 }else{
  const land=onLand(x,z)
  if(!(sampled%8191)){
   compared++
   assert.equal(land,dry(x,z),JSON.stringify({x,z,sampled}))
  }
  if(!land)return 'water'
 }
}
function expand(way,kind,p,aliases){
 if(kind!==4)return {coords:p,levels:spans.get(way)||0,aliases}
 const [,from,to,,,count,flight,X,Z]=stairs.get(way)
 const coords=flight.slice()
 const dist=[0]
 for(let j=2;j<coords.length;j+=2)dist.push(dist.at(-1)+hypot(coords[j]-coords[j-2],coords[j+1]-coords[j-1]))
 const levels=dist.map(d=>round(from+(to-from)*round(count*d/dist.at(-1))/count))
 if(X!=null){
  assert(!aliases)
  if(from>to){coords.unshift(X,Z);levels.unshift(from)}
  else{coords.push(X,Z);levels.push(to)}
  assert.deepEqual([...coords.slice(0,2),...coords.slice(-2)],p)
 }else{
  // The source orders -1 ways in driving direction. Foot traffic is
  // bidirectional, so retain the original profile along this geometry.
  if(p[0]!==coords[0]||p[1]!==coords[1]){
   assert.deepEqual([coords.at(-2),coords.at(-1)],p.slice(0,2))
   return {coords:p,levels:levels.reverse(),aliases}
  }
  assert.deepEqual(p,coords)
 }
 return {coords,levels,aliases}
}
const ways=[],denied=[],stats={},length={}
let used=0,split=0
for(const [way,kind,p,refs,rights] of rows){
 const {coords,levels,aliases}=expand(way,kind,p,refs)
 function height(k){return (Array.isArray(levels)?levels[k/2]:levels)*.01}
 function use(i,j){
  if(j<=i)return
  const alias=[]
  if(aliases)for(let k=0;k<aliases.length;k+=2)if(aliases[k]>=i&&aliases[k]<=j)alias.push(aliases[k]-i,aliases[k+1])
  const pts=coords.slice(i,j+2)
  for(let k=pts.length-1;k>=2;k--)pts[k]-=pts[k-2]
  const level=Array.isArray(levels)?levels.slice(i/2,j/2+1):levels
  ways.push([way,kind,pts,level,alias.length?alias:0,...(rights?[rights]:[])])
 }
 let start=0
 for(let j=2;j<coords.length;j+=2){
  const x=coords[j-2]*.1,z=coords[j-1]*.1,y=height(j-2)
  const u=coords[j]*.1-x,v=coords[j+1]*.1-z,h=height(j)-y
  const d=hypot(u,v),n=ceil(d/(kind>=3?.13:.47))
  let reason=d<.02?'zero':null
  for(let i=0;!reason&&i<=n;i++){
   const t=i/n
   reason=obstruction(x+u*t,z+v*t,y+h*t,kind)
  }
  const k=reason||'open'
  stats[k]=(stats[k]||0)+1
  length[k]=(length[k]||0)+d
  if(reason){
   denied.push([way,j/2-1,reason])
   use(start,j-2)
   start=j
  }
 }
 const before=ways.length
 use(start,coords.length-2)
 if(!start)used++
 else if(before!==ways.length)split++
}
for(const k of Object.keys(length))length[k]=round(length[k])
console.log({sampled,compared,ways:ways.length,unique:new Set(ways.map(w=>w[0])).size,used,split,stats,length})
const file=(p,data)=>writeFileSync(join(dir,p),gzipSync(JSON.stringify(data),{level:9}))
file('walk.bin',[ways,gates,windows])
file('roads-walk.json.gz',{source,date,sampled,compared,stats,length,excluded,denied})
