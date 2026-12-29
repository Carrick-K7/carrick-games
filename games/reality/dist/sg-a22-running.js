// The two A22 axles share the original tyre envelope. At platform distance
// the punched web, fasteners and brake shield have real depth. Each wheel
// stays in one material batch and turns around its own original axis.
import {model,bakedTriangle,patch,WHITE,T} from './geo.js'
import {bake,surface} from './render.js'
import {front,drive,tread,vents,nuts} from './sg-a22-press.js'
import {vulcanised} from './sg-rubber.js'

const {cos,sin,atan2,hypot,min,max,abs}=Math
const span=1248,edge=1024
function atlas(g){
 const material=atob(vulcanised)
 const noise=(i,j)=>{
  const k=(i&255)+256*(j&127)
  return (material.charCodeAt(k>>1)>>(4*(k%2))&15)-7.5
 }
 // The top strip unwraps around the tread twice, the centre covers the
 // sidewalls and dish. The white corner is for the machined solids.
 g.fillStyle='white';g.fillRect(0,0,edge,edge)
 const im=g.createImageData(edge,96),p=im.data
 for(let j=0;j<96;j++)for(let i=0;i<edge;i++){
  const k=4*(i+j*edge)
  const s=abs(j-48)
  const x=i+s*.32+Math.sin(j*.57)*.9
  const cut=(x+((j>>4)%2)*13)%32
  const l=(s>31?25:38)+noise(i,j)*1.1+noise(i>>2,j>>2)*.72-
   (cut<2?15:cut<4?-6:0)-(s>26&&cut<9?9:0)
  p[k]=l;p[k+1]=l+1;p[k+2]=l+4;p[k+3]=255
 }
 g.putImageData(im,0,0)
 g.save();g.translate(512,512);g.scale(edge/span,edge/span)
 const gradient=g.createRadialGradient(0,0,0,0,0,500)
 for(const [r,c] of [[0,'#d3d4cf'],[55,'#b6b6b7'],[67,'#80878c'],[100,'#afb0ad'],
  [133,'#abadac'],[145,'#cfd1ca'],[181,'#777c7c'],[187,'#aeb1af'],[222,'#b5b7b5'],
  [250,'#a9aaa4'],[272,'#73797c'],[293,'#a0a5a2'],[302,'#dde0d9'],[313,'#adafae'],
  [325,'#8d959c'],[330,'#d6d6cf'],[337,'#3c3c42'],[339,'#242528'],[346,'#111216'],
  [365,'#26262b'],[398,'#22232a'],[420,'#2e3036'],[447,'#202126'],[461,'#333439'],
  [471,'#2c2d32'],[500,'#23252a']])gradient.addColorStop(r/500,c)
 const disc=(x,y,r,col)=>{
  g.fillStyle=col;g.beginPath();g.arc(x,y,r,0,T);g.fill()
 }
 disc(0,0,510,gradient)
 for(const [x,y] of nuts){
  disc(x,y,24.5,'#535557');disc(x,y,22,'#3b4147')
 }
 for(const [x,y] of vents){
  disc(x,y,41.5,'#666a6b');disc(x,y,40,'#c4c6c1')
 }
 for(const [r,col,width]of [[359,'#3a3a41',1.5],[364,'#191a1c',2.1],[371,'#3e3d42',1.6],
  [418,'#17191d',1.7],[421,'#464549',1.7],[438,'#16171c',1.5],[457,'#1c1d21',2.2]]){
  g.strokeStyle=col;g.lineWidth=width
  g.beginPath();g.arc(0,0,r,0,T);g.stroke()
 }
 // Fine mould ribs at the shoulders, engraved load markers and a single
 // unbranded balancing spot. No downloaded sidewall graphics.
 for(let i=0;i<360;i++){
  g.rotate(T/360)
  g.fillStyle=i%3?'#2c2b30':'#39383d'
  g.fillRect(-.77,427,1.54,23)
  if(i%45===0){
   g.fillStyle='#37393f'
   g.beginPath();g.moveTo(-6,403);g.lineTo(0,414);g.lineTo(6,403);g.fill()
  }else if(i%45<21&&i%45>4){
   g.fillStyle=i%4?'#313138':'#38393e'
   g.fillRect(-1.25,381,2.5,12+i%5*3)
  }
 }
 disc(-291,-248,5.6,'#bea34d')
 g.restore()
 const plate=g.getImageData(0,96,edge,edge-192),rgba=plate.data
 for(let y=0;y<edge-192;y++)for(let x=0;x<edge;x++){
  const r=(x-512)**2+(y-416)**2
  if(r>414**2)continue
  const k=(x+y*edge)*4
  const rough=noise(x,y)*(r>278**2?.94:.59)+noise(x>>2,y>>2)*.73
  rgba[k]+=rough;rgba[k+1]+=rough;rgba[k+2]+=rough
 }
 g.putImageData(plate,0,96)
}

