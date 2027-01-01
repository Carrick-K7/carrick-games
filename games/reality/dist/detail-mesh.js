// Offline hard-surface parts. The first word is a point count, followed
// by signed XYZ triples then unsigned triangle indices, little endian.
// Units are explicit per source. Return metres and unit-length face normals.
const {hypot}=Math
export function detailMesh(fittings,unit){
 if(!(unit>0&&Number.isFinite(unit)))throw Error('Invalid mesh unit')
 const parts={}
 for(const [name,data]of Object.entries(fittings)){
  const raw=Uint8Array.from(atob(data),c=>c.charCodeAt(0)),b=new DataView(raw.buffer)
  const count=b.getUint16(0,true),mm=i=>b.getInt16(i,true)*unit
  if(!count||raw.length<8+6*count||(raw.length-2)%6)throw Error(name+' mesh size')
  const points=Array.from({length:count},(_,i)=>[mm(2+6*i),mm(4+6*i),mm(6+6*i)])
  const triangles=[]
  for(let j=count*6+2;j<raw.length;j+=6){
   const ids=[0,2,4].map(k=>b.getUint16(j+k,true))
   if(ids.some(i=>i>=count))throw Error(name+' mesh index')
   const [a,c,d]=ids.map(k=>points[k])
   const p=c.map((v,i)=>v-a[i]),q=d.map((v,i)=>v-a[i])
   const n=p.map((v,i)=>p[(i+1)%3]*q[(i+2)%3]-p[(i+2)%3]*q[(i+1)%3])
   const length=hypot(...n)
   if(!(length>0&&Number.isFinite(length)))throw Error(name+' zero-area triangle')
   triangles.push([...ids,...n.map(v=>v/length)])
  }
  parts[name]={points,triangles}
 }
 return parts
}
