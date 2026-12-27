// Open-air railway stations. Horizontal coordinates and track offsets are
// measured from OSM. Heights match the shared 8 m guideways in sg-road.js.
// Reference photographs guide procedural architecture only. Station widths,
// staircase runs and footprint lengths are model estimates, not survey data.
// Codes / transfers: https://www.lta.gov.sg/content/ltagov/en/map/train.html
// EW27: https://journey.smrt.com.sg/journey/station_info/boon-lay/exits/
// Mall: https://jurongpoint.com/location
// Expo: https://www.fosterandpartners.com/news/singapores-new-expo-station-opens
// Roof references on Wikimedia Commons:
//   File:EW27 Boon Lay MRT station exterior 20210120 171612.jpg
//   File:EW2 Tampines MRT Station Exterior 202411 3.jpg
//   File:PE1 Cove LRT exterior.jpg
//   File:NS3 Bukit Gombak MRT station exterior 20210217 162103.jpg
import {stations,additionalTracks} from './sg-stations.js'
import {cell,tiles,nearby,db,inside,pioneerDoors,pioneerWalk} from './sg-net.js'
import {local,face,plane,wall,box,pole,WHITE,PI,C,S,clamp} from './geo.js'
import {surface,LIT} from './render.js'
import {rect,txt} from './paint.js'

const {abs,max,min,hypot,round}=Math
const warm=0xe1ded3, concrete=0xbbbbb5, light=0xe1e6e2, dark=0x33434a, glazing=0x426271
const both=[-1,1], art={}
const transfers={NS1:'EW24',EW4:'CG',EW2:'DT32',EW8:'CC9',EW21:'CC22',CG1:'DT35',NS4:'BP1',BP1:'NS4',NS9:'TE2',BP6:'DT1',STC:'NE16',PTC:'NE17'}
const colours={EW:'#008943',CG:'#008943',NS:'#d22e39',CC:'#ff9c13',DT:'#0756a1',TE:'#905636',NE:'#90388d'}
const clay=new Set('EW7 EW25 EW26 EW27 NS1 NS2 NS3 NS4 NS5 NS7 NS8 NS9 NS10 NS11 NS13 NS14'.split(' '))
const pitched=new Set('EW18 EW19 EW20 EW21 EW23 NS15 NS16'.split(' '))

