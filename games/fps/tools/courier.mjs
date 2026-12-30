import {Sculpt,PI,TAU,sin,cos} from './mesh.mjs'

// East Pier utility fleet. Local -Z is the cab, +Y is up. All dimensions
// are in scene units, including the fixed cover footprint of 2.35 × 5.2.
const sides=[-1,1]
const white=0xb1ae98,steel=0x263032,shadow=0x101314,seal=0x090b0d,glass=0x0d1d24,
 ochre=0xb4691e,ash=0x211f1b

// The same cheek and bead sit on every van. Flatten only the contact
// patch of the deflated pair, leaving a round steel wheel and hub.
function wheel(g,s,flat,burnt,near){
 const n=near?32:16
 const turn=(a)=>g.loft(a.map(([y,r])=>[y,0,0,r,r]),n)
 const paint=(fresh,aged)=>g.use('painted',burnt?aged:fresh)
 g.use('rubber',burnt?0x141211:0x171919)
 const shoulder=near?[
  [-.145,.33],[-.14,.383],[-.121,.409],[-.108,.417],[-.061,.417],
  [-.056,.406],[-.046,.406],[-.042,.417],[.025,.417],
  [.031,.406],[.041,.406],[.046,.417],[.107,.417],[.125,.41],
  [.147,.386],[.155,.348],[.157,.337],[.153,.325],[.157,.312],
  [.153,.282],[.142,.263],[.138,.242]
 ]:[[-.144,.36],[-.105,.417],[.102,.417],[.154,.366],[.144,.24]]
 const tyre=shoulder.map(([y,d])=>[y,0,0,d,d])
 // Local x maps onto world -Y on the right side and +Y on the left.
 const ground=flat?([x,y,z])=>{
  const d=s*x
  const k=Math.min(1,Math.max(0,(d-.18)/.235))
  const h=d<=.18?d:.18+k*(.126+.078*(1-k))
  return [s*h,y*(1+.178*k*k),z*(1+.083*k)]
 }:null
 g.loft(tyre,n,1,null,ground)
 if(near){
  // Put the mould marks on the outer cheek and the chevrons on the
  // tread bands. No buried boxes, and no bridges over the drainage slots.
  const faces=[[0,1,2],[0,2,3]]
  for(let j=0;j<24;j++){
   const a=TAU*j/24,c=cos(a),t=sin(a)
   if(flat&&s*c>.45)continue
   const at=(r,y,z)=>[c*r-t*z,y,t*r+c*z]
   g.use('rubber',burnt?0x201a16:0x333633)
   g.poly([at(.344,.159,-.018),at(.344,.159,.018),at(.364,.154,.02),at(.364,.154,-.015)],faces)
   if(s*c>.97)continue
   g.use('rubber',0x090b0b)
   for(const k of [-1,1]){
    const corner=(v,w)=>at(.41755,.077*k+.026*v,.012*v*k+.005*w)
    g.poly([corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1)],faces)
   }
  }
 }
 paint(0x747670,0x5b4131)
 turn(near?[[.139,.24],[.155,.26],[.166,.263],[.173,.256],[.173,.24],[.15,.222],[.148,.201],[.179,.166],[.18,.099]]:
  [[.14,.246],[.174,.258],[.15,.207],[.182,.148]])
 g.use('rubber',shadow)
 g.loft([[.177,0,0,.094,.094],[.189,0,0,.093,.093]],n/2)
 paint(0x666a63,0x39291f)
 g.loft([[.188,0,0,.08,.08],[.203,0,0,.066,.066],[.206,0,0,.051,.051]],n/2)
 if(!near)return
 for(let i=0;i<6;i++){
  const a=i*TAU/6,c=cos(a),u=sin(a),b=a+PI/6
  g.use('rubber',0x252620)
  g.pin([.127*c,.176,.127*u],[.127*c,.185,.127*u],.027,10)
  paint(0x949893,0x72503a)
  g.pin([.127*c,.183,.127*u],[.127*c,.202,.127*u],.018,6)
  g.use('rubber',0x0e0f0e)
  // Recesses follow the shallow cone rather than floating over it.
  g.loft([[.145,.196*cos(b),.196*sin(b),.04,.04],[.154,.196*cos(b),.196*sin(b),.033,.033]],10,1,null,
   ([x,y,z])=>[x,y-.83*(x*cos(b)+z*sin(b)-.196),z])
 }
}
// The box and lower skirt share a cut-out, including on the distant
// mesh. Start and end at the seam height to avoid a flat black cap
// obscuring the top half of the wheel from the pavement.
function cutOut(z,y,n,r=.46){
 const edge=Math.asin((y-.414)/r)
 return Array.from({length:n+1},(_,i)=>{
  const a=edge+i*(PI-2*edge)/n
  return [z+r*cos(a),.414+r*sin(a)]
 })
}
function underframe(g,burnt){
 const close=g.l===1
 g.use('rubber',shadow)
 g.box(0,.354,0,1.895,.516,4.91)
 g.box(0,.642,0,1.813,.498,4.99)
 for(const s of sides){
  g.use('painted',burnt?ash:steel)
  g.box(s*1.056,.423,0,.112,.197,2.401)
  g.panel(0,s*.984,.177,[[.397,-2.466],[.397,-2.265],...cutOut(-1.694,.397,close?14:7).reverse().map(([z,y])=>[y,z]),
   ...cutOut(1.694,.397,close?14:7).reverse().map(([z,y])=>[y,z]),[.397,2.466],[.978,2.466],[.978,-2.466]],0)
  g.box(0,.518,s*2.478,2.318,.317,.212,close?.048:0)
  for(const t of sides){
   const x=s*.966,z=t*1.694,flat=burnt&&s===t
   const r=flat?.306:.417
   // A round arch lip outside the body, with a rubber insert behind it.
   g.use('rubber',seal)
   if(close){
    const arch=r=>Array.from({length:13},(_,i)=>[.414+r*sin(i*PI/12),z+r*cos(i*PI/12)])
    g.panel(0,s*.891,.164,arch(.468),0)
    g.panel(0,s*1.035,.233,[...arch(.482),...arch(.439).reverse()],.002)
    g.use('painted',burnt?ash:0x252f32)
    g.panel(0,s*1.142,.051,[...arch(.502),...arch(.454).reverse()],.004)
   }
   g.setPivot(x,r,z,0,0,-s*PI/2)
   wheel(g,s,flat,burnt,close)
   g.restore()
  }
 }
}

