// 3B – retain the building's street footprint, insert one actual display
// behind the existing sign, folding walls and structure into the jambs.
import {PI,T,S,C,WHITE,face,bakedTriangle,wall,patch,plane,zone,screened} from './geo.js'
import {LIT,software} from './render.js'
import {kitchen as m,bay,span,back,deck,head,breads,trays,prepareKitchen} from './cloud-oven-art.js'
import {pastries} from './cloud-pastries.js'

const {floor,max}=Math
const copper=0xe5a354,ink=0x302825,dark=0x202425,limestone=0xd6b693
const fasciaHeight=3.88

// Register the solid undersides actually built, including their draw cells.
// A stair gap, a missing cell or a camera near deck level keeps all detail.
const soffits=[]
export function registerSoffit(cell,l,t,r,b,height){
 soffits.push({cell,l,t,r,b,height})
 soffits.sort((a,b)=>a.t-b.t)
}
export function deckCover(q,panels=soffits){
 return ([x,y,z],visible)=>{
  if(y>q.y-3)return false
  // Project the whole padded box of the reveal, trays and rear counter.
  // The extrema of this perspective projection occur at box corners.
  const plane=q.y-1.21,near=(plane-y)/(q.y-y),far=(plane-y)/(q.y+4-y)
  const min=(v,w)=>v+(w-v)*(w<v?near:far)-.3
  const max=(v,w)=>v+(w-v)*(w>v?near:far)+.3
  const left=min(x,q.x-6),right=max(x,q.x+6),end=max(z,q.z+1)
  let edge=min(z,q.z-5)
  for(const p of panels){
   if(p.t>edge)break
   if(p.b<=edge||p.height!==plane||p.l>left||p.r<right||!visible.includes(p.cell))continue
   edge=p.b
   if(edge>=end)return true
  }
  return false
 }
}

