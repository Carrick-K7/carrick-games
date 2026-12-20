// Coordinates (u,v) run across the gallery and along its two opposing flights.
// The customs office is shallower, so its flights run east/west.
export const upperLevel=3.8, slab=.32
// Close the strip between a loading door and the cladding wherever an
// upper landing meets the facade. Collision and the visible beam share it.
export function doorHead(room,side){
 return galleries[room.id]?.cross===side ? upperLevel-slab-.14 : side?3.95:4.6
}
export const galleries=[]
export function makeGalleries(halls){
 if(galleries.length)return
 for(const room of halls.slice(0,3)){
  const cross=room.id===2, W=(cross?room.d:room.w)/2,D=(cross?room.w:room.d)/2
  const a={room,cross,W,D,flights:[],landings:[],guards:[],windows:[],targets:[],
   point:(u,v)=>({x:room.x+(cross?v:u),z:room.z+(cross?u:v)})}
  const rect=(u,v,w,d)=>({...a.point(u,v),w:cross?d:w,d:cross?w:d,u,v})
  const floor=(l,r,b,t)=>a.landings.push(rect((l+r)*.5,(b+t)*.5,r-l,t-b))
  const guard=(u,v,w,d,h)=>a.guards.push({...rect(u,v,w,d),h})
  const band=W-2.95,walk=(room.id===0?-1:1)*(W-4.6)
  for(const s of [-1,1]){
   const u=s*(W-1.65)
   const f={...rect(u,s*6,2.6,6),s,cross,steps:19,point:t=>a.point(u,s*(3+t))}
   a.flights.push(f)
   // Leave a cutout for the last steps. The lower hall stays open under both landings.
   floor(s>0?-W+.22:-band,s>0?band:W-.22,s>0?5.5:-D+.22,s>0?D-.22:-5.5)
   floor(s>0?band:-W+.22,s>0?W-.22:-band,s>0?9:-D+.22,s>0?D-.22:-9)
   // Solid sections of the handrail act as waist-high cover. Leave a central drop.
   for(const k of [-1,1]){
    const end=k===s?band:W-.34
    let l=.99,r=end
    if(Math.sign(walk)===k){l=Math.abs(walk)+1.3}
    if(r-l>.28)guard(k*(l+r)/2,s*5.61,r-l,.21,.96)
   }
   guard(-s*(W-1.65),s*7.64,1.75,.63,1.29)
   a.targets.push({...a.point(0,s*7),y:upperLevel},{...a.point(-s*Math.round(W*.46),s*7),y:upperLevel})
   if(!cross)for(const k of [-1,1])a.windows.push({x:room.x+k*(W-2.16),z:room.z+s*D,w:2.82,s})
  }
  floor(walk-1.21,walk+1.21,-5.5,5.5)
  for(const k of [-1,1])for(const s of [-1,1])guard(walk+k*1.11,s*3.03,.2,4.9,k===Math.sign(walk)?1.02:.84)
  a.targets.push({...a.point(Math.round(walk),0),y:upperLevel})
  galleries.push(a)
 }
}
export const contains=(b,x,z)=>Math.abs(x-b.x)<=b.w/2+1e-7&&Math.abs(z-b.z)<=b.d/2+1e-7
export function galleryAt(x,z){
 for(const g of galleries)if(Math.abs(x-g.room.x)<g.room.w/2&&Math.abs(z-g.room.z)<g.room.d/2)return g
}
export function landingAt(g,x,z){
 for(const b of g.landings)if(contains(b,x,z))return b
}
export function flightAt(g,x,z){
 for(const f of g.flights)if(contains(f,x,z))return f
}
export function indoorFloor(g,x,z,feet){
 const f=flightAt(g,x,z)
 if(f)return upperLevel*(.5+f.s*(f.cross?x-f.x:z-f.z)/6)
 return feet>=upperLevel-.33&&landingAt(g,x,z)?upperLevel:0
}
export function interiorRoof(x,z,y){
 const g=galleryAt(x,z)
 return g&&y<upperLevel-.33&&landingAt(g,x,z)?upperLevel-slab:Infinity
}
// Wall bands at the upper level use the same real openings for rendering and ray casts.
export function frontage(a,s,emit){
 const g=galleries[a.id],edge=a.w/2
 let left=-edge
 if(g)for(const p of g.windows)if(p.s===s){
  const l=p.x-a.x-p.w/2,r=l+p.w
  emit((left+l)/2,left===l?0:l-left,4.6,a.h)
  emit((l+r)/2,p.w,6.5,a.h)
  left=r
 }
 emit((left+edge)/2,edge-left,4.6,a.h)
}
export function buildGalleries(put){
 for(const g of galleries){
  const area=g.room.id
  for(const b of g.landings)put('gallery',b.x,b.z,b.w,b.d,slab,area,upperLevel-slab).area=area
  for(const b of g.guards)put('guard',b.x,b.z,b.w,b.d,b.h,area,upperLevel).area=area
  for(const f of g.flights)for(let i=0;i<f.steps;i++){
   const len=6/f.steps, p=f.point((i+.5)*len),top=upperLevel*(i+1)/f.steps
   put('deck',p.x,p.z,f.cross?len:f.w,f.cross?f.d:len,top,area).stair=true
   const edge=g.point(f.u-f.s*1.24,f.s*(3+(i+.5)*len))
   put('stringer',edge.x,edge.z,f.cross?len:.13,f.cross?.13:len,top+.83,area)
  }
 }
}
