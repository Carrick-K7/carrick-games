// Master Plan 2019 Subzone Boundary (No Sea), URA via data.gov.sg.
// Projected in the same metre grid as the game. Retain islands and holes.
const {floor,min,max,abs}=Math
const tile=(x,z)=>floor(x/240)+65536*floor(z/240)
function populate(grid,x0,z0,x1,z1,obj){
 for(let j=floor(z0/240);j<=floor(z1/240);j++)
  for(let i=floor(x0/240);i<=floor(x1/240);i++){
   const key=i+j*65536
   if(!grid.has(key))grid.set(key,[])
   grid.get(key).push(obj)
  }
}
function decode(d){
 const ring=new Float64Array(d.length)
 let x=0,z=0
 for(let j=0;j<d.length;j+=2){
  ring[j]=(x+=d[j])/100;ring[j+1]=(z+=d[j+1])/100
 }
 return ring
}
function covers(rings,x,z){
 let inside=false
 for(const r of rings)for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){
  const u=r[i],v=r[i+1],a=r[j],b=r[j+1]
  if(z<min(v,b)||z>max(v,b)||x>max(u,a))continue
  if(x>=min(u,a)&&abs((u-x)*(b-z)-(v-z)*(a-x))<1e-8)return true
  if((v>z)!==(b>z)&&x<(a-u)*(z-v)/(b-v)+u)inside=!inside
 }
 return inside
}
export function areaIndex(records){
 const grid=new Map(),areas=[]
 for(const [code,name,area,region,polys] of records){
  const district={code,name,area,region,shapes:[]}
  areas.push(district)
  for(const polygon of polys){
   const rings=polygon.map(decode),outer=rings[0]
   let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
   for(let i=0;i<outer.length;i+=2){
    x0=min(x0,outer[i]);x1=max(x1,outer[i])
    z0=min(z0,outer[i+1]);z1=max(z1,outer[i+1])
   }
   const shape={district,rings,x0,x1,z0,z1}
   district.shapes.push(shape)
   populate(grid,x0,z0,x1,z1,shape)
  }
 }
 // Boundary points use the first subzone code in the sorted edition.
 function at(x,z){
  const list=grid.get(tile(x,z))
  if(list)for(const p of list)if(x>=p.x0&&x<=p.x1&&z>=p.z0&&z<=p.z1&&covers(p.rings,x,z))return p.district
  return null
 }
 return {areas,at}
}