// A lit wayfinding panel, with line colours kept separate at interchanges.
function nameplate(code,name,zh){
 const lines=transfers[code]?[code,transfers[code]]:[code]
 return surface(256,32,g=>{
  rect(g,'#172731',0,0,256,32)
  let x=4
  for(const k of lines){
   const bg=colours[k.slice(0,2)]||'#718189'
   g.fillStyle=bg
   g.beginPath();g.arc(x+12,16,12,PI/2,PI*1.5);g.arc(x+36,16,12,-PI/2,PI/2);g.fill()
   txt(g,k,x+24,16,16,k.startsWith('CC')?'#172731':'white',42,800)
   x+=50
  }
  const n=zh?min(56,zh.length*14):0
  txt(g,name,x+(253-n-x)/2,15,20,'#fff',245-n-x,700)
  if(n)txt(g,zh,253-n/2,16,14,'#eaf0ed',n,500)
 },2,5)
}
function materials(){
 art.letters=['A','B'].map(k=>surface(128,96,g=>{
  rect(g,'#f8c735',0,0,128,96);txt(g,'EXIT',64,21,23,'#122636');txt(g,k,64,62,62,'#122636')
 },2))
 art.mall=surface(512,64,g=>{
  rect(g,'#eae8e1',0,0,512,64)
  for(let j=0;j<=64;j+=16)rect(g,'#b4b9b8',0,j,512,1)
  txt(g,'JURONG',177,31,46,'#ae2027',187,700)
  txt(g,'POINT',350,31,46,'#202739',154,500)
 })
 art.tiles=surface(64,64,g=>{
  rect(g,'#a39f95',0,0,64,64)
  for(let i=0;i<64;i+=16)for(let j=0;j<64;j+=16)rect(g,i===0?'#b0ab9f':'#d0cabc',i,j,15,15)
 })
 // Platform screen doors, frosted glazing and safety lines.
 art.gates=surface(128,64,g=>{
  rect(g,'#596870',0,0,128,64)
  for(let j=0;j<4;j++){
   const x=j*32
   rect(g,'#c6ccca',x+1,1,30,61)
   rect(g,'#254556',x+3,4,26,43)
   rect(g,'#375766',x+4,6,23,33)
   rect(g,'#99aeb2',x+3,42,26,2)
   rect(g,'#e5b63d',x+3,35,26,2)
   if(j===1||j===2)rect(g,'#9a2023',x+7,50,18,7)
  }
 })
 art.louvres=surface(32,32,g=>{
  rect(g,'#5b676b',0,0,32,32)
  for(let j=0;j<32;j+=4)rect(g,'#a4b1b3',0,j,32,2)
 })
 art.seam=surface(64,64,g=>{
  rect(g,'#f2f1f0',0,0,64,64)
  for(let j=0;j<64;j+=8){rect(g,'#d2d5d5',j,0,2,64);rect(g,'#ffffff',j+2,0,2,64)}
  rect(g,'#c0c1c1',0,62,64,2)
 })
 art.shop=surface(128,64,g=>{
  rect(g,'#293f47',0,0,128,64)
  for(let j=0;j<4;j++){
   const x=j*32
   rect(g,'#587682',x+1,1,29,58)
   rect(g,'#6f8b91',x+2,2,27,14)
   rect(g,'#d8cec0',x+3,40,24,1)
   rect(g,'#c2cfd2',x,0,1,64)
   rect(g,'#233640',x,16,32,2)
   rect(g,'#708b8f',x+3,50,24,5)
  }
 })
}

