// NTU, 27211 to LHN. East and south offsets in the local shelter frame.
// The covered path centreline and the outline are OSM-derived, ODbL 1.0.
// The short connector across the access drive, clearance and rise are estimates.
export const base=[-15525,228.9,-3.649]
const [x0,z0,a]=base,c=Math.cos(a),s=Math.sin(a)
export const arcXZ=(u,v)=>[x0+c*u-s*v,z0+s*u+c*v]
export const arcUV=(x,z)=>[(x-x0)*c+(z-z0)*s,(z-z0)*c-(x-x0)*s]
export const arcPath=[
 [-.16292,1.38513,.15],[-6.6,1.06,.15],[-12.2,-.5,.15],[-32.5,0,.15],[-57,.28,.15],[-59,.3,.13],
 [-61.6,.39,.096],[-67.54,.54,.096],[-69.3,.6,.15],[-66.7,-26.2,.15],[-73.9,-29.7,.34],
 [-78.7,-33.9,.57],[-81.5,-37.4,.77],[-83.5,-40.5,.94],[-84.2,-43.7,1.09],
 [-84.5,-48.5,1.29],[-84.4,-53.2,1.48],[-83.6,-56.2,1.59],[-83.08,-61.05,1.59]]
const pieces=arcPath.slice(1).map(([u,v,y],i)=>{
 const [x,z,h]=arcPath[i],l=Math.hypot(u-x,v-z)
 return {x,z,h,l,du:(u-x)/l,dv:(v-z)/l,rise:(y-h)/l,i}
})
export function arcWalk(x,z){
 if(x< -15553||x> -15375||z<137||z>295)return
 const [u,v]=arcUV(x,z)
 if(u>6||u< -96||v>6||v< -73)return
 let d2=26,out
 for(const p of pieces){
  const t=Math.max(0,Math.min(p.l,(u-p.x)*p.du+(v-p.z)*p.dv))
  const dx=u-p.x-p.du*t,dz=v-p.z-p.dv*t,q=dx*dx+dz*dz
  if(q<d2){
   d2=q
   const side=dz*p.du-dx*p.dv
   out={u,v,i:p.i,t,d:Math.sqrt(q),side,y:p.h+t*p.rise}
  }
 }
 return out
}
export function arcBarrier(w){
 if(!w)return false
 const {u,v,i,d,side}=w
 // Railings and plant beds, with gaps at the street and the crossing.
 if(u< -81&&u> -86&&v< -61.64)return true
 if(i>=9&&d>1.32&&d<1.88&&v> -57&&v< -27)return true
 if(i===8&&v> -24&&v< -2&&Math.abs(side)>1.28&&Math.abs(side)<1.8)return true
 if(i>=2&&i<5&&u> -57&&u< -12.3&&Math.abs(side)>1.35&&Math.abs(side)<1.84)return true
 return false
}
export function arcGrade(w){
 if(w&&w.d<=(w.v< -55.5?3.9:1.82))return w.y
}
export const arcClose=(w)=>w&&w.d<2.3&&w.v< -59.2
export const arcMask=[103.68163605825,1.34761905424,1]
const [x,z]=arcXZ(-84.45,-48.62)
export const arcMark={slug:'arc',x,z,h:a+.104,eye:2.96,tilt:-.13,walk:true,zh:'南大北区教学楼',name:'NTU · The Arc / LHN'}
export const platformMark={slug:'lwn',id:'27211',x:x0,z:z0,h:a-Math.PI/2,eye:1.82,walk:true,zh:'李伟南图书馆站',name:'NTU · Lee Wee Nam Lib 27211'}
