// Metrics on decoded GPU/CPU mesh data. Include hidden faces, but weigh
// projection distortion by surface area, never by triangle count.
export function chartAudit(records,detail=false){
 let vertices=0,triangles=0,collapsed=0,unmapped=0,area=0,stretched=0,uvArea=0,worst=0
 for(const {g} of records){
  const idx=g.index.array,pos=g.attributes.position.array,uv=(detail&&g.attributes.uv1||g.attributes.uv).array
  vertices+=pos.length/3
  for(let i=0;i<idx.length;i+=3){
   const a=idx[i],b=idx[i+1],c=idx[i+2]
   let A=0,B=0,C=0
   for(let j=0;j<3;j++){
    const x=pos[3*b+j]-pos[3*a+j],y=pos[3*c+j]-pos[3*a+j]
    A+=x*x;B+=x*y;C+=y*y
   }
   triangles++
   const d=Math.sqrt(Math.max(0,A*C-B*B))
   if(!d){collapsed++;continue}
   area+=d
   const x=uv[2*b]-uv[2*a],y=uv[2*b+1]-uv[2*a+1]
   const u=uv[2*c]-uv[2*a],v=uv[2*c+1]-uv[2*a+1]
   const det=Math.abs(x*v-y*u)
   if(!det){unmapped++;stretched+=d;continue}
   uvArea+=det
   // For singular values s1, s2 of the mapping from triangle plane to
   // UV, the normalized trace is s1/s2 + s2/s1. Solve for the larger ratio.
   const q=(C*(x*x+y*y)-2*B*(x*u+y*v)+A*(u*u+v*v))/(d*det)
   const ratio=(q+Math.sqrt(Math.max(0,q*q-4)))/2
   worst=Math.max(worst,ratio)
   if(ratio>2+1e-6)stretched+=d
  }
 }
 return {vertices,triangles,collapsed,unmapped,area:area*.5,uvArea:uvArea*.5,
  worstMappedRatio:worst,overTwoAreaFraction:area?stretched/area:0}
}
