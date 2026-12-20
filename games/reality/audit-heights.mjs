// Rank the original, uncorrected estimates. This survey never reads the
// corrections while calculating visibility, so the ordering is reproducible.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {indexData,tiles} from './dist/sg-net.js'
import {areaIndex} from './dist/sg-areas.js'
const {floor,ceil,min,max,hypot,abs,atan2,cos,sin,PI,round,sqrt}=Math
const file=process.argv[2]
assert(file,'Usage: node audit-heights.mjs <output.json.gz>')
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const load=f=>JSON.parse(gunzipSync(readFileSync('dist/'+f)))
const raw=k=>load('sg/'+k+'.bin')
const origin=load('validation/lineage.json.gz')
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),masks,raw('streets'))
const districts=areaIndex(raw('areas'))
const size=96,range=168,bins=120,tau=2*PI,step=tau/bins
const grid=new Map(),seen=new Int32Array(db.blocks.length)
const metrics=db.blocks.map((b,id)=>{
 const {left,right,top,bottom}=b.bounds
 if(!b[7])for(let v=floor(top/size);v<=floor(bottom/size);v++)for(let u=floor(left/size);u<=floor(right/size);u++){
  const key=u+v*65536
  if(!grid.has(key))grid.set(key,[])
  grid.get(key).push(id)
 }
 const a=b[3],t=b[4]
 let area=0
 for(let j=0;j<t.length;j+=3){
  const p=2*t[j],q=2*t[j+1],s=2*t[j+2]
  area+=abs((a[p]-a[s])*(a[q+1]-a[s+1])-(a[q]-a[s])*(a[p+1]-a[s+1]))*.5
 }
 return {id,area,street:0,junction:0,sky:0,score:0,peak:0,way:-1,eye:null}
})
const dx=[],dz=[]
for(let k=0;k<bins;k++){dx[k]=cos(step*k);dz[k]=sin(step*k)}
const distance=new Float64Array(bins),sky=new Float64Array(bins)
const front=new Int32Array(bins),outline=new Int32Array(bins)
let samples=0,junctions=0
function view(x,z,y,corner,way){
 samples++;if(corner)junctions++
 distance.fill(range)
 sky.fill(0);front.fill(-1);outline.fill(-1)
 for(let gz=floor((z-range)/size);gz<=floor((z+range)/size);gz++)
 for(let gx=floor((x-range)/size);gx<=floor((x+range)/size);gx++){
  const ids=grid.get(gz*65536+gx)
  if(!ids)continue
  for(const id of ids){
   if(seen[id]===samples)continue
   seen[id]=samples
   const b=db.blocks[id],a=b[3],rise=b[1]*.1-y
   if(rise<=0)continue
   const {left,right,top,bottom}=b.bounds
   const u=max(left-x,x-right,0),v=max(top-z,z-bottom,0)
   if(u*u+v*v>range*range)continue
   // Rasterise only the angular interval covered by this wall. Keep both
   // the nearest facade at eye level and the highest roofline on each ray.
   let ax=a.at(-2)-x,az=a.at(-1)-z,h=atan2(az,ax)
   for(let j=0;j<a.length;j+=2){
    const bx=a[j]-x,bz=a[j+1]-z,H=atan2(bz,bx)
    let lo=min(h,H),hi=max(h,H)
    if(hi-lo>PI)[lo,hi]=[hi,lo+tau]
    const lengthX=bx-ax,lengthZ=bz-az,cross=ax*lengthZ-az*lengthX
    for(let k=ceil(lo/step);k<=floor(hi/step);k++){
     const i=(k+bins)%bins
     const depth=cross/(dx[i]*lengthZ-dz[i]*lengthX)
     if(!(depth>.25&&depth<range))continue
     if(b[2]*.1<=y&&depth<distance[i]){
      distance[i]=depth;front[i]=id
     }
     if(rise/depth>sky[i]){sky[i]=rise/depth;outline[i]=id}
    }
    ax=bx;az=bz;h=H
   }
  }
 }
 for(let k=0;k<bins;k++){
  const id=front[k],s=outline[k]
  if(id>=0){
   const m=metrics[id],d=distance[k]
   m.street++
   if(corner&&d<62)m.junction++
   const impact=(corner?2:1)*min(1,35/d)
   m.score+=impact
   if(impact>m.peak){m.peak=impact;m.way=way;m.eye=[round(10*x),round(10*z)]}
  }
  if(s>=0&&sky[k]>.18){
   const m=metrics[s]
   m.sky++
   m.score+=min(1,sky[k])*(s===id?.4:1.3)
   if(!m.eye){m.way=way;m.eye=[round(10*x),round(10*z)]}
  }
 }
}
const visited=new Set()
for(const tile of tiles.values())for(const [id,x,z,u,v,len,a,b] of tile.r){
 const w=db.roads[id]
 if(w[0]>5||w[3]&16||min(a,b)<0)continue
 for(const d of [0,len]){
  const X=x+u*d,Z=z+v*d,k=round(X*10)+1e6*round(Z*10)
  if((db.joints.get(k)?.length??0)<3||visited.has(k))continue
  visited.add(k);view(X,Z,1.67+(d?b:a),true,id)
 }
 const n=ceil(len/45)
 for(let j=0;j<n;j++){
  const t=(j+.5)/n
  view(x+t*u*len,z+t*v*len,1.67+a+(b-a)*t,false,id)
 }
}
const estimated=metrics.filter(m=>origin.heights[m.id]==='0')
for(const m of estimated)m.score*=1+min(1,sqrt(m.area)/65)
estimated.sort((a,b)=>b.score-a.score||b.area-a.area||a.id-b.id)
const columns=['block','score','street','corner','sky','areaM2','way','eyeXdm','eyeZdm']
const rows=estimated.map(m=>[m.id,round(m.score*100)/100,m.street,m.junction,m.sky,round(m.area),m.way,...(m.eye||[null,null])])
assert.equal(rows.length,86194)
console.log({samples,junctions,observed:rows.filter(r=>r[1]>0).length,bins,range})
for(const [id,score] of rows.slice(0,12)){
 const b=db.blocks[id]
 console.log(id,origin.blocks[id],score,b[1]/10,b.sg?.name||b.sg?.street||'',districts.at(b[5],b[6])?.code)
}
writeFileSync(file,gzipSync(JSON.stringify({samples,junctions,bins,range,columns,rows}),{level:9}))
