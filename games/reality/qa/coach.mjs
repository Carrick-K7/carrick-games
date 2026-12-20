// Vehicle geometry, kept in the test suite.
import {busPose} from '../dist/sg-service.js'
import {uv,inConcourse,eastU,eastV} from '../dist/sg-boon.js'
import {inBlock} from '../dist/sg-net.js'
export const clamp=(a,l,h)=>Math.min(h,Math.max(l,a))
export function stepDoor(c,dt){
 c.door+=clamp((c.open?1:0)-c.door,-dt*1.62,dt*1.62)
}
export const body=(t,at)=>({...busPose(t,at),spec:'bus',route:t.no,v:0,door:1,open:true,steer:0,travel:0})
export const collision=(s,k=-1)=>{
 for(let m of [-6,-3,0,3,6])for(let side of [-1.29,1.29]){
  const x=s.x+Math.sin(s.h)*m+Math.cos(s.h)*side,z=s.z-Math.cos(s.h)*m+Math.sin(s.h)*side
  const [u,v]=uv(x,z)
  if(inBlock(x,z,s.elev)||inConcourse(u,v))return 'wall '+[u,v].map(t=>t.toFixed(2))
  if(k>=6&&Math.abs(u-eastU)<6.3)for(let n=6;n<15;n++){
   if(n!==k&&Math.abs(v-eastV(n))<1.6)return 'neighbour '+(n+1)
  }
 }
}