// Clip in station coordinates. A road's swept car/bus corridor must be
// clear of all structural supports, street entrances and their landings.
function laneCheck(edges){
 return (x,z,w,d)=>{
  for(const e of edges){
   const [a,b,u,v,r]=e,X=w*.5+r,Z=d*.5+r
   if(abs(x-a)>X+abs(u)||abs(z-b)>Z+abs(v))continue
   if(abs((x-a)*v-(z-b)*u)<=X*abs(v)+Z*abs(u))return false
  }
  return true
 }
}
function setup(row){
 const [code,name,zh,x,z,a,len,tracks,exits]=row
 const lrt='PSB'.includes(code[0]), bp=code.startsWith('BP'), centre=code.endsWith('TC')
 const side=tracks[tracks.length-1]<3.5
 const edge=side?(lrt?7.2:12):tracks[tracks.length-1]+(lrt?2.28:2.89)
 const tile=tiles.get(cell(x,z))
 if(!tile)return
 const c=C(a),s=S(a),lines=[],neighbours=[]
 const coords=(u,v)=>[(u-x)*c+(v-z)*s,(v-z)*c-(u-x)*s]
 nearby(x,z,o=>{
  for(const b of o.b){
   const [u,v]=coords(b[5],b[6])
   if(abs(u)>len*.53+3||abs(v)>edge+10){
    if(!b[7]&&abs(u)<250&&abs(v)<250)neighbours.push(b)
    continue
   }
   const {type,name=''}=b.sg||{}
   if(type==='train_station'||/\b(?:MRT|LRT) Station\b/i.test(name)||
      (code==='NS16'&&type==='transportation'&&name==='Ang Mo Kio')||
      (bp&&type==='yes'&&abs(u)<11&&abs(v)<4)||
      (['SE5','PE4','PE7'].includes(code)&&abs(u)<4&&abs(v)<3))b[7]=true
   else if(!b[7])neighbours.push(b)
  }
  for(const [id,X,Z,ux,uz,l]of o.r){
   const r=db.roads[id]
   if(r[0]>6||r[3]&4)continue
   const [u,v]=coords(X+ux*l*.5,Z+uz*l*.5)
   if(abs(u)>len*.5+l*.5+26||abs(v)>edge+l*.5+56)continue
   lines.push([u,v,(ux*c+uz*s)*l*.5,(uz*c-ux*s)*l*.5,r[1]*.05+1.12])
  }
 })
 const free=laneCheck(lines)
 const doors=[]
 const intrudes=(u,v)=>neighbours.some(b=>!b[7]&&inside(b[3],x+c*u-s*v,z+s*u+c*v))
 // Use named station building entrances where mapped. Covered stairs at
 // stations straddling a road start at the nearest clear verge, on each side.
 for(const side of both){
  if(code==='STC'){
   // B is on the mall link above the street. Put the foot of its
   // stairs on the public side of the interchange hall (OSM 2402427014).
   if(side===1)doors.push({u:24.5,v:13.2,side,letter:'B'})
   continue
  }
  if(code==='EW27'&&side<0)continue
  const pioneer=code==='EW28'
  const mapped=exits.filter(p=>p[1]*side>0).sort((a,b)=>abs(a[0])-abs(b[0]))
  const preferred=mapped.map(([u,v])=>[clamp(u,-len*.5+10,len*.5-10),max(abs(v),edge+3.3)])
  if(code==='NS9'&&side===1){
   // OSM 9820210506 marks the public threshold of exit 2. The flight
   // extends east from it, clear of the temporary interchange passage.
   const [u,v]=coords(-3739.6,-9588.02)
   doors.push({u:u+9.5,v,side})
   continue
  }
  if(pioneer){
   const [u,v]=coords(...pioneerDoors[side>0?'A':'B'])
   preferred.push([u-side*6.56,abs(v)])
  }
  const add=(u,d)=>{
   const v=d*side
   if(doors.some(p=>abs(p.u-u)<21&&p.v*v>0)||!free(u,v,18.2,5.6))return false
   for(const p of [-8,0,8])if(intrudes(u+p,v))return false
   doors.push({u,v,side})
   return true
  }
  for(const [u,d]of preferred)if(add(u,d)&&code!=='EW27')break
  if(doors.some(p=>p.side===side))continue
  outer:for(let d=edge+3.45;d<=edge+47;d+=2.5){
   for(const u of (centre?[0,-9,9,-21,21]:lrt?[0,-7,7]:[-len*.18,len*.18,0,-len*.34,len*.34]))if(add(u,d))break outer
  }
 }
 const metal=clay.has(code)?0xb0543d:pitched.has(code)?0x66888d:bp?0x6897b1:lrt?0x7eb8ac:0xd3dcd9
 ;(tile.metro??=[]).push({code,x,z,a,len,tracks,lrt,bp,centre,side,edge,free,doors,metal,sign:nameplate(code,name,zh)})
}
// Match the sg-net.js subdivision and tile assignment for restored
// viaducts. Newly added segments go through the usual road clearance pass.
function restoreTracks(){
 for(const a of additionalTracks)for(let j=2;j<a.length;j+=2){
  const x=a[j-2]*.1,z=a[j-1]*.1,dx=a[j]*.1-x,dz=a[j+1]*.1-z
  const n=Math.ceil(hypot(dx,dz)/122)
  for(let k=0;k<n;k++){
   const tile=tiles.get(cell(x+dx*(k+.5)/n,z+dz*(k+.5)/n))
   if(tile)tile.rail.push([0,x+dx*k/n,z+dz*k/n,dx/n,dz/n,j===2&&!k])
  }
 }
}
export function prepareMetro(){
 restoreTracks()
 materials()
 for(const row of stations)setup(row)
}

