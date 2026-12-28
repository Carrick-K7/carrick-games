import {roofs,treads,roofPanels} from './roofs.js?v=2.22.20'
const frame=0x344951,shadow=0x16262d,aluminium=0xa9b9b8,safety=0xf0b546,light=0xffedc7
// Galvanized wall ladder, with standoffs clear of the shutter and a
// through exit. Local +Z is the street side on both warehouses.
function ladderArt(g,{x,z,h,s}){
 g.at(x,0,z,s>0?0:Math.PI)
 for(const k of [-1,1]){
  const a=k*.45
  g.box(a,h*.5+.09,.32,.075,h-.18,.094,frame,'plate')
  g.box(a,h*.5+.09,.37,.067,h-.18,.012,safety)
  for(const y of [.33,1.87,3.37,4.87,5.78]){
   g.box(a,y,.074,.17,.24,.075,frame)
   g.box(a,y,.19,.058,.083,.275,aluminium)
   for(const dy of [-.076,.076])g.cyl(a,y+dy,.12,.04,.04,.04,shadow,'flat',Math.PI/2)
  }
  // The last meter is a continuous handhold, clear of the opening.
  g.cyl(a,h+.5,.32,.071,1.11,.071,safety)
  g.beam([a,h+1.04,.32],[a,h+1.04,-.49],.07,.07,safety,'flat','cyl')
  g.cyl(a,h+.52,-.49,.071,1.08,.071,safety)
  g.box(a,h+.02,-.49,.16,.04,.18,frame)
  for(const v of [.32,-.49])g.ball(a,h+1.04,v,.078,.079,.078,safety)
  // A pair of chevrons mark the ascent under the overhead screen.
  for(const y of [.056,.39])g.beam([k*.29,y+1.07,.087],[0,y+1.3,.087],.064,.018,safety)
  g.box(k*.803,5.89,1.442,.15,4.76,.18,frame)
  g.box(k*.77,3.62,1.54,.078,.135,.02,safety)
 }
 for(let i=1;i<=20;i++){
  const y=.3*i
  g.cyl(0,y,.32,.048,.878,.048,i===1||i===20?safety:aluminium,'flat',0,0,Math.PI/2)
  g.box(0,y+.021,.32,.8,.009,.028,frame)
 }
 g.box(0,3.65,1.529,1.55,.16,.042,safety)
 g.box(0,4.19,1.545,1.56,.55,.068,frame)
 g.add('plane',0,4.19,1.582,1.48,.48,1,0xffffff,'ladderExit')
 g.box(0,4.48,1.59,1.61,.07,.18,shadow)
 g.box(0,4.443,1.636,1.2,.013,.084,light,'light')
 g.box(0,h+.009,-.14,1.31,.02,.28,frame)
 g.box(0,h+.021,-.23,1.31,.014,.059,safety)
 g.add('plane',0,h+.75,1.387,1.22,.4,1,0xffffff,'ladderExit',0,Math.PI)
}
export function roofArt(g,m,word){
 word(m,'ladderExit','LADDER   /   6 M','#192931','#ffce70',62)
 word(m,'roofEntry','ROOF  ACCESS','#152c33','#ffda88',64)
 for(const r of roofs){
  const west=r.x<0,coat=west?0x97452c:0x25616b
  const mark=west?'westBay':'eastBay'
  word(m,mark,(west?'W':'E')+'    /    SERVICE',west?'#733b29':'#164b56','#ffedcd',57)
  g.at(r.x,0,r.z)
  // Metal coping, flashing and the walkable membrane share the collider height.
  g.box(0,r.h-.08,0,r.w+.03,.16,r.d+.03,0x758285,'cement',0,0,0,3,4)
  for(const s of [-1,1]){
   g.box(0,r.h-.17,s*8.1,r.w,.36,.26,coat,'plate')
   g.box(0,r.h-.34,s*8.14,r.w,.06,.27,shadow)
   for(const v of [1,3,5])g.box(0,r.h+.005,s*v,r.w-.35,.012,.035,frame)
  }
  roofPanels(r,(type,x,z,w,d,h,y)=>{
   g.box(x,y+h/2,z,w,h,d,type==='ceiling'?frame:coat,'plate',0,0,0,Math.max(w,d)/3,1)
   if(type==='ceiling')return
   g.box(x,y+h-.04,z,w+.04,.09,d+.04,h<2?safety:frame)
   g.box(x,y+.11,z,w+.03,.22,d+.03,frame)
   if(h<2||y>6||w<1&&d<1)return
   const length=Math.max(w,d),n=Math.ceil(length/2.3)
   for(let i=0;i<=n;i++){
    const t=(i/n-.5)*(length-.12)
    g.box(x+(w>d?t:0),y+h/2,z+(w>d?0:t),w>d?.095:w+.068,h,d>w?.095:d+.068,frame)
   }
   g.box(x,y+1.81,z,w+.022,.08,d+.022,aluminium)
  })
  ladderArt(g,r.ladder)
  for(const u of r.plant){
   g.at(u.x,r.h,u.z)
   g.box(0,.12,0,u.w,.24,u.d,frame)
   g.box(0,.78,0,u.w-.04,1.16,u.d-.04,aluminium,'plate')
   g.cyl(0,1.37,0,1.8,.1,1.8,shadow)
   g.cyl(0,1.416,0,.35,.035,.35,frame)
   for(const s of [-1,1]){
    g.box(0,.79,s*1.03,2.12,.79,.04,shadow)
    for(let i=0;i<6;i++)g.box(0,.49+i*.12,s*1.06,2.05,.032,.07,frame,'flat',s*.28)
   }
  }
  for(const f of r.flights){
   const p=f.point(0)
   g.at(p.x,0,p.z,f.s>0?0:Math.PI)
   treads((t,d,y)=>{
    g.box(0,y*.5,t,f.w,y,d,0x6c7b7d,'cement',0,0,0,1,y/2)
    g.box(0,y-.052,t,2.33,.11,d+.008,0x97a3a3,'plate')
    g.box(0,y-.035,t-d/2+.022,2.36,.088,.06,safety)
    g.box(1.18,(y+.8)/2,t,.14,y+.8,d,coat,'plate',0,0,0,1,(y+.8)/3)
   })
   for(const [a,b,y,dy] of [[0,5,0,3],[5,7,3,0],[7,12,3,3],[12,15,6,0]]){
    for(const side of [-1,1]){
     if(side<0&&a===12)continue // The last landing opens onto the roof.
     const x=side*1.065
     g.beam([x,y+1.01,a],[x,y+dy+1.01,b],.075,.075,safety)
     for(let t=0;t<b-a;t++)g.box(x,y+dy*t/(b-a)+.5,a+t,.05,1.03,.05,frame)
    }
    g.beam([1.26,y+.77,a],[1.26,y+dy+.77,b],.13,.16,frame)
   }
   for(const t of [2.1,5,8.5,12,14.87]){
    g.box(1.19,4.17,t,.21,8.34,.19,frame)
    g.box(1.19,.6,t,.27,1.2,.28,shadow)
    g.box(1.19,.97,t,.28,.26,.29,safety)
    g.box(0,8.17,t,2.53,.22,.18,frame)
   }
   g.box(0,8.32,2,2.6,.24,.21,frame)
   g.box(0,7.6,2,2.51,1.37,.13,coat)
   g.add('plane',0,7.59,1.923,2.28,.64,1,0xffffff,mark,0,Math.PI)
   g.add('plane',0,7.22,8.369,2.29,.59,1,0xffffff,'roofEntry',0,Math.PI)
   g.box(0,6.23,8.5,1.91,.045,.14,light,'light')
   g.box(0,8.18,13.3,1.83,.06,.16,light,'light')
   // An address sign hung from the first cross member reads at street height.
   g.box(0,4.58,2,2.38,.66,.11,frame)
   g.add('plane',0,4.58,1.935,2.32,.59,1,0xffffff,'roofEntry',0,Math.PI)
   for(const s of [-1,1]){
    g.box(s*.93,5.95,2,.04,2.09,.04,frame)
    for(const t of [-.36,-.82])g.beam([0,.045,t],[s*.6,.045,t-.34],.1,.04,safety)
   }
  }
 }
 g.reset()
}
