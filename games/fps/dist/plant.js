import * as T from './vendor/three.core.js'
import {PI,lighter,texture} from './geo.js?v=2.22.33'
import {halls} from './layout.js?v=2.22.33'

// One shared sheet for the four halls. Every face stays in its registered
// cover envelope, including handles, gauges and the top of the usable deck.
const steel=0x455457,ink=0x233036,trim=0x899494,rim=0xb7bcb3,amber=0xd59d4b
const zinc=lighter(0xb2bdb8,1.55)
export function instrumentSheet(m){
 const map=texture(512,1024,c=>{
  c.fillStyle='#293336';c.fillRect(0,0,512,1024)
  c.textAlign='center'
  c.fillStyle='#e3e0cb';c.fillRect(0,0,512,128)
  c.fillStyle='#212a2b';c.font='bold 58px monospace';c.fillText('Q2   03271',226,67)
  for(let i=0;i<83;i++)c.fillRect(26+i*5.54,78,(i*41%7)*.79,32)
  c.fillStyle='#142728';c.fillRect(0,128,512,128)
  c.fillStyle='#d4e8b7';c.font='bold 99px monospace';c.fillText('0648',194,226)
  c.font='bold 51px monospace';c.fillText('kg',403,224)
  for(let i=0;i<3;i++)c.fillRect(42,151+i*32,13,20)
  // The control chart follows the actual north-south chain of six sites.
  c.fillStyle='#1c3034';c.fillRect(0,256,512,256)
  c.fillStyle='#3a5456'
  for(let i=0;i<24;i++){
   c.fillRect(8+i*22,267,1,232);c.fillRect(5,262+i*11,502,1)
  }
  const ports=[[48,434],[132,395],[220,407],[270,349],[359,373],[450,317]]
  c.lineWidth=5;c.strokeStyle='#cadbd1';c.beginPath()
  for(const [i,[x,y]] of ports.entries()){
   if(i){c.lineTo(x,ports[i-1][1]);c.lineTo(x,y)}
   else c.moveTo(x,y)
  }
  c.stroke()
  c.font='bold 23px monospace'
  for(const [i,[x,y]] of ports.entries()){
   c.fillStyle=i===2?'#e3b451':'#99bdb7';c.fillRect(x-9,y-9,18,18)
   c.fillText('0'+(i+1),x,y+37)
  }
  c.textAlign='left';c.fillText('PIERS     /     NORTH',27,300)
  c.fillStyle='#122829';c.fillRect(0,512,512,256)
  for(let j=0;j<3;j++){
   c.strokeStyle='#749590';c.lineWidth=2;c.beginPath();c.arc(143,639,34+34*j,0,PI*2);c.stroke()
  }
  c.fillStyle='#9fc7b5';c.fillRect(30,639,226,2);c.fillRect(143,528,2,222)
  for(let i=0;i<7;i++){
   c.fillRect(307,558+i*26,99+(i*379%68),8)
   c.fillRect(66+(i*77%140),575+(i*97%119),7,7)
  }
  c.font='bold 21px monospace';c.fillText('SECTOR  03',304,741)
  c.fillStyle='#4b5758';c.fillRect(0,768,512,256)
  c.fillStyle='#252f30'
  for(let x=6;x<512;x+=15)for(let y=774;y<1024;y+=15)c.fillRect(x,y,6,6)
 })
 map.anisotropy=4
 // Existing field metal has the right scale for brushed industrial enamel.
 const enamel=texture(256,256,c=>{
  c.fillStyle='#fcfcfa';c.fillRect(0,0,256,256)
  c.globalAlpha=.25;c.drawImage(m.plate.map.image,0,0,256,256)
 })
 enamel.wrapS=enamel.wrapT=T.RepeatWrapping
 m.enamel=new T.MeshStandardMaterial({vertexColors:true,map:enamel,metalness:.31,roughness:.58,
  normalMap:m.rescue.normalMap,normalScale:new T.Vector2(.29,.29),roughnessMap:m.rescue.roughnessMap})
 m.instrument=new T.MeshLambertMaterial({map,vertexColors:true})
}
function face(g,row,x,y,z,w,h,angle=0,rows=1){
 g.add('plane',x,y,z,w,h,1,0xffffff,'instrument',0,angle,0,1,8,8-rows-row+.035,rows-.07)
}
function cargo(g,stacked){
 // The single load sits on a low-profile weighbridge. Fork pockets on
 // the stacks stay recessed so they cannot be mistaken for a sight line.
 const base=stacked?0:.24,lift=stacked?1.48:1.24
 if(!stacked){
  g.box(0,.071,0,1.65,.142,1.65,ink)
  g.box(0,.17,0,1.62,.035,1.62,trim)
  g.box(0,.212,0,1.65,.056,1.65,zinc,'plate')
  for(const s of [-1,1]){
   g.box(s*.703,.148,0,.13,.05,1.632,amber)
   g.box(s*.65,.089,.821,.23,.04,.006,trim)
  }
 }
 for(let j=0;j<(stacked?2:1);j++){
  const foot=base+lift*j,h=lift-.19,y=foot+.161+h*.5
  g.box(0,foot+.078,0,1.55,.156,1.53,ink)
  for(const s of [-1,1]){
   for(const k of [-1,1]){
    g.box(k*.682,foot+.077,s*.774,.174,.136,.036,trim)
    g.box(.777*s,foot+.077,k*.664,.045,.136,.179,trim)
   }
   g.box(0,foot+.077,s*.774,.38,.136,.036,trim)
   g.box(.777*s,foot+.077,0,.045,.136,.31,trim)
  }
  g.box(0,foot+.139,0,1.61,.047,1.61,rim)
  const tone=lighter(j?0x768d90:stacked?0xbca885:0x9aaba7,1.64)
  g.box(0,y,0,1.546,h,1.55,tone,'plate',0,0,0,1.62,1.12)
  g.box(0,foot+lift-.026,0,1.65,.045,1.65,trim)
  for(const s of [-1,1]){
   for(let n=1;n<4;n++){
    const Y=foot+.16+h*n*.25
    g.box(0,Y,s*.775,1.54,.013,.007,0x7a7366)
    g.box(s*.774,Y,0,.008,.013,1.54,0x7a7366)
   }
   for(const k of [-1,1]){
    g.box(s*.766,y,k*.766,.058,h,.067,rim)
    g.box(k*.492,y,s*.784,.065,h+.058,.026,ink)
    g.box(s*.78,foot+lift*(k<0?.29:.76),0,.024,.043,1.59,steel)
   }
   g.box(s*.492,foot+lift-.009,0,.066,.018,1.59,ink)
   g.box(s*.492,y,.799,.095,.141,.034,trim)
   g.box(s*.492,y-.024,.818,.06,.047,.01,ink)
   g.box(s*.784,foot+.147,0,.027,.186,1.59,j?steel:ink)
   face(g,0,0,y+.12,s*.78,.61,.153,s>0?0:PI)
  }
 }
 if(!stacked)for(const s of [-1,1]){
  g.box(0,.469,s*.793,.632,.306,.05,ink)
  g.box(0,.47,s*.816,.599,.254,.014,trim)
  face(g,1,0,.47,s*.824,.545,.159,s>0?0:PI)
 }
}

