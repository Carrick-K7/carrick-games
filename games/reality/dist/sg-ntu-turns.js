// Hand-reviewed bends, in decimetres on the existing OSM bus links.
// Preserve every stop and both ends of each inter-stop link. Convert sharp
// vertices to tangent arcs. The chosen radii are estimates, not road surveys.
const bends=[
 [-128410,12963,11.75,0,0], // Jurong West Street 64 → Street 63
 [-138095,13876,12.4,0,0],  // Pioneer Road North
 [-144931,3467,10.5,3,1],   // NTU entrance
 [-146470,5703,12.5,0,0],   // Nanyang Crescent
 [-157639,3098,11.48,1,0], // Nanyang Drive
 [-137978,13624,11.5,1,1], // Pioneer Station, return
 [-129131,11296,11.6,0,0]  // Jurong West Street 64, return
]
const byKey=new Map(bends.map(r=>[r[0]*100000+r[1],r]))
export function campusBends(src){
 let line=src
 for(let i=2;i+3<line?.length;i+=2){
  // The returning bus merges into the roundabout before the first
  // recorded ring vertex. Two tangent circles avoid a sharp left-right flick.
  if(line[i]===-144961&&line[i+1]===3469&&line[i+4]===-145036&&line[i+5]===3434){
   const R=10.71,X=-14495.87,Z=335.66,A=-14497-R
   const angle=Math.acos((X-A)/(2*R)),B=Z+2*R*Math.sin(angle),pts=[]
   const arc=(x,z,a,b,n)=>{for(let j=0;j<=n;j++){
    if(j===0&&pts.length)continue
    const h=a+j/n*(b-a)
    pts.push(10*(x+R*Math.cos(h)),10*(z+R*Math.sin(h)))
   }}
   arc(A,B,0,-angle,11)
   arc(X,Z,Math.PI-angle,Math.PI-.336,8)
   line=[...line.slice(0,i),...pts,...line.slice(i+8)]
   i+=pts.length-2
   continue
  }
  const spec=byKey.get(line[i]*100000+line[i+1])
  if(!spec)continue
  const [x,z,r,prior,after]=spec,a=i-2*prior,b=i+2*after
  if(a<2||b+3>=line.length)continue
  const dx=x-line[a-2],dz=z-line[a-1],ex=line[b+2]-x,ez=line[b+3]-z
  const u=Math.hypot(dx,dz),v=Math.hypot(ex,ez)
  const theta=Math.atan2(dx*ez-dz*ex,dx*ex+dz*ez)
  if(Math.abs(theta)<.77||Math.abs(theta)>2.16)continue
  const t=Math.tan(Math.abs(theta)/2)
  const d=Math.min(r*10*t,u-3,v-3)
  if(d<67)continue
  const radius=d/t*Math.sign(theta),sx=x-d*dx/u,sz=z-d*dz/u
  const cx=sx-radius*dz/u,cz=sz+radius*dx/u
  const pts=[],n=Math.ceil(Math.abs(theta)*10)
  for(let j=0;j<=n;j++){
   const h=j*theta/n,c=Math.cos(h),s=Math.sin(h)
   pts.push(cx+(sx-cx)*c-(sz-cz)*s,cz+(sz-cz)*c+(sx-cx)*s)
  }
  line=[...line.slice(0,a),...pts,...line.slice(b+2)]
  i=a+pts.length-2
 }
 return line
}
