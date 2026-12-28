// Simulated shop interior. The mapped address and the arcade clearance
// determine where the room is seen. Neither uses this mesh for movement.
import {wall,plane,patch,face,bakedTriangle,WHITE} from './geo.js'
import {LIT} from './render.js'
import {db} from './sg-net.js'
import {room,jackets,stock,makeWindow} from './sg-tailor-art.js'
import {jacket,vertexCount} from './sg-jacket.js'
import {doorPull} from './sg-hardware.js'

const {sin,cos,PI,abs}=Math
const {half,head,floor,back,front}=room
const brass=0xbd9250,gold=0xf4d285,dark=0x352a23,patina=0x1e302e
const palettes=[
 [0x345967,0x477682,0x527680,0xfff7da,0xb55839,0xe3c083,0x132833],
 [0xd0a474,0xe5ba88,0xd2ad7f,0xf9efd8,0x344950,0x563523,0x664731]
]
export function windowAt(b,row,w){
 if(row===31522&&b.sg?.number==='78'&&b.sg.street==='Tanjong Pagar Road'&&w>2*half+.24)return {centre:0,head,half}
}
let lastRange=0
export function approachWindow(x,z){
 if(stock.glass)return
 const b=db.blocks[18083]
 if(!b)return
 // Start early on approach. A car parked in the outer annulus or
 // driving away needs no fabric maps. Inside 1 km keep working, even
 // if the player stops. The tile itself can always finish synchronously.
 const d=(x-b[5])**2+(z-b[6])**2,closing=d<lastRange
 lastRange=d<1350**2?d:0
 if(d<1000**2||closing)makeWindow(2)
}
// Lit surfaces with controllable face shading. The city shadow map ends at the entry.
function joinery(x,y,z,w,h,d,col,tex=LIT,top=tex){
 const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,n=z-d/2,f=z+d/2
 wall(x,y,f,w,h,0,col,tex,.92)
 wall(x,y,n,w,h,PI,col,tex,.6)
 wall(r,y,z,d,h,PI/2,col,tex,.7)
 wall(l,y,z,d,h,-PI/2,col,tex,.81)
 plane(x,t,z,w,d,col,top)
 plane(x,b,z,w,d,dark,LIT)
}
function rod(x,y,z,r,h,n=12){
 for(let j=0;j<n;j++){
  const a=j*2*PI/n,b=(j+1)*2*PI/n
  const at=(u,v)=>[x+r*cos(u),y+v*h/2,z+r*sin(u)]
  const highlight=cos(a-2.35)**12
  face(at(a,1),at(b,1),at(b,-1),at(a,-1),brass,LIT,.67+.7*highlight+.16*sin(a))
  face(at(a,1),at(b,1),[x,y+h/2,z],null,gold,LIT)
  face(at(a,-1),at(b,-1),[x,y-h/2,z],null,dark,LIT)
 }
}
function coat([x,y,z,a],i){
 const bytes=Uint8Array.from(atob(jacket),c=>c.charCodeAt(0))
 const stream=new DataView(bytes.buffer)
 const mm=k=>stream.getInt16(k,true)*.0005,c=cos(a),s=sin(a)
 const p=Array.from({length:vertexCount},(_,i)=>{
  const u=mm(i*6),v=mm(i*6+4)
  const h=mm(i*6+2)
  return [x+u*c-v*s,y+h,z+u*s+v*c,(u+.37*v)/.32,h/.32]
 })
 const point=k=>p[stream.getUint16(k,true)]
 for(let k=vertexCount*6;k<bytes.length;k+=10){
  const role=bytes[k+6],tex=role<3?stock.twill:LIT
  bakedTriangle(point(k),point(k+2),point(k+4),tex,palettes[i][role],
   bytes[k+7]/224,bytes[k+8]/224,bytes[k+9]/224)
 }
 rod(x,(y+.656+.615)/2,z,.017,y+.656-.615)
 rod(x,y+.77,z-.023,.047,.039)
 rod(x,.618,z,.126,.025,20)
 rod(x,.638,z,.093,.015,20)
 rod(x,.652,z,.039,.017,16)
 joinery(x,.561,z,.544,.09,.427,WHITE,stock.walnut)
 joinery(x,.515,z,.548,.012,.43,brass)
}
// The wrapped end of each bolt curves around its dark underside.
function bolt(side,x,y,z,col,trim){
 const faceX=x-side*.13
 const edge=(u,v,t)=>[faceX+side*t,y+(.5-v)*.059,z+side*(u-.5)*.306,u,v]
 const arc=[[0,.017],[.052,.006],[.184,0],[.72,.002],[.91,.006],[1,.018]]
 for(let i=1;i<arc.length;i++){
  const a=arc[i-1],b=arc[i]
  patch(edge(0,...a),edge(1,...a),edge(1,...b),edge(0,...b),stock.bolt,col,[0,.74,.98,1,.78,.55][i])
 }
 for(const s of [-1,1]){
  const u=(1+s)/2
  for(let i=1;i<arc.length;i++){
   const a=arc[i-1],b=arc[i]
   face(edge(u,...a),edge(u,...b),edge(u,b[0],.259),edge(u,a[0],.259),col,LIT,.64)
  }
 }
 plane(x+side*.008,y+.0295,z,.241,.306,col,stock.twill)
 if(trim){
  wall(faceX-side*.002,y,z+.08,.036,.046,PI/2,0xdfc899,LIT)
  wall(faceX-side*.003,y+.009,z+.08,.025,.005,PI/2,dark,LIT)
 }
}
function shelves(side){
 const x=side*(half-.155),d=1.915,z0=-1.147
 for(const z of [z0-d/2,z0+d/2])joinery(x,1.128,z,.292,1.917,.049,WHITE,stock.walnut)
 const linen=[0x334b4b,0xe1b278,0x8c4339,0x446676,0x6a776d,0xe2ccad,0x995b42,0x694453]
 for(let j=0;j<=5;j++){
  const y=.274+j*.357
  joinery(x,y,z0,.313,.043,d,WHITE,stock.walnut)
  joinery(x-side*.158,y+.008,z0,.008,.008,d,brass)
  if(j===5)break
  for(let k=0;k<5;k++){
   const z=z0+(k-2)*.359,key=j*17+k*3+side*5+13
   for(let i=0;i<3+key%3;i++){
    const xx=x-side*.014*sin(key+i),height=y+.051+i*.059
    bolt(side,xx,height,z+.014*cos(key-i),linen[(i+key)%linen.length],(i+key)%4===1)
   }
  }
 }
 joinery(x,2.103,z0,.333,.062,d+.06,WHITE,stock.walnut)
 joinery(x-side*.125,2.064,z0,.047,.022,d,0xf9de9f)
}
function frame(width){
 const h=head-floor,y=(head+floor)/2
 wall(0,y,.108,half*2,h,0,WHITE,stock.glass)
 joinery(0,y,.141,.006,h,.027,0x131918)
 for(const s of [-1,1]){
  const x=s*.1
  for(const at of [s*(half-.038),s*(width/2-.023),s*.013]){
   joinery(at,y,.114,abs(at)<.1?.021:.052,h,.081,patina)
   joinery(at+.005,y,.156,.005,h, .004,brass)
  }
  doorPull(x,1.13,.108,stock.metal)
  joinery(s*(width/2+.03),1.31,.102,.065,2.46,.178,0xa08865,stock.metal)
  joinery(s*(half-.032),y,.045,.065,h,.099,dark)
 }
 for(const level of [floor+.033,head-.03]){
  joinery(0,level,.119,half*2,.067,.116,patina)
  joinery(0,level,.18,half*2,.012,.012,brass)
 }
 joinery(0,floor-.024,.08,half*2,.051,.181,0x544338)
 joinery(0,2.685,.091,2.23,.5,.179,patina)
 joinery(0,2.946,.094,2.27,.027,.187,brass)
 plane(0,.145,1.24*.54,width*.87,1.24*.62,WHITE,stock.mat)
}
export function tailorWindow(width){
 makeWindow()
 const mid=(back+front)/2,h=head-floor,y=(floor+head)/2,depth=front-back
 plane(0,floor,mid,half*2,depth,WHITE,stock.floor)
 plane(0,head,mid,half*2,depth,WHITE,stock.lining)
 wall(0,y,back,half*2,h,0,WHITE,stock.panels)
 for(const side of [-1,1]){
  wall(side*half,y,mid,depth,h,PI/2,WHITE,stock.lining)
  shelves(side)
  for(const at of [.923,.807])joinery(side*at,1.32,back+.014,.011,1.513,.016,brass)
  for(const z of [-.38,-1.82]){
   joinery(side*.421,head-.036,z,.143,.071,.145,patina)
   joinery(side*.421,head-.077,z,.125,.014,.123,brass)
   plane(side*.421,head-.085,z,.107,.105,0xffe9ba,LIT)
  }
 }
 joinery(0,.338,-1.81,1.876,.348,1.219,WHITE,stock.walnut,stock.top)
 joinery(0,.434,-1.192,1.876,.019,.029,brass)
 joinery(0,2.13,back+.084,1.852,.059,.159,WHITE,stock.walnut)
 joinery(0,2.092,back+.143,1.701,.019,.041,0xffe0a4)
 jackets.forEach(coat)
 frame(width)
}