function panel(t,x,y,z,side,w=6.2){
 box(x,y,z,w+.12,w/8+.1,.14,0x29393c)
 wall(x,y,z+side*.084,w,w/8,side<0?PI:0,WHITE,t.sign)
}
function ribbon(x1,x2,y1,z1,y2,z2,col,tex=0,shade=1){
 face([x1,y1,z1],[x2,y1,z1],[x2,y2,z2],[x1,y2,z2],col,tex,shade,(x2-x1)/3,hypot(y2-y1,z2-z1)/2)
}
function slope(x1,y1,x2,y2,z,w,col){
 face([x1,y1,z-w*.5],[x1,y1,z+w*.5],[x2,y2,z+w*.5],[x2,y2,z-w*.5],col)
}
function roof(t,near){
 const {code,len,tracks,metal,edge,lrt,bp}=t
 const old=clay.has(code), gable=old||pitched.has(code)||code==='BP1'
 const twin=code==='NS1'||code==='EW4'
 const expo=code==='CG1', wave=code==='NS12'
 const full=!gable||twin||code==='NS16'
 const width=full?edge+(lrt?.35:1):min(edge,tracks.at(-1)+.74)
 const halves=twin?[-width/2,width/2]:[0],rad=twin?width/2:width
 const length=len-(lrt?5:4), n=max(3,round(length/(lrt?6:8.5))), low=lrt?12.48:13.33
 const colour=old?0x753c33:bp?0x396378:lrt?0x498e82:0xa9b8bd
 for(const mid of halves){
  const pts=[]
  if(gable){
   const rise=lrt?2.1:old?3.57:2.71
   pts.push([-rad,low],[-rad*.68,low+rise*.23],[0,low+rise],[rad*.68,low+rise*.23],[rad,low])
  }else{
   const div=near?12:6
   for(let i=0;i<=div;i++){
    const u=i*PI/div
    pts.push([-rad*C(u),low+(lrt?1.48:expo?4.95:3.84)*S(u)])
   }
  }
  for(let j=0;j<pts.length-1;j++){
   const [z,y]=pts[j],[w,h]=pts[j+1]
   const shade=.79+.17*(w-z)/hypot(h-y,w-z)+.13*(h-y)/hypot(h-y,w-z)
   if(!wave&&!expo)ribbon(-length/2,length/2,y,z+mid,h,w+mid,metal,near?art.seam:0,shade)
   if(near&&!wave&&!expo){
    ribbon(-length/2,length/2,y-.12,z+mid,h-.12,w+mid,old?0x734d41:0x909d9d,0,.91)
    for(let d of both)face([d*length/2,y,z+mid],[d*length/2,h,w+mid],[d*length/2,h-.34,w+mid],[d*length/2,y-.34,z+mid],colour)
   }
   if(near||wave||expo)for(let k=0;k<=n;k++){
    const u=k/n,b=(u-.5)*length
    const shape=r=>wave?.83*S(r*6*PI):expo?-1.76*(2*r-1)**2:0
    const delta=shape(u)
    if((wave||expo)&&k<n){
     const x=b+length/n,d=shape((k+1)/n)
     face([b,y+delta,z],[x,y+d,z],[x,h+d,w],[b,h+delta,w],metal,0,shade)
    }
    if(near){
     const w1=lrt||gable?.18:.53,p=lrt||gable?0:.57
     ribbon(b-w1,b+w1,y+delta+.15,z+mid+z/rad*p,h+delta+.15,w+mid+w/rad*p,old?0x96432f:light)
    }
   }
  }
  for(const d of both){
   const v=mid+d*rad
   if(!wave&&!expo)box(0,low-.12,v,length+.3,.36,.18,colour)
   if(!near)continue
   const z=mid+d*(gable&&old?rad*.59:rad-.52)
   for(let k=0;k<=n;k++){
    const x=(k/n-.5)*(length-.7)
    const top=low+(gable&&old?1.11:wave?.83*S(k/n*6*PI):expo?-1.76*(2*k/n-1)**2:.27)
    box(x,(top+9.27)*.5,z,.23,top-9.27,.26,old?0x477361:light)
    if(!gable||!old)box(x,10.1,z,.32,1.61,.36,concrete)
    if(!gable&&!lrt){
     const xb=(k/n-.5)*length,r=mid+d*(rad+.57)
     ribbon(xb-.54,xb+.54,top,r,8.34,r-d*1.32,light,0,.97)
     for(const e of both){
      const X=xb+.54*e
      face([X,top,r],[X,top,r-d*.48],[X,8.34,r-d*1.8],[X,8.34,r-d*1.32],concrete)
     }
    }
    if(!lrt&&k<n)plane(x+length/n*.5,top-.21,z,2.45,.15,0xffffdd,LIT)
   }
  }
  if(old){
   box(0,low+3.39,mid,length+.42,.32,.42,0x74332b)
   const width=rad*.58
   for(const d of both){
    const x=d*(length/2-2.6)
    box(x,11.26,mid,5.23,3.53,width*2,concrete)
    wall(x+2.64*d,11.62,mid,width*1.95,1.7,-d*PI/2,WHITE,art.louvres,1,5,1)
    wall(x+2.64*d,13.41,mid,width*1.98,1.06,-d*PI/2,glazing)
    face([x+2.64*d,13.9,mid-width],[x+2.64*d,16.57,mid],[x+2.64*d,13.9,mid+width],null,0x44616c)
   }
  }
 }
}

