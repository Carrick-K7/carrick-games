import assert from 'node:assert/strict'

// Bidirectional Chebyshev distance to the other occupied silhouette.
// Values above 32 px go in an overflow bin, never counted as a pass.
export function profileError(a,b,width,height){
 assert(a.length===width*height&&a.length===b.length)
 const bins=Array(34).fill(0)
 let overlap=0,union=0,worst=-1,where
 function distance(x,y,q){
  for(let k=1;k<=32;k++){
   const l=x-k,r=x+k,u=y-k,v=y+k
   for(let i=Math.max(0,l);i<=Math.min(width-1,r);i++){
    if(u>=0&&q[u*width+i]||v<height&&q[v*width+i])return k
   }
   for(let i=Math.max(0,u+1);i<=Math.min(height-1,v-1);i++){
    if(l>=0&&q[i*width+l]||r<width&&q[i*width+r])return k
   }
  }
  return 33
 }
 for(let i=0;i<a.length;i++){
  if(!a[i]&&!b[i])continue
  union++
  if(a[i]&&b[i])overlap++
  const x=i%width,y=i/width|0
  if(!x||x===width-1||!y||y===height-1)continue
  for(let layer=0;layer<2;layer++){
   const p=layer?a:b,q=layer?b:a
   if(!p[i]||p[i+1]&&p[i-1]&&p[i+width]&&p[i-width])continue
   const d=q[i]?0:distance(x,y,q)
   bins[d]++
   if(d>worst){worst=d;where=[x,y,layer]}
  }
 }
 const total=bins.reduce((sum,x)=>sum+x,0)
 const pct=rank=>{
  let t=total*rank
  for(let i=0;i<bins.length;i++)if((t-=bins[i])<=0)return i
 }
 assert(total>10)
 return {total,overlap:overlap/union,exact:bins[0]/total,within:(bins[0]+bins[1])/total,median:pct(.5),p95:pct(.95),p99:pct(.99),worst,where}
}
