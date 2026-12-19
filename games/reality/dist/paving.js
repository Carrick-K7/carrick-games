// Footfalls and wheel contacts share the same raised paving as the mesh.
// Index only horizontal polygons. A tunnel can never pick up an overhead path.
const bins=new Map(),key=(x,z)=>(x>>4)+2048*(z>>4)
export function addPaving(points,h){
 const X=points.map(p=>p[0]),Z=points.map(p=>p.at(-1))
 const a=Math.min(...X),b=Math.max(...X),c=Math.min(...Z),d=Math.max(...Z)
 const e={points:X.map((x,i)=>[x,Z[i]]),a,b,c,d,h}
 for(let i=a>>4;i<=(b>>4);i++)for(let j=c>>4;j<=(d>>4);j++){
  const k=i+2048*j
  if(!bins.has(k))bins.set(k,[])
  bins.get(k).push(e)
 }
}
export function pavingAt(x,z){
 const bin=bins.get(key(x,z))
 if(!bin)return
 let y
 for(let o of bin){
  if(x<o.a||x>o.b||z<o.c||z>o.d)continue
  let on=false,u=o.points.at(-1)
  for(let v of o.points){
   if((u[1]>z)!==(v[1]>z)&&x<u[0]+(v[0]-u[0])*(z-u[1])/(v[1]-u[1]))on=!on
   u=v
  }
  if(on&&(y===undefined||y<o.h))y=o.h
 }
 return y
}