// Roughly 300 mm tread and 167 mm rise. The road-spanning concourse stays
// above 5.5 m. Stair runs and the lower vestibule are entirely on the verge.
function entrance(t,{u,v,side},letter){
 const {edge,metal,lrt}=t, street=v+side*2.31
 const inner=(v+edge*side)*.5, span=abs(v)-edge
 const finish=u+6, start=u-6, h=6.03
 const clr=lrt?0x69a99b:0xd4dbda
 // The upper landing begins *after* the final riser. Keep the rail
 // on its open side and both piers out of the ascending flight.
 const cut=t.code==='STC'
 box(finish+(cut?.81:0),h-.25,inner,cut?3.62:5.24,.5,span+5.05,concrete,true)
 box(finish,h+2.45,inner,5.64,.26,span+5.46,metal,true)
 for(const d of both){
  const x=finish+d*2.49
  const trim=cut&&d<0?4.48:0
  const rail=x+(trim?1.55:0),mid=inner-trim*side/2
  box(rail,h+.51,mid,.15,1.08,span+4.8-trim,light)
  wall(rail+.09*d,h+.62,mid,span+4.6-trim,.59,-d*PI/2,glazing)
  for(let j=trim/2;j<span-1+trim/2;j+=4.5)box(rail,h+1.47,v-j*side,.135,2.13,.14,light)
  if(cut)box(finish+d*1.07+.74,2.85,v,.74,5.7,1.17,concrete)
  else box(finish+d*1.69,2.85,v,.74,5.7,1.17,concrete)
  const z=v+d*2
  box(start+d*1.98,1.77,z,.16,3.54,.16,dark)
  slope(start+1,3.5,finish-1,h+2.55,z,.23,clr)
  for(let i=0;i<=5;i++)box(start+1+i*2,(3.46+h*i/5+h*i/5-.88*i/5)*.5,z,.1,3.46-.88*i/5,.1,light)
  face([start+1,1.03,z],[finish-1,h+1.03,z],[finish-1,h-.26,z],[start+1,-.15,z],clr)
  face([start+1,.92,z+.03*d],[finish-1,h+.92,z+.03*d],[finish-1,h+.24,z+.03*d],[start+1,.24,z+.03*d],glazing)
  face([start+1,1.08,z+.05*d],[finish-1,h+1.08,z+.05*d],[finish-1,h+1,z+.05*d],[start+1,1,z+.05*d],light)
  face([start+1,3.58,z],[finish-1,h+2.58,z],[finish-1,h+2.34,z],[start+1,3.34,z],dark)
 }
 for(let j=0;j<36;j++){
  const y=h*(j+1)/36
  box(start+1+(j+.5)*10/36,y-.1,v,.289,.2,4,0xd4d3cb)
 }
 slope(start+1,-.19,finish-1,h-.19,v,4.17,concrete)
 slope(start+1,3.57,finish-1,h+2.57,v,4.72,metal)
 box(start-.56,3.47,v,4.13,.24,4.72,metal,true)
 plane(start-.53,.043,v,4.62,4.67,0xc5c1b8)
 plane(start-.57,.058,v,.48,4.53,0xeab544)
 plane(start-.46,3.34,v,1.78,.16,0xffffec,LIT)
 if(letter){
  const tex=art.letters[letter==='A'?0:1]
  panel(t,start-.36,3.11,v-side*2.4,-side,4.76)
  wall(start+2.63,3.12,v-side*2.47,.91,.68,side>0?PI:0,WHITE,tex)
  if(t.code==='STC'){
   box(start-2.86,3.03,v-2.53,.19,.67,.86,dark)
   wall(start-2.97,3.03,v-2.53,.76,.57,PI/2,WHITE,tex)
  }else wall(start-2.65,3.03,v-1.75,.76,.57,PI/2,WHITE,tex)
  plane(start-1.69,.081,v,3.14,4.67,WHITE,art.tiles,1.5,2.2)
  plane(start-1.77,.09,v,.32,4.38,0xffcd48)
  for(const d of both){
   pole(start-2.35,1.68,v+d*2.17,.088,3.38,dark,8,1)
   wall(start+1.3,1.38,v+d*2.08,1.18,1.74,d<0?PI:0,WHITE,art.louvres)
  }
 }else panel(t,start-.36,3.11,street,side,4.76)
 wall(start-2.64,3.077,v,4.13,.515,PI/2,WHITE,t.sign)
}
// At Boon Lay the entrances on the north-east side face the mall. The
// covered links use the mapped frontage offsets of both buildings.
function mallFront(u,z,w){
 box(u,5.2,z,w,10.4,.35,0xd5d7d1)
 for(let j=1;j<=6;j++)box(u,4.35+j*.81,z+.19,w,.043,.066,0xa9a99e)
 wall(u,7.46,z+.241,11,1.375,0,WHITE,art.mall)
 wall(u,2.15,z+.22,w-.4,4.17,0,WHITE,art.shop,1,round(w/5),1)
 for(const d of both){
  box(u+d*3.41,2.23,z+.5,.49,4.43,.79,warm)
  box(u+d*5.3,2.3,z+.86,.31,4.6,1.49,light)
  wall(u+d*1.55,2.08,z+.3,3.01,3.91,0,0x3f5660)
  box(u+d*.24,1.26,z+.43,.052,.72,.1,light)
  box(u+d*1.55,1.31,z+.358,3.08,.086,.1,0xabc2c0)
 }
 box(u,4.5,z+.62,w,.29,1.63,0xe6e2da,true)
}
function boonLink(t,u,v,to){
 const mid=(v+to)/2,span=abs(v-to)
 if(!t.free(u,mid,7,span))return
 plane(u,.055,mid,7,span,0xbebdb2)
 plane(u,.073,mid,.43,span,0xe6b142)
 const arc=z=>4.58+Math.cos(z*PI/7)*.86
 const part=span/Math.ceil(span/5)
 for(let j=-3.5;j<3.5;j+=.875){
  const a=arc(j),b=arc(j+.875)
  slope(u+j,a,u+j+.875,b,mid,span,j===-3.5||j>2?0xb7c7c4:0x9ebfc3)
  for(let i=0;i<=span+.1;i+=part)slope(u+j,a+.06,u+j+.875,b+.06,v-i,.15,light)
 }
 for(const d of both){
  box(u+d*3.4,4.5,mid,.18,.31,span,light)
  for(let i=0;i<=span+.01;i+=part)pole(u+3.3*d,2.29,v-i,.115,4.58,light,7,1)
 }
 panel(t,u,3.93,v-.12,-1,6)
}
function concourse(t,near){
 const {len,lrt,edge,free,tracks,code}=t
 const n=max(2,round(len/(lrt?12:15)))
 const pillar=tracks.length>2?edge*.53:min(5,edge*.45)
 for(let k=0;k<n;k++){
  let x=((k+.5)/n-.5)*len
  if(code==='EW27'&&abs(x+5.3)<5)continue
  if(code==='NS9'&&abs(x+38.5)<4)x=-34.4
  for(const d of both){
   let z=pillar*d
   if(!free(x,z,1.6,1.75)){
    z=(edge-1.3)*d
    if(!free(x,z,1.6,1.75))continue
   }
   box(x,3.6,z,1.38,7.2,1.46,concrete)
   box(x,6.79,z,1.58,.82,2.63,concrete)
   if(near){
    box(x,.37,z,1.51,.74,1.6,0x8c9392)
    box(x,5.92,z,1.4,.17,1.49,0x8f9999)
   }
  }
 }
 if(!near)return
 const spacing=len/n
 for(let k=1;k<n-1;k++){
  const x=((k+.5)/n-.5)*len
  if(lrt||!free(x,0,spacing+.14,2*edge+.29))continue
  if(code==='NS9'&&abs(x+38.5)<spacing*.5+2.5){
   plane(-38.5,.082,0,8,edge*2.4,WHITE,art.tiles,4,12)
   panel(t,-38.5,3.9,-edge,-1,6.55)
   continue
  }
  if(code==='EW27'&&abs(x+5.3)<spacing*.5+3.3){
   plane(-5.3,.118,0,.36,edge*2.15,0xf1c038)
   continue
  }
  box(x,3.51,0,spacing+.01,7,2*(edge-2.16),0xa8afac)
  for(const d of both){
   const z=(edge-2.11)*d
   wall(x,2.12,z,spacing-.09,4.11,d<0?PI:0,WHITE,art.shop,1.03,3,1)
   wall(x,6.04,z,spacing-.03,1.68,d<0?PI:0,WHITE,art.louvres,1,6,1)
   for(const j of [-.45,-.15,.15,.45])box(x+spacing*j,2.33,z,.15,4.66,.26,light)
   box(x,4.64,z+.91*d,spacing,.45,2.56,warm,true)
   plane(x,4.39,z+1.3*d,2.4,.12,0xfffedc,LIT)
  }
 }
 for(const door of t.doors){
  if(code==='EW28'&&door.side>0)local(t.x,0,t.z,t.a+PI,()=>{
   const {u,v,side}=door
   entrance(t,{u:-u,v:-v,side:-side},'A')
  })
  else if(code==='EW28')entrance(t,door,'B')
  else entrance(t,door,door.letter)
 }
 if(code==='EW27'){
  plane(-5.3,.079,0,22,2*edge+4,WHITE,art.tiles,10,11)
  wall(-5.3,3.35,edge+.1,5.9,1.11,0,WHITE,art.mall)
  boonLink(t,49.1,-edge,-24.42)
  mallFront(-15.1,-15.87,10.8)
  mallFront(60.1,-24.78,12)
  plane(-23,.036,17,104,13,WHITE,art.tiles,47,6)
  plane(0,.035,-16,143,13,WHITE,art.tiles,65,6)
  for(let j=-72;j<19;j+=9){
   if(free(j,22.4,.6,.6)){
    pole(j,.44,22.4,.121,.88,0x667378,8,1)
    pole(j,.75,22.4,.125,.078,0xe2c35e,8,1)
   }
  }
  for(let j of [-52.5,6.4,51]){
   box(j,2.1,9,10,4.15,.56,dark)
   wall(j,1.88,9.3,9.6,3.67,0,WHITE,art.shop,1,2,1)
   box(j,4.45,10.63,11,.26,4.35,0xd4cdba,true)
   for(let d of both)box(j+d*4.65,2.13,12,.29,4.26,.29,light)
   panel(t,j,3.87,12.41,1,6.4)
  }
 }
}
function station(t,near){
 const {len,edge,tracks,lrt,side,code}=t
 box(0,7.72,0,len,1.3,edge*2,0xaeb3b0,true)
 const decks=[]
 if(side)for(const d of both){
  const a=tracks.at(-1)+(lrt?1.47:2.02)
  decks.push([d*(a+edge)*.5,edge-a])
 }else for(let j=1;j<tracks.length;j++){
  const a=tracks[j-1],b=tracks[j],w=b-a-(lrt?3.1:4.31)
  if(w>1)decks.push([(a+b)*.5,w])
 }
 for(const [v,w] of decks){
  box(0,8.93,v,len-.4,1.25,w,0xc1c2bb)
  if(!near)continue
  for(const d of both){
   const z=v+d*(w*.5-.16)
   if(abs(z)>edge-1)continue
   plane(0,9.57,z-d*.39,len-1,.27,0xecba43)
   wall(0,10.31,z,len-2,1.52,d<0?PI:0,WHITE,art.gates,1,round(len/4.8),1)
  }
 }
 for(const d of both){
  const z=d*edge
  box(0,8.86,z,len,.92,.28,concrete)
  if(!near)continue
  box(0,7.21,z,len,.18,.32,0x7f8d8d)
  box(0,9.43,z,len,.14,.29,light)
  box(0,9.85,z,len,.065,.063,dark)
  const ribs=round(len/2.77)
  for(let j=0;j<=ribs;j++)box((j/ribs-.5)*len,9.61,z,.065,.5,.065,dark)
  for(const p of (lrt?[0]:[-.325,0,.325]))panel(t,p*len,8.11,z+.22*d,d,lrt?5.36:6.48)
  if(t.side||code==='NS12')wall(0,10.51,z,len-.92,1.53,d<0?PI:0,WHITE,art.shop,1,round(len/4.8),1)
 }
 roof(t,near)
 concourse(t,near)
}
function pioneerLink(t){
 for(let i=1;i<pioneerWalk.length;i++){
  const [x,z]=pioneerWalk[i-1],[X,Z]=pioneerWalk[i]
  const w=hypot(X-x,Z-z),bays=Math.ceil(w/5.1)
  local(x,0,z,Math.atan2(Z-z,X-x),()=>{
   plane(w/2,.047,0,w+.69,2.64,WHITE,art.tiles,w/2.46,1.1)
   plane(w/2,.054,.14,w+.15,.215,0xd89b36)
   box(w/2,3.2,0,w+.67,.174,3.01,0xb5c5ca,true)
   for(const d of both)box(w/2,3.09,1.49*d,w+.63,.22,.076,0x355967)
   for(let j=0;j<bays;j++){
    const a=(j+.5)*w/bays
    box(a,3.01,0,.148,.175,2.88,light)
    plane(a-.34,3.06,.12,.13,1.83,0xfff5cf,LIT)
    if(i>=4||i===2&&abs(a-w*.45)<3.36)continue
    box(a,1.51,-1.13,.122,3.02,.145,dark)
    box(a,.264,-1.13,.185,.51,.207,light)
   }
  })
 }
 // Keep the opening to the cycle track free of posts.
 local(-13633,0,1395.62,-.1135,()=>{
  for(const d of both)for(let i=0;i<8;i++)plane(d*2.15,.058,(i-3.5)*.29,.46,.145,0xe8e5d7)
 })
 local(-13652,0,1396.36,0,()=>{
  panel(t,0,2.76,-1.48,-1,5.62)
  wall(3.37,2.77,-1.46,.89,.69,PI,WHITE,art.letters[0])
 })
}
export function metroTile(o,near){
 if(!o.metro)return
 for(const t of o.metro){
  local(t.x,0,t.z,t.a,()=>station(t,near))
  if(near&&t.code==='EW28')pioneerLink(t)
 }
}
