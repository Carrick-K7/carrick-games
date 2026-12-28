// Bake local wear only on narrow convex edges of studio models.
// Estimate signed normal curvature along actual mesh edges. Flat parts,
// hollow corners, marks and broad rolls keep their calibrated finish.
const intensity={blued:.68,edge:.32,shellac:.19,walnut:.11}
function smooth(a,b,v){
 const t=Math.min(1,Math.max(0,(v-a)/(b-a)))
 return t*t*(3-2*t)
}
export function edgeWear(model,part,shade,offset=0){
 if(model.l!==2||!/^gear\d+_2$/.test(model.name))return null
 const native=/^(AK|MN)_Steel_/.test(part.m)
 if(!native&&!Object.hasOwn(intensity,part.m))return null
 const amplitude=native?.32:intensity[part.m]
 if(!amplitude||['irons','factoryLens','footL','footR','support'].includes(part.j))return null
 const {v,idx}=part,n=v.length/11,curve=new Float32Array(n),width=new Float32Array(n)
 // A single point can have several UVs. Share both the strongest bend
 // and the widest adjacent panel across matching positions and normals.
 // Use the same position/normal grid as the portrait archive.
 const points=new Map(),fan=new Uint32Array(n),exposed=new Float32Array(n).fill(1)
 for(let i=0,j=0;i<n;i++,j+=11){
  const p=(Math.round(v[j]*8192)*65536+Math.round(v[j+1]*8192))*65536+Math.round(v[j+2]*8192)
  const nrm=(Math.round(v[j+3]*127)*256+Math.round(v[j+4]*127))*256+Math.round(v[j+5]*127)
  const key=p+'/'+nrm
  if(!points.has(key))points.set(key,i)
  fan[i]=points.get(key)
  if(shade)exposed[fan[i]]=Math.min(exposed[fan[i]],shade[i+offset])
 }
 function span(i,j){
  const a=i*11,b=j*11
  const x=v[b]-v[a],y=v[b+1]-v[a+1],z=v[b+2]-v[a+2],len=Math.hypot(x,y,z)
  if(len<.00012)return 0
  const bend=((v[b+3]-v[a+3])*x+(v[b+4]-v[a+4])*y+(v[b+5]-v[a+5])*z)/len
  if(bend>.085){
   i=fan[i];j=fan[j]
   const gain=smooth(.085,.53,bend)*(1-smooth(.0024,.0065,len/bend))
   curve[i]=Math.max(curve[i],gain)
   curve[j]=Math.max(curve[j],gain)
  }
  return len
 }
 // The shortest altitude bounds the width of a bevel. A vertex shared
 // with a large panel cannot carry the same change into its flat centre.
 for(let t=0;t<idx.length;t+=3){
  const i=idx[t],j=idx[t+1],k=idx[t+2]
  const a=span(i,j),b=span(j,k),c=span(k,i)
  if(!a||!b||!c)continue
  const s=(a+b+c)*.5
  const h=2*Math.sqrt(Math.max(0,s*(s-a)*(s-b)*(s-c)))/Math.max(a,b,c)
  for(const f of [fan[i],fan[j],fan[k]])width[f]=Math.max(width[f],h)
 }
 for(let i=0,j=0;i<n;i++,j+=11){
  if(fan[i]!==i){curve[i]=curve[fan[i]];continue}
  if(!curve[i])continue
  const exposure=exposed[i]
  const headroom=native?1:1-smooth(.46,.67,Math.max(v[j+8],v[j+9],v[j+10]))
  const finish=smooth(.57,.91,exposure)*(1-smooth(.00165,.004,width[i]))
  const d=18*Math.sin(113*v[j+2]+47*v[j+1])+254*v[j+2]+91*v[j]
  const variation=.74+.16*Math.sin(d)+.10*Math.sin(v[j+1]*709+v[j+2]*423)
  curve[i]*=headroom*finish*variation*amplitude
 }
 return curve
}

// Only ship this channel on geometry using a layered response in coat().
// Original atlases retain their own UVs and material maps. The remaining
// accents use just the small change to the base colour.
export function burnished(model,p){
 if(!['blued','walnut','shellac'].includes(p.m))return false
 if(p.bands?.some(Boolean))return true
 if(model.name==='gear14_2'&&p.m==='blued')return p.j==='body'
 return ['body','action','slide','lid','pack'].includes(p.j)
}
