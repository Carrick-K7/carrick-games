// Singapore Traffic Police, Basic Theory of Driving, part B, items 42–43.
// Junction numbers and destinations are mapped. Sign sites are inferred by
// measuring distance upstream on the incoming expressway, not surveyed.
import {db,tiles,cell,inBlock,nearby,junctionKey} from './sg-net.js'
import {box,pole,local,PI} from './geo.js'
import {rect,txt} from './paint.js'
const {hypot,round,atan2,min,max}=Math
const key=(x,z)=>round(x*10)+1e6*round(z*10)
function direction(w,n,offset=0){
 const a=w[5].slice(offset),dx=a.at(-2)-a[0],dz=a.at(-1)-a[1]
 let X=a[0],Z=a[1]
 for(let j=2;j<a.length;j+=2){
  const x=a[j]-X,z=a[j+1]-Z,l=hypot(x,z)
  if(l>n)return [X+x*n/l-a[0],Z+z*n/l-a[1]]
  X=a[j];Z=a[j+1];n-=l
 }
 return [dx,dz]
}
function upstream(w,metres){
 let p=w
 for(let ctr=0;ctr<42&&p;ctr++){
  const a=p[5]
  if(p[7]>=metres){
   for(let j=a.length-2;j>0;j-=2){
    const dx=a[j]-a[j-2],dz=a[j+1]-a[j-1],len=hypot(dx,dz)
    if(len<=.01)continue
    if(metres>len){metres-=len;continue}
    const x=a[j]-dx*metres/len,z=a[j+1]-dz*metres/len
    return {x,z,w:p,u:dx/len,v:dz/len,h:atan2(dx,-dz)}
   }
  }
  metres-=p[7]
  const prev=db.joints.get(junctionKey(p,0))||[]
  p=prev.map(i=>db.roads[i]).find(q=>q!==p&&q[0]===0&&!(q[3]&8)&&q[4]===w[4]&&q[5].at(-2)===a[0]&&q[5].at(-1)===a[1])
 }
}
export function prepareExits(){
 const result=[]
 for(let o of tiles.values()){
  o.exitSigns=[]
 }
 for(let o of tiles.values())for(const [x,z,type,ref]of o.d){
  if(type!=='motorway_junction'||!ref)continue
  const links=(db.joints.get(key(x,z))||[]).map(id=>db.roads[id])
  let incoming=links.find(w=>w[0]===0&&!(w[3]&8)&&w[5].at(-2)===x&&w[5].at(-1)===z)
  let pivot=0,tail=0
  // On the KPE, several exits are interior motorway nodes. Follow
  // the incoming portion of the same way when measuring upstream.
  if(!incoming)for(const w of links){
   const a=w[5]
   if(w[0]!==0||w[3]&8)continue
   for(let j=2;j<a.length-2;j+=2)if(a[j]===x&&a[j+1]===z){
    incoming=w;pivot=j
    for(let i=j+2;i<a.length;i+=2)tail+=hypot(a[i]-a[i-2],a[i+1]-a[i-1])
    break
   }
   if(incoming)break
  }
  if(!incoming)continue
  const arms=links.filter(w=>w[5][0]===x&&w[5][1]===z)
  const ahead=pivot?incoming:arms.find(w=>!(w[3]&8)&&w[4]===incoming[4])
  const slip=arms.find(w=>w[3]&8&&w.sg[5])
  if(!ahead||!slip)continue
  const [u,v]=direction(ahead,42,pivot),[a,b]=direction(slip,42)
  const turn=(u*b-v*a)/(hypot(u,v)*hypot(a,b))
  if(!Number.isFinite(turn)||Math.abs(turn)<.019)continue
  const side=Math.sign(turn)
  const names=[...new Set(slip.sg[5].split(/[;|]/).map(t=>t.trim()).filter(Boolean))].slice(0,2)
  if(!names.length)continue
  const code=(incoming.sg[6]||'').split(/[;|]/)[0]
  for(let distance of [300,200,100,400]){
   const q=upstream(incoming,distance+tail)
   if(!q)continue
   const tile=tiles.get(cell(q.x,q.z))
   if(!tile)continue
   let elev,err=1
   nearby(q.x,q.z,t=>{
    for(const [id,X,Z,U,V,L,A,B]of t.r){
     if(id!==q.w[8])continue
     const along=max(0,min(L,(q.x-X)*U+(q.z-Z)*V))
     const gap=hypot(q.x-X-along*U,q.z-Z-along*V)
     if(gap>=err)continue
     elev=A+(B-A)*along/L;err=gap
    }
   })
   if(elev==null||elev<-.1&&elev>-5.45||result.some(r=>hypot(q.x-r.x,q.z-r.z)<46&&Math.abs(r.elev-elev)<2))continue
   const row={...q,side,names,ref,code,distance,elev,source:[x,z],exit:slip[8],tunnel:elev<=-5.45}
   tile.exitSigns.push(row);result.push(row)
   break
  }
 }
 return result
}
const compact=s=>s?.replace(/\bRoad\b/g,'Rd').replace(/\bStreet\b/g,'St').replace(/\bAvenue\b/g,'Ave').replace(/\bExpressway\b/g,'Expwy')
export function exitTile(o,overlaps){
 for(const q of o.exitSigns||[]){
  const {elev,x,z,side,h,w,u,v}=q
  if(q.tunnel){
   // No tall roadside post in a bore. Fit a low-profile illuminated
   // name strip between the clearance envelope and the ceiling.
   const cx=side*Math.max(0,w[1]*.05-3.41)
   o.labels.push({x:x-v*cx,z:z+u*cx,h,y:elev+4.974,name:compact(q.names[0]),
    sub:compact(q.names[1]),ref:q.ref,express:q.code,side,distance:q.distance,advance:true,tunnel:true})
   q.installed=true
   continue
  }
  let installed=false
  for(let extra of [1.25,2.15,3.08,4.36,5.6]){
   const edge=w[1]*.05,r=(edge+extra)*side,px=x-v*r,pz=z+u*r
   if(overlaps(w[8],px,elev,pz,.72)||inBlock(px,pz,elev))continue
   const cx=side*(edge-2.35),span=Math.abs(r-cx)+2.9
   local(x,elev,z,h,()=>{
    pole(r,3.76,0,.156,7.52,0x818989,8,.86)
    box(r,.39,0,.63,.84,.67,0x909491,true)
    box(r-side*span*.5,7.34,0,span,.32,.39,0x879699)
    box(cx,7.19,.21,5.72,2.91,.18,0x636f72,true)
    for(let a of [-2,-.6,.6,2])box(cx+a,7.19,.07,.099,2.91,.17,0x94a2a6)
   })
   o.labels.push({x:x-v*cx-u*.318,z:z+u*cx-v*.318,h,y:7.19+elev,name:compact(q.names[0]),sub:compact(q.names[1]),ref:q.ref,express:q.code,side,distance:q.distance,advance:true})
   installed=true;break
  }
  q.installed=installed
 }
}
export function badge(g,ref,x,y){
 rect(g,'#067abc',x,y,132,33)
 g.lineWidth=1.26;g.strokeStyle='#e4f6ff';g.strokeRect(x+1,y+1,130,31)
 txt(g,ref,x+48,y+17,25,'white',83,800)
 g.save();g.translate(x+96,y+2);g.strokeRect(0,1,30,27)
 g.fillStyle='white';g.beginPath()
 for(const p of [[3,24],[11,5],[13,5],[11,24],[3,24],[19,24],[17,5],[19,5],[27,24],[19,24]])g.lineTo(...p)
 g.fill();rect(g,'white',4,9,22,3);g.restore()
}
export function advanceSign(g,s){
 if(s.tunnel){
  rect(g,'#072c2a',0,0,512,128)
  rect(g,'#0b754e',3,5,506,118)
  g.save();g.scale(1,2.16)
  const left=s.side<0,x=left?24:488
  txt(g,s.name,258,s.sub?18:29,s.sub?23:29,'#fff',264,800)
  if(s.sub)txt(g,s.sub,258,42,23,'#fff',264,800)
  const a=left?83:429,b=left?450:62
  rect(g,'#f9faf3',a-40,11,80,37)
  txt(g,'EXIT '+s.ref,a,29,21,'#123c32',76,900)
  txt(g,s.distance+'m',b,29,22,'#f8fffc',98,800)
  g.translate(x,30);if(!left)g.scale(-1,1)
  g.lineWidth=5;g.strokeStyle='#fff';g.beginPath()
  g.moveTo(11,11);g.lineTo(-10,-10);g.lineTo(6,-10)
  g.moveTo(-10,-10);g.lineTo(-10,6);g.stroke();g.restore()
  return
 }
 g.save();g.scale(1,.5)
 rect(g,'#048353',0,0,512,256)
 g.lineWidth=5;g.strokeStyle='white';g.strokeRect(6,6,500,244)
 if(s.express){
  g.save();g.translate(173,17);g.scale(1.2,1.3);badge(g,s.express,0,0);g.restore()
 }
 const left=s.side<0
 const tx=left?305:209
 txt(g,s.name,tx,s.sub?90:106,s.sub?42:49,'#fff',357,700)
 if(s.sub)txt(g,s.sub,tx,139,41,'#fff',355,700)
 txt(g,'EXIT '+s.ref,tx-30,198,52,'#fff',222,800)
 g.strokeStyle='white';g.lineWidth=3;g.strokeRect(384,200,111,41)
 txt(g,s.distance+'m',440,221,31,'white',103,700)
 g.translate(left?66:446,114);if(!left)g.scale(-1,1)
 g.strokeStyle='white';g.lineWidth=15;g.beginPath();g.moveTo(34,42);g.lineTo(-28,-28)
 g.moveTo(-30,11);g.lineTo(-30,-31);g.lineTo(12,-31);g.stroke()
 g.restore()
}
