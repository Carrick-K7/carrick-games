// Two sealed workshops. Each stair has a street entrance, two 17-riser
// flights, a halfway rest and a full-depth turn onto the maintenance roof.
const workshop=(x,z,name,c)=>{
 const w=11,d=16,h=6
 const flights=[-1,1].map(s=>{
  const cx=x+s*6.75
  return {x:cx,z:z+s*.5,w:2.5,d:15,s,point:t=>({x:cx,z:z+s*(t-7)})}
 })
 const plant=[-1,1].map(s=>({x:x+s*2,z:z-s*2.5,w:2.5,d:2.1,h:1.42}))
 const inner=-Math.sign(x)
 const ladder={x:x-4*inner,z:z+d/2*inner,h,s:inner}
 return {x,z,w,d,h,c,name,flights,plant,ladder,goal:{x:x+inner*4,z:z+inner*3,y:h}}
}
export const roofs=[workshop(-39,18,'西库屋顶',3),workshop(39,2,'东库屋顶',2)]
export function roofAt(x,z){
 const r=roofs[+(x>0)]
 if(Math.abs(x-r.x)>8||Math.abs(z-r.z)>8)return
 if(Math.abs(x-r.x)<=r.w/2||Math.sign(x-r.x)*(z-r.z)>=-7)return r
}
export function roofFloor(r,x,z){
 if(Math.abs(x-r.x)<=r.w/2)return r.h
 const t=(z-r.z)*Math.sign(x-r.x)+7
 return Math.min(t,5)*.6+Math.min(5,Math.max(0,t-7))*.6
}
export function stairCeiling(x,z){
 const r=roofAt(x,z)
 if(!r||Math.abs(x-r.x)<=r.w/2)return Infinity
 const t=(z-r.z)*Math.sign(x-r.x)+7
 return Math.abs(t-8.5)<=.12?6.25:t>=2?8.28:Infinity
}
export function treads(fn){
 for(const t of [0,7]){
  for(let i=0;i<17;i++)fn(t+(i+.5)*5/17,5/17,(t?3:0)+3*(i+1)/17)
  const depth=t?3:2
  fn(t+5+depth/2,depth,t?6:3)
 }
}
// Shared by the renderer and collision. Screens block long views down the
// spawn roads. The lower central section looks back into the freight yard.
export function roofPanels(r,place){
 for(const {s} of r.flights){
  if(s!==r.ladder.s)place('guard',s*1.25,s*7.87,13.5,.26,2.28,6)
  else{
   // The maintenance opening is screened from the spawn roads, even at
   // eye level on the top rung. Keep the street entrance below it clear.
   const x=r.ladder.x-r.x,z=r.ladder.z-r.z
   place('guard',-s*5.11,s*7.87,.78,.26,2.28,6)
   place('guard',s*2.36,s*7.87,11.28,.26,2.28,6)
   // The roadside jamb extends to the footing. The inner face is open
   // below the screen so players can approach from the loading door.
   place('guard',x-s*.8,z+s*.7,.16,1.4,8.28,0)
   place('guard',x+s*.8,z+s*.7,.16,1.4,4.73,3.55)
   place('guard',x,z+s*1.46,1.76,.12,4.73,3.55)
  }
  if(s===Math.sign(r.x)){
   place('guard',s*5.37,-s*1.5,.26,13,2.28,6)
   place('guard',s*7.93,s*1.5,.14,13,2.28,6)
  }else{
   place('guard',s*5.37,-s*3.5,.26,9,2.28,6)
   place('guard',s*5.37,s*3,.26,4,1.2,6)
   place('guard',s*7.93,-s*1.5,.14,7,2.28,6)
   place('guard',s*7.93,s*6.5,.14,3,2.28,6)
   // Deep vertical fins preserve a view of the yard, shielding the side roads.
   for(const t of [2,3,4,5])place('guard',s*8.25,s*t,.8,.14,2.28,6)
  }
  place('guard',s*6.75,s*1.5,2.5,.24,2.03,6.25)
  place('ceiling',s*6.75,s*1.5,2.5,13,.16,8.28)
 }
}
export function buildRoofs(put){
 for(const r of roofs){
  const {x,z,w,d,h,c}=r
  put('depot',x,z,w,d,h,c).roof=true
  for(const u of r.plant)put('plant',u.x,u.z,u.w,u.d,u.h,0,h)
  roofPanels(r,(type,dx,dz,w,d,h,y)=>put(type,x+dx,z+dz,w,d,h,0,y))
  for(const f of r.flights){
   const {s}=f
   put('guard',f.x,z-s*5,2.51,.13,1.37,0,6.915)
   put('guard',f.x,z-s*5,2.38,.11,.66,0,4.25)
   treads((t,len,y)=>{
    const p=f.point(t)
    put('deck',p.x,p.z,f.w,len,y).stair=true
    put('stringer',p.x+s*1.18,p.z,.14,len,y+.8)
   })
  }
 }
}
