// An analytical centreline intersection survey of the road geometry.
// Matching coordinates alone are not evidence that two ways connect.
const {min,max,abs,round}=Math
export function crossings(db,tiles,nearby,refs,inspect){
 const count={total:0,joins:0,separate:0,bridges:0,tunnels:0,other:0}
 const checked=new Set()
 function source(id,x,z){
  const a=db.roads[id][5]
  for(let j=0;j<a.length;j+=2)if(abs(x-a[j])<.001&&abs(z-a[j+1])<.001)return refs[id][j/2]
 }
 for(const o of tiles.values())for(const s of o.r){
  const [i,x,z,u,v,len,lo,hi,start]=s,w=db.roads[i]
  if(w[0]>6||!refs[i])continue
  nearby(x+u*len*.5,z+v*len*.5,tile=>{
   for(const t of tile.r){
    const j=t[0]
    if(j<=i||!refs[j])continue
    const r=db.roads[j]
    if(r[0]>6)continue
    const dx=t[1]-x,dz=t[2]-z,U=t[3],V=t[4],det=u*V-v*U
    if(abs(det)<1e-6)continue
    const a=(dx*V-dz*U)/det
    if(a<-.0001||a>len+.0001)continue
    const b=(dx*v-dz*u)/det
    if(b<-.0001||b>t[5]+.0001)continue
    const X=x+a*u,Z=z+a*v
    const key=[i,j,round(X*100),round(Z*100)].join('/')
    if(checked.has(key))continue
    checked.add(key)
    count.total++
    const y=lo+(hi-lo)*a/len,Y=t[6]+(t[7]-t[6])*b/t[5]
    const m=source(i,X,Z),n=source(j,X,Z)
    if(m&&m===n){
     count.joins++
     if(abs(y-Y)>.003)inspect('join',{i,j,X,Z,y,Y,m})
     continue
    }
    count.separate++
    const type=(w[3]|r[3])&4?'tunnels':(w[3]|r[3])&2?'bridges':'other'
    count[type]++
    const side=max(.04,abs(det)),dot=abs(u*U+v*V)
    const along=(w,r)=>min(65,((r[1]+w[1]*dot)*.05+.36)/side)
    inspect(type,{i,j,X,Z,y,Y,a:start+a,b:t[8]+b,di:along(w,r),dj:along(r,w),
     sin:abs(det),priority:w[6]-r[6]||((w[3]&2)-(r[3]&2))})
   }
  },1)
 }
 return count
}
// Keep the original survey reproducible. Today's full register also
// includes dedicated transit links and destination-only parking aisles.
export function decodeRefs(proof,supplement){
 const refs=supplement?[...proof.refs,...supplement.priorityRefs,...supplement.refs]:proof.refs
 return refs.map(list=>{
  let ref=0
  return list.map(d=>ref+=d)
 })
}
