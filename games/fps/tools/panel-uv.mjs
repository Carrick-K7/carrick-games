// Fit a sewn panel to its bends before quantization. In a triangle the
// third point is the projection along an edge plus its signed altitude.
// Transport that local relationship to UV space, relaxing each corner
// against its one-ring while preserving the panel's overall registration.
export function relaxPanel(points,faces,seed=points.map(p=>p.uv),wrap=0){
 if(!Number.isInteger(wrap)||wrap<0||points.length%(wrap+1))throw Error('Incomplete panel row')
 const hold=.05
 const uv=seed.map(v=>v.slice()),adj=points.map(()=>[])
 for(const f of faces)for(let i=0;i<3;i++){
  const a=f[i],b=f[(i+1)%3],c=f[(i+2)%3]
  const p=points[a],q=points[b],r=points[c]
  let u=0,v=0,w=0
  for(let j=0;j<3;j++){
   const x=q[j]-p[j],y=r[j]-p[j]
   u+=x*x;v+=x*y;w+=y*y
  }
  const area=Math.sqrt(Math.max(0,u*w-v*v))
  if(!area)continue
  const sign=Math.sign((uv[b][0]-uv[a][0])*(uv[c][1]-uv[a][1])-(uv[b][1]-uv[a][1])*(uv[c][0]-uv[a][0]))
  // Give thin triangles slightly more weight at a sharp bend.
  adj[c].push([a,b,v/u,sign*area/u,(u/area)**1.25])
 }
 for(let pass=0;pass<96;pass++){
  for(let k=0;k<uv.length;k++){
   const i=pass%2?k:uv.length-1-k
   let x=hold*seed[i][0],y=hold*seed[i][1],s=hold
   for(const [a,b,along,height,weight] of adj[i]){
    const u=uv[b][0]-uv[a][0],v=uv[b][1]-uv[a][1]
    x+=weight*(uv[a][0]+u*along-v*height)
    y+=weight*(uv[a][1]+v*along+u*height)
    s+=weight
   }
   uv[i]=[x/s,y/s]
  }
  // The duplicate edge of a complete sleeve is exactly one repeat apart.
  if(wrap)for(let k=0;k<points.length;k+=wrap+1){
   const left=uv[k],right=uv[k+wrap]
   left[0]=(left[0]+right[0]-1)*.5
   right[0]=left[0]+1
   left[1]=right[1]=(left[1]+right[1])*.5
  }
 }
 const signed=(table,[a,b,c])=>(table[b][0]-table[a][0])*(table[c][1]-table[a][1])-
  (table[b][1]-table[a][1])*(table[c][0]-table[a][0])
 const snapped=uv.map(pair=>pair.map(x=>Math.round(x*4096)))
 for(const face of faces){
  if(!(signed(seed,face)*signed(snapped,face)>0))throw Error('Folded or collapsed fabric UV')
 }
 return uv
}
