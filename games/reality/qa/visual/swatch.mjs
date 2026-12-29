// Controlled QA stage. A fixed key and fill are baked into the same vertex
// layout as the game. Use the installed texture pair, not an RGB substitute.
import {model,bakedTriangle,wall,plane,WHITE} from '../../dist/geo.js'
import {init,view,upload,resize,draw,startFrame,finish as present,LIT,materials,software,surface} from '../../dist/render.js'
import {finish,prepareLift} from '../../dist/sg-lift-art.js'
import {stock,makeWindow} from '../../dist/sg-tailor-art.js'

export const catalogue=['tile','plaster','steel','brass','walnut','twill','mat','glass']
export const distances=[.5,1,3,10,30,100]
export const shapes=['sphere','face','barrel','block','ramp']
const {sin,cos,hypot,PI,max,min,atan2}=Math
const unit=a=>{const d=hypot(...a);return a.map(t=>t/d)}
const key=unit([-.56,.78,.51])
const shade=n=>.43+.56*max(0,n.reduce((v,x,i)=>v+x*key[i],0))+.09*max(0,n[0])
const radius=.383
const centers=shapes.map((_,i)=>(i-2)*1.08)
const midpoint=.392
export function views(){
 const rows=[]
 for(const kind of catalogue)for(const light of [0,2]){
  for(const d of kind==='steel'?distances:[3]){
   // Distance measured along the ground to the front datum Z=0.
   // Close-up cameras inspect one object. All other views show the row.
   const indices=d<3?[0,1,2,3,4]:[2]
   for(const j of indices){
    const name=[kind,d<3?shapes[j]:'row',String(d).replace('.','_'),light].join('-')
    // atan2 differs by one ULP at 100 m between Chrome/Windows and Node/Linux.
    // Store the same pose on both hosts before sending it to the renderer.
    const pitch=+atan2(.316,d+.32).toFixed(14)
    rows.push({name,kind,d,light,cam:[centers[j],midpoint+.316,d,0,pitch,light,1.039,0]})
   }
  }
 }
 return rows
}