// Shipyard repair stations. A drawer chest and a full-height tool locker
// share the kick plate, bead-roll edges and the laminated work surface.
function workshop(g,stacked,mirror){
 const body=lighter(mirror?0x955144:0x895043,1.87),cap=stacked?1.31:1.41
 g.box(0,.074,0,1.55,.148,1.55,ink)
 g.box(0,cap*.5+.046,0,1.618,cap-.09,1.533,body,'plate',0,0,0,1.1,.8)
 for(const s of [-1,1]){
  for(const k of [-1,1])g.box(.776*s,.733,.754*k,.086,1.3,.126,steel)
  const x=s>0?-.253:.476
  for(let j=0;j<5;j++){
   const y=cap-.184-j*.221
   g.box(x,y,.784,s>0?.917:.479,.208,.042,s>0?0x99503b:0x8a4a38)
   g.box(x,y+.039,.808,s>0?.822:.408,.069,.024,ink)
   g.box(x,y+.071,.822,s>0?.836:.421,.02,.006,rim)
  }
  for(let i=0;i<5;i++)g.box(s*.812,cap-.222-i*.073,-.289,.015,.028,.594,ink)
  g.box(s*.477,cap-.448,-.77,.066,.76,.023,steel)
 }
 // Rear sliding panels and the side handles are visible from the doorway.
 for(const s of [-1,1]){
  g.box(s*.38,cap*.516,-.774,.743,cap-.22,.032,0x884536)
  g.box(s*.079,cap*.585,-.799,.047,.31,.036,rim)
  for(const y of [.32,.39,.46,.53])g.box(s*.395,y,-.795,.457,.027,.024,ink)
 }
 g.box(0,cap-.014,0,1.65,.055,1.65,ink)
 g.box(0,cap+.03,0,1.643,.075,1.64,0xb79869)
 g.box(0,cap+.068,0,1.602,.004,1.617,0x5c5446)
 if(!stacked)return
 g.box(0,2.14,-.178,1.6,1.502,1.252,body,'plate')
 g.box(0,2.123,.455,1.493,1.37,.036,ink)
 for(let j=0;j<2;j++)face(g,6,0,1.777+j*.667,.479,1.465,.67,0,2)
 for(const s of [-1,1]){
  g.box(s*.768,2.14,.593,.091,1.505,.413,steel)
  g.box(s*.397,2.138,-.8,.771,1.422,.01,0x804639)
 }
 // Socket spanners hang from the perforated back. Handles and rings
 // stand clear of the sheet and stay behind the counter edge.
 for(let j=0;j<6;j++){
  const k=mirror?j:5-j,h=.344+.093*k,x=-.52+j*.203,y=2.5-h
  g.box(x,(2.52+y)/2,.52,.03+.004*k,2.52-y,.034,trim)
  g.cyl(x,2.571,.51,.023,.109,.023,ink,'flat',PI/2)
  g.add('wheel',x,2.532,.537,.113,.113,.174,rim)
  g.box(x,y,.538,.071,.09,.046,steel)
  for(const s of [-1,1])g.box(x+s*.051,y-.054,.536,.035,.091,.04,rim,'flat',0,0,-s*.3)
 }
 // Rear bins for small parts on the other working face.
 for(let j=0;j<3;j++)for(let k=0;k<4;k++){
  const x=(k-1.5)*.36,y=1.65+j*.423
  g.box(x,y,-.813,.34,.381,.019,steel)
  g.box(x,y+.027,-.824,.218,.08,.002,j===2?amber:rim)
 }
 g.box(0,2.91,0,1.65,.1,1.65,steel)
 g.box(0,2.835,.647,1.31,.04,.142,0xf3dbc1,'light')
}