// A shallow compound bend carries the sky reflection across the pane.
// A dry rubber gasket extends past all four rounded corners.
const cabZ=(x,y)=>-2.39+.36*(y-1.715)-.049*(1-x*x)-.007*(1-((y-1.715)/.4)**2)
function windscreen(g,near){
 const nx=near?14:6,ny=near?7:3,v=[],f=[],b=[]
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
  const dx=i/nx*2-1,dy=j/ny*2-1,corner=Math.abs(dx*dy)===1
  const x=dx*(corner?.943:.969),y=1.715+dy*(corner?.378:.397)
  v.push([x,y,cabZ(x,y)])
  b.push((1-.29*Math.max(0,dy)**3)*(i&&j&&i<nx&&j<ny?1:.51))
  if(i&&j){
   const h=v.length-1,k=h-1-nx
   f.push([h-1,h,k],[h-1,k,k-1])
  }
 }
 g.use('rubber',seal)
 if(!near)g.box(0,1.71,-2.369,2.066,.945,.051,0,[.346,0,0])
 else{
  g.box(0,1.256,-2.491,2.083,.142,.175,.012,[.19,0,0])
  g.box(0,2.128,-2.174,2.069,.095,.147,.016,[.25,0,0])
  for(const s of sides)g.box(s*.977,1.716,-2.381,.072,.876,.085,.016,[.346,0,0])
 }
 // Follow the curved outer edge. Lay the seal below the visible glass.
 if(near)for(const side of [-1,1]){
  const strip=Array.from({length:nx+1},(_,i)=>{
   const x=.966*(2*i/nx-1),y=1.715+side*(i&&i<nx?.394:.379)
   return [x,y,cabZ(x,y)+.005]
  })
  g.tube(strip,.017,7)
 }
 g.use('glass',0x17303c)
 g.poly(v,f,null,b)
}
function wipers(g){
 for(const side of [-1,1]){
  const x=.455*side
  const p=(dx,y,h=.029)=>[x+dx,y,cabZ(x+dx,y)-h]
  g.use('rubber',shadow)
  g.pin(p(0,1.313,-.035),p(0,1.313,.014),.033,10)
  g.tube([p(0,1.313,.012),p(.028,1.36,.022),p(.13,1.421),p(.167,1.456)],.013,7)
  const blade=(u,h)=>p(.167+.63*u,1.456+.126*u,h)
  const sideBar=Array.from({length:7},(_,i)=>blade(i/6-.5,.006))
  g.use('rubber',seal)
  g.tube(sideBar,.007,6)
  g.use('painted',0x202528)
  g.tube([blade(-.427,.007),blade(-.16,.026),blade(.16,.026),blade(.427,.007)],.009,6)
  g.pin(blade(-.047,.026),blade(.047,.026),.018,8)
 }
}

