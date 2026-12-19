import {arcWalk} from './sg-arc.js'
import {apronGap} from './sg-kerbs.js'
import {db,nearRoad,inBlock,nearby} from './sg-net.js'
import {face,box,pole,wall,plane,local,patch,WHITE,PI,C,S,clamp} from './geo.js'
import {surface,LIT} from './render.js'
import {rect,txt,mats} from './paint.js'
const {min,max,abs,round,hypot,atan2}=Math
const line=0xf4f2df,yellow=0xf9c535,silver=0xacbabd,steel=0x66757a
const arrows={},circles={}
let stop,giveway,bus,asphalt,curb,grate
function polygon(g,c,...p){
 g.fillStyle=c;g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();g.fill()
}
function circle(g,r,c){g.fillStyle=c;g.beginPath();g.arc(64,64,r,0,2*PI);g.fill()}
const boardSites=new Set()
export function prepareRoad(){
 const seen=new Map()
 for(const w of db.roads){
  const t=w.sg||[]
  if(!t[5]||w[7]<28||w[3]&4)continue
  const [x,z]=w[5],label=t[5].split(/[;|]/)[0],list=seen.get(label)||[]
  if(list.some(([u,v])=>hypot(u-x,v-z)<54))continue
  list.push([x,z]);seen.set(label,list);boardSites.add(w[8])
 }
 for(const sp of new Set(db.roads.map(w=>w.sg?.[0]).filter(v=>v>0&&v<=100))){
  circles[sp]=surface(128,128,g=>{
   circle(g,63,'#fff');circle(g,61,'#ca2727');circle(g,49,'#fffdf1')
   txt(g,sp,64,66,60,'#10181a',80,800)
  },2)
 }
 stop=surface(128,128,g=>{
  for(const r of [63,57]){
   let p=[]
   for(let j=0;j<8;j++){const a=(j+.5)*PI/4;p.push(64+r*C(a),64+r*S(a))}
   polygon(g,r===63?'#fff':'#c82625',...p)
  }
  txt(g,'STOP',64,65,41,'white',105,800)
 },2)
 giveway=surface(128,128,g=>{
  polygon(g,'#ce2828',0,8,128,8,64,123);polygon(g,'#fff',18,19,110,19,64,100)
  txt(g,'GIVE',64,37,23,'#1d2223');txt(g,'WAY',64,58,23,'#1d2223')
 },2)
 for(let k=1;k<=7;k++)arrows[k]=surface(128,256,g=>{
  const c='#fcf9eb'
  rect(g,c,56,k&2?47:127,16,k&2?200:120)
  if(k&2)polygon(g,c,64,3,39,75,64,57,89,75)
  for(let d of [-1,1])if(k&(d===1?4:1)){
   g.save();g.translate(64,136);g.scale(d,1)
   polygon(g,c,-8,8,-8,-10,23,-53,15,-65,61,-79,45,-22,35,-38,8,3,8,8);g.restore()
  }
 })
 bus=surface(256,256,g=>{
  g.save();g.scale(1,1.88);txt(g,'BUS',128,69,120,'#ffe25a',233,800);g.restore()
 })
 grate=surface(64,256,g=>{
  rect(g,'#807f73',0,0,64,256)
  rect(g,'#343938',6,2,52,252)
  for(let i=6;i<253;i+=13)rect(g,'#696f6c',6,i,52,5)
  rect(g,'#898f8c',28,1,5,254)
 })
 curb=surface(128,16,g=>{rect(g,'#363d40',0,0,128,16);rect(g,'#dddccf',0,0,64,16)})
 asphalt=surface(256,512,g=>{
  let seed=4756
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const im=g.createImageData(256,512)
  for(let i=0;i<256*512;i++){
   let x=(i%256)/256
   let c=90+(rand()+rand()-1)*24+6*C(4*PI*x)+3*S(6*PI*x)+2*C(12*PI*x)
   im.data.set([c,c+4,c+8,255],i*4)
  }
  g.putImageData(im,0,0)
  for(let i=0;i<175;i++)rect(g,rand()<.5?'#1519200b':'#dce1e009',rand()*256,rand()*512,rand()*2.3,rand()*130)
 },1)
}
const joint=(x,z)=>db.joints.get(round(x*10)+1e6*round(z*10))
const compact=s=>s.replace(/\bRoad\b/g,'Rd').replace(/\bAvenue\b/g,'Ave').replace(/\bStreet\b/g,'St').replace(/\bBoulevard\b/g,'Blvd').replace(/\bExpressway\b/g,'Expwy')
function crossingWidth(con,id){
 if(!con||con.length<3)return 0
 let r=0
 for(let i of con)if(i!==id)r=max(r,db.roads[i][1]*.05)
 return r
}
// A short-lived spatial index of neighboring paved ribbons. Entire ramps may
// share pavement for tens of metres before their mapped centerlines separate.
export function edgeIndex(o,radius=1){
 const grid=new Map(),code=(i,j)=>i+j*65536,size=16
 nearby(o.x,o.z,t=>{
  for(const s of t.r){
   const [id,x,z,u,v,len]=s,w=db.roads[id]
   if(w[0]>6||s[6]<0||s[7]<0)continue
   const r=w[1]*.05+1.45,xx=x+u*len,zz=z+v*len
   const i0=Math.floor((min(x,xx)-r)/size),j0=Math.floor((min(z,zz)-r)/size)
   const i1=Math.floor((max(x,xx)+r)/size),j1=Math.floor((max(z,zz)+r)/size)
   for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
    const k=code(i,j)
    let g=grid.get(k)
    if(!g)grid.set(k,g=[])
    g.push(s)
   }
  }
 },radius)
 function overlaps(id,x,y,z,margin=.15,top=y){
  const list=grid.get(code(Math.floor(x/size),Math.floor(z/size)))
  if(!list)return false
  for(const s of list){
   if(s[0]===id)continue
   const t=(x-s[1])*s[3]+(z-s[2])*s[4]
   const a=clamp(t,0,s[5])
   const elevation=s[6]+(s[7]-s[6])*a/s[5]
   if(elevation>top+1.2||elevation<y-1.2)continue
   const r=db.roads[s[0]][1]*.05+margin
   if((x-s[1]-a*s[3])**2+(z-s[2]-a*s[4])**2<r*r)return true
  }
  return false
 }
 overlaps.cells=grid
 overlaps.size=size
 return overlaps
}
export function roadStrip(s,detail,signs,tree,overlaps){
 const [id,x,z,u,v,len,sy,ey,start,m0=0,m1=0]=s,way=db.roads[id]
 const [kind,width,n,flags,name]=way,t=way.sg||[],one=flags&1
 if(!detail&&kind>4)return
 const w=width*.05,h=.038+(7-kind)*.002,ped=kind===7,bridge=sy+ey>.07,lane=2*w/n
 const end=start+len,total=way[7],H=atan2(u,-v)
 function p(a,r,y){
  const bend=a<=0?m0:a>=len?m1:(m0*(len-a)+m1*a)/len
  const f=a+clamp(r*bend,-len*.48,len*.48)
  return [x+u*f-v*r,y+sy+(ey-sy)*clamp(a/len,0,1),z+v*f+u*r]
 }
 function strip(r,b,a,d,y,c,tex=0,xr=1,yr=1){
  if(d>a)face(p(a,r,y),p(a,b,y),p(d,b,y),p(d,r,y),c,tex,1,xr,yr)
 }
 function repeat(r,b,y,c,tex,U,V){
  const pt=(a,d)=>[...p(a,d,y),(d-r)/U,(a+start)/V]
  patch(pt(0,r),pt(0,b),pt(len,b),pt(len,r),tex,c)
 }
 function side(r,b,a,d,y,top,c,tex=0){
  if(d>a)face(p(a,r,y),p(d,r,y),p(d,b,top),p(a,b,top),c,tex,1,(d-a)/1.62,1)
 }
 if(!detail){strip(-w,w,-.28,len+.28,h,ped?0xc7b38b:0x555e65);return}
 const from=joint(x,z),to=joint(x+u*len,z+v*len)
 const a=crossingWidth(from,id),b=crossingWidth(to,id)
 const pad=ped?.08:flags&8?.15:.32
 strip(-w,w,-pad,len+pad,h-.004,ped?0xb6aaa0:0x595d64)
 const paved=ped||['paving_stones','sett','cobblestone'].includes(t[9])
 repeat(-w,w,h,paved?0xf8e7d2:t[9]==='concrete'?0xfff7e9:WHITE,paved?mats.pave:t[9]==='concrete'?mats.road:asphalt,paved?3.2:lane,8)
 if(ped)return
 const startMark=min(len,a+.04),stopMark=max(0,len-b-.04)
 const nf=one?n:t[15]||Math.ceil(n/2)
 const edge=(r,wid,c)=>strip(r-wid,r+wid,startMark,stopMark,h+.011,c)
 for(const d of [-1,1]){
  const r=d*w
  const ranges=[]
  let begin=null
  const slices=Math.max(1,Math.ceil(len/2.7))
  for(let i=0;i<=slices;i++){
   const t=min(len,(i+.5)*len/slices)
   const [cx,cy,cz]=p(t,r+d*.43,0)
   const ok=i<slices&&!overlaps(id,cx,cy-(bridge?3.25:0),cz,.78,cy)&&!apronGap(...p(t,r+d*.48,0))
   if(ok&&begin==null)begin=i*len/slices
   if(!ok&&begin!=null){ranges.push([begin,i*len/slices]);begin=null}
  }
  if(bridge&&d<0&&sy>2.3&&start%34<len&&!overlaps(id,x,0,z,1.21,sy-1.4))box(x,sy/2-.4,z,1.61,sy,1.79,0x828a8a)
  for(const [lo,hi] of ranges){
   if(bridge){
    strip(r,r+d*.55,lo,hi,h-.02,0xa4a69f)
    side(r+d*.39,r+d*.39,lo,hi,-.79,.89,0x939f9e)
    side(r+d*.39,r+d*.39,lo,hi,.83,.92,silver)
    strip(r+d*.23,r+d*.49,lo,hi,.92,0xced0c8)
   }else if(kind<=5&&!(flags&4)){
    const curbStart=max(lo,a?min(a+.65,len):0),curbEnd=min(hi,b?max(0,len-b-.65):len)
    const walk=t[d<0?22:23]||t[10]
    const sidewalk=kind>1&&!(flags&8)&&!['no','none','separate',d<0?'right':'left'].includes(walk)
    strip(r,r+d*(sidewalk?1.85:.44),curbStart,curbEnd,h-.012,0xa7a79a)
    if(kind>1&&!(flags&8)&&curbEnd-curbStart>.14){
     const edge=r+d*.24
     if(!sidewalk){
      strip(r,edge,curbStart,curbEnd,h+.079,0xb7b4a6)
      side(r,r,curbStart,curbEnd,h-.02,h+.079,WHITE,kind<5?curb:0)
      side(edge,edge,curbStart,curbEnd,-.02,h+.08,0x8b9088)
     }
     if(kind<5)strip(r+d*.295,r+d*.59,curbStart,curbEnd,h+(sidewalk?.096:.025),WHITE,grate,1,(curbEnd-curbStart)/1.78)
    }
    if(sidewalk){
     strip(r,r+d*1.8,curbStart,curbEnd,h+.092,0xf7f3ee,mats.pave,.69,(curbEnd-curbStart)/2.6)
     side(r,r,curbStart,curbEnd,h-.02,h+.092,WHITE,kind<5?curb:0)
    }else if(kind<2||flags&8){
     side(r+d*.48,r+d*.48,curbStart,curbEnd,.49,.76,0xabb6b6)
     strip(r+d*.43,r+d*.55,curbStart,curbEnd,.76,0xd0d6d5)
     for(let i=3-start%3;i<len&&i<curbEnd;i+=3)if(i>=curbStart){
      const [cx,cy,cz]=p(i,r+d*.49,.4);box(cx,cy,cz,.08,.76,.078,steel)
     }
    }
   }
   if(kind<6&&t[24]!=='no'){
    const parking=t[d<0?25:26]
    const sideLine=(offset,width,col)=>strip(r-d*offset-width,r-d*offset+width,max(lo,startMark),min(hi,stopMark),h+.011,col)
    if(kind<3||bridge||flags&8)sideLine(.21,.072,line)
    else if(!parking&&kind<5)sideLine(.2,.053,yellow)
   }
  }
 }
 if(kind>5)return
 if(t[24]!=='no')for(let i=1;i<n;i++){
  const r=-w+lane*i,ctr=!one&&i===nf
  const left=i===1&&(t[20]==='lane'||t[3]==='1'||t[3]==='2'||t[3]?.startsWith('designated'))
  const right=i===n-1&&!one&&(t[21]==='lane'||t[4]?.startsWith('designated'))
  if((left||right)&&!ctr){
   edge(r,.12,yellow)
   if(t[19]?.includes('23:00'))edge(r+(left?.205:-.205),.076,0xde3425)
   for(let k=18-start%74;k<len;k+=74)if(k>startMark+2&&k<stopMark-2){
    const [cx,cy,cz]=p(k,r+(left?-.5:.5)*lane,h+.016)
    plane(cx,cy,cz,min(2.1,lane*.77),3.66,WHITE,bus,1,1,H+(left?0:PI))
   }
  }else if(ctr){
   edge(r,.06,line)
   if(kind<4&&n>=4)edge(r+.18,.054,line)
  }else{
   for(let k=Math.ceil((start-3)/6)*6-start;k<stopMark;k+=6)strip(r-.064,r+.064,max(startMark,k),min(stopMark,k+2.95),h+.012,line)
  }
 }
 // Approach arrows follow the original direction of each OSM turn:lanes tag.
 for(const d of [1,-1]){
  if(d<0&&one)break
  const turns=t[d>0?1:2]
  if(!turns)continue
  const dest=d>0?way[5].slice(-2):way[5].slice(0,2)
  const stopDist=crossingWidth(joint(...dest),id)
  for(let at=stopDist+min(12,max(4,(total-stopDist)*.54));at<min(total,stopDist+85);at+=36){
   const j=(d===1?total-at:at)-start
   if(j<0||j>=len||total<6)continue
   turns.split('|').slice(0,d===1?nf:n-nf).forEach((turn,i)=>{
    const k=Number(turn.includes('left'))+2*Number(turn.includes('through'))+4*Number(turn.includes('right'))
    if(!k)return
    const [cx,cy,cz]=p(j,d*((i+.5)*lane-w),h+.021)
    plane(cx,cy,cz,min(lane*.69,1.69),4.3,WHITE,arrows[k],1,1,H+(d<0?PI:0))
   })
  }
 }
 if(flags&4)return
 const marker=(d,side=1)=>p(d,-side*(w+.95),.04)
 const at=clamp(total*.25,1.5,12)-start
 if(at>=0&&at<len&&total>14){
  const joins=joint(way[5][0],way[5][1])||[]
  if(circles[t[0]]&&(!joins.some(j=>j!==id&&db.roads[j].sg?.[0]===t[0])||total>480)){
   const [xx,yy,zz]=marker(at)
   if(!overlaps(id,xx,yy,zz,.6,yy+2.8)&&!inBlock(xx,zz,yy)){
    pole(xx,yy+1.36,zz,.045,2.72,steel,6,1)
    wall(xx-u*.09,yy+2.56,zz-v*.09,.74,.74,H,WHITE,circles[t[0]])
   }
  }
  if(boardSites.has(id)&&!joins.some(j=>j!==id&&db.roads[j].sg?.[5]===t[5])){
   const [xx,yy,zz]=p(at,0,.035)
   const bits=[...new Set(t[5].split(/[;|]/).map(a=>a.trim()).filter(Boolean))].slice(0,2)
   // Check the actual span of overhead signs and the full height of their
   // uprights, including other roads passing above the mounting surface.
   if(bits.length&&![-3.3,-1.65,0,1.65,3.3].some(k=>overlaps(id,xx-v*k,yy+2.5,zz+u*k,1,yy+7.5))){
    const supports=[]
    for(const direction of [-1,1]){
     let offset=w+.41
     while(offset<=w+16&&overlaps(id,xx-v*direction*offset,yy,zz+u*direction*offset,.5,yy+7))offset+=.9
     if(offset<=w+16)supports.push(direction*offset)
    }
    if(supports.length)local(xx,yy,zz,H,()=>{
     for(const off of supports)pole(off,3.49,0,.135,6.99,steel,7,.94)
     const east=max(w,...supports),west=min(-w,...supports)
     box((east+west)*.5,6.82,0,east-west+.24,.26,.23,silver)
     box(0,6.62,.21,6.87,1.75,.16,0x165d4b)
    })
    if(supports.length)signs.push({x:xx-u*.31,z:zz-v*.31,y:yy+6.62,h:H,name:compact(bits[0]),sub:compact(bits[1]||''),ref:t[6]?.split(/[;|]/)[0],board:true,exit:!!(flags&8)})
   }
  }
 }
 if(bridge)return
 if(to&&to.length>=3&&name&&kind>0&&len>2.1){
  const cross=to.map(j=>db.roads[j]).find(w=>w[4]&&w[4]!==name&&w[0]>=1)
  if(cross&&cross[0]<=5){
   const [xx,,zz]=marker(max(.8,len-b-1.8))
   const rd=nearRoad(xx,zz)
   if(rd&&rd.d>rd.w[1]*.05+.05&&!inBlock(xx,zz)&&!overlaps(id,xx,0,zz,.44,3.1)){
    pole(xx,1.52,zz,.052,3.04,steel,6,1)
    signs.push({x:xx-u*.09,z:zz-v*.09,y:2.88,h:H,name:compact(db.names[cross[4]])})
   }
  }
 }
 const step=kind<3?23:31
 for(let along=step-((start+id)%step);along<len;along+=step){
  for(let d of [-1,1]){
   const [xx,,zz]=p(along,d*(w+2.76),0)
   const rd=nearRoad(xx,zz)
   if(!rd||rd.d<rd.w[1]*.05+1.12||inBlock(xx,zz)||overlaps(id,xx,0,zz,1.12,10))continue
   let full=false
   nearby(xx,zz,o=>{if(!full&&o.t.some(t=>abs(t[0]-xx)<10&&abs(t[1]-zz)<10))full=true})
   if(full||arcWalk(xx,zz))continue
   const m=round(abs(xx+3*zz))
   if(m%4!==0)tree(xx,zz,7.7+m%5,m%4===3&&m%11!==0?m+1:m)
   else if(t[11]!=='no'&&!overlaps(id,xx+v*d*2.03,4.2,zz-u*d*2.03,.55,8.2)){
    pole(xx,4.1,zz,.116,8.2,0x738388,6,.62)
    local(xx,0,zz,H,()=>{
     box(-d*.98,8.13,0,2,.117,.109,silver)
     box(-d*2.03,8.06,0,.87,.193,.36,steel)
     plane(-d*2.03,7.95,0,.81,.35,0xffedb8,LIT)
    })
   }
  }
 }
}
export function infrastructure(o,near,tree,overlaps){
 for(const [,x,z,dx,dz,first]of o.rail){
  const l=hypot(dx,dz)
  local(x+dx*.5,0,z+dz*.5,atan2(dz,dx),()=>{
   box(0,8,0,l+.1,1.27,4.68,0x9b9d9a,true)
   for(let d of [-1,1]){
    box(0,8.84,d*2.24,l+.13,.78,.17,0xc2c3bb)
    if(near)box(0,8.72,d*.717,l+.1,.15,.11,steel)
   }
   if(first||l>19)for(let j=-l*.5;j<l*.5;j+=33){
    if(near&&overlaps(-1,x+dx*(.5+j/l),0,z+dz*(.5+j/l),1.45))continue
    box(j,3.7,0,1.28,7.45,1.53,0x999e99)
    box(j,7.01,0,1.65,.82,3.98,0xa1a4a1)
   }
  })
 }
 if(!near)return
 for(const [kind,x,z,dx,dz,first]of o.f){
  if(kind===2&&(arcWalk(x+dx*.5,z+dz*.5)||Math.hypot(x+dx*.5+15529.7,z+dz*.5-231.4)<1.2))continue
  const l=hypot(dx,dz)
  if(l<.09)continue
  local(x+dx*.5,0,z+dz*.5,atan2(dz,dx),()=>{
   if(kind===3){
    box(0,5.44,0,l+.14,.39,2.6,0xbcb9ac,true)
    for(let d of [-1,1]){
     box(0,6.68,d*1.22,l+.13,.086,.08,steel)
     box(0,5.86,d*1.22,l+.13,.36,.08,silver)
     for(let j=-l/2;j<l/2;j+=1.8)box(j,6.21,d*1.22,.052,1.08,.053,silver)
    }
    if((first||l>19)&&!overlaps(-1,x+dx*.5,0,z+dz*.5,1.06))box(0,2.62,0,.52,5.3,1.76,0xb1aea3)
    return
   }
   plane(0,kind===1?.028:.024,0,l+.15,kind===1?2.08:1.82,kind===1?0xa75245:WHITE,kind===1?0:mats.pave,l/3.36,.63)
   if(kind===2){
    // Covered walkways stop at the kerb. Avoid a three-metre roof and
    // its columns crossing an intersecting bus lane.
    const n=Math.ceil(l/1.3)
    let start=0
    for(let i=0;i<=n;i++){
     const f=(i+.5)/n
     if(i<n&&!overlaps(-1,x+dx*f,0,z+dz*f,1.51))continue
     if(i>start){
      const a=l*(start/n-.5),b=l*(i/n-.5)
      box((a+b)/2,3.12,0,b-a+.04,.132,2.53,0x96a8ae,true)
      for(let j=a+.16;j<b;j+=4.5)box(j,1.55,.99,.089,3.09,.089,0x768488)
     }
     start=i+1
    }
   }
  })
 }
 for(const [x,z,k,ref,type]of o.d){
  if((k==='tree'||k==='street_lamp')&&overlaps(-1,x,0,z,k==='tree'?.55:.28))continue
  if(k==='tree'){if(arcWalk(x,z))continue;tree(x,z,6.8+abs(round(x+z))%5,abs(round(x-2*z)));continue}
  if(k==='street_lamp'){pole(x,3.76,z,.103,7.52,steel,6,.6);plane(x,7.5,z,.45,.78,0xffedbc,LIT);continue}
  if(!['crossing','stop','give_way','motorway_junction'].includes(k))continue
  const a=nearRoad(x,z,1)
  if(!a||a.d>4.8||a.w[0]>6||a.w[3]&4)continue
  const w=a.w[1]*.05
  local(a.x,a.elev,a.z,a.h,()=>{
   if(k==='crossing'){
    if(type==='zebra'){
     for(let j=-w+.39;j<w-.18;j+=.93)plane(j,.087,0,.47,3.2,line)
     for(let s of [-1,1]){
      if(overlaps(a.s[0],a.x-a.v*s*(w+.36),a.elev,a.z+a.u*s*(w+.36),.18))continue
      for(let j=0;j<6;j++)pole(s*(w+.36),.22+j*.43,0,.069,.44,j%2?0xf7f5e8:0x243034,6,1)
      box(s*(w+.36),2.67,0,.246,.28,.246,0xffb832)
     }
    }else{
     for(let d of [-1,1]){
      for(let j=-w+.29;j<w-.19;j+=.86)plane(j,.085,1.62*d,.45,.141,line)
      if(d===1||!(a.w[3]&1)){
       const r=a.w[3]&1?w*2:w
       plane((r*.5-w)*d,.084,2.98*d,r-.15,.29,line)
      }
     }
    }
    return
   }
   if(k==='motorway_junction'&&ref){
    pole(-w-1,1.8,0,.068,3.6,steel,6,1)
    o.labels.push({x:a.x+a.v*(w+1.0)-a.u*.09,z:a.z-a.u*(w+1.0)-a.v*.09,h:a.h,y:3.47,name:'EXIT  '+ref,exit:true})
    return
   }
   if(k==='stop'||k==='give_way'){
    pole(-w-.48,1.24,0,.044,2.48,steel,6,1)
    wall(-w-.48,2.44,.06,.77,.77,0,WHITE,k==='stop'?stop:giveway)
    if(k==='stop')plane(a.w[3]&1?0:-w*.5,.087,0,(a.w[3]&1?2:1)*w-.12,.29,line)
   }
  })
 }
}

