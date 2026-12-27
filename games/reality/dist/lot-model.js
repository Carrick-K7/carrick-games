import {model,plane,box,pole} from './geo.js'
import {draw,LIT} from './render.js'
import {parkingLots,bayWidth as W,bayLength as L} from './parking.js'
let mesh,indoor,highlight
const chalk=0xf9f4db,amber=0xf4bf52,blue=0x1364b9
function paint(covered=false){
 // Local -Z points away from the street. Flat markings at the wheel contact plane.
 const tint=covered?LIT:0
 if(!covered)plane(0,0,4.55,12,17.4,0x525959)
 for(const x of [-5.8,5.8])plane(x,.006,4.7,.11,16.6,amber)
 for(let i=-1.5;i<=1.5;i++)plane(W*i,.009,0,.095,L+.1,chalk,tint)
 for(let j=-1;j<=1;j++){
  const x=j*W
  plane(x,.01,-L/2,W,.1,chalk,tint)
  for(const d of [-1,1]){
   plane(x+d*(W*.5-.23),.01,L/2,.45,.09,chalk,tint)
   plane(x+d*.73,.01,-2.97,.5,.085,amber)
  }
  // Stencilled digits, read from the entrance.
  const seg=[[0,-.32,.41,.085],[.18,-.16,.085,.32],[.18,.16,.085,.32],[0,.32,.41,.085],[-.18,.16,.085,.32],[-.18,-.16,.085,.32],[0,0,.41,.085]]
  for(const [u,pattern] of [[-.29,'012345'],[.29,['12','01643','01236'][j+1]]]){
   for(const digit of pattern){
    const [a,b,w,d]=seg[digit];plane(x+u+a,.011,3.95+b,w,d,chalk,tint)
   }
  }
 }
 for(let i=0;i<12;i++)plane((i-5.5)*.95,.007,12.65,.55,.11,chalk,tint)
 for(const d of [-1,1]){
  const x=5.49*d
  pole(x,1.28,-3.63,.055,2.56,0x909aa3)
  box(x,2.25,-3.63,1.03,1.15,.074,chalk)
  box(x,2.25,-3.63,.94,1.06,.09,blue)
  for(const [dx,y,w,h] of [[-.195,2.25,.13,.8],[.01,2.59,.42,.12],[.01,2.24,.42,.12],[.22,2.415,.12,.35]]){
   box(x+dx,y,-3.575,w,h,.026,0xffffff)
   box(x-dx,y,-3.685,w,h,.026,0xffffff)
  }
  box(x,.35,-3.63,.18,.7,.2,0x344754)
  for(let y of [.24,.49])box(x,y,-3.63,.19,.11,.21,amber)
 }
}
export function drawLots(city,cam,car,placement){
 for(const lot of parkingLots(city)){
  if((cam[0]-lot.x)**2+(cam[2]-lot.z)**2>310**2)continue
  const lotMesh=lot.approach?(indoor??=model(()=>paint(true))):(mesh??=model(paint))
  const y=city==='sg'?(lot.floor||0)+(lot.level?.079:.06):.016
  const place=placement?placement(lot.x,y,lot.z):draw
  place(lotMesh,lot.x,y,lot.z,lot.h)
  if(!car?.parkingAim?.startsWith(lot.id+'-'))continue
  if(!highlight)highlight=model(()=>{
   for(const k of [-1,1]){
    plane(k*(W/2-.115),.023,0,.1,L,0xc8fa67)
    plane(0,.024,k*(L/2-.11),W-.2,.105,0xc8fa67)
   }
  })
  const offset=(Number(car.parkingAim.at(-1))-2)*W
  place(highlight,lot.x+lot.c*offset,y,lot.z+lot.s*offset,lot.h)
 }
}