// Three shallow stepped panels and shaded flutes break up each light.
// Keep the enamel, glass and rubber grouped with existing draw calls.
function fascia(g,near){
 g.joint('body')
 g.use('rubber',shadow)
 g.box(0,.957,-2.494,1.274,.441,.132,near?.016:0)
 g.use('painted',0x34494e)
 g.box(0,1.192,-2.523,2.099,.132,.085,near?.018:0)
 g.use('rubber',0x111616)
 g.box(0,.518,-2.581,.598,.158,.022,near?.011:0)
 if(near){
  for(let i=0;i<5;i++){
   const y=.774+.073*i
   g.use('painted',0x3e5053)
   g.box(0,y,-2.558,1.185,.027,.052,.008,[.23,0,0])
   g.use('painted',0x77827e)
   g.box(0,y+.009,-2.584,1.165,.006,.004)
  }
  // Recessed service emblem and radiator supports.
  g.use('rubber',0x242c2b)
  for(let i=-2;i<=2;i++)g.box(i*.217,.914,-2.562,.022,.367,.021)
  g.box(0,.935,-2.576,.243,.173,.029,.012)
  g.use('painted',0xb5bbb4)
  for(let j=-1;j<2;j++)g.box(.054*j,.936,-2.593,.033,.097,.009,.003,[0,0,.4])
  for(let i=-4;i<=4;i++)g.box(.058*i,.517,-2.593,.013,.111,.012)
  for(const s of sides){
   g.use('rubber',0x111616)
   g.box(.891*s,.502,-2.58,.213,.118,.019,.009)
   g.use('painted',0x93957e)
   g.box(.891*s,.502,-2.589,.156,.072,.018,.008)
   g.use('painted',0xc9caba)
   g.box(.891*s,.522,-2.598,.131,.009,.003)
  }
 }
 for(const s of sides){
  g.use('rubber',seal)
  g.box(.852*s,.94,-2.513,.388,.32,.106,near?.027:0)
  g.use('painted',0x70756e)
  g.box(.81*s,.942,-2.561,.259,.195,.041,near?.018:0)
  g.use('painted',ochre)
  g.box(s*.99,.94,-2.573,.068,.181,.029,near?.011:0)
  if(!near)continue
  // Deep reflector bowl, upper eyelid and a soft rib on the indicator.
  g.use('rubber',0x222822)
  g.box(.81*s,.942,-2.578,.224,.163,.011,.005)
  g.use('painted',0xb9baa0)
  g.box(.81*s,.936,-2.583,.205,.129,.012,.005)
  g.use('painted',0x70756e)
  g.box(.81*s,.981,-2.589,.19,.037,.006)
  g.use('painted',0xd3d1ad)
  for(let j=-4;j<=4;j++)g.box(.81*s+j*.019,.939,-2.593,.007,.118,.006)
  for(let j=-1;j<=1;j++)g.box(s*.99,.94+.041*j,-2.587,.06,.009,.005)
  g.pin([s*.81,.94,-2.59],[s*.81,.94,-2.599],.031,12)
  g.use('painted',0x71562b)
  g.pin([s*.81,.94,-2.598],[s*.81,.94,-2.6],.016,9)
 }
 g.joint('coachwork')
}

