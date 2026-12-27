// LTA paint is compiled against individual game lane ribbons. A flat
// polyline never gets projected onto the closest flyover or tunnel.
import {db,tiles,nearby} from './sg-net.js'
import {markLength,strokes,words} from './sg-marking-schema.js'
import {patch,face,WHITE} from './geo.js'
import {surface} from './render.js'
import {txt} from './paint.js'
const {abs,min,max,floor,hypot}=Math
const white=0xf7f6e9,yellow=0xffcf28
let atlas,dots
export function prepareMarkings(){
 if(!db.markings)return
 const [,roads,areas,bus]=db.markings
 for(const row of roads)db.roads[row[0]].marks=row
 for(const row of areas){
  const tile=tiles.get(row[0])
  if(tile)tile.marks=row
 }
 for(const row of bus){
  const w=db.roads[abs(row[0])-1]
  if(row[0]>0)w.leftBus=row
  else w.rightBus=row
 }
 // Reuse one texture across all road names and warnings on each tile.
 atlas=surface(1024,1024,g=>{
  for(let i=0;i<words.length;i++){
   const x=i%8*128,y=floor(i/8)*128
   g.save();g.translate(x+64,y+64);g.scale(1,2.12)
   txt(g,words[i],0,0,52,words[i]==='BUS'?'#ffdc48':'#fffdee',117,900)
   g.restore()
  }
 })
 dots=surface(16,64,g=>{g.fillStyle='#fffdee';g.fillRect(0,0,16,26)})
}
// A fallback arrow is only omitted near a surveyed arrow in this lane.
// A different word or a distant mark on the same road is not a substitute.
export function nearbySymbol(w,lane,d,at,bus=false){
 const row=w.marks
 if(!row)return false
 const name=(lane+1)*d
 for(let j=1;j<row.length;j+=3){
  if(row[j+1]!==name)continue
  const type=row[j+2],delta=abs(row[j]*.1-at)
  if(delta<4.62||(bus?type===12&&delta<38:type<8&&delta<22))return true
 }
 return false
}
// A slip may have been surveyed in the same row as the main carriageway.
// On a two-lane one-way street one observed arrow locates its neighbour.
// On a wider street require two simultaneous arrows to locate the row.
// Half the 36 m repeat interval keeps adjacent fallback rows distinct.
export function alignedStation(w,d,at){
 const row=w.marks
 if(!row)return at
 let best=17.99,target=at
 for(let j=1;j<row.length;j+=3){
  if(row[j+2]>=8||row[j+1]*d<=0)continue
  const a=row[j]*.1,delta=abs(a-at)
  if(delta>=best)continue
  if(w[2]===2&&w[3]&1){
   best=delta;target=a
   continue
  }
  for(let k=1;k<row.length;k+=3){
   if(j===k||row[k+2]>=8||row[k+1]*d<=0||abs(a-row[k]*.1)>1.3)continue
   best=delta;target=a
   break
  }
 }
 return target
}
// Clip in curvilinear distance and interpolate the same UVs across each
// mitre. No oversized quad bridging two ramps and no repeated fragments.
export function paintSymbol(p,len,centre,r,y,width,size,tex,d,symbol=0){
 const low=max(0,centre-size*.5),high=min(len,centre+size*.5)
 if(high-low<.00001)return
 const head=d>0?high:low,tail=d>0?low:high
 function point(t,right){
  const q=p(t,r+(right?.5:-.5)*width*d,y)
  let u=Number(right),v=.5-(t-centre)*d/size
  if(symbol>=8){
   u=((symbol-8)%8+.02+u*.96)/8
   v=(floor((symbol-8)/8)+.02+v*.96)/8
  }
  return [...q,u,v]
 }
 patch(point(head,false),point(head,true),point(tail,true),point(tail,false),tex,WHITE)
}
export function laneSymbols(w,start,len,p,height,arrows){
 const row=w.marks
 if(!row)return
 const lane=w[1]*.1/w[2]
 for(let j=1;j<row.length;j+=3){
  const symbol=row[j+2],centre=row[j]*.1-start,size=markLength(symbol)
  if(centre+size*.5<=0||centre-size*.5>=len)continue
  const code=row[j+1],d=code<0?-1:1,side=(abs(code)-.5)*lane-w[1]*.05
  const width=symbol<8?min(lane*.69,1.69):min(lane*.75,2.34)
  paintSymbol(p,len,centre,side*d,height+.021,width,size,symbol<8?arrows[symbol]:atlas,d,symbol)
 }
}
// A1/A3/A6/A7 denote interruptions or guides at turning points. Use
// source chainage rather than resetting the 1+1 m phase at each mesh seam.
export function busGuide(w,d,start,lo,hi,draw){
 const row=d>0?w.leftBus:w.rightBus
 const red=w.sg[19]?.includes('23:00')
 let pos=lo
 if(row)for(let j=1;j<row.length;j+=3){
  const begin=row[j]*.1-start,end=row[j+1]*.1-start
  if(end<=pos||begin>=hi)continue
  if(begin>pos)draw(pos,begin,.3,red)
  const k=strokes[row[j+2]],full=['A6','A7','Q'].includes(k)
  const a=max(pos,begin),b=min(end,hi)
  if(k==='L'||k==='Q')draw(a,b,.3,full)
  else for(let at=begin+2*floor((a-begin)/2);at<b;at+=2){
   if(at+1>a)draw(max(a,at),min(b,at+1),k==='A1'||k==='A6'?.1:.3,full)
  }
  pos=b
 }
 if(pos<hi)draw(pos,hi,.3,red)
}
function traces(row,visit,filter){
 if(!row)return
 for(let j=1;j<row.length;){
  const type=strokes[row[j++]],n=row[j++]
  if(filter&&type!==filter){j+=2*n;continue}
  let x=row[j++]*.1,z=row[j++]*.1,total=0
  for(let l=1;l<n;l++){
   const dx=row[j++]*.1,dz=row[j++]*.1,length=hypot(dx,dz)
   if(length&&visit(type,x,z,dx/length,dz/length,length,total))return true
   x+=dx;z+=dz;total+=length
  }
 }
}
export function markedAt(type,x,z,r,u,v){
 if(!db.markings)return false
 let found=false
 nearby(x,z,o=>{
  if(found)return
  found=traces(o.marks,(_,a,b,m,n,length)=>{
   if(u!=null&&abs(m*u+n*v)>.51)return false
   const t=min(length,max(0,(x-a)*m+(z-b)*n))
   return (x-a-m*t)**2+(z-b-n*t)**2<r*r
  },type)
 })
 return !!found
}
export function streetPaint(o){
 traces(o.marks,(type,x,z,u,v,len,start)=>{
  const pt=(t,r,y)=>[x+u*t-v*r,y,z+v*t+u*r]
  function strip(lo,hi,r,width,col,y){
   if(hi<=lo)return
   const l=r-width*.5,b=r+width*.5
   face(pt(lo,l,y),pt(lo,b,y),pt(hi,b,y),pt(hi,l,y),col)
  }
  if(type==='A4'){
   const a=(t,r)=>[...pt(t,r,.078),r/.2+.5,(start+t)*2]
   patch(a(0,-.1),a(0,.1),a(len,.1),a(len,-.1),dots)
  }else if(type==='K'){
   const zig=t=>.22*(1-2*abs((start+t)%2-1))
   for(let lo=0;lo<len;){
    const hi=min(len,floor(start+lo+.0001)+1-start)
    face(pt(lo,zig(lo)-.053,.076),pt(lo,zig(lo)+.053,.076),
     pt(hi,zig(hi)+.053,.076),pt(hi,zig(hi)-.053,.076),white)
    lo=hi
   }
  }else if(type==='D'||type==='D1'){
   const size=type==='D' ? 1 : .5
   for(let at=-start%(2*size);at<len;at+=2*size)
    for(const r of [-.132,.132])strip(max(0,at),min(len,at+size),r,.1,white,.079)
  }else if(type==='S'){
   for(let at=-start%2;at<len;at+=2)strip(max(0,at),min(len,at+1.26),0,.15,yellow,.076)
  }else if(type==='N'||type==='Y')strip(0,len,0,type==='N'?.17:.23,yellow,.067)
  else if(type==='J'||type==='T')strip(0,len,0,type==='J'?.3:.14,white,.075)
 })
}