export function bakeryCut(id,j,mx,mz,a,shops){
 if(id!==717440131||j!==0)return
 const q=shops.find(s=>s.slug==='cloud-bread'&&s.id===id&&s.j===j)
 if(!q)return
 const x=(q.x-mx)*C(a)+(q.z-mz)*S(a)
 // The ceiling and the cap above the original 3.88 m fascia are two
 // separate joints. The glass closes behind the sign, the projecting
 // silver mullions terminate on top of it, outside the display.
 return {left:x-span-.026,right:x+span+.026,low:q.y+deck-.019,high:q.y+head+.019,cap:q.y+fasciaHeight,hidden:deckCover(q)}
}
export function openFacade({left,right,low,high},w,h,light,mat){
 // Preserve the previous world-to-atlas transform on all four strips.
 const v=(x,y)=>[x,y,0,(x+w/2)/47,(h-y)*h/(132*(h+.2))]
 const strip=(x0,x1,y0,y1)=>patch(v(x0,y1),v(x1,y1),v(x1,y0),v(x0,y0),mat,WHITE,light)
 // The software rasterizer selects a mip level per triangle.
 // Keep horizontal rows continuous above the fascia there. A cut at
 // ground level also leaves only a narrow skirt below the opening.
 // Same metres, texture coordinates and aperture on both backends.
 if(software||low<0){
  strip(-w/2,w/2,-.2,low)
  strip(-w/2,w/2,high,h)
  strip(-w/2,left,low,high)
  strip(right,w/2,low,high)
  return
 }
 // Both jambs rise from the plinth to the roof. Split the spandrel
 // and the sill only between them, on the same glass joint.
 strip(-w/2,left,-.2,h)
 strip(right,w/2,-.2,h)
 strip(left,right,-.2,low)
 strip(left,right,high,h)
}
function block(x,y,z,w,h,d,col,tex=LIT,light=1){
 const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,n=z-d/2,f=z+d/2
 wall(x,y,f,w,h,0,col,tex,light)
 wall(x,y,n,w,h,0,col,tex,light*.645)
 wall(l,y,z,d,h,PI/2,col,tex,light*.864)
 wall(r,y,z,d,h,PI/2,col,tex,light*.743)
 face([l,t,n],[r,t,n],[r,t,f],[l,t,f],col,tex,light*1.07)
 face([l,b,n],[r,b,n],[r,b,f],[l,b,f],col,tex,light*.46)
}
// Closed circular profiles. Faces carry a continuous highlight along
// the rolled rim and a warmer bounce under the shade.
function lathe(x,y,z,profile,num=24){
 for(let i=0;i<num;i++){
  const a=T*i/num,b=T*(i+1)/num
  const p=([r,h],angle)=>[x+C(angle)*r,y+h,z+S(angle)*r]
  for(let j=1;j<profile.length;j++){
   const u=profile[j-1],v=profile[j]
   const c=v[2],g=v[3]??1
   const light=!u[0]||!v[0]?g:g*(.768+.213*S(a+.83)+.226*max(0,C(a-2.498))**19)
   if(!u[0])face(p(u,a),p(v,a),p(v,b),null,c,LIT,light)
   else if(!v[0])face(p(u,a),p(u,b),p(v,b),null,c,LIT,light)
   else face(p(u,a),p(u,b),p(v,b),p(v,a),c,LIT,light)
  }
 }
}
function light(x,y,z){
 lathe(x,y,z,[
  [0,head-y,ink],[.008,head-y,ink],[.008,.322,ink],
  [.046,.319,ink],[.046,.263,copper],[.061,.255,ink],
  [.078,.237,0x30423c],[.084,.191,0x253c35],[.12,.144,0x344941],
  [.18,.076,0x385149],[.197,.038,0x263a34],
  [.2,.015,0xc38a49],[.2,.004,0xffd090,1.23],[.196,-.003,0xe9a764],
  [.183,.012,0xffda9a,1.2],[.112,.069,0xffd186,1.35],
  [.084,.072,0xffedbb,1.2],[.068,.012,0xffe8ae,1.56],
  [.05,-.018,0xffedc2,1.52],[0,-.031,0xfff6d8,1.25]
 ],28)
}
const glaze=[0xf5a23c,0xaf5621,0xffd986,0xffdf9e,0xe3af70,0x662718,0xe7993a]
const decoded=new Map()
function shape(id){
 if(!decoded.has(id)){
  const raw=Uint8Array.from(atob(pastries[breads[id]]),c=>c.charCodeAt(0))
  const b=new DataView(raw.buffer),n=b.getUint16(0,true)
  const vertices=[],triangles=[]
  for(let i=2;i<2+n*7;i+=7){
   const mm=k=>b.getInt16(i+k,true)*.0001
   vertices.push([mm(0),mm(2),mm(4),raw[i+6]/224])
  }
  for(let i=2+n*7;i<raw.length;i+=7)triangles.push([b.getUint16(i,true),b.getUint16(i+2,true),b.getUint16(i+4,true),raw[i+6]])
  decoded.set(id,{vertices,triangles})
 }
 return decoded.get(id)
}
export function bun(id,x,y,z,a,scale,gain){
 const {vertices,triangles}=shape(id),c=C(a)*scale,s=S(a)*scale
 const points=vertices.map(([u,v,w,g])=>[x+c*u-s*w,y+v*scale,z+c*w+s*u,0,0,g*gain])
 for(const [i,j,k,col] of triangles){
  const u=points[i],v=points[j],w=points[k]
  bakedTriangle(u,v,w,LIT,glaze[col],u[5],v[5],w[5])
 }
}
// Rounded rectangular brass tray. Four compound bends turn from the
// base through the lip into a narrow polished return.
function tray(x,y,z,index){
 const {kind,items}=trays[index]
 const loop=[]
 for(let j=0;j<4;j++)for(let i=0;i<=5;i++){
  const angle=(j+i/5)*PI*.5,c=C(angle),s=S(angle)
  loop.push([j===0||j===3?.368:-.368,j<2?.111:-.111,c,s])
 }
 const metal=[[.018,-.017,0x522e21],[.021,-.014,0x9c622f],[.035,.017,0xc58749],
  [.036,.025,0xffd693],[.032,.027,0xffe6b6],[.029,.025,0xf1b872],[.022,.003,0xb9753a],[.018,0,0xa26b38]]
 const point=([ox,oz,c,s],[r,h])=>[x+ox+c*r,y+h,z+oz+s*r]
 for(let i=0;i<loop.length;i++){
  const a=loop[i],b=loop[(i+1)%loop.length]
  const k=.835+.125*a[3]+.085*a[2]
  for(let j=1;j<metal.length;j++){
   const u=metal[j-1],v=metal[j]
   face(point(a,u),point(b,u),point(b,v),point(a,v),v[2],LIT,k)
  }
  face(point(a,metal[0]),point(b,metal[0]),[x,y-.017,z],null,0x5e3724,LIT)
  face(point(a,metal.at(-1)),point(b,metal.at(-1)),[x,y,z],null,0xf7e0b8,LIT)
 }
 const sheet=(u,v)=>[x+(u-.5)*.744,y+.001,z+(v-.5)*.217,((index%2)+u)/2,(floor(index/2)+v)/8]
 patch(sheet(0,0),sheet(1,0),sheet(1,1),sheet(0,1),m.liner)
 for(const it of items)bun(kind,x+it.x,y+.001,z+it.z,it.a,it.k,it.light)
 const x0=x-.129,x1=x+.129,z1=z+.195
 const h0=y+.006,h1=y+.139
 block(x,y-.008,z1-.009,.179,.018,.047,0x9b713c)
 block(x,y+.073,z1-.009,.27,.145,.015,ink)
 const uv=(X,Y,u,v)=>[X,Y,z1,(kind%2+u)*.5,(floor(kind/2)+v)*.5]
 patch(uv(x0,h1,0,0),uv(x1,h1,1,0),uv(x1,h0,1,1),uv(x0,h0,0,1),m.labels)
}
function counter(i,x){
 const w=1.957
 block(x,.266,-.664,w-.122,.129,.856,ink)
 block(x,.533,-.664,w,.481,.948,0x5f3d2c)
 const tint=[.962,1.016,.971,.934][i]
 wall(x,.535,-.185,w-.062,.421,0,WHITE,m.oak,tint,2)
 for(let i=0;i<=16;i++)block(x+(i-8)*.118,.532,-.173,.017,.418,.029,0x855234)
 block(x,.728,-.158,w,.024,.033,WHITE,m.brass)
 block(x,.772,-.673,w,.059,1.038,0xddc7a8)
 block(x,.807,-.681,w,.017,1.038,0xe3c390)
 plane(x,.8175,-.681,w,1.038,WHITE,m.quartz)
 const bracket=0x52342b
 for(let j of [-1,1]){
  const u=x+j*(w*.5-.046)
  block(u,1.098,-1.104,.029,.572,.041,bracket)
  block(u,1.098,-.606,.029,.572,.041,bracket)
  block(u,1.384,-.853,.031,.033,.544,copper)
 }
 block(x,1.099,-.855,w-.035,.042,.526,0x573c2c)
 block(x,1.129,-.855,w-.045,.022,.49,0xdcb581)
 block(x,1.092,-.585,w-.031,.023,.018,WHITE,m.brass)
 block(x,1.378,-.855,w-.035,.033,.526,0x573c2c)
 wall(x,1.37,-.583,w-.026,.014,0,0xffe5a6,LIT)
 block(x,1.353,-.853,w-.127,.019,.127,0xffe6bf)
 for(let row=0;row<2;row++)for(let j=0;j<2;j++){
  tray(x+(j-.5)*.895,row?1.157:.8345,row?-.849:-.392,i*4+row*2+j)
 }
 light(x,2.025,-.577)
}
function register(x,z){
 const nickel=0x908678,base=0x39302b
 block(x,1.166,z,.821,.059,.477,base)
 block(x,1.429,z-.132,.767,.458,.201,nickel)
 block(x,1.558,z,.791,.227,.382,ink)
 block(x,1.658,z,.83,.054,.407,0x757268)
 block(x,1.555,z+.198,.757,.124,.019,WHITE,m.brass)
 for(let j of [-1,1]){
  const a=x+j*.185
  lathe(a,1.39,z+.092,[[0,.05,ink],[.088,.047,nickel],[.079,-.022,ink],[.026,-.041,nickel],[0,-.042,0x181818]],14)
  block(a+.058,1.383,z+.215,.041,.046,.183,ink)
  for(let i=-1;i<=1;i++)wall(a+i*.079,1.568,z+.21,.042,.029,0,i?0x49352b:0xffebaf,LIT)
  lathe(a,1.1955,z+.121,[[0,0,ink],[.042,0,limestone],[.062,.09,0xfbf2dd],[0,.088,0x5e3926]],15)
 }
}
function service(){
 block(0,.303,-2.651,7.921,.204,.651,ink)
 block(0,.727,-2.663,8.12,.708,.791,0x633824)
 wall(0,.721,-2.264,8.04,.675,0,WHITE,m.oak,.866,7.0)
 for(let i=-16;i<=16;i++)wall(i*.245,.723,-2.252,.023,.657,0,0x674331,LIT)
 block(0,1.091,-2.684,8.25,.091,.895,limestone)
 block(0,1.077,-2.233,8.25,.033,.014,WHITE,m.brass)
 register(-2.48,-2.637)
 for(const side of [-1,1]){
  block(side*1.657,1.959,-3.699,1.116,1.122,.074,ink)
  wall(side*1.657,1.959,-3.655,1.049,1.046,0,WHITE,m.list)
  block(side*3.688,1.948,-3.61,1.83,1.176,.16,0x482b1f)
  for(let k=0;k<3;k++){
   const y=1.41+k*.377
   block(side*3.688,y,-3.415,1.886,.048,.418,0x75482d)
   wall(side*3.688,y-.013,-3.197,1.821,.016,0,0xffdd9e,LIT)
   for(let j=0;j<8;j++){
    const x=side*3.688+(j-3.5)*.217,h=.182+.072*(1+S(k*7+j*17+side))
    block(x,y+.024+h/2,-3.38,.17,h,.138,(k+j)%3?0xbc8854:0x714933)
    block(x,y+h+.016,-3.38,.178,.02,.151,0xe2b77f)
    wall(x,y+.061+h*.31,-3.305,.084,.11,0,j%2?0xf8d9a1:0x293b37,LIT)
   }
  }
 }
 block(0,2.055,-3.687,1.87,.872,.073,0x7d572e)
 wall(0,2.055,-3.645,1.821,.834,0,WHITE,m.emblem)
 // Centre the payment terminal under the wall plaque.
 block(-.175,1.166,-2.612,.498,.059,.411,0x393230)
 block(-.175,1.305,-2.673,.141,.283,.097,ink)
 block(-.175,1.496,-2.61,.671,.353,.064,0x252321)
 wall(-.175,1.496,-2.573,.574,.282,0,0x32423d,LIT)
 for(let i=0;i<6;i++)wall(-.175,1.568-i*.032,-2.571,i===0?.137:.454,.012,0,i?0xb9ada1:0xeec991,LIT)
 for(let i=-2;i<=2;i++)light(i*1.871,2.239,-2.186)
}
export function bakehouse(q,sill){
 prepareKitchen()
 // Even the longest city view must meet opaque returns in the building.
 zone(q.x,q.z,850)
 wall(0,(deck+head)/2,back,span*2,head-deck,0,WHITE,m.rear)
 plane(0,deck,back/2,span*2,-back,WHITE,m.floor)
 plane(0,head,back/2,span*2,-back,0x583c2a,LIT)
 for(const side of [-1,1]){
  wall(side*span,(deck+head)/2,back/2,-back,head-deck,PI/2,WHITE,m.oak,.614,4)
  block(side*(span+.024),1.49,back/2,.042,2.688,-back,ink)
 }
 block(0,head+.041,back/2,span*2+.096,.076,-back,ink)
 // Close the top of the sign box against the glass. The existing sign
 // begins 156 mm behind the display plane. The jambs cap the two ends.
 const d=q.depth-.156
 block(0,fasciaHeight-.021,-q.depth+d/2,q.w-.187,.042,d,0x483b30)
 block(0,deck-.044,back/2,span*2+.096,.081,-back,ink)
 zone(q.x,q.z,305)
 for(let j=-8;j<=8;j++)block(j*.604,head-.036,back/2,.065,.073,-back,0x965f35)
 for(let j of [-1,1]){
  const x=j*1.35
  block(x,1.258,-.522,.078,2.082,.082,0x412b22)
  block(x,1.26,-.47,.025,2.021,.024,WHITE,m.brass)
 }
 const hidden=deckCover(q)
 screened(hidden,service)
 // The compact display trays share their own culling cell.
 zone(q.x,q.z,118)
 screened(hidden,()=>{for(const [i,x]of bay.entries())counter(i,x)})
 zone(q.x,q.z,305)
 wall(0,sill*.5,.013,q.w-.16,sill,0,WHITE,m.glass,1,3)
}
