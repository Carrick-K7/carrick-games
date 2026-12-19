// Metres, +x east, -z north. Headings increase clockwise from north.
export function segments(path){
 let total=0,s=[];
 for(let j=1;j<path.length;j++){
  let [x,z]=path[j-1],[x1,z1]=path[j],dx=x1-x,dz=z1-z,l=Math.hypot(dx,dz);
  if(l<.01)continue;
  let u=dx/l,v=dz/l;
  s.push({index:s.length,x,z,x1,z1,u,v,l,a:Math.atan2(dx,-dz),at:total});total+=l
 }
 s.lengthM=total;
 return s
}
export function getSeg(ss,t){
 let lo=0,hi=ss.length-1;
 while(lo<hi){let i=(lo+hi)>>1;if(ss[i].at+ss[i].l<t)lo=i+1;else hi=i}
 return ss[lo]
}
export function along(ss,d,lateral=0){
 let q=getSeg(ss,d),t=d-q.at;
 return [q.x+q.u*t-q.v*lateral,q.z+q.v*t+q.u*lateral,q.a]
}
export function project(q,x,z){return Math.min(q.l,Math.max(0,(x-q.x)*q.u+(z-q.z)*q.v))}
