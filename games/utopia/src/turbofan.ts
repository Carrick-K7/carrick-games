import { type Kit, distantCanopies, closeCastings, iron, ink } from './kit.ts'
import { paired, turn, mix } from './aeroLoft.ts'
import { casting } from './casting.ts'
import flange from './inletHub.json' with { type: 'json' }
import coarse from './inletHubFar.json' with { type: 'json' }
const {cos,sin,PI:pi}=Math

function shroud(fine:boolean) {
  return casting(fine?flange:coarse,676,106,'spinner-flange',bolt=>{
    for(let i=0;i<10;i++){
      const a=i*turn/10,x=296*cos(a),y=296*sin(a)
      bolt(x,y,10,-2,31.2,fine?16:8)
      bolt(x,y,20,31,49,6,a)
    }
    bolt(0,0,181,-2,74.2,fine?64:32)
    bolt(0,0,207,74,106,fine?72:40)
  })
}
export const spinner=shroud(true)
export const reducedSpinner=shroud(false)
distantCanopies.set(spinner,reducedSpinner)
closeCastings.add(spinner)

function lathe(name:string,profile:number[][]){
  return paired(name,(g,h)=>{
    g.patch(profile.length-1,h?72:32,(u,v)=>{
      const [x,r]=profile[Math.round(u*(profile.length-1))]
      return [x,r*sin(turn*v),r*cos(turn*v)]
    })
  })
}
const lip=lathe('rolled-lip',[
  [1.987,.612],[2.048,.615],[2.089,.612],[2.126,.599],[2.151,.577],[2.162,.553],
  [2.161,.528],[2.15,.508],[2.121,.493],[2.067,.488],[1.973,.49],[1.973,.604],[1.987,.612],
])
const cover=lathe('fan-cowl',[
  [.218,0],[.218,.49],[.272,.519],[.532,.55],[1.102,.593],[1.188,.6],[1.742,.609],[2.022,.612],
  [2.022,.542],[1.723,.538],[1.72,0],
])
const duct=lathe('fan-liner',[
  [1.491,0],[1.491,.566],[2.019,.537],[2.019,.49],[1.721,.487],[1.586,.469],[1.563,.366],[1.562,0],
])
const spool=lathe('spinner',[
  [1.802,0],[1.802,.111],[1.825,.111],[1.893,.105],[1.97,.078],[2.018,.047],[2.042,.021],[2.048,0],
])
const exhaust=lathe('exhaust-ring',[
  [-.223,.351],[-.131,.371],[.257,.464],[.361,.468],[.361,.278],[-.214,.313],[-.223,.317],[-.223,.351],
])
const jacket=lathe('turbine-outlet',[
  [-.304,0],[-.212,.112],[.084,.201],[.086,.302],[-.161,.316],[-.169,.335],
  [.281,.343],[.278,0],
])
const clips=lathe('fan-bands',[[.456,.532],[.457,.544],[.482,.547],[.483,.536],[.456,.532]])
// Paired surfaces curve in both chord and span. Open sectors between the
// vanes reveal the dark liner behind them. A spinner stripe turns with the hub.
const fan=paired('fan-blades',(g,h)=>{
  for(let i=0;i<22;i++){
    g.patch(h?12:8,h?9:5,(u,v)=>{
      const c=.5+.5*cos(turn*u)
      const a=i*turn/22+mix(.296,.234,v)*c+v*.049+v*v*.258
      const r=.139+.352*v
      return [1.738+.072*(.48-c)+.026*v+.009*sin(turn*u),r*sin(a),r*cos(a)]
    })
  }
})
const arc=paired('spinner-stripe',(g,h)=>{
  g.patch(2,h?64:38,(u,v)=>{
    const r=.023+.082*v
    const a=(.828*v+.225+u*.038)*turn
    const x=r<.047?mix(2.042,2.018,(r-.021)/.026):
      r<.078?mix(2.018,1.97,(r-.047)/.031):mix(1.97,1.893,(r-.078)/.027)
    return [x+.0027,r*sin(a),r*cos(a)]
  })
})
export function engines(k:Kit,col:number,angle:number){
  for(const s of [-1,1]){
    const z=s*3.11,y=.946
    k.add('round',.149,1.352,z,1.66,.368,.176,0xc0cacc,49,0,0,-.103)
    k.add('round',.843,1.357,z,.843,.139,.18,0xc0cacc,49,0,0,-.183)
    for(const [shape,c,fx] of [[cover,col,48],[lip,0xdde3e6,49],[duct,0x19212c,50],
      [exhaust,0x86969f,49],[jacket,0x343c43,49],[clips,ink,50],[spool,0x314257,49]] as const)
      k.add(shape,0,y,z,1,1,1,c,fx)
    k.add(fan,0,y,z,1,1,1,iron,49,0,angle)
    k.add(arc,0,y,z,1,1,1,0xfff9db,48,0,angle)
    k.add(spinner,1.753,y,z,.338,.338,.053,0xcbcdcb,49,pi/2,0,angle)
  }
}
