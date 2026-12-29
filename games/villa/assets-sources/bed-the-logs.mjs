/** Seat the three hardwood billets on the actual bevelled grate.
 * On an overlap of two triangles the vertical gap is affine. Its minimum
 * lies at a vertex, including edge intersections in the XZ projection. */
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},appType:'custom',optimizeDeps:{noDiscovery:true,include:[]}});
const {grateStock}=await vite.ssrLoadModule('/games/villa/src/villaIronHearth.ts');
const {firewood,billets}=await vite.ssrLoadModule('/games/villa/src/villaFirewood.ts');
await vite.close();

const cross=(a,b,p)=>(b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
function faces(g, upward) {
  const out=[],pos=g.getAttribute('position');
  for(let i=0;i<(g.index??pos).count;i+=3){
    const pts=[i,i+1,i+2].map(j=>{
      const a=g.index?.getX(j)??j;return [pos.getX(a),pos.getY(a),pos.getZ(a)];
    });
    if(!upward)pts.reverse();
    const area=cross(...pts);
    if(area>=-1e-13)continue;
    const x=pts.map(p=>p[0]),z=pts.map(p=>p[2]);
    out.push({pts,area,x0:Math.min(...x),x1:Math.max(...x),z0:Math.min(...z),z1:Math.max(...z)});
  }
  return out;
}
function height(t,p){
  const [a,b,c]=t.pts;
  return (a[1]*cross(b,c,p)+b[1]*cross(c,a,p)+c[1]*cross(a,b,p))/t.area;
}

const stripe=x=>Math.floor(x*64);
function cache(g) {
  const bands=new Map();
  for(const t of faces(g,true))for(let x=stripe(t.x0);x<=stripe(t.x1);x++){
    let band=bands.get(x);
    if(!band)bands.set(x,band=[]);
    band.push(t);
  }
  return bands;
}
function support(stock,above,boundary,invert) {
  const high=[{dy:-Infinity},{dy:-Infinity}];
  for(const u of faces(above,false))for(let x=stripe(u.x0);x<=stripe(u.x1);x++){
    for(const b of stock.get(x)??[]){
      if(b.x1<u.x0||b.x0>u.x1||b.z1<u.z0||b.z0>u.z1||x>stripe(Math.max(b.x0,u.x0)))continue;
      let cut=u.pts;
      for(let j=0;j<3&&cut.length;j++){
        const a=b.pts[j],c=b.pts[(j+1)%3],next=[];
        let p=cut.at(-1),d=cross(a,c,p);
        for(const q of cut){
          const e=cross(a,c,q);
          if((d>0)!==(e>0)){
            const w=d/(d-e);
            next.push([p[0]+w*(q[0]-p[0]),0,p[2]+w*(q[2]-p[2])]);
          }
          if(e<=0)next.push(q);
          d=e;p=q;
        }
        cut=next;
      }
      for(const p of cut){
        const h=height(b,p), gap=h-height(u,p);
        const side=invert??+(p[0]>=boundary);
        if(gap>high[side].dy)high[side]={dy:gap,x:p[0],z:p[2],y:h};
      }
    }
  }
  return high;
}
const rows=[];
const grate=grateStock(),rails=cache(grate);
const seats=[];
for(const id of [0,1,2]){
  const stock=billets[id];
  function contacts(y,tilt){
    const g=firewood(id,y,tilt);
    try{
      return id===2?[support(seats[0],g,0,0)[0],support(seats[1],g,0,1)[1]]:support(rails,g,stock.x);
    }finally{g.dispose();}
  }
  let {y,tilt}=stock;
  if(process.argv.includes('--fit')){
    let lo=-.16,hi=.16;
    for(let k=0;k<19;k++){
      tilt=(lo+hi)/2;
      const [a,b]=contacts(0,tilt);
      y=Math.max(a.dy,b.dy);
      if(a.dy>b.dy)lo=tilt;else hi=tilt;
    }
  }
  const [a,b]=contacts(y,tilt);
  console.log({id,y,tilt,a,b});
  for(const hit of [a,b])assert(Math.abs(hit.dy)<1e-5);
  assert(b.x-a.x>.105 && a.x<stock.x && b.x>stock.x);
  if(id<2)for(const hit of [a,b])assert(Math.abs(hit.y-.343)<1e-5);
  const g=firewood(id,y,tilt);
  seats.push(cache(g));rows.push(g);
}
assert(rows[0].boundingBox.max.z<rows[1].boundingBox.min.z);
for(const g of [...rows,grate])g.dispose();
