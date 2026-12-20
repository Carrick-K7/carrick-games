// Cut a polyline at each polygon boundary. Test each open interval, including
// sections outside the no-sea dataset. A shared boundary is counted once.
export function clipAreas(index){
 const cells=new Map(),size=100,bin=t=>Math.floor(t/size)
 const {abs,min,max}=Math
 function grid(x,z,X,Z,fn){
  for(let i=bin(min(x,X));i<=bin(max(x,X));i++)
   for(let j=bin(min(z,Z));j<=bin(max(z,Z));j++)fn(i+65536*j)
 }
 for(const d of index.areas)for(const p of d.shapes)for(const r of p.rings){
  for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){
   const x=r[j],z=r[j+1],X=r[i],Z=r[i+1],edge=[x,z,X-x,Z-z]
   grid(x,z,X,Z,k=>{
    if(!cells.has(k))cells.set(k,[])
    cells.get(k).push(edge)
   })
  }
 }
 return (x,z,X,Z,visit)=>{
  const u=X-x,v=Z-z,l2=u*u+v*v
  if(!l2)return
  const length=Math.sqrt(l2),cuts=[0,1]
  grid(x,z,X,Z,k=>{
   const edges=cells.get(k)
   if(!edges)return
   for(const [a,b,du,dv] of edges){
    const dx=a-x,dz=b-z,det=u*dv-v*du,c=dx*v-dz*u
    if(abs(det)<1e-8){
     if(abs(c)>1e-8)continue
     const t=(dx*u+dz*v)/l2,y=t+(du*u+dv*v)/l2
     if(t>0&&t<1)cuts.push(t)
     if(y>0&&y<1)cuts.push(y)
    }else{
     const t=(dx*dv-dz*du)/det,y=c/det
     if(t>0&&t<1&&y>=-1e-9&&y<=1+1e-9)cuts.push(t)
    }
   }
  })
  cuts.sort((a,b)=>a-b)
  let last=0
  for(const t of cuts)if(t>last+1e-10){
   const f=(last+t)*.5
   visit(index.at(x+f*u,z+f*v),(t-last)*length,last,t)
   last=t
  }
 }
}
