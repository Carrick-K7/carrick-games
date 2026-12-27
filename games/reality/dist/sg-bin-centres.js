// OSM ways 98260484 and 256160623. See qa/bin-centres.md for the
// one-storey gable, the direction of the ridge and the service approaches.
import {db,floorOf,inside} from './sg-net.js'
import {face,box,wall,plane,local} from './geo.js'
import {LIT} from './render.js'
import {mats} from './paint.js'
import {wallCoords} from './sg-frontage.js'

const concrete=0xe4ddc8,plinth=0x536966,frame=0x334344,trim=0x24847a
const eave=3.31

function gable(a,b,c,d,top){
 // roof:orientation=across places the ridge between the two long walls.
 // The corners come directly from the same decimetre ring as the solid.
 const mid=(p,q)=>[(p[0]+q[0])/2,top,(p[2]+q[2])/2]
 const r=mid(a,b),s=mid(c,d)
 face(a,b,r,null,concrete)
 face(c,d,s,null,concrete)
 face(a,r,s,d,0xaa5542)
 face(r,b,c,s,0x803d30)
 // Standing seams run down both pitches from the cross ridge.
 const along=(p,q,f)=>p.map((v,i)=>v+(q[i]-v)*f+(i===1?.046:0))
 const panels=Math.ceil(Math.hypot(c[0]-b[0],c[2]-b[2])/1.47)
 for(let i=1;i<panels;i++){
  const u=(i-.04)/panels,v=(i+.04)/panels
  for(const [p,q]of [[a,d],[b,c]]){
   face(along(p,q,u),along(p,q,v),along(r,s,v),along(r,s,u),0x5c3028)
  }
 }
}
function vent(x,y,w){
 wall(x,y,.04,w,.64,0,frame)
 for(let i=-2;i<=2;i++)wall(x,y+i*.13,.069,w-.04,.058,0,0x809793)
}
function serviceBay(e,aisle,text){
 const [x,d]=wallCoords(e,...aisle[5].slice(-2))
 // Connect the end of the mapped parking aisle to a closed, simulated
 // roller shutter. The slab stays below the asphalt. No new road or door.
 plane(x,.014,d/2,6,d+.08,0xe6e3d9,mats.pave,1.93,d/3.1)
 plane(x,.021,.59,4.96,.19,frame)
 for(let i=-17;i<=17;i++)plane(x+i*.14,.026,.59,.058,.18,0x818d85)
 box(x,1.48,.035,4.86,2.96,.09,frame)
 wall(x,1.49,.098,4.46,2.79,0,0x8b9691)
 for(let i=0;i<18;i++)wall(x,.22+i*.15,.138,4.46,.041,0,0x647572)
 for(const i of [-1,1]){
  const side=x+i*2.32
  box(side,.527,.095,.176,1.054,.127,0x343e40)
  for(const y of [.18,.54,.9])wall(side,y,.17,.171,.145,0,0xffbf32)
  plane(x+i*2.25,.035,d*.475,.113,d*.91,0xe8ba52)
 }
 box(x,2.98,.106,5.14,.21,.295,trim,true)
 wall(x,2.98,.267,1.41,.103,0,0xffefd2,LIT)
 const sign=x-4.61
 box(sign,1.88,.05,3.86,.91,.097,frame)
 wall(sign,1.88,.105,3.75,.8,0,0x125e55,LIT)
 text('BIN CENTRE',sign,1.88,.12,3.44,.52)
 // Personnel door, pull handle and louvres.
 box(x+3.58,1.13,.03,1.21,2.26,.069,frame)
 wall(x+3.58,1.13,.078,1.07,2.12,0,trim)
 box(x+3.97,1.14,.12,.055,.344,.078,0xeae7cf)
 wall(x+3.58,.53,.09,.885,.58,0,frame)
 for(let i=0;i<5;i++)wall(x+3.58,.31+i*.11,.105,.865,.046,0,0x78918a)
 vent(sign,2.72,3.6)
 if(e.w>18){
  // The wider bay has an additional screened service panel.
  const left=sign-5.43
  wall(left,1.81,.024,4.43,2.03,0,0xd0c8b7)
  for(const y of [1.46,2.225])vent(left,y,4.1)
  box(left+2.55,1.55,.061,.144,3.1,.139,0x959a91)
 }
}

export function drawBinCentre(b,near,text){
 if(b.sg?.roof!=='gabled')return false
 const west=b===db.blocks[1886]
 if(!west&&b!==db.blocks[28913])return false
 const aisle=db.roads[west?148105:148107]
 if(aisle?.spur!==(west?465458241:465458245))return false
 if(b[7]||b[2]||b[1]!==42||b[3].length!==8||b.sg.levels!==1||floorOf(b))return false
 if(!near)return true // same distance cut as the other 4.2 m buildings
 const corners=[]
 for(let i=0;i<8;i+=2)corners.push([b[3][i],eave,b[3][i+1]])
 const sides=[]
 for(let i=0;i<4;i++){
  const [x,,z]=corners[i],[X,,Z]=corners[(i+1)%4],w=Math.hypot(X-x,Z-z)
  const e={x:(x+X)/2,z:(z+Z)/2,u:(X-x)/w,v:(Z-z)/w,w}
  if(inside(b[3],e.x-.1*e.v,e.z+.1*e.u)){e.u=-e.u;e.v=-e.v}
  sides.push(e)
 }
 const gableSide=sides[1].w>sides[0].w?1:0
 const top=b[1]*.1
 for(const [i,e]of sides.entries()){
  const w=e.w
  local(e.x,0,e.z,Math.atan2(e.v,e.u),()=>{
   wall(0,eave/2,0,w,eave,0,concrete,0,.88-.1*e.v)
   wall(0,.31,.012,w,.62,0,plinth)
   wall(0,.686,.015,w,.122,0,trim)
   box(0,eave-.108,.054,w,.216,.128,0xf6ebcf,true)
   for(const sign of [-1,1]){
    const x=sign*(w*.5-.35)
    box(x,1.58,.053,.126,3.16,.117,0x92998c)
    for(const y of [.48,2.43])wall(x,y,.121,.183,.062,0,frame)
    if(i%2===gableSide){
     const h=sign*w*.5
     face([0,top,.04],[h,eave,.04],[h,eave-.13,.04],[0,top-.13,.04],0x743628)
    }
   }
   if(i===0)serviceBay(e,aisle,text)
   else for(let k=1,n=Math.ceil(w/3.3);k<n;k++)wall(w*(k/n-.5),1.925,.015,.028,2.35,0xa19e8a)
  })
 }
 if(gableSide)corners.push(corners.shift())
 gable(...corners,top-.05)
 return true
}