function serviceDoor(g,s){
 g.joint('body')
 // Pressed vent openings with folded upper lips.
 for(let k=0;k<4;k++){
  const y=1.476+k*.121,x=.606*s
  g.use('rubber',0x1a201d)
  g.box(x,y,2.573,.418,.045,.012)
  g.use('painted',0x989b8b)
  g.box(x,y+.012,2.581,.446,.035,.023,.006,[.37,0,0])
 }
 g.use('rubber',0x202822)
 g.box(s*.184,1.197,2.574,.187,.116,.018,.008)
 g.box(s*1.07,.973,2.555,.129,.495,.067,.022)
 g.use('painted',0x616960)
 g.box(s*.184,1.216,2.585,.144,.027,.023,.009)
 g.pin([s*.184,1.174,2.581],[s*.184,1.174,2.591],.017,9)
 g.pin([s*.086,.798,2.586],[s*.086,2.18,2.586],.013,8)
 for(const y of [.833,1.639,2.138]){
  g.box(s*.086,y,2.578,.084,.057,.024,.005)
  g.box(s*.989,y,2.578,.151,.068,.033,.006)
  g.use('rubber',shadow)
  g.pin([s*1.041,y-.051,2.578],[s*1.041,y+.051,2.578],.02,8)
  g.use('painted',0x8d8f80)
  for(const x of [.936,.979,1.089])g.pin([s*x,y,2.586],[s*x,y,2.598],.011,6)
 }
 for(const [y,h,tint] of [[.851,.152,0x80291b],[.982,.077,0xb9b6a0],[1.093,.112,ochre]]){
  g.use('painted',tint)
  g.box(s*1.07,y,2.588,.093,h,.017,.007)
  for(let j=0;j<3;j++)g.box(s*(1.044+j*.026),y,2.598,.007,h*.82,.003)
 }
 g.joint('coachwork')
}

// A closed partition behind the front row keeps the vehicle opaque as
// cover. There is no sight line through the tinted near-field glazing.
function cabin(g){
 g.joint('cab')
 const rubber=c=>g.use('rubber',c)
 rubber(0x242b2c)
 g.box(0,1.704,-.889,2.109,.986,.096)
 g.box(0,2.119,-1.471,1.995,.045,1.176)
 rubber(0x111719)
 g.box(0,1.291,-2.232,1.994,.196,.48,.037)
 g.box(0,1.342,-2.438,1.991,.109,.171,.015,[.175,0,0])
 g.box(-.481,1.413,-2.135,.564,.158,.312,.038)
 g.box(.481,1.384,-2.204,.59,.031,.195)
 rubber(0x4a5150)
 g.box(0,1.396,-2.112,.313,.091,.217,.021)
 for(const s of sides){
  // Inward-facing tint and trim prevent the opposite pane or a distant
  // target from showing through the open side of the cab.
  const lining=[[1.197,-2.464],[2.125,-2.167],[2.125,-.973],[1.197,-.973]].map(([y,z])=>[s*1.054,y,z])
  rubber(0x1c272b)
  g.poly(lining,s<0?[[0,1,2],[2,3,0]]:[[1,0,2],[2,0,3]])
  rubber(0x435050)
  g.box(s*.48,1.446,-1.294,.49,.563,.176,.058,[.12,0,0])
  rubber(0x58605b)
  g.box(s*.48,1.423,-1.381,.341,.505,.069,.022,[.12,0,0])
  for(const sign of [-1,1]){
   rubber(0x252d2d)
   g.box(s*.48+sign*.203,1.48,-1.395,.091,.466,.095,.025,[.12,0,0])
   g.pin([s*.48+sign*.086,1.69,-1.267],[s*.48+sign*.086,1.851,-1.267],.012,6)
  }
  rubber(0x383f3e)
  g.box(s*.48,1.886,-1.276,.324,.186,.162,.048)
  rubber(0x26302f)
  g.box(s*.527,2.053,-1.976,.602,.132,.044,.008,[.2,0,0])
  g.box(s*.861,1.411,-2.186,.161,.052,.114)
 }
 rubber(0x242a2a)
 g.pin([0,2.104,-2.013],[0,1.965,-1.97],.014,7)
 g.box(0,1.91,-1.97,.296,.109,.042,.012,[0,.15,0])
 // Cover the inward side of the forward pane too. It is back-facing
 // from the road, so front views still show the dashboard and seats.
 // From either side it closes the last diagonal line through the cab.
 rubber(0x263439)
 const front=[[-1.073,1.23,-2.498],[1.073,1.23,-2.498],[1.073,2.133,-2.195],[-1.073,2.133,-2.195]]
 g.poly(front,[[0,1,2],[0,2,3]],null,[.48,.42,1,.88])
 // Column and inclined three-spoke steering wheel.
 g.pin([-.48,1.318,-2.047],[-.48,1.48,-1.85],.04,9)
 g.setPivot(-.48,1.48,-1.85,-.56,0,0)
 const ring=Array.from({length:21},(_,i)=>[.192*cos(i*TAU/20),.192*sin(i*TAU/20),0])
 rubber(0x161e20)
 g.tube(ring,.018,7)
 for(const i of [0,10,15])g.pin([0,0,0],ring[i],.021,6)
 rubber(0x434944)
 g.box(0,0,.009,.147,.103,.061,.018)
 g.restore();g.joint('coachwork')
}
function foldedMirror(g,s){
 // Mirrors fold against the doors on parked vehicles. Keep the cap and
 // the weather seal within the original cover footprint.
 g.use('rubber',seal)
 g.box(s*1.087,1.327,-2.292,.053,.14,.115,.012)
 g.pin([s*1.095,1.309,-2.292],[s*1.145,1.337,-2.176],.023,8)
 g.box(s*1.14,1.485,-2.179,.059,.285,.154,.024)
 g.use('glass',0x35474c)
 g.box(s*1.17,1.515,-2.18,.007,.184,.126,.003)
 g.box(s*1.17,1.387,-2.18,.007,.056,.12,.003)
 g.joint('body').use('painted',0x88643c)
 g.box(s*1.145,1.418,-2.255,.038,.036,.007)
 g.joint('coachwork').use('rubber',shadow)
}

