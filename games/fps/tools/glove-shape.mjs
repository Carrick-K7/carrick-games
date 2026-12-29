import {Vector3} from '../dist/vendor/three.core.js'
import {sp,cos,sin,PI,TAU} from './mesh.mjs'

// Each cap has a single pole. Avoid the old almost-zero rings where
// triangulation and grid snapping could leave needles on a glove pad.
export function glovePad(g,hi,x,y,z,a,b,c,n=hi?12:7,m=hi?6:4,e=.7){
 const p=[[x,y-b,z]],normal=[[0,-1,0]],tri=[]
 for(let i=1;i<m;i++){
  const t=PI*(i/m-.5),h=sp(sin(t),e),r=sp(cos(t),e)
  for(let j=0;j<n;j++){
   const u=TAU*j/n,s=sp(cos(u),e),v=sp(sin(u),e)
   p.push([x+a*r*s,y+b*h,z+c*r*v])
   normal.push([sp(cos(t)*cos(u),2-e)/a,sp(sin(t),2-e)/b,sp(cos(t)*sin(u),2-e)/c])
   const k=1+(i-1)*n+j,hk=1+(i-1)*n+(j+1)%n
   if(i===1)tri.push([0,k,hk])
   if(i<m-1)tri.push([k,k+n,hk],[hk,k+n,hk+n])
   else tri.push([k,1+(m-1)*n,hk])
  }
 }
 p.push([x,y+b,z]);normal.push([0,1,0])
 g.poly(p,tri,normal)
}

// Transport a cross-section along a gloved digit. Use one point at
// each pole and add curved sections to the exposed tip in close-ups.
export function gloveFinger(g,hi,points,radii){
 const centers=points.map(p=>new Vector3(...p)),p=[],normal=[],tri=[]
 const thumb=g.j.startsWith('thumb'),outside=g.j.startsWith('digit')
 const uniform=g.j==='hand1'||g.j==='hand-1'
 const n=uniform?(hi?8:4):(hi?12:7)
 const last=centers.length-1,tip=centers[last],dir=tip.clone().sub(centers[last-1]).normalize()
 const radius=radii[last]
 const tangents=centers.map((a,i)=>centers[Math.min(i+1,last)].clone().sub(centers[Math.max(i-1,0)]).normalize())
 // The final section on the curled hand is shorter than the diameter.
 // Spread its turn across the previous section to keep the inner face
 // of the bend from folding back through its neighbour.
 if(g.j.startsWith('grip')){
  dir.lerp(tangents[last-1],.68).normalize()
  tangents[last].copy(dir)
 }
 const u=new Vector3().crossVectors(tangents[0],Math.abs(tangents[0].z)>.88?new Vector3(1,0,0):new Vector3(0,0,1)).normalize()
 const b=new Vector3(),axis=new Vector3()
 function section(pos,forward,r,angle){
  b.crossVectors(u,forward).normalize()
  u.crossVectors(forward,b).normalize()
  const off=p.length
  for(let k=0;k<n;k++){
   axis.copy(u).multiplyScalar(cos(TAU*k/n)).addScaledVector(b,sin(TAU*k/n))
   p.push(axis.clone().multiplyScalar(r).add(pos).toArray())
   normal.push(axis.multiplyScalar(cos(angle)).addScaledVector(forward,sin(angle)).toArray())
   const i=off+k,j=off+(k+1)%n
   if(off)tri.push([i-n,i,j-n],[j-n,i,j])
  }
 }
 const tilt=i=>Math.atan2(radii[i]-radii[i+1],centers[i].distanceTo(centers[i+1]))
 for(let j=0;j<=last;j++){
  const angle=j===0?tilt(0):j===last?tilt(last-1)*.75:(tilt(j-1)+tilt(j))*.5
  section(centers[j],tangents[j],radii[j],angle)
  if(hi&&j<last){
   const next=centers[j+1],span=centers[j].distanceTo(next)
   if(span>(uniform?17:thumb?21:outside?20:28)){
    // Cubic midpoint with unit tangents. Keep the roll of the adjacent
    // sections and a shallow compression line at the glove's flexion.
    const mid=centers[j].clone().lerp(next,.5)
    mid.addScaledVector(tangents[j],.125*span).addScaledVector(tangents[j+1],-.125*span)
    const forward=next.clone().sub(centers[j]).multiplyScalar(1.5/span)
     .addScaledVector(tangents[j],-.25).addScaledVector(tangents[j+1],-.25).normalize()
    section(mid,forward,(radii[j]+radii[j+1])*.49,tilt(j))
   }
  }
 }
 // On the approach to the ring the tips are seen in profile, including
 // the gloved fingers tucked behind it.
 const length=radius*(hi&&thumb?.87:.72)
 if(hi){
  const bands=uniform?2:thumb?4:3
  for(let i=1;i<bands;i++){
   const a=PI*i/(2*bands)
   section(tip.clone().addScaledVector(dir,length*sin(a)),dir,radius*cos(a),Math.atan2(radius*sin(a),length*cos(a)))
  }
 }
 const end=p.length
 p.push(tip.clone().addScaledVector(dir,length).toArray())
 normal.push(dir.toArray())
 p.push(centers[0].toArray())
 normal.push(tangents[0].clone().negate().toArray())
 for(let k=0;k<n;k++)tri.push([end,end-n+(k+1)%n,end-n+k],[end+1,k,(k+1)%n])
 // A darker palm patch wraps the fingers. Fold the bound edges into
 // the cross section, keeping them attached through each change of pose.
 let tone
 if(hi&&!thumb){
  tone=p.map((pt,i)=>{
   if(i>=end)return .9
   const k=i%n,row=Math.floor(i/n),fade=Math.min(1,row*.62,(end/n-row)/3)
   const side=Math.min(k,n-k)-n/4,bound=side===0
   const delta=bound?.33:side>0?-.22:0
   for(let a=0;a<3;a++)pt[a]+=delta*fade*normal[i][a]
   return 1+fade*(bound?.075:side>0?-.29:side===-1?-.13:0)
  })
 }
 g.poly(p,tri,normal,tone)
 // Sample the same triangle lattice as the body. Take the diagonal of
 // the rendered quad into account rather than interpolating a smooth
 // cylinder outside the fabric. Rows and columns may be fractional.
 return (row,column,lift=0)=>{
  const j=Math.floor(row),i=Math.floor(column),v=row-j,u=column-i
  if(j<0||j+1>=end/n)throw Error('Finger trim past the cap')
  const a=j*n+(i%n+n)%n,b=j*n+((i+1)%n+n)%n
  const mix=src=>u+v<=1
   ?src[a].map((x,k)=>(1-u-v)*x+u*src[b][k]+v*src[a+n][k])
   :src[b+n].map((x,k)=>(u+v-1)*x+(1-u)*src[a+n][k]+(1-v)*src[b][k])
  const dir=mix(normal)
  return mix(p).map((x,k)=>x+dir[k]*lift)
 }
}

// A tapered strip with its perimeter pressed into the top layer. Sample
// across the crown as well as along it, so the ends don't stand proud.
export function gripRib(g,skin,row,center){
 const p=[],tri=[],bulge=[-.36,1.4,1.88,1.4,-.36]
 for(let j=0;j<bulge.length;j++)for(let i=0;i<5;i++){
  const u=row+(j-2)*.102,v=center+(i-2)*.404
  const a=p.length,h=Math.min(bulge[j],bulge[i])
  p.push(skin(u,v,h))
  if(j<4&&i<4)tri.push([a,a+5,a+1],[a+1,a+5,a+6])
 }
 g.poly(p,tri)
}