function dispatch(g,stacked,mirror){
 const skin=lighter(0x869795,1.79)
 g.box(0,.084,0,1.59,.168,1.595,ink)
 g.box(0,.55,0,1.617,.857,1.545,skin,'plate')
 g.box(0,.974,0,1.65,.117,1.65,steel)
 for(const s of [-1,1]){
  g.box(.379*s,.543,.784,.725,.72,.02,0x788786)
  g.box(.068*s,.57,.806,.034,.211,.022,ink)
  for(let j=0;j<5;j++)g.box(s*.815,.391+j*.07,.07,.017,.026,.82,steel)
 }
 g.box(0,1.215,-.198,1.618,.402,1.19,ink)
 // Recess the operating surfaces in an opaque housing, so a seated display
 // never offers an apparent gap through otherwise solid cover.
 g.box(0,1.25,.476,1.542,.43,.164,steel,'flat',-.18)
 for(const s of [-1,1]){
  const x=s*.365
  g.box(x,1.245,.57,.682,.347,.031,ink)
  face(g,(s>0)===mirror?2:4,x,1.248,.587,.628,.295,0,2)
  g.box(x,1.06,.688,.59,.063,.194,ink,'flat',-.125)
  for(let j=0;j<3;j++)g.box(x,1.09+j*.006,.739-.047*j,.47,.011,.024,trim)
 }
 g.box(0,.601,-.786,1.473,.561,.041,steel)
 for(let i=0;i<6;i++)g.box(0,.414+.069*i,-.81,1.359,.032,.013,ink)
 g.box(0,1.23,-.795,1.491,.33,.018,0x576768)
 face(g,0,.257,1.217,-.808,.559,.117,PI)
 g.box(0,1.441,0,1.65,.078,1.65,0x526267)
 if(!stacked)return
 g.box(0,2.19,-.035,1.62,1.437,1.53,skin,'plate')
 g.box(0,2.245,.755,1.548,1.278,.067,ink)
 face(g,2,0,2.474,.791,1.433,.713,0,2)
 for(const s of [-1,1]){
  face(g,4,s*.361,1.859,.791,.682,.392,0,2)
  for(let j=0;j<6;j++)g.box(s*.817,2.22+j*.073,-.24,.012,.031,.74,steel)
  g.box(.392*s,2.166,-.806,.695,1.226,.014,0x748381)
  g.box(.065*s,1.702,-.818,.035,.19,.01,ink)
 }
 g.box(0,2.299,-.804,1.4,.79,.035,ink)
 face(g,2,0,2.29,-.824,1.283,.669,PI,2)
 g.box(0,2.927,0,1.65,.066,1.65,steel)
}
function valve(g,x,y,r){
 const red=0x9f4d39
 g.cyl(x,y,.61,r*.74,.33,r*.74,ink,'flat',PI/2)
 g.cyl(x,y,.747,r*.83,.056,r*.83,trim,'flat',PI/2)
 g.add('wheel',x,y,.785,2*r,2*r,2*r,red)
 for(let j=0;j<3;j++)g.box(x,y,.78,r*1.85,r*.126,.032,red,'flat',0,0,PI*j/3+.19)
 g.cyl(x,y,.794,r*.41,.058,r*.41,rim,'flat',PI/2)
}
function pump(g,stacked,mirror){
 const finish=lighter(mirror?0x487679:0x566f7c,1.92),top=stacked?2.96:1.48
 // Skidded duplex manifold with a cabinet behind it. Vertical services
 // return into the plinth rather than terminating in mid-air.
 g.box(0,.118,0,1.65,.236,1.65,0x9c9b91,'cement')
 g.box(0,top*.5+.083,0,1.602,top-.255,.846,finish,'plate')
 g.box(0,top-.058,0,1.65,.116,1.65,steel)
 for(const s of [-1,1]){
  const x=s*.472
  g.cyl(x,top/2,.479,.302,top-.239,.302,0x476870)
  for(const y of [.32,top-.22]){
   g.cyl(x,y,.479,.428,.094,.428,steel)
   g.cyl(x,y-.019,.479,.436,.023,.436,trim)
  }
  g.cyl(x,top*.5,-.56,.418,top-.24,.418,0x557172)
  for(const y of [.386,top-.239])g.cyl(x,y,-.56,.51,.077,.51,trim)
  g.box(s*.766,top*.5+.026,-.49,.077,top-.199,.593,0x526567)
  for(let j=0;j<4;j++)g.box(s*.806,.49+.089*j,-.263,.024,.035,.656,ink)
  // Port and starboard headers turn into the side of the service case.
  g.box(s*.766,top*.5+.026,.49,.077,top-.199,.593,0x526567)
  if(stacked){
   g.cyl(x,1.693,.479,.444,.81,.444,0x7c8681)
   for(const y of [1.283,2.102])g.cyl(x,y,.479,.519,.086,.519,steel)
   valve(g,x,1.739,.23)
  }
 }
 for(const y of stacked?[.755,2.456]:[.769]){
  g.cyl(0,y,-.55,.283,1.318,.283,0x475c5e,'flat',0,0,PI/2)
  for(const s of [-1,1])g.cyl(s*.216,y,-.55,.36,.087,.36,rim,'flat',0,0,PI/2)
  g.add('wheel',0,y,-.781,.574,.574,.574,0x995037)
  for(let j=0;j<3;j++)g.box(0,y,-.778,.52,.038,.033,0x995037,'flat',0,0,PI*j/3-.18)
  g.cyl(0,y,-.711,.127,.221,.127,trim,'flat',PI/2)
  g.cyl(0,y,.502,.298,1.319,.298,0x536362,'flat',0,0,PI/2)
  for(const s of [-1,1])g.cyl(.212*s,y,.502,.384,.078,.384,trim,'flat',0,0,PI/2)
 }
 valve(g,0,.78,.307)
 const y=stacked?2.423:1.186
 g.cyl(.033,y-.115,.57,.063,.32,.063,steel)
 g.cyl(.033,y,.619,.312,.198,.312,ink,'flat',PI/2)
 g.cyl(.033,y,.723,.258,.019,.258,0xe0d9b9,'flat',PI/2)
 g.box(.066,y+.019,.738,.109,.018,.014,ink,'flat',0,0,.51)
 for(let j=-3;j<=3;j++)g.box(.033+.104*Math.sin(j*.592),y+.104*Math.cos(j*.592),.734,.012,.022,.005,j===3?amber:steel,'flat',0,0,-j*.592)
}

const fixtures=[workshop,cargo,dispatch,pump]
export function fitStation(g,b){
 if(b.type!=='crate'||b.area===undefined)return false
 const hall=halls[b.area]
 // Controls face the aisle even where the other side abuts a flight.
 const front=b.z>hall.z?PI:0
 g.at(b.x,b.y,b.z,front)
 fixtures[b.area](g,b.c===2,b.x>hall.x)
 g.reset()
 return true
}
