import {addPaving} from './paving.js'
import {entrances,stationData} from './geodata.js'
import {pole,box,wall,face,plane,local,shadow,zone,S,C,PI,T,WHITE} from './geo.js'
import {mats,txt,rect} from './paint.js'
import {surface,LIT,GROUND} from './render.js'
import {reserved} from './network.js'
let exitStep,glazing
export function metroMouth(id){
 const [, ,i,exit]=entrances[id],t=stationData[i]
 if(!exitStep){
  exitStep=surface(256,256,g=>{
   let t=g.createLinearGradient(0,0,0,256);t.addColorStop(0,'#141e27');t.addColorStop(.56,'#243340');t.addColorStop(1,'#8a908c')
   rect(g,t,0,0,256,256)
   for(let j=0;j<16;j++){let y=123+j*j*.58;rect(g,'#131a21',0,y,256,2);rect(g,'#f7e29d',0,y,256,1)}
   for(let x of [0,128,256])for(let d of [-1,1]){
    g.strokeStyle='#d5dfdd';g.lineWidth=3;g.beginPath();g.moveTo(x+d*3,193);g.lineTo(128+(x-128)*.58+d*3,119);g.stroke()
   }
   rect(g,'#255651',60,76,136,23);txt(g,'↓   地铁乘车',128,86,13)
  })
  glazing=surface(128,128,g=>{
   let t=g.createLinearGradient(0,0,20,128);t.addColorStop(0,'#33516a');t.addColorStop(.45,'#679cae');t.addColorStop(.66,'#b0d5dc');t.addColorStop(1,'#295872');rect(g,t,0,0,128,128)
   rect(g,'#edf3ea3d',10,0,12,128);rect(g,'#eefaff38',23,0,3,128);rect(g,'#192d4055',120,0,5,128)
  })
 }
 const M=surface(128,256,g=>{
  rect(g,'#22403e',0,0,128,256);rect(g,'#058269',0,0,128,122)
  g.strokeStyle='white';g.lineWidth=9;g.beginPath();g.arc(64,59,43,0,T);g.stroke()
  txt(g,'M',64,60,58)
  rect(g,'#cc2946',0,125,128,98);txt(g,exit,64,177,78,'white',105)
  txt(g,t[0]+'站',64,239,21,'#f1f9fa',112)
 },2)
 const arc=(v,z,r=1)=>[r*2.91*C(v),2.41+r*1.78*S(v),z]
 for(let k=0;k<16;k++){
  const a=k*PI/16,b=a+PI/16
  face(arc(b,-8.18),arc(b,1.55),arc(a,1.55),arc(a,-8.18),0x91c9dd,glazing,.73+.21*S(a),5,.6)
  for(let z of [-8.2,-6.25,-4.32,-2.39,-.46,1.52]){
   face(arc(a,z,1.05),arc(b,z,1.05),arc(b,z+.131,1.05),arc(a,z+.131,1.05),0xf0f0e9)
   face(arc(a,z+.134,1.05),arc(b,z+.134,1.05),arc(b,z+.134,.98),arc(a,z+.134,.98),0xd6dedb)
  }
  face(arc(a,1.59),arc(b,1.59),[2.91*C(b),2.38,1.59],[2.91*C(a),2.38,1.59],0x598597)
 }
 box(0,1.21,-3.62,5.51,2.42,9.43,0x293f4f)
 for(let s of [-1,1]){
  box(s*2.82,.38,-3.31,.22,.76,9.84,0xa2afb3)
  for(let j=0;j<5;j++){
   let z=-7.27+1.946*j
   wall(2.843*s,1.54,z,1.95,1.68,PI/2,WHITE,glazing)
   box(s*2.87,1.32,z+.95,.159,2.52,.17,0xf0f3ec)
  }
  box(2.68*s,1.46,1.57,.29,2.93,.31,0xe7e8de)
  box(s*2.86,2.37,-3.3,.245,.17,9.93,0xe6ebe7)
 }
 wall(0,1.29,1.126,5.12,2.57,0,WHITE,exitStep)
 for(let j=0;j<3;j++){
  box(0,.07+j*.112,2.43-j*.43,5.54,.14+j*.11,.46,0xb3b3ac)
  plane(0,.148+j*.111,2.62-j*.43,5.36,.042,0xf3d268,GROUND)
 }
 for(let s of [-1,0,1]){
  pole(s*2.46,.49,2.49,.043,.95,0x949fa0,6,1)
  box(2.46*s,.97,1.95,.083,.11,1.29,0xc9d1cc)
 }
 box(0,3.08,1.74,5.58,1.23,.29,0x065148,true)
 wall(0,3.08,1.899,5.51,1.21,0,WHITE,mats.metro[id])
 pole(-3.12,1.84,1.16,.102,3.68,0x65727b,8,1)
 box(-3.12,4.23,1.16,1.03,2.05,.29,0x45525c,true)
 wall(-3.12,4.23,1.318,1,2,0,WHITE,M);wall(-3.12,4.23,1.002,1,2,PI,WHITE,M)
 box(0,.12,-8.17,5.77,.24,.33,0xa2acaf)
 wall(0,1.42,-8.26,5.69,2.49,PI,WHITE,glazing)
}
// Modules are interrupted at driveways, stations and road crossings. These are
// visual reconstructions of the rain shelters, not a surveyed pedestrian graph.
export function walkwayKit({hits,road,solid}){
 const colors=[0xe2875d,0xf8c851,0x65b89a,0x65aabc,0xe57468,0xc4cf7b,0x9cb0bf]
 for(let [x,z,a,N] of [[-480.2,-1468,-.06,10],[-425,-1481,-.074,9],[-424,-1651,-.018,10],[-475,-1678,-.011,10],[-389,-2431,.26,9],[-435,-2469,.32,9],[-317,-2641,.45,10],[88,-3212,.68,10],[65,-3157,.68,9],[-66,-3122,.68,8]]){
  let first=true
  for(let i=0;i<N;i++){
   const px=x+4.21*i*S(a),pz=z-4.21*i*C(a)
   if(reserved(px,pz)||hits(px,pz,2)||road(px,pz,-1.8)){first=true;continue}
   zone(px,pz,256)
   const bounds=[[-1.55,-2.11],[1.55,-2.11],[1.55,2.11],[-1.55,2.11]].map(([u,v])=>[px+u*C(a)-v*S(a),pz+u*S(a)+v*C(a)])
   addPaving(bounds,.107)
   local(px,0,pz,a,()=>{
    plane(0,.107,0,3.1,4.22,WHITE,mats.terrace,1,1.3)
    plane(1.01,.112,0,.264,4.22,0xf1c05e,GROUND)
    for(let q of first?[-2.07,2.07]:[-2.07]){
     pole(0,1.4,q,.11,2.8,0xe6eae5,7,1)
     for(let s of [-1,1])face([0,2.36,q],[s*1.19,3.24,q],[s*.93,3.24,q],[0,2.62,q],0xfafaf6)
     box(0,3.2,q,3.31,.135,.093,0xdce3e1,true)
    }
    for(let t of [-1.58,0,1.58])box(t,3.26,0,.082,.153,4.24,0xf5f7f3,true)
    for(let s of [-1,1])for(let j=0;j<4;j++)
     plane(s*.8,3.28,1.578-j*1.052,1.53,1.013,(i+j)%4===0?0xe2e8e4:colors[(i*7+j*2+s+2+i)%7])
   })
   first=false;shadow(px+1.95,pz-1.6,3.38,4.22,.4,a)
   const sx=px+S(a)*2.07,sz=pz-C(a)*2.07
   if(!road(sx,sz,-.23))solid(sx,sz,.22,.22,3,a)
  }
 }
}

