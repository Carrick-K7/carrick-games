import {bake,draw,materials,meshCollector,software} from './render.js'
export const PI=Math.PI,T=2*PI,C=Math.cos,S=Math.sin,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
let seed=90753;
export const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296),pick=a=>a[Math.floor(r()*a.length)];
let group,batch=new Map(),chunks=new Map(),ready=[];
let isolated=false,feature=null;
export function separateFeatures(){isolated=true}
export function featureGroup(kind,data,fn){
 if(!isolated)return fn(data)
 feature={kind,data,id:kind+':'+data.id+':'+(data.h||0)+':'+data.p[0].join(',')+':'+data.p.at(-1).join(',')};
 fn(data);feature=null
}
export function zone(x,z,limit=680){
 if(feature){
  if(!chunks.has(feature.id))chunks.set(feature.id,{x,z,limit,feature,batch:new Map()});
  group=chunks.get(feature.id);batch=group.batch;return group
 }
 const a=Math.floor(x/85),b=Math.floor(z/85),k=a+':'+b+':'+limit;
 if(!chunks.has(k))chunks.set(k,{x:a*85+42.5,z:b*85+42.5,limit,batch:new Map()});
 group=chunks.get(k);batch=group.batch;return group
}
// A solid occluder may hide a small part of a much larger city cell.
// Software, collectors and geometry audits keep the physical opening.
export function screened(hidden,detail,closed){
 if(software||meshCollector||isolated)return detail()
 const layers=group.layers??=[]
 layers.push({hidden,detail:model(detail),closed:closed&&model(closed)})
}
export function model(f,adjust){
 const prior=batch;batch=new Map();f();if(adjust)adjust(batch);
 let o=bake(batch);batch=prior;return o
}
// An adjustment can operate on one layer of a model without a second mesh.
export const meshOffsets=()=>new Map(Array.from(batch,([id,vertices])=>[id,vertices.length]))
export const adjustGeometry=fn=>fn(batch)
export function finalize(){
 for(let g of chunks.values()){g.mesh=bake(g.batch);ready.push(g)}
 chunks.clear();return ready
}
export function showCity(cam,aspect,soft,range=1100){
 const [x,y,z,h,p,m,fov]=cam,s=S(h),c=C(h),tan=Math.tan(fov/2)*aspect,
 sinY=S(Math.atan(tan)),cosY=C(Math.atan(tan));
 const visible=[];
 for(let q of ready){
  const dx=q.x-x,dz=q.z-z,d2=dx*dx+dz*dz;
  // Keep the neighbourhood and its trees visible under the park panorama.
  // The normal, shorter distance budget is retained for street cameras.
  let cutoff=(q.limit>800?895:q.limit>=600?m?560:680:q.limit*(soft?.78:1))+70
  if(cam[7]){
   if(q.limit>=600)cutoff=1070
   else if(q.limit>=365)cutoff=805
  }
  if(d2>range*range||d2>cutoff*cutoff)continue;
  const ahead=dx*s-dz*c;
  if((ahead< -103||Math.abs(dx*c+dz*s)*cosY-ahead*sinY>110+y*1.4)&&p<.75)continue;
  q.d=d2;visible.push(q)
 }
 visible.sort((a,b)=>a.d-b.d);
 for(let t of visible){
  draw(t.mesh)
  if(t.layers)for(const layer of t.layers){
   const mesh=layer.hidden(cam,visible)?layer.closed:layer.detail
   if(mesh)draw(mesh)
  }
 }
}
function rgb(col,l){return [(col>>16&255)*l/255,(col>>8&255)*l/255,(col&255)*l/255]}
export const WHITE=0xffffff;
let ox=0,oy=0,oz=0,ca=1,sa=0;
export function local(x,y,z,a,fn){
 const prior=[ox,oy,oz,ca,sa];ox=x;oy=y;oz=z;ca=C(a);sa=S(a);fn();[ox,oy,oz,ca,sa]=prior
}
function push(out,p,u,v,c){out.push(ox+p[0]*ca-p[2]*sa,oy+p[1],oz+p[2]*ca+p[0]*sa,u,v,c[0],c[1],c[2])}
export function face(a,b,c,d,col=WHITE,tex=0,shade=1,u=1,v=1){
 let o=batch.get(tex);if(!o)batch.set(tex,o=[]);
 const tint=rgb(col,shade);
 push(o,a,0,0,tint);push(o,b,u,0,tint);push(o,c,u,v,tint);
 if(d){push(o,a,0,0,tint);push(o,c,u,v,tint);push(o,d,0,v,tint)}
}
// Offline triangles retain their own UVs and three baked corner intensities.
export function bakedTriangle(a,b,c,tex,col,ka,kb,kc){
 let o=batch.get(tex);if(!o)batch.set(tex,o=[])
 push(o,a,a[3],a[4],rgb(col,ka))
 push(o,b,b[3],b[4],rgb(col,kb))
 push(o,c,c[3],c[4],rgb(col,kc))
}
export function wall(x,y,z,w,h,a,col,tex=0,l=1,u=1,v=1){
 let dx=w*C(a)/2,dz=w*S(a)/2,b=y-h/2,t=y+h/2;
 face([x-dx,t,z-dz],[x+dx,t,z+dz],[x+dx,b,z+dz],[x-dx,b,z-dz],col,tex,l,u,v)
}
export function plane(x,y,z,w,d,col,tex=0,u=1,v=1,a=0){
 const dx=w*C(a)/2,dz=w*S(a)/2,sx=d*S(a)/2,sz=d*C(a)/2;
 face([x-dx+sx,y,z-dz-sz],[x+dx+sx,y,z+dz-sz],[x+dx-sx,y,z+dz+sz],[x-dx-sx,y,z-dz+sz],col,tex,1,u,v)
}
export function box(x,y,z,w,h,d,col,under=false){
 const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,n=z-d/2,f=z+d/2;
 face([l,t,f],[r,t,f],[r,b,f],[l,b,f],col,0,.97);
 face([r,t,n],[l,t,n],[l,b,n],[r,b,n],col,0,.72);
 face([r,t,f],[r,t,n],[r,b,n],[r,b,f],col,0,.78);
 face([l,t,n],[l,t,f],[l,b,f],[l,b,n],col,0,.89);
 plane(x,t,z,w,d,col);
 if(under)plane(x,b,z,w,d,((col>>1)&0x7f7f7f));
}
export function pole(x,y,z,rad,h,col,steps=6,taper=.88){
 let b=y-h/2,t=y+h/2;
 for(let j=0;j<steps;j++){
  let a=j*T/steps,aa=(j+1)*T/steps;
  face([x+C(a)*rad*taper,t,z+S(a)*rad*taper],[x+C(aa)*rad*taper,t,z+S(aa)*rad*taper],[x+C(aa)*rad,b,z+S(aa)*rad],[x+C(a)*rad,b,z+S(a)*rad],col,0,.8+.18*S(a+.6))
 }
}
export function blob(x,y,z,w,h,d,color,seg=8,bands=5){
 let point=(lat,a)=>[x+w*C(lat)*C(a),y+h*S(lat),z+d*C(lat)*S(a)];
 for(let i=0;i<bands;i++){
  let p=PI*(i/bands-.5),q=p+PI/bands;
  for(let j=0;j<seg;j++){
   let a=T*j/seg,b=T*(j+1)/seg;
   face(point(q,a),point(q,b),point(p,b),point(p,a),color,0,.87+.1*S(q)+.12*C(q)*S(a+.2))
  }
 }
}
export const canvas=document.createElement('canvas');canvas.width=canvas.height=4096;
const sh=canvas.getContext('2d',{willReadFrequently:true});
sh.scale(.79,.42);sh.translate(2300,5540);sh.fillStyle='white';
export function shadow(x,z,w,d,alpha=1,angle=0){
 sh.save();sh.translate(x,z);sh.rotate(angle);sh.globalAlpha=alpha;sh.fillRect(-w*.5,-d*.5,w,d);sh.restore()
}
export function cast(x,z,w,d,h){
 let sx=.62*h,sz=-.47*h;let x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2;
 sh.beginPath();sh.moveTo(x0,z1);sh.lineTo(x0,z0);sh.lineTo(x0+sx,z0+sz);sh.lineTo(x1+sx,z0+sz);sh.lineTo(x1+sx,z1+sz);sh.lineTo(x1,z1);sh.fill()
}
export function treeShade(x,z,tex,w,h){
 sh.save();sh.transform(1,0,-.62,.47,x,z);
 sh.drawImage(materials[tex].c,-w/2,-h,w,h);sh.restore()
}
export function shadowData(){
 const a=sh.getImageData(0,0,4096,4096).data,d=new Uint8Array(a.length/4);
 for(let i=0;i<d.length;i++)d[i]=a[i*4+3];canvas.width=1;return d
}

export function buildingShade(p,h){
 const dx=.62*h,dz=-.47*h;
 sh.beginPath()
 for(let j=0;j<p.length;j++){
  const [x,z]=p[j],[xx,zz]=p[(j+1)%p.length];
  sh.moveTo(x,z);sh.lineTo(xx,zz);sh.lineTo(xx+dx,zz+dz);sh.lineTo(x+dx,z+dz);sh.closePath()
 }
 sh.fill();
}
// Quad with continuous UVs across a curved shell.
export function patch(a,b,c,d,tex,col=WHITE,light=1){
 let o=batch.get(tex);if(!o)batch.set(tex,o=[]);
 const tint=rgb(col,light);
 for(let p of [a,b,c,a,c,d])push(o,p,p[3],p[4],tint)
}
