import {Sculpt,PI,TAU,sin,cos} from './mesh.mjs'

// East Pier utility fleet. Local -Z is the cab, +Y is up. All dimensions
// are in scene units, including the fixed cover footprint of 2.35 × 5.2.
const sides=[-1,1]
const white=0xb1ae98,steel=0x263032,shadow=0x101314,seal=0x090b0d,glass=0x0d1d24,
 ochre=0xb4691e,primer=0x503122,ash=0x211f1b,charcoal=0x111211

function underframe(g,burnt){
 const close=g.l===1
 g.use('rubber',shadow)
 g.box(0,.354,0,1.895,.516,4.91)
 g.box(0,.642,0,2.166,.498,4.99)
 for(const s of sides){
  g.use('painted',burnt?ash:steel)
  g.box(s*1.056,.423,0,.112,.197,2.574)
  g.box(0,.518,s*2.48,2.318,.317,.24,close?.048:0)
  for(const t of sides){
   const x=s*.966,z=t*1.694,flat=burnt&&s===t
   const r=flat?.306:.417,n=close?20:12
   // A round arch lip outside the body, with a rubber insert behind it.
   g.use('rubber',seal)
   if(close){
    const arch=r=>Array.from({length:13},(_,i)=>[.414+r*sin(i*PI/12),z+r*cos(i*PI/12)])
    g.panel(0,s*1.117,.086,arch(.468),0)
    g.use('painted',burnt?ash:0x252f32)
    g.panel(0,s*1.142,.051,[...arch(.502),...arch(.454).reverse()],.004)
   }
   g.setPivot(x,r,z,0,0,-s*PI/2)
   g.use('rubber',burnt?0x080807:0x090a09)
   const tread=close?[[-.145,.333],[-.117,.414],[.119,.417],[.158,.389],[.164,.306],[.141,.241]]:
    [[-.139,.407],[.13,.417],[.157,.321]]
   g.loft(tread.map(([y,radius])=>[y,0,0,radius*r/.417,radius]),n)
   if(close&&!flat){
    g.use('rubber',0x161918)
    for(let j=0;j<16;j++){
     const a=TAU*j/16
     g.box(.378*cos(a),.057,.378*sin(a),.069,.208,.091,0,[0,-a,.04])
    }
   }
   g.use('painted',burnt?0x352d23:0x59605c)
   g.loft([[.142,0,0,.244,.244],[.173,0,0,.252,.252],[.19,0,0,.19,.19],[.176,0,0,.164,.164]],n)
   if(close){
    g.use('rubber',shadow)
    g.loft([[.178,0,0,.138,.138],[.19,0,0,.117,.117]],12)
    g.use('painted',burnt?0x221f1b:0x434a4b)
    g.loft([[.19,0,0,.091,.091],[.204,0,0,.072,.072]],12)
    g.use('painted',burnt?ash:0x7b8079)
    for(let i=0;i<6;i++){
     g.use('painted',burnt?ash:0x86877d)
     const a=i*TAU/6,u=.14*cos(a),v=.14*sin(a)
     g.pin([u,.182,v],[u,.198,v],.025,6)
     const b=a+.524
     g.use('rubber',seal)
     g.pin([.186*cos(b),.18,.186*sin(b)],[.186*cos(b),.201,.186*sin(b)],.028,6)
    }
   }
   g.restore()
  }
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
 shell(2.144,[[-2.52,.602],[-2.513,1.277],[-2.218,2.094],[-2.054,2.247],[-.842,2.247],[-.83,.64]],.049)
 g.box(0,1.485,.838,2.296,1.741,3.372,close?.055:0)
 g.box(0,2.337,.838,2.35,.086,3.395,close?.022:0)
 g.use('rubber',seal)
 g.box(0,1.71,-2.369,2.066,.951,.051,0,[.346,0,0])
 g.use('glass',glass)
 g.box(0,1.715,-2.4,1.929,.837,.021,0,[.346,0,0])
 g.use('rubber',shadow)
 g.box(0,.957,-2.494,1.268,.441,.132)
 skin(0x34494e)
 g.box(0,1.192,-2.523,2.099,.132,.085)
 g.box(0,.526,-2.596,.64,.163,.008)
 if(close){
  for(let i=0;i<5;i++)g.box(0,.766+.075*i,-2.571,1.169,.023,.026,0)
  g.use('painted',0x949c90)
  g.box(0,.941,-2.586,.213,.158,.021,.009)
  g.use('rubber',seal)
  for(const s of sides){
   g.pin([s*.42,1.302,-2.568],[s*.42+.323,1.54,-2.481],.015,6)
   g.pin([s*.42-.105,1.46,-2.521],[s*.42+.397,1.562,-2.483],.022,6)
  }
 }
 for(const s of sides){
  g.use('rubber',seal)
  g.box(.852*s,.94,-2.513,.37,.318,.106)
  const window=(depth,profile)=>g.panel(0,s*depth,.026,profile.map(([z,y])=>[y,z]),0)
  window(1.075,[[-2.426,1.23],[-2.129,2.13],[-1.012,2.13],[-1.012,1.23]])
  g.use('glass',glass)
  window(1.097,[[-2.353,1.29],[-2.076,2.059],[-1.085,2.059],[-1.085,1.29]])
  g.use('painted',0xe5e1ce)
  g.box(.823*s,.942,-2.569,.251,.184,.041,close?.016:0)
  g.use('painted',ochre)
  g.box(s*.99,.94,-2.573,.067,.181,.029)
  // Low-contrast blue band and inspection stripe identify the motor pool.
  g.box(s*1.151,1.148,.843,.012,.258,3.274)
  skin(0x293e43)
  g.box(s*1.076,1.12,-1.684,.027,.16,1.62)
  g.box(s*1.155,1.114,.839,.01,.189,3.296)
  g.box(s*.541,1.441,2.531,1.04,1.721,.054,close?.012:0)
  skin()
  g.box(s*.543,1.464,2.559,.984,1.595,.02)
  g.use('painted',0x712b1e)
  g.box(s*1.07,.99,2.552,.114,.487,.049)
  if(!close)continue
  g.use('rubber',shadow)
  g.box(.559*s,.389,2.56,.31,.098,.04)
  g.box(.561*s,.723,2.556,.27,.058,.049)
  g.box(s*1.154,.689,.791,.013,.084,3.31)
  g.box(s*1.051,.269,1.982,.225,.454,.039,0,[.12,0,0])
  g.box(s*1.079,.905,-.964,.019,.976,.026)
  g.box(s*1.101,1.068,-1.189,.042,.057,.196)
  g.box(s*1.116,1.704,-1.891,.018,.78,.048)
  g.box(s*1.13,1.435,-2.198,.088,.319,.186,.021)
  g.box(s*1.152,1.407,-.688,.01,1.577,.038)
  g.box(s*.084,1.334,2.582,.037,.287,.024)
  g.use('painted',0x7a837c)
  for(const z of [-.777,2.432])g.box(s*1.16,1.48,z,.023,1.638,.065)
  for(const z of [-.695,.195,1.68,2.347]){
   g.box(s*1.159,2.211,z,.018,.11,.056)
   g.box(s*1.159,.655,z,.018,.077,.056)
  }
  g.box(s*1.155,2.267,.847,.035,.079,3.288)
  g.use('rubber',0x292c2b)
  for(let k=0;k<4;k++)g.box(s*1.088,.743,-2.25+k*.079,.026,.13,.027)
  g.use('painted',0x676963)
  for(let k=0;k<4;k++)g.box(.665*s,1.476+k*.14,2.577,.446,.041,.011)
  g.box(.163*s,1.196,2.588,.214,.04,.016)
  g.box(s*1.084,.501,-2.477,.111,.107,.113)
  g.box(s*.361,.568,-2.566,.074,.039,.043)
  for(const z of [-.338,1.677])g.box(0,2.368,z,2.263,.023,.081)
  for(const y of [.788,1.74,2.118])g.box(s*.989,y,2.578,.151,.068,.033)
  g.use('painted',0xadb9af)
  for(let i=0;i<3;i++)g.box(s*1.166,1.115,-.359+.13*i,.01,.151,.052,0,[.38,0,0])
  g.box(s*1.068,1.088,2.582,.095,.063,.019)
 }
 return g
}
// Abandoned vans retain the buckled load box. A fresh rocket collapse loses
// the whole upper shell, matching the reduced cover height in the simulation.
export function salvage(l){
 const close=l===1,g=new Sculpt('salvage'+l,l)
 g.radius=.307
 underframe(g,true)
 const plate=(width,zy,r=.023)=>g.panel(0,0,width,zy.map(([z,y])=>[y,z]),close?r:0)
 g.use('painted',charcoal)
 plate(2.184,[[-2.495,.49],[-2.475,1.31],[-1.838,1.487],[-1.31,1.421],[-.86,1.58],[.361,1.53],[1.213,1.57],[2.54,1.298],[2.522,.574]])
 g.use('metal',0x635746,null,.59)
 plate(2.283,[[-2.489,1.577],[-2.364,1.619],[-1.924,1.628],[-1.561,1.602],[-1.012,1.624],[-.487,1.591],[-.25,1.612],[.347,1.589],[.929,1.63],[2.49,1.593],[2.546,1.018],[-2.482,1.069]])
 g.use('painted',ash)
 g.box(0,.925,-2.479,1.95,.41,.099,0,[.11,0,-.041])
 for(const s of sides){
  g.box(s*1.084,.892,.486,.111,.794,3.987,0,[s*.047,.007*s,.023])
  g.box(s*1.111,.94,-1.842,.069,.588,1.141,0,[-.065,-s*.023,0])
  g.use('painted',primer)
  g.box(s*1.144,1.09,.524,.038,.097,3.87,0,[s*.048,.003,0])
  g.box(s*1.142,.616,.157,.043,.071,2.239,0,[-s*.098,0,0])
  g.use('rubber',seal)
  g.box(.848*s,.986,-2.536,.296,.17,.056)
  if(close){
   if(s<0)for(let j=0;j<5;j++)g.box(0,.81+.063*j,-2.546,1.138,.034,.018,0,[0,.012,j*.019])
   g.box(s*1.149,.927,-1.084,.027,.398,.044)
   for(let j=0;j<8;j++)g.box(s*1.151,.914+.063*sin(j*8),-.55+.398*j,.018,.076,.31,0,[sin(j*3.8)*.55,0,0])
  }
  g.use('painted',ash)
 }
 g.joint('twisted')
 g.use('metal',0x605347,null,.69)
 plate(2.157,[[-2.427,1.246],[-2.156,1.967],[-1.759,2.093],[-1.361,2.056],[-.574,1.976],[.31,2.116],[.946,2.19],[2.491,2.074],[2.493,1.258]])
 g.use('rubber',seal)
 g.box(0,1.53,-2.34,1.979,.625,.083,0,[.417,0,0])
 for(const s of sides){
  g.use('painted',charcoal)
  g.panel(0,s*1.094,.07,[[1.327,-2.334],[1.829,-2.064],[1.859,-1.809],[1.706,-1.037],[1.297,-1.019]],.004)
  g.box(s*1.111,1.77,1.288,.039,.487,2.18,0,[s*.068,0,0])
  g.use('painted',primer)
  g.box(s*1.132,1.742,-.71,.072,.05,1.602,0,[-.16,0,0])
  g.box(s*1.099,2.003,1.523,.094,.052,1.906,0,[.08,0,.033])
  if(close){
   for(let i=0;i<4;i++){
    const a=.297+i*.627
    g.box(s*1.145,1.669,a,.036,.641,.065,0,[.23*cos(i*17),0,0])
   }
   g.use('painted',ash)
   g.pin([s*.654,1.315,-2.465],[s*.447,1.755,-2.304],.029,6)
   g.pin([s*.447,1.755,-2.304],[s*.095,1.823,-2.253],.023,6)
  }
 }
 return g
}