// Local +X faces a viewer whose screen-right direction is -Z.
// Two stamps share the side paint draw. Each points at digit zero or
// one until the vehicle's two atlas cells are selected at placement.
function serviceTag(g,s){
 for(const digit of [0,1]){
  const z=2.014+s*(.5-digit)*.203
  g.use('painted',0xf7efe1,([x,y,zp])=>[
   (25+50*digit+44*s*(z-zp)/.203)/1024,
   (34+54*(y-1.539)/.253)/512
  ])
  const p=(x,y)=>[s*1.154,1.539+y*.1265,z-s*x*.1015]
  g.poly([p(-1,-1),p(1,-1),p(1,1),p(-1,1)],[[0,1,2],[0,2,3]])
 }
}

export function courier(l){
 const g=new Sculpt('courier'+l,l),close=l===1
 g.radius=.245
 underframe(g,false)
 // Forward-control cab with a raked windscreen, separate windscreen
 // rubber, rocker panel and a shallow cargo roof folded over the jambs.
 const shell=(w,zy,bevel=0)=>g.panel(0,0,w,zy.map(([z,y])=>[y,z]),close?bevel:0)
 const skin=(tint=white)=>g.use('painted',tint,([x,y,z],n)=>[
  Math.abs(n[0])>.51?.5+(x>0?1:-1)*(.77-z)/6.95:.18+x*.147,Math.max(.01,y/2.47)
 ])
 g.joint('coachwork')
 skin()
 if(close){
  shell(2.144,[[-2.52,.602],[-2.513,1.277],[-.83,1.277],[-.83,.602],...cutOut(-1.694,.602,12)],.016)
  shell(2.144,[[-2.256,2.08],[-2.152,2.206],[-2.054,2.247],[-.842,2.247],[-.842,2.076]],.024)
  for(const s of sides){
   g.panel(0,s*1.005,.134,[[1.199,-2.513],[2.141,-2.197],[2.141,-2.047],[1.195,-2.365]],.011)
   g.box(s*1.008,1.697,-.968,.134,.894,.278,.015)
  }
  cabin(g)
  skin()
 }else shell(2.144,[[-2.52,.602],[-2.513,1.277],[-2.218,2.094],[-2.054,2.247],[-.842,2.247],[-.83,.602],...cutOut(-1.694,.602,close?12:6)],.029)
 shell(2.296,[[-.848,.615],[-.848,2.355],[2.524,2.355],[2.524,.615],...cutOut(1.694,.615,close?12:6)],.026)
 g.box(0,2.337,.838,2.35,.086,3.395,close?.022:0)
 windscreen(g,close)
 fascia(g,close)
 if(close){
  g.joint('body');wipers(g);g.joint('coachwork')
 }
 for(const s of sides){
  g.use('rubber',seal)
  const window=(depth,profile)=>g.panel(0,s*depth,.026,profile.map(([z,y])=>[y,z]),0)
  if(close){
   g.box(s*1.074,1.231,-1.72,.027,.121,1.443)
   g.box(s*1.074,2.074,-1.541,.027,.05,1.142)
   g.box(s*1.075,1.655,-1.061,.026,.803,.061)
   g.box(s*1.074,1.663,-2.229,.029,.882,.058,0,[.333,0,0])
  }else window(1.075,[[-2.426,1.23],[-2.129,2.13],[-1.012,2.13],[-1.012,1.23]])
  g.use('glass',glass)
  window(1.097,[[-2.353,1.29],[-2.076,2.059],[-1.085,2.059],[-1.085,1.29]])
  g.joint('body').use('painted',ochre)
  // Low-contrast blue band and inspection stripe identify the motor pool.
  g.box(s*1.151,1.148,.843,.012,.258,3.274)
  g.joint('coachwork')
  skin(0x293e43)
  g.box(s*1.076,1.12,-1.684,.027,.16,1.62)
  g.box(s*1.155,1.114,.839,.01,.189,3.296)
  g.box(s*.541,1.441,2.531,1.04,1.721,.054,close?.012:0)
  skin()
  g.box(s*.543,1.464,2.559,.984,1.595,.02)
  serviceTag(g,s)
  // The two rear mud flaps break the silhouette beneath the doors.
  g.use('rubber',shadow)
  g.box(s*1.051,.269,2.181,.225,.454,.039,0,[.12,0,0])
  if(!close){
   // Represent the folded glass, casing and stem by their combined
   // envelope, from the top of the door seal to the outer mirror edge.
   g.use('rubber',seal)
   g.box(s*1.121,1.463,-2.195,.106,.323,.195)
   g.joint('body').use('painted',0x712b1e)
   g.box(s*1.07,.99,2.552,.114,.487,.049)
   g.joint('coachwork')
   continue
  }
  g.use('rubber',shadow)
  g.box(.559*s,.389,2.56,.31,.098,.04)
  g.box(.561*s,.723,2.556,.27,.058,.049)
  g.box(s*1.154,.689,.147,.013,.084,2.029)
  g.box(s*1.154,.689,2.329,.013,.084,.252)
  g.box(s*1.079,.905,-.964,.019,.976,.026)
  g.box(s*1.101,1.068,-1.189,.042,.057,.196)
  g.box(s*1.116,1.704,-1.891,.018,.78,.048)
  foldedMirror(g,s)
  g.box(s*1.152,1.407,-.688,.01,1.577,.038)
  serviceDoor(g,s)
  g.joint('body').use('painted',0x7a837c)
  for(const z of [-.777,2.432])g.box(s*1.16,1.48,z,.023,1.638,.065)
  for(const z of [-.695,.195,1.68,2.347]){
   g.box(s*1.159,2.211,z,.018,.11,.056)
   if(z!==1.68)g.box(s*1.159,.655,z,.018,.077,.056)
  }
  g.box(s*1.155,2.267,.847,.035,.079,3.288)
  g.use('rubber',0x292c2b)
  for(let k=0;k<4;k++)g.box(s*1.088,.743,-2.25+k*.079,.026,.13,.027)
  g.use('painted',0x676963)
  g.box(s*1.084,.501,-2.477,.111,.107,.113)
  g.box(s*.361,.568,-2.566,.074,.039,.043)
  if(s<0)for(const z of [-.338,1.677])g.box(0,2.368,z,2.263,.023,.081)
  g.use('painted',0xadb9af)
  for(let i=0;i<3;i++)g.box(s*1.166,1.115,-.359+.13*i,.01,.151,.052,0,[.38,0,0])
  g.joint('coachwork')
 }
 return g
}
// Torn rubber around the opening and the last slivers of laminate.
// Offset in the direction of the screen. The old wiper pivots still
// meet the lower seal even on the site-specific collapsed cab.
function collapsedCab(g){
 const at=(x,y,d)=>[x,y,-2.34+(y-1.53)*Math.tan(.417)-.0455-d]
 const panel=(colour,p,d)=>{
  g.use('rubber',colour)
  g.poly(p.map(([x,y])=>at(x,y,d)),Array.from({length:p.length-2},(_,i)=>[0,i+1,i+2]))
 }
 for(const s of sides){
  const piece=(col,xy,d=.003)=>panel(col,(s<0?xy.slice().reverse():xy).map(([x,y])=>[x*s,y]),d)
  piece(0x403e34,[[.916,1.815],[.987,1.815],[.985,1.371],[.911,1.406]])
  piece(0x3a3b36,[[0,1.815],[.94,1.815],[.916,1.774],[.495,1.783],[0,1.768]])
  piece(0x3e4340,[[.678,1.775],[.935,1.788],[.931,1.587]],.006)
  piece(0x242e2e,[[.586,1.779],[.732,1.788],[.78,1.722],[.624,1.693]],.007)
  piece(0x62716d,[[.594,1.771],[.864,1.746],[.655,1.74]],.009)
  if(s>0){
   piece(0x435052,[[.914,1.656],[.933,1.772],[.881,1.591],[.69,1.452]],.008)
   piece(0x27302d,[[.62,1.581],[.833,1.707],[.692,1.597]],.004)
  }
 }
}
// The face is folded around the lower steel channel. The radiator and
// front lights have real recesses behind the bent edge of the housing.
function blister(g){
 const strip=(shade,points,top,base)=>{
  g.use('painted',shade)
  g.poly(points.flatMap(([x,y,z])=>[[x,y+top,z],[x,y+base,z]]),
   points.slice(1).flatMap((_,k)=>[[2*k,2*k+2,2*k+1],[2*k+1,2*k+2,2*k+3]]))
 }
 const rail=[[-1.089,.512,-2.588],[-.875,.498,-2.593],[-.612,.479,-2.588],
  [-.387,.512,-2.592],[.155,.536,-2.591],[.317,.508,-2.588],[.825,.532,-2.591],[1.062,.537,-2.588]]
 strip(0xacaca6,rail,.084,-.102)
 strip(0xc1bfad,rail,.126,.084)
 strip(0x7c807a,rail,-.102,-.132)
 for(const s of sides){
  g.use('rubber',0x211f1d)
  g.box(s*.84,.985,-2.566,.22,.103,.019)
  g.use('painted',0x86837c)
  g.box(s*.839,1.064,-2.57,.296,.032,.044,0,[.065,0,.076*s])
  g.box(s*.91,.986,-2.576,.021,.117,.022)
  g.box(s*.767,.972,-2.576,.019,.112,.021,0,[0,0,.13])
  g.use('rubber',0x0a0c0b)
  if(s<0)g.box(s*.507,.53,-2.596,.134,.082,.006,0,[0,0,.061])
 }
}
// Abandoned vans retain the buckled load box. A fresh rocket collapse loses
// the whole upper shell, matching the reduced cover height in the simulation.
export function salvage(l){
 const close=l===1,g=new Sculpt('salvage'+l,l)
 g.radius=.307
 underframe(g,true)
 g.joint('hulk')
 if(close)blister(g)
 const plate=(width,zy,r=.023)=>g.panel(0,0,width,zy.map(([z,y])=>[y,z]),close?r:0)
 g.use('painted',0x9ea19c)
 plate(2.184,[[-2.495,.49],[-2.475,1.31],[-1.838,1.487],[-1.31,1.421],[-.86,1.58],[.361,1.53],[1.213,1.57],[2.54,1.298],[2.522,.49],...cutOut(1.694,.49,close?13:6),...cutOut(-1.694,.49,close?13:6)])
 g.use('painted',0xb5b1a8)
 plate(2.283,[[-2.489,1.577],[-2.364,1.619],[-1.924,1.628],[-1.561,1.602],[-1.012,1.624],[-.487,1.591],[-.25,1.612],[.347,1.589],[.929,1.63],[2.49,1.593],[2.546,1.018],[-2.482,1.069]])
 g.use('painted',0xd2d8d2)
 g.box(0,.925,-2.479,1.95,.41,.099,0,[.11,0,-.041])
 for(const s of sides){
  g.panel(0,s*1.084,.111,[[.513,-1.173],[1.272,-1.173],[1.312,2.48],[.513,2.48],
   ...cutOut(1.694,.513,close?12:6).map(([z,y])=>[y,z])],.012)
  g.panel(0,s*1.111,.069,[[.563,-2.412],[1.298,-2.412],[1.283,-1.205],[.563,-1.205],
   ...cutOut(-1.694,.563,close?12:6).map(([z,y])=>[y,z])],.006)
  // The damaged cargo rail follows the door line. Individual lengths
  // have pulled away to expose their lighter folded edge.
  g.use('painted',0xd1cdc3)
  g.panel(0,s*1.144,.033,[[1.046,-1.17],[1.089,-1.17],[1.154,-.08],
   [1.093,.32],[1.134,1.14],[1.082,1.83],[1.051,2.51],[.991,2.51],
   [1.019,1.81],[1.065,1.14],[1.034,.32],[1.09,-.08]],close?.006:0)
  g.panel(0,s*1.144,.032,[[.584,-.93],[.69,-.907],[.647,-.149],[.692,.32],
   [.668,1.072],[.612,1.081],[.629,.32],[.563,-.151]],close?.006:0)
  if(close){
   g.use('painted',0xf8f6ee)
   for(const [a,y,z,d,w] of [[-.06,1.147,-.64,1.059,.026],[.15,1.16,.098,.382,.031],
    [-.05,1.118,.74,.701,.029],[.077,1.099,1.52,.691,.032],[.047,1.065,2.17,.646,.021]])
    g.box(s*1.149,y,z,.021,w,d,.005,[a,0,0])
   g.box(s*1.144,.907,-1.031,.041,.038,.185,.009,[.065,0,.04])
   g.box(s*1.146,.887,-1.104,.052,.082,.042,.007)
   g.box(s*1.146,.896,-.96,.049,.069,.043,.006)
  }
  g.use('rubber',seal)
  g.box(.848*s,.986,-2.536,.296,.17,.056)
  if(close){
   if(s<0)for(let j=0;j<5;j++)g.box(0,.81+.063*j,-2.546,1.138,.034,.018,0,[0,.012,j*.019])
   g.box(s*1.149,.927,-1.084,.027,.398,.044)
   g.box(s*1.146,.918,.32,.016,.263,.017)
   g.box(s*1.152,.882,-.339,.013,.022,1.049,.003,[-.047,0,0])
  }
  g.use('painted',0xd2d8d2)
 }
 g.joint('twisted')
 g.use('painted',0xb2ada4)
 plate(2.157,[[-2.427,1.246],[-2.156,1.967],[-1.759,2.093],[-1.361,2.056],[-.574,1.976],[.31,2.116],[.946,2.19],[2.491,2.074],[2.493,1.258]])
 g.use('rubber',seal)
 g.box(0,1.53,-2.34,1.979,.625,.083,0,[.417,0,0])
 if(close)collapsedCab(g)
 for(const s of sides){
  g.use('painted',0xaba89f)
  g.panel(0,s*1.094,.07,[[1.327,-2.334],[1.829,-2.064],[1.859,-1.809],[1.706,-1.037],[1.297,-1.019]],.004)
  g.box(s*1.111,1.77,1.288,.039,.487,2.18,0,[s*.068,0,0])
  g.use('painted',0xede5cc)
  g.box(s*1.132,1.742,-.71,.072,.05,1.602,0,[-.16,0,0])
  g.box(s*1.099,2.003,1.523,.094,.052,1.906,0,[.08,0,.033])
  if(close){
   for(let i=0;i<4;i++){
    const a=.297+i*.627
    g.box(s*1.145,1.669,a,.036,.641,.065,0,[.23*cos(i*17),0,0])
   }
   g.use('painted',0x9a9895)
   g.pin([s*.654,1.315,-2.465],[s*.447,1.755,-2.304],.029,6)
   g.pin([s*.447,1.755,-2.304],[s*.095,1.823,-2.253],.023,6)
  }
 }
 return g
}
