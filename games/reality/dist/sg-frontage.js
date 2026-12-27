// Along and out are measured on the outward-facing street wall in metres.
// A location behind the wall has negative depth. Use this same frame for
// the address, the shop panel, the entrance and the walking destination.
const {abs,min,max,round}=Math
export function wallCoords(e,x,z){
 return [(x-e.x)*e.u+(z-e.z)*e.v,(z-e.z)*e.u-(x-e.x)*e.v]
}
export function onWall(e,x,d){
 return {x:e.x+e.u*x-e.v*d,z:e.z+e.v*x+e.u*d,h:Math.atan2(e.v,e.u)}
}
function interval(outline,e,depth){
 // Intersect the cadastral outline behind the noisy front edge, rather
 // than measuring diagonally across the depth of a slanted lot.
 let last=wallCoords(e,outline.at(-2),outline.at(-1)),lo=Infinity,hi=-Infinity
 for(let k=0;k<outline.length;k+=2){
  const p=wallCoords(e,outline[k],outline[k+1])
  if((p[1]<depth)!==(last[1]<depth)){
   const x=last[0]+(p[0]-last[0])*(depth-last[1])/(p[1]-last[1])
   lo=min(lo,x);hi=max(hi,x)
  }
  last=p
 }
 return {lo:max(lo,-e.w*.5),hi:min(hi,e.w*.5)}
}
export function lotEdges(e,plots){
 const side=e.w*.5
 // One measured narrow footprint is one unit even where a wide bay
 // would otherwise be divided into several decorative windows.
 if(!plots?.length)return [-side,side]
 let ranges=[]
 for(const depth of [-1.6,-3.2,-.55]){
  const cuts=plots.map(p=>interval(p,e,depth)).filter(p=>p.hi-p.lo>2.1).sort((a,b)=>a.lo-b.lo)
  if(cuts.length>ranges.length)ranges=cuts
 }
 const positions=[-side]
 for(let j=1;j<ranges.length;j++){
  const a=ranges[j-1].hi,b=ranges[j].lo,x=(a+b)/2
  if(abs(a-b)<1.7&&x>positions.at(-1)+2.62&&x<side-2.62)positions.push(x)
 }
 positions.push(side)
 return positions
}
export function doorsOnWall(e,b){
 const doors=[]
 for(const p of b.streetDoors||[]){
  const [x,d]=wallCoords(e,p.x,p.z)
  if(abs(x)<=e.w*.5-.32&&abs(d)<=.33)doors.push({...p,along:x})
 }
 return doors.sort((a,b)=>b.main-a.main||abs(a.along)-abs(b.along))
}
export function shopPanels(e,tenants,cuts){
 const end=e.w*.5,candidates=[]
 for(const p of tenants){
  if(!p.site?.wall||p[0].length>42)continue
  const [x,d]=wallCoords(e,p[3],p[4])
  if(abs(x)>end-.49||d>.13||d< -4.5)continue
  // A ground-floor point around the corner or across a party wall
  // cannot be moved to fill a vacancy elsewhere in the row.
  const i=cuts.findIndex(t=>t>x)
  if(i>0)candidates.push({p,x,d,i})
 }
 const selected=[]
 for(const q of candidates.sort((a,b)=>b.d-a.d||a.x-b.x)){
  if(selected.every(r=>abs(q.x-r.x)>2.56))selected.push(q)
 }
 selected.sort((a,b)=>a.x-b.x)
 const panels=[]
 for(const [j,q]of selected.entries()){
  const {i,x,p}=q
  const left=max(cuts[i-1],j?(selected[j-1].x+x)*.5:-end)
  const right=min(cuts[i],j+1<selected.length?(selected[j+1].x+x)*.5:end)
  const span=min(9.3,right-left-.33,2*min(x-left,right-x)+.78)
  if(span<max(1.63,p[0].length*.12))continue
  const centre=max(left+.14+span/2,min(right-.14-span/2,x))
  panels.push({p,x:centre,span,depth:q.d})
 }
 return panels
}
export function estateFinish(sg,hdb){
 // Cohorts share a palette along the same street. Never substitute for a
 // mapped paint colour. The block number and heights retain their source.
 if(!hdb)return null
 let n=0
 for(const c of sg.street||'')n=(Math.imul(31,n)+c.charCodeAt(0))>>>0
 const era=hdb.year<1980?0:hdb.year<1996?1:hdb.year<2011?2:3
 const index=(n+era)%4
 const tones=[[0xb56c41,0x617c87,0xb99349,0x8e5954],[0x258385,0x90639c,0xb36544,0x4678a2],
  [0x317b73,0x9c5a45,0x607897,0x928456],[0x416555,0x805d51,0x526477,0x636555]]
 return {era,index,band:tones[era][index],floors:max(1,round(hdb.floors)),flags:hdb.flags}
}
