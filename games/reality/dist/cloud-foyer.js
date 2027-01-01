// The address at ground level occupies the two middle bays of block 3B.
// +X follows footprint edge 1, positive Z faces the covered pavement.
import {C,S,T,PI,WHITE,zone,face,patch,bakedTriangle,plane,wall} from './geo.js'
import {LIT} from './render.js'
import {foyer as m,prepareFoyer,host,pot,halos,half as w,rear,floorY as floor,ceilingY as top} from './cloud-foyer-art.js'
import {counter} from './cloud-counter.js'

const {abs,hypot,max,min}=Math
const ink=0x252e32,seal=0x151e24,metal=0x957750,edge=0xcdab76
const strip=0xffedc6
export const threshold={left:-w,right:w,low:-.11,high:5.045}
export function splitEntry(len,door){
 // Match the old tiled doors at the two new jambs, including their UVs.
 const p=(x,y)=>[x,y,.056,(x+len*.5)/9.46,(5.02-y)/5.08]
 for(const [l,r]of [[-len*.5,-w],[w,len*.5]]){
  patch(p(l,5.02),p(r,5.02),p(r,-.06),p(l,-.06),door,WHITE,.9)
 }
}
function block(x,y,z,b,h,d,c,t=LIT,k=1){
 const l=x-b*.5,r=x+b*.5,a=z-d*.5,f=z+d*.5
 wall(x,y,f,b,h,0,c,t,k)
 wall(x,y,a,b,h,PI,c,t,k*.74)
 wall(l,y,z,d,h,PI/2,c,t,k*.82)
 wall(r,y,z,d,h,-PI/2,c,t,k*.689)
 const cover=(v,g)=>face([l,v,a],[r,v,a],[r,v,f],[l,v,f],c,t,g)
 cover(y+h*.5,k*1.038);cover(y-h*.5,k*.59)
}
function column(x,y,z,r,h,col,steps=12){
 const p=(a,b)=>[x+C(a)*r,y+b*h,z+S(a)*r]
 for(let i=0;i<steps;i++){
  const a=i*T/steps,b=(i+1)*T/steps
  face(p(a,1),p(b,1),p(b,0),p(a,0),col,LIT,.747+.226*S(a+.798)+.194*max(0,C(a-2.188))**20)
 }
}
function shell(){
 prepareFoyer()
 const h=top-floor,y=(top+floor)/2
 // The plinth, back, ceiling and cheeks close the aperture through the
 // original block at every render distance, without moving its collider.
 block(0,floor-.11,rear/2,2*w+.03,.209,-rear+.23,ink)
 plane(0,floor,rear/2,2*w,-rear,WHITE,m.floor)
 block(0,4.883,rear/2,2*w+.08,.468,-rear+.09,0x63584d)
 plane(0,top,rear/2,2*w,-rear,0xc1afa0,LIT)
 wall(0,y,rear,2*w+.1,h+.08,0,0x422d23,LIT)
 for(const s of [-1,1]){
  wall(s*w,y,rear/2,-rear+.13,h+.08,s*PI/2,WHITE,m.walnut,.734,3)
  block(s*4.917,y,.018,.336,h+.125,.471,0x776b5a)
  wall(s*4.403,y,rear+.019,1.38,h,0,WHITE,m.walnut,.964,1)
  wall(s*3.447,y,rear+.043,.364,h,0,0xffd289,LIT)
 }
 wall(0,y,rear+.297,6.52,h,0,WHITE,m.slab)
 for(const s of [-1,1]){
  block(s*3.262,y,rear+.164,.054,h,.295,0xaa8f6d)
  wall(s*3.298,y,rear+.188,.02,h-.2,0,0xffedbb,LIT)
 }
 for(const x of [-1.63,0,1.63])wall(x,y,rear+.301,.012,h,0,0x786f5f,LIT)
 for(let j=1;j<3;j++)wall(0,floor+h*j/3,rear+.302,6.51,.01,0,0x877b69,LIT)
 block(0,.151,rear+.313,6.54,.123,.071,0x685043)
 // The mat is fixed to the same plane as the monolithic threshold.
 block(0,floor+.004,-1.033,3.297,.008,1.587,seal)
 plane(0,floor+.009,-1.033,3.238,1.546,WHITE,m.mat)
}
function numerals(){
 // Metal lettering. Sweep a rectangular profile round a pair of lobes.
 // Front, return and bevel meet the slab at their actual depths.
 const z=rear+.3015,bronze=0x62482d,xShift=-.584
 const stroke=(x,y,r,start,end)=>{
  const count=32
  const point=(u,t,d)=>[xShift+x+u*C(t),y+u*S(t),z+d]
  for(let j=0;j<count;j++){
   const a=start+(end-start)*j/count,b=start+(end-start)*(j+1)/count
   const q=(u,d,v,h,k,col)=>face(point(u,a,d),point(u,b,d),point(v,b,h),point(v,a,h),col,LIT,k)
   const light=.731+.22*S(a)+.171*C(a)+.276*max(0,C(a-2.68))**16
   q(r+.049,0,r+.049,.048,light,bronze)
   q(r-.049,0,r-.049,.048,1.37-light*.669,metal)
   q(r+.049,.048,r+.042,.056,light,edge)
   q(r-.049,.048,r-.042,.056,1,metal)
   q(r+.042,.056,r-.042,.056,.915+.19*S(a),0x49352b)
  }
  for(const t of [start,end]){
   face(point(r+.049,t,0),point(r-.049,t,0),point(r-.042,t,.056),point(r+.042,t,.056),bronze,LIT)
  }
 }
 const y=2.523
 for(const i of [-1,1]){
  stroke(-1.364,y+i*.247,.247,i===1?-PI/2:-2.73,i===1?2.73:PI/2)
  stroke(-.293,y+i*.247,.247,-PI/2,PI/2)
  block(xShift-.427,y+i*.494,z+.027,.268,.098,.054,0x4a372b)
 }
 block(xShift-.427,y,z+.027,.268,.098,.054,0x4a372b)
 block(xShift-.612,y,z+.027,.102,1.087,.054,0x4a372b)
 wall(xShift-.643,y,z+.055,.009,1.069,0,edge,LIT)
}
function doorway(){
 // Fixed sidelights and two entrance leaves on separate tracks. No
 // overlapping coplanar transparent panels or baked-in vertical mullions.
 const y=(floor+3.247)/2,h=3.247-floor,t=3.313
 for(const s of [-1,1]){
  for(let i=0;i<5;i++){
   const width=.502
   block(s*4.326,.537+i*.898,-.129,.788,.889,.782,WHITE,m.stone,.856+i*.009)
  }
  block(s*3.86,2.326,-.273,.139,4.534,1.011,ink)
  block(s*3.744,2.347,-.316,.085,4.548,1.088,WHITE,m.bronze)
  wall(s*3.806,2.397,.239,.023,4.238,0,strip,LIT)
  for(const u of [1.526,2.627,3.684])block(s*u,2.326,-.127,.069,4.49,.179,ink)
  for(const [l,r]of [[1.56,2.595],[2.65,3.657]]){
   wall(s*(l+r)/2,y,-.147,r-l,h,0,WHITE,m.glass)
   wall(s*(l+r)/2,3.911,-.147,r-l,1.23,0,WHITE,m.glass)
  }
  wall(s*.763,3.911,-.147,1.48,1.23,0,WHITE,m.glass)
  const u=s*.765
  wall(u,y,-.041,1.457,h,0,WHITE,m.glass)
  for(const v of [.026,1.499]){
   block(s*v,y,-.052,.044,h,.079,ink)
   wall(s*v,y,-.011,.008,h,0,edge,LIT)
  }
  for(const v of [.181,3.168])block(u,v,-.059,1.496,.149,.082,ink)
  // Two separated cylindrical grips, pivot collars and concealed anchors.
  for(const v of [.819,1.886])block(s*.199,v,.015,.056,.061,.167,metal)
  column(s*.199,.629,.113,.026,1.472,edge,18)
  for(const v of [.621,2.101])block(s*.199,v,.113,.045,.016,.045,ink)
  for(const [start,end,z]of [[.062,1.474,-.033],[1.569,3.633,-.132]]){
   for(let j=0;j<16;j++){
    const dx=(end-start)/16
    wall(s*(start+(j+.5)*dx),1.222,z,dx*.784,.045,0,0xadb9b6,LIT)
   }
  }
  block(s*2.59,.162,-.117,2.159,.127,.112,ink)
 }
 block(0,t,-.114,7.5,.158,.232,ink)
 block(0,3.368,.014,3.142,.172,.165,0x686056)
 block(0,3.278,.099,.28,.055,.083,seal)
 block(0,3.979,-.136,.054,1.234,.189,ink)
 block(0,4.548,-.119,7.52,.152,.214,ink)
 block(0,.05,.077,7.703,.108,.358,0x837e72)
 block(0,-.032,.078,7.711,.107,.356,0x635e53)
 for(let i=0;i<3;i++)plane(0,.105,.061+i*.044,3.125,.008,seal,LIT)
 // The ground-level pedestrian datum is -43 mm on this strip. End the
 // inlay before the adjacent 11 mm shopping terrace starts on the right.
 block(0,-.067,1.94,7.82,.045,3.38,0x3d4a4c)
 plane(0,-.043,1.94,7.82,3.38,WHITE,m.apron)
 for(const s of [-1,1]){
  plane(s*3.841,-.041,1.94,.076,3.368,0x4b4946,LIT)
  plane(s*3.778,-.041,1.94,.016,3.362,0xbba371,LIT)
 }
 plane(0,-.041,3.567,7.707,.075,0x3d4043,LIT)
 for(let i=0;i<3;i++)plane(0,-.04,3.548+.019*i,7.64,.006,0x161e23,LIT)
}
function canopy(){
 // The old silver brow remains above the new soffit and carries the two
 // tie rails. None of the supports protrudes into the pedestrian path.
 for(const s of [-1,1]){
  block(s*3.741,5.026,1.134,.191,.399,2.579,0x444642)
  block(s*4.884,4.793,1.502,.148,.271,3.794,ink)
 }
 block(0,4.775,1.497,9.82,.215,3.781,0x534332)
 block(0,4.906,1.51,9.971,.069,3.802,ink)
 block(0,4.64,1.521,9.984,.081,3.845,ink)
 block(0,4.792,3.423,9.98,.236,.064,WHITE,m.bronze)
 wall(0,4.704,3.458,9.752,.025,0,0xf8dfaa,LIT)
 for(let j=-18;j<=18;j++){
  block(j*.258,4.593,1.511,.221,.067,3.539,WHITE,m.walnut,.831+.052*C(j*8))
 }
 for(const z of [.254,2.994]){
  block(0,4.558,z,9.273,.042,.125,0x483c31)
  plane(0,4.535,z,9.132,.068,strip,LIT)
 }
 block(0,4.111,2.621,3.519,.897,.202,ink)
 wall(0,4.111,2.725,3.46,.857,0,WHITE,m.number)
 for(const s of [-1,1])wall(0,4.111+s*.444,2.73,3.488,.02,0,edge,LIT)
}
function chandelier(x,z,r,y){
 const n=72
 function loop(radius,h,t){return [x+radius*C(t),h,z+radius*S(t)]}
 for(let i=0;i<n;i++){
  const a=T*i/n,b=T*(i+1)/n,ro=r+.036,ri=r-.036,h=y+.087
  face(loop(ro,h,a),loop(ro,h,b),loop(ro,y,b),loop(ro,y,a),edge,LIT,.68+.311*C(a+.95))
  face(loop(ri,h,a),loop(ri,h,b),loop(ri,y,b),loop(ri,y,a),0x835e35,LIT,.859-.329*C(a))
  face(loop(ri,y,a),loop(ri,y,b),loop(ro,y,b),loop(ro,y,a),strip,LIT)
  face(loop(ri,h,a),loop(ri,h,b),loop(ro,h,b),loop(ro,h,a),0x928475,LIT)
 }
 for(let k=0;k<3;k++){
  const [u,,v]=loop(r,top,.56+T*k/3)
  column(u,y+.087,v,.007,top-y-.087,0x6e6251,8)
  block(u,top-.022,v,.099,.049,.094,metal)
 }
}
function ceiling(){
 for(const args of halos)chandelier(...args)
 for(const x of [-3.19,3.186])for(let j=0;j<3;j++){
  const z=-1.179-j*1.741
  plane(x,top-.013,z,.235,.235,ink,LIT)
  plane(x,top-.021,z,.142,.142,strip,LIT)
 }
 for(const s of [-1,1]){
  for(let i=0;i<17;i++)block(s*(3.531+i*.087),2.328,-5.603,.052,4.476,.137,WHITE,m.walnut,.885+.114*S(i*9))
  block(s*3.938,top-.11,-2.795,2.132,.222,5.501,0x5c4b38)
  plane(s*2.945,top-.224,-2.787,.064,5.379,strip,LIT)
 }
}
function reception(){
 const [x,z]=host
 const colours={toe:ink,foot:edge,sill:metal,body:WHITE,shadow:0x584132,light:0xffedba,lip:edge,cap:WHITE}
 for(const [name,encoded]of Object.entries(counter)){
  const s=atob(encoded)
  const word=i=>s.charCodeAt(i)|s.charCodeAt(i+1)<<8
  const mm=i=>(word(i)<<16>>16)*.0001
  const count=word(0),faces=word(2),p=[]
  for(let i=0,k=4;i<count;i++,k+=6)p.push([mm(k),mm(k+2),mm(k+4)])
  const tex=name==='body'||name==='cap'?m.stone:LIT
  for(let i=0,k=4+count*6;i<faces;i++,k+=6){
   const a=p[word(k)],b=p[word(k+2)],c=p[word(k+4)]
   const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2],r=c[0]-a[0],t=c[1]-a[1],d=c[2]-a[2]
   const nx=v*d-w*t,ny=w*r-u*d,nz=u*t-v*r
   const scale=1/hypot(nx,ny,nz)
   const lift=name==='light'?1:(name==='cap'?1.127:.952)
   const shade=lift*(.738+(.241*nz+.265*ny-.191*nx)*scale)
   const project=([u,v,w])=>[x+u,floor+v,z+w,u*.631+w*.336,(abs(ny)*scale>.65?w:-v)*.917]
   bakedTriangle(project(a),project(b),project(c),tex,colours[name],shade,shade,shade)
  }
 }
 // Two monitors anchored to the top of the counter.
 const base=floor+1.023
 // Registration plate stands on the stone top facing the entrance.
 block(x-.038,base+.013,z+.211,.58,.026,.106,metal)
 block(x-.038,base+.097,z+.211,.558,.145,.013,ink)
 wall(x-.038,base+.098,z+.219,.55,.137,0,WHITE,m.register)
 for(const offset of [-1.097,.614]){
  const u=x+offset
  block(u,base+.012,z,.257,.024,.168,ink)
  block(u,base+.14,z,.068,.263,.032,ink)
  block(u,base+.307,z+.009,.551,.312,.045,ink)
  block(u,base+.276,z+.038,.224,.151,.034,0x39444b)
  for(let j=-4;j<=4;j++)wall(u+.048*j,base+.413,z+.032,.031,.013,0,seal,LIT)
 }
}
function planter(){
 const [x,z]=pot
 const profile=[[.267,0,.6],[.267,.06,.844],[.316,.061,.91],[.398,.655,.986],[.39,.684,1],[.354,.684,.826],[.354,.607,.572]]
 for(let i=0;i<36;i++){
  const a=i*T/36,b=(i+1)*T/36
  const p=([r,h],t)=>[x+r*C(t),floor+h,z+r*S(t)]
  for(let j=1;j<profile.length;j++){
   const u=profile[j-1],v=profile[j]
   face(p(u,a),p(u,b),p(v,b),p(v,a),0xc4af8e,LIT,v[2]*(.81+.21*S(a-.42)))
  }
  face([x,floor+.61,z],p(profile.at(-1),a),p(profile.at(-1),b),null,0x3e372a,LIT)
 }
 for(let i=0;i<32;i++){
  const angle=2.39996*i,len=.486+.475*(1+S(i*153.13))*.5
  const h=1.14+.88*(1+C(i*2.884))*.5
  const green=[0x6c854d,0x346645,0x42744c,0x879352][i%4]
  const blade=(k,side)=>{
   const t=k/8,r=.118+len*t**1.31,width=side*(.008+.143*(1-t*.4)*max(0,S(PI*(t-.25)/.75))**.684)
   return [x+r*C(angle)-S(angle)*width,floor+.596+h*(1-(1-t)**2)-.485*t**5-.44*abs(width),z+r*S(angle)+C(angle)*width]
  }
  for(let k=0;k<8;k++)for(const side of [-1,1]){
   face(blade(k,0),blade(k,side),blade(k+1,side),blade(k+1,0),green,LIT,.52+k*.063+side*.117)
  }
 }
}
function bench(){
 // Upholstered two-seat bench with a rolled edge and inset bronze sleds.
 const x=4.035,z=-1.985
 for(const d of [-.77,.77]){
  for(const i of [-.272,.272])block(x+i,floor+.136,z+d,.041,.272,.044,metal)
  block(x,floor+.026,z+d,.58,.052,.044,metal)
 }
 block(x,floor+.286,z,.749,.081,1.928,ink)
 function pad(u,v,y,wide,depth,height){
  const row=(j,t)=>{
   const a=PI*.5*floorIndex(j)+PI*.5*(j%6)/5
   const sign=k=>k>0?1:-1
   const corner=PI*.5*(floorIndex(j)+.5)
   const g=.067-.023*(t===0||t===3)
   return [u+sign(C(corner))*(wide*.5-.067)+g*C(a),floor+y+[0,.026,height-.026,height][t],
    v+sign(S(corner))*(depth*.5-.067)+g*S(a)]
  }
  function floorIndex(i){return (i/6)|0}
  for(let i=0;i<24;i++){
   const j=(i+1)%24
   for(let k=0;k<3;k++)face(row(i,k),row(j,k),row(j,k+1),row(i,k+1),0x815644,LIT,[.491,.729,.868][k]+.069*C(i*T/24))
   face(row(i,3),row(j,3),[u,floor+y+height+.009,v],null,0xa3674f,LIT,.985+.069*S(i*T/24))
   face(row(j,0),row(i,0),[u,floor+y,v],null,0x412c22,LIT)
  }
 }
 for(const d of [-.49,.49]){
  pad(x-.038,z+d,.326,.758,.965,.173)
  pad(x+.383,z+d,.326,.184,.965,.634)
 }
}
export function foyer3B(x,z){
 zone(x,z,850)
 shell()
 zone(x,z,425)
 canopy()
 doorway()
 ceiling()
 zone(x,z,251)
 numerals()
 reception()
 planter()
 bench()
 zone(x,z,425)
}