function build(tex){
 let triangles=0
 const vertex=(index,p,n,u,v)=>[[p[0]+centers[index],midpoint+p[1],p[2]-radius,u,v],shade(n)]
 function tri([a,l],[b,m],[c,n]){
  bakedTriangle(a,b,c,tex,WHITE,l,m,n);triangles++
 }
 function grid(I,J,point,poles=false){
  for(let j=0;j<J;j++)for(let i=0;i<I;i++){
   const a=point(i/I,j/J),b=point((i+1)/I,j/J)
   const c=point((i+1)/I,(j+1)/J),d=point(i/I,(j+1)/J)
   if(!poles||j>0)tri(a,b,c)
   if(!poles||j<J-1)tri(a,c,d)
  }
 }
 const shell=model(()=>{
  grid(64,32,(u,v)=>{
   const a=2*PI*(u-.5),b=PI*(.5-v)
   const n=[sin(a)*cos(b),sin(b),cos(a)*cos(b)]
   return vertex(0,n.map(q=>radius*q),n,u*3,v)
  },true)
  grid(1,1,(u,v)=>vertex(1,[(2*u-1)*radius,(1-2*v)*radius,radius],[0,0,1],u,v))
  const cyl=(u,v)=>{
   const t=2*PI*(u-.5),n=[sin(t),0,cos(t)]
   return vertex(2,[n[0]*radius,(1-2*v)*radius,n[2]*radius],n,u*3,v)
  }
  grid(64,1,cyl)
  for(const side of [1,-1]){
   const point=(a,r)=>vertex(2,[r*sin(a),side*radius,r*cos(a)],[0,side,0],
    .5+.5*r*sin(a)/radius,.5+.5*r*cos(a)/radius)
   for(let k=0;k<64;k++)tri(point(0,0),point(k*PI/32,radius),point((k+side)*PI/32,radius))
  }
  // Six patches over the same rounded cuboid. Each of the 34 mm fillets
  // continues around the corner; the central panels have no subdivisions.
  const size=.338,inner=size-.034,breaks=[]
  for(let i=0;i<=6;i++)breaks.push(-size+i*(size-inner)/6)
  breaks.push(...breaks.slice().reverse().map(v=>-v))
  const sub=breaks.length-1
  const rotate=([x,y,z])=>[x*cos(.24)+z*sin(.24),y,z*cos(.24)-x*sin(.24)]
  for(let axis=0;axis<3;axis++)for(const k of [1,-1])grid(sub,sub,(u,v)=>{
   const p=[]
   p[axis]=size*k
   p[(axis+1)%3]=breaks[Math.round(sub*u)]*k
   p[(axis+2)%3]=breaks[Math.round(sub*(1-v))]
   const q=p.map(t=>min(inner,max(-inner,t))),n=unit(p.map((t,j)=>t-q[j]))
   const world=rotate(q.map((t,i)=>t+.034*n[i]))
   world[1]-=radius-size
   world[2]-=.027
   return vertex(3,world,rotate(n),.5+k*p[(axis+1)%3]/(2*size),.5-p[(axis+2)%3]/(2*size))
  })
  const t=PI/3
  grid(1,1,(u,v)=>vertex(4,[(2*u-1)*radius,radius*((1-2*v)*cos(t)-.5),(2*v-1)*sin(t)*radius],
   [0,sin(t),cos(t)],u,v))
 })
 return {shell,triangles}
}
export async function makeRig(width,height){
 await init()
 resize(width,height)
 prepareLift()
 makeWindow()
 const maps=[finish.tile,finish.walls[1],finish.steel[0],stock.metal,stock.walnut,stock.twill,stock.mat,stock.glass]
 const table=Object.fromEntries(catalogue.map((kind,i)=>{
  const index=maps[i],m=materials[index]
  if(!m?.c)throw Error('No map '+kind)
  const {shell,triangles}=build(index)
  return [kind,{shell,triangles,meta:[m.c.width,m.c.height,m.mips,m.flags,!!m.night]}]
 }))
 // A neutral sweep behind the samples plus a fixed contact gradient
 // under each. The stripe is a check for glass coverage and refraction.
 const background=surface(512,512,g=>{
  const glow=g.createRadialGradient(271,325,14,271,325,258)
  glow.addColorStop(0,'#899196');glow.addColorStop(.49,'#616c73');glow.addColorStop(1,'#353e44')
  g.fillStyle=glow;g.fillRect(0,0,512,512)
  g.fillStyle='#a3aaab';g.fillRect(0,347,512,3)
 },2)
 const pads=centers.map((x,i)=>surface(256,256,g=>{
  const img=g.createImageData(256,256)
  for(let r=0;r<256;r++)for(let k=0;k<256;k++){
   const a=k/128-1,b=r/128-1
   const e=i===0?hypot(a,b):i===2?max(0,hypot(a,b)-.71):
    i===3?max(0,max(Math.abs(.971*a-.238*b),Math.abs(.238*a+.971*b))-.63):
    hypot(max(0,Math.abs(a)-.74),b-(i===4?.641:.744))
   const t=105-76*Math.exp(-(e*e)*(i===0?9:72))-17*Math.exp(-3*((a-.21)**2+(b+.18)**2))
   img.data.set([t-6,t+1,t+5,255],4*(256*r+k))
  }
  g.putImageData(img,0,0)
 },2))
 const room=model(()=>{
  wall(0,1,-1.731,520,220,0,0x353e44,LIT)
  wall(0,2.18,-1.71,13.8,10,0,WHITE,background)
  plane(0,-.003,47,520,170,0x636a6e,LIT)
  for(const [i,x]of centers.entries())plane(x,midpoint-radius,-radius,1.028,1.028,WHITE,pads[i])
 })
 upload(new Uint8Array(4096*4096))
 return ({kind,cam})=>{
  const {shell,triangles,meta}=table[kind]
  startFrame(cam)
  draw(room);draw(shell)
  present()
  return {view,software,triangles,meta}
 }
}
