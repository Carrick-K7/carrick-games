// Upper level lighting confined to the recesses of block 659. No changes
// to the city sky or the day/night exposure of the street below.
import {db} from './sg-net.js'
import {lightMap,shade} from './sg-interior.js'
import {concreteGrain} from './sg-slab.js'

export const fixtures={}
// The tube spacing, ceiling pools and bands on the rear wall share a phase.
export const lamps=[-.252,.252]
const {cos,abs,min,exp,PI}=Math
function flecks(){
 const grain=atob(concreteGrain)
 return (x,y)=>{
  const p=(x&127)+128*(y&127)
  return (grain.charCodeAt(p>>1)>>(4*(p&1))&15)-7.5
 }
}
function* make(){
 const noise=flecks()
 const strip=u=>lamps.reduce((a,t)=>a+exp(-58*(u-.5-t)**2),0)
 fixtures.ceiling=yield* lightMap(256,256,function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const beam=min(u,1-u)
   const lamp=strip(u)*(exp(-24*(v-.74)**2)+exp(-24*(v-.27)**2))
   const l=(night?49:83)+12*v+lamp*(night?78:70)
    -21*exp(-13*v)-32*exp(-beam*28)+noise(i,j)
   return [l+8*lamp,l+3,l+7-lamp*13]
  })
 })
 fixtures.back=yield* lightMap(256,128,function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const spot=strip(u)*exp(-3*v*v),seam=abs((u*4)%1-.5)
   const k=exp(-24*min(v,1-v,u,1-u)),band=v>.404&&v<.559
   const l=(night?42:77)+45*spot+noise(i,j)-32*k-(seam>.487?17:0)
   if(band)return [l*.51,l*.84,l*.86]
   if(v>=.559&&v<.597)return [l+18,l+8,l*.76]
   return [l+10*spot,l+4,l+5-7*spot]
  })
 })
 fixtures.slab=yield* lightMap(256,256,function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const l=(night?36:59)+noise(i,j)+21*v+28*strip(u)*exp(-3*v*v)
    -22*exp(-min(v,1-v,u,1-u)*18)
   return [l+1,l+4,l+6]
  })
 })
 // The outside render stays subject to district sunlight. A lap, the
 // protected strip under the coping, weep stains and the tie holes share
 // the same horizontal phase, once per structural bay.
 fixtures.render=yield* lightMap(256,64,function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const end=min(u,1-u)
   const joint=min(abs(u-.333),abs(u-.667))
   const under=exp(-19*v),stain=exp(-4*v)
   const water=(noise(i,33)+noise(i>>2,47)*1.38)*stain
   const split=26*exp(-340*joint)+9*exp(-80*joint)
   const scuff=exp(-8*(1-v))*(7+noise(i,0))
   const l=239+noise(i,j)*.9-44*under+water-38*exp(-48*end)-split-scuff
   const tint=night?.4:1
   return [l+4,l+4+tint,l+1-6*stain*tint]
  })
  for(const x of [9,76,94,161,179,246])for(const y of [12,51]){
   g.fillStyle='#ffffff96';g.fillRect(x-1,y,2,2)
   g.fillStyle='#3a42479a';g.fillRect(x-1,y-1,2,2)
  }
 },0)
 // Waterproofing laid along the block. All four roof corners stay on
 // the measured plan, including the slight skew at the east end.
 fixtures.membrane=yield* lightMap(256,256,function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const lines=(j%51)
   const lap=lines===0?-31:lines===1?12:lines<5?-7:0
   const joint=abs((u+Math.floor(j/51)*.375)%1-.5)
   const stain=cos(2*PI*u)*cos(2*PI*v)+.45*cos(2*PI*(u*3+v*2))
   const l=155+stain*(night?4:7)+noise(i,j)+lap-(joint<.003?19:0)
   return [l,l+4,l+2]
  })
 },0)
 fixtures.concrete=yield* lightMap(256,64,function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const drip=(cos(u*91)+cos(u*166)+noise(i,44)*.5)*exp(-5*v)
   const l=(night?62:168)+noise(i,j)+drip*3-31*exp(-v*18)-24*exp(-(1-v)*16)
   return night?[l*.85,l*.96,l+8]:[l,l+3,l-5]
  })
 })
}
let baking
export function prepareDeck(slices=Infinity){
 if(fixtures.concrete)return
 baking??=make()
 while(slices-- > 0)if(baking.next().done){baking=null;return}
}
let lastDistance=0
export function approachDeck(x,z){
 if(fixtures.concrete)return
 const b=db.blocks[1670]
 if(!b?.jm16)return
 const dx=x-b[5],dz=z-b[6],d=dx*dx+dz*dz
 const approaching=d<lastDistance
 lastDistance=d<1450*1450?d:0
 if(d<1000*1000||approaching)prepareDeck(2)
}