function axle(shape,map,detail,sides){
 const n=detail?80:40,driveAxle=shape===drive
 const point=(x,y,z,plain=false)=>[z*.001,x*.001,y*.001,plain?.017:.5+x/span,plain?.973:.5+y/span]
 const at=([r,z],a)=>point(r*cos(a),r*sin(a),z)
 function band(profile,k,l,tint=WHITE,wrapped=false){
  const p=profile[k],q=profile[k+1]
  const vertex=(ring,i)=>{
   const a=at(ring,i*T/n)
   if(wrapped){a[3]=2*i/n;a[4]=(48+.248*ring[1])/edge}
   return a
  }
  for(let i=0;i<n;i++){
   const shade=l*(.97+.025*cos(i*T*3/n))
   patch(vertex(p,i),vertex(p,i+1),vertex(q,i+1),vertex(q,i),map,tint,shade)
  }
 }
 const fan=([r,z],x,y,col,count=n,paint=false)=>{
  for(let i=0;i<count;i++){
   const vertex=k=>point(x+r*cos(k*T/count),y+r*sin(k*T/count),z,!paint)
   bakedTriangle(vertex(i),vertex(i+1),point(x,y,z,!paint),map,col,1,1,1)
  }
 }
 function web(){
  const {punch,plate}=shape
  const webDepth=punch[0][1],arc=n/10,steps=detail?4:2
  // Connect the circumference of each actual through hole to one tenth
  // of the surrounding web. The shared angular edges and both inner and
  // outer arcs land on exactly the same points as the adjacent bands.
  for(const [cx,cy] of vents){
   const theta=Math.round(atan2(cy,cx)*10/T)*T/10
   const bounds=[]
   for(let i=0;i<arc;i++)bounds.push([272,theta+T*(i-arc*.5)/n])
   for(let i=0;i<steps;i++)bounds.push([272-91*i/steps,theta+T/20])
   for(let i=0;i<arc;i++)bounds.push([181,theta+T*(arc*.5-i)/n])
   for(let i=0;i<steps;i++)bounds.push([181+91*i/steps,theta-T/20])
   const rays=bounds.map(([r,angle])=>{
    const x=r*cos(angle),y=r*sin(angle)
    const dx=x-cx,dy=y-cy,d=hypot(dx,dy)
    return [point(x,y,webDepth),...punch.map(([k,z])=>point(cx+dx*k/d,cy+dy*k/d,z))]
   })
   for(let i=0;i<rays.length;i++){
    const a=rays[i],b=rays[(i+1)%rays.length]
    patch(a[0],b[0],b[1],a[1],map,WHITE,driveAxle?.67:.96)
    patch(a[1],b[1],b[2],a[2],map,WHITE,1.17)
    patch(a[2],b[2],b[3],a[3],map,WHITE,.36)
   }
  }
  fan(plate,0,0,0x20252a)
 }
 function stud(x,y,i){
  const {hex,cap}=shape
  const pointAt=(a,r,d)=>point(x+r*cos(a),y+r*sin(a),d,true)
  for(const [j,[r,z,t,d,count,tint]] of [
   [21,cap[0]-2,21,cap[0],12,0x52565c],
   [21,cap[0],15,cap[0],12,0x898b8d],
   [hex[0],cap[0]-(detail?0:2),hex[0],cap[1]-3,6,0x898981],
   [hex[0],cap[1]-3,hex[1],cap[1],6,0xe1ded3],
   [hex[1],cap[1],8,cap[1],6,0xa6a698],
   [9,cap[1],9,cap[2],12,0x383c41]
  ].entries()){
   if(!detail&&(j<2||j===5))continue
   for(let k=0;k<count;k++){
    const a=k*T/count,b=(k+1)*T/count
    const l=.82+.18*cos(2.1+a)+.07*cos(i*.84)
    patch(pointAt(a,r,z),pointAt(b,r,z),pointAt(b,t,d),pointAt(a,t,d),map,tint,l)
   }
  }
  fan([9,detail?cap[2]:cap[1]+.1],x,y,0x525557,detail?12:6)
 }
 // Both sides have exactly the same turned section and front artwork.
 // Build the inner faces and all eighty-sided bands once. Mirror only
 // the axial coordinate, before upload, keeping corner order, UVs,
 // baked intensities and the two independent steering pivots intact.
 let opposite
 const right=model(()=>{
  // Decimate only the shallow channels when they are below a pixel.
  const tyre=detail?tread:tread.filter((v,i)=>i<4||i===5||i>=21&&i<=25||i===28||i===tread.length-1)
  for(let i=0;i<tyre.length-1;i++){
   const p=tyre[i],q=tyre[i+1],rolling=min(p[0],q[0])>480
   const shade=rolling?min(p[0],q[0])<490?.48:1:i<3?.58:1
   band(tyre,i,shade,WHITE,rolling)
  }
  const {rings}=shape
  band([tyre[0],tyre.at(-1)],0,.38)
  fan(tyre[0],0,0,0x2b2d30)
  for(let j=0;j<rings.length-1;j++){
   if(j===7)continue
   const light=[.9,1.24,.74,1.11,.93,driveAxle?.54:.84,.57,1,.74,1.04,.91,.92,.76,1.1,.68,.92,1.03,.74,1][j]
   band(rings,j,light)
  }
  fan(rings.at(-1),0,0,driveAxle?0x545a5e:0xd5d7da,n,true)
  web()
  nuts.forEach(([x,y],i)=>stud(x,y,i))
 },batch=>{
  const vertices=batch.get(map)
  opposite=new Float64Array(vertices)
  for(let i=0;i<opposite.length;i+=8)opposite[i]=-opposite[i]||0
 })
 const left=bake(new Map([[map,opposite]]))
 return sides.map(s=>s<0?left:right)
}
export function buildA22Gear(sides){
 const map=surface(edge,edge,atlas)
 const make=detail=>[front,drive].map(form=>axle(form,map,detail,sides))
 return {near:make(true),middle:make(false)}
}
