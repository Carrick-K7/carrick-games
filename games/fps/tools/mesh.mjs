import {atlasCorners} from './atlas-corners.mjs'
// Offline modeler. Cross sections, swept curves and bevels in a Y-up right handed space.
import * as T from '../dist/vendor/three.module.js'
import {spawnSync} from 'node:child_process'
import {edgeWear,burnished} from './edge-finish.mjs'
import {header,packMeshes} from './packing.mjs'
import {boxUV} from '../dist/collection.js'
export const {PI,cos,sin,abs,sqrt,min,max,pow,atan2,hypot}=Math, TAU=2*PI
export const clip=(x,a=0,b=1)=>min(b,max(a,x)),mix=(a,b,t)=>a+t*(b-a),sp=(v,k)=>Math.sign(v)*abs(v)**k;
export const rgb=(c)=>Array.isArray(c)?c:[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
const v=(p)=>new T.Vector3(...p);
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,d)=>a.map(x=>x*d);
export const vec=(a,b,t)=>add(a,mul(sub(b,a),t))
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const norm=a=>mul(a,1/(hypot(...a)||1))
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const basis=(n)=>abs(n[0])>abs(n[1])&&abs(n[0])>abs(n[2])?0:abs(n[1])>abs(n[2])?1:2
// Local box charts for isotropic relief. Choose the projection *after*
// snapping to the archive grid. Even the last triangle at a rounded pole
// then has UV area if it has spatial area. Integer UV steps keep the
// worst-case stretch at sqrt(3) and preserve density across adjacent parts.
export function reliefChart(unitsPerMetre,tilesPerMetre,quantum=1){
 const step=tilesPerMetre/2
 if(!Number.isInteger(step)||step<1||![1,2].includes(quantum))throw Error('Relief must align to the 4096 UV grid')
 return {chart(points,faces){
  const grid=points.map(p=>p.map(x=>Math.round(x/unitsPerMetre*8192/quantum)*quantum))
  const axes=faces.map(([a,b,c])=>basis(cross(sub(grid[b],grid[a]),sub(grid[c],grid[a]))))
  return (face,j)=>{
   const axis=axes[face],p=grid[j]
   const u=p[(axis+1)%3]*step,v=p[(axis+2)%3]*step
   if(max(abs(u),abs(v))>32767)throw Error('Relief UV outside archive range')
   return [u/4096,v/4096]
  }
 }}
}
const faces=(n,k,close)=>{let f=[];for(let i=0;i<k-1;i++)for(let j=0;j<n;j++){let a=i*n+j,b=i*n+(j+1)%n;f.push([a,a+n,b],[b,a+n,b+n])}
 if(close){const h=n*(k-1);for(let i=1;i<n-1;i++)f.push([0,i,i+1],[h,h+i+1,h+i])}
 return f}
export class Sculpt{
 constructor(name,detail=2){
  this.name=name;this.l=detail;this.hero=name.startsWith('gear');this.parts=new Map();this.joint('body');this.use('rubber',0x313330)
 }
 joint(name){this.j=name;return this}
 use(mat,shade=0xffffff,project=null,tile=3){
  this.mat=mat;this.shade=rgb(shade);this.project=project;this.tile=tile;return this
 }
 setPivot(x=0,y=0,z=0,rx=0,ry=0,rz=0){
  this.matrix=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z)
  return this
 }
 restore(){this.matrix=null;return this}
 setStyle(o){this.mat=o.mat;this.shade=o.shade;this.project=o.project;this.tile=o.tile;return this}
 poly(points,triangles,normals=null,brightness=null,wrap=0){
  const key=this.j+'|'+this.mat;
  if(!this.parts.has(key))this.parts.set(key,{j:this.j,m:this.mat,v:[],idx:[],pieces:[]})
  const dst=this.parts.get(key),start=dst.v.length/11,t0=dst.idx.length;
  if(this.matrix){
   points=points.map(p=>v(p).applyMatrix4(this.matrix).toArray())
   if(normals)normals=normals.map(p=>v(p).transformDirection(this.matrix).toArray())
  }
  const lo=points.reduce((a,b)=>a.map((x,i)=>min(x,b[i]))),hi=points.reduce((a,b)=>a.map((x,i)=>max(x,b[i]))),center=vec(lo,hi,.5),radius=hypot(...sub(lo,hi))*.502
  const smooth=normals||points.map(()=>[0,0,0])
  const ft=triangles.map(([a,b,c])=>{
   const n=norm(cross(sub(points[b],points[a]),sub(points[c],points[a])))
   if(!normals)for(const i of [a,b,c])smooth[i]=add(smooth[i],n)
   return n
  });
  // A cylindrical chart may have two texture coordinates at the same
  // point. Combine both fans before normalizing the boundary normals.
  if(wrap){
   if(normals||points.length%(wrap+1))throw Error('Invalid smooth seam')
   for(let i=0;i<points.length;i+=wrap+1){
    if(hypot(...sub(points[i],points[i+wrap]))>1e-5)throw Error('Open seam')
    smooth[i]=smooth[i+wrap]=add(smooth[i],smooth[i+wrap])
   }
  }
  const chart=this.project?.chart?.(points,triangles)
  let cache=new Map()
  for(let i=0;i<triangles.length;i++){
   let normal=ft[i],dim=basis(normal)
   for(const j of triangles[i]){
    let p=points[j],uv=chart?chart(i,j):this.project?this.project(p,normal):[p[dim===0?2:0]*this.tile,p[dim===1?2:1]*this.tile]
    let hash=j+'.'+Math.round(uv[0]*10000)+'.'+Math.round(uv[1]*10000)
    if(!cache.has(hash)){
     cache.set(hash,dst.v.length/11);const value=brightness?brightness[j]:1;
     dst.v.push(...p,...norm(smooth[j]),uv[0],uv[1],...mul(this.shade,value))
    }
    dst.idx.push(cache.get(hash))
   }
  }
  dst.pieces.push(...center,radius,start,dst.v.length/11-start,t0,dst.idx.length-t0)
 }
 // Loft around the Y axis with optional varying superelliptic sections and radial displacement.
 loft(rows,N=16,power=1,deform=null,map=null,closed=true){
  let pts=[],values=[];
  for(let k=0;k<rows.length;k++){
   const [y,x,z,w,d,e=power]=rows[k];
   for(let i=0;i<N;i++){
    let a=i/N*TAU,q=deform?deform(a,k,rows[k]):[1,0,1];
    const p=[x+w*sp(cos(a),e)*q[0],y+q[1],z+d*sp(sin(a),e)*q[0]];
    pts.push(map?map(p,a,k):p);values.push(q[2]??1)
   }
  }
  if(this.hero&&closed&&map)this.shell(pts,N,null,values)
  else this.poly(pts,faces(N,rows.length,closed),null,values)
 }
 pod(x,y,z,w,h,d,n=12,m=7,e=1){
  this.loft(repeat(m+1,i=>{
   let a=PI*(i/m-.5);return [y+h*sp(sin(a),e),x,z,w*max(.005,sp(cos(a),e)),d*max(.005,sp(cos(a),e))]
  }),n,e)
 }
 // Keep cap normals independent. A triangulated disk must not pull the
 // silhouette normals toward the fan origin or smear the end-grain UVs.
 shell(pts,n,nn=null,values=null){
  const k=pts.length/n,triangles=faces(n,k,false)
  for(const end of [0,1]){
   const first=(end?k-1:0)*n,h=pts.length
   const normal=norm(cross(sub(pts[first+1],pts[first]),sub(pts[first+2],pts[first])))
   for(let i=0;i<n;i++){
    pts.push(pts[first+i])
    if(values)values.push(values[first+i])
    if(nn)nn.push(end?mul(normal,-1):normal)
   }
   for(let i=1;i<n-1;i++)triangles.push(end?[h,h+i+1,h+i]:[h,h+i,h+i+1])
  }
  this.poly(pts,triangles,nn,values)
 }
 tube(points,r,n=8,roll=0){
  const pp=[],nn=[],tan=[]
  const polish=this.hero&&Math.max(...(Array.isArray(r)?r:[r]))>3.9
  const light=[]
  if(polish){
   points=points.slice()
   r=Array.isArray(r)?r.slice():points.map(()=>r)
   // A narrow soft edge, with constant cost independent of screen size.
   for(const back of [false,true]){
    const j=back?points.length-1:0,next=j+(back?-1:1)
    const span=hypot(...sub(points[j],points[next]))
    const bevel=min(.75,r[j]*.095,span*.19)
    if(bevel<.32||abs(r[j]-r[next])>span*.5)continue
    const h=back?j:j+1,q=vec(points[j],points[next],bevel/span),R=r[j]
    r[j]-=bevel
    r.splice(h,0,R);points.splice(h,0,q)
   }
  }
  for(let i=0;i<points.length;i++)tan.push(norm(sub(points[min(points.length-1,i+1)],points[max(i-1,0)])))
  let u=norm(cross(tan[0],abs(tan[0][2])>.88?[1,0,0]:[0,0,1]))
  for(let j=0;j<points.length;j++){
   const p=points[j],dir=tan[j],b=norm(cross(u,dir));u=norm(cross(dir,b));
   const R=Array.isArray(r)?r[j]:r
   let slope=0
   if(polish){
    const tilt=i=>Math.atan2(r[i+1]-r[i],max(.0001,hypot(...sub(points[i+1],points[i]))))
    slope=j===0?tilt(0):j===points.length-1?tilt(j-1):(tilt(j-1)+tilt(j))*.5
   }
   for(let i=0;i<n;i++){
    let a=TAU*i/n+roll,nrm=add(mul(u,cos(a)),mul(b,sin(a)))
    pp.push(add(p,mul(nrm,R)))
    nn.push(slope?add(mul(nrm,cos(slope)),mul(dir,-sin(slope))):nrm)
    if(polish)light.push(1+min(.143,abs(slope)*.265))
   }
  }
  if(polish)this.shell(pp,n,nn,light)
  else if(this.flatEnds)this.shell(pp,n,nn)
  else this.poly(pp,faces(n,points.length,true),nn)
 }
 pin(a,b,r,n=10){this.tube([a,b],r,n)}
 // Rounded box with explicit per-vertex normals on the bevel and flat faces.
 box(x,y,z,w,h,d,r=0,rot=[0,0,0],bevel=1){
  const s=[w/2,h/2,d/2];r=min(...s,r)*.999
  const pts=[],nn=[],f=[],light=[],R=new T.Euler(...rot,'YXZ');
  for(let ax=0;ax<3;ax++)for(const side of [-1,1]){
   let a=(ax+1)%3,b=(ax+2)%3,base=pts.length
   const cuts=(c)=>!r?[-c,c]:bevel>1?[-c,-c+r*.4,-c+r,c-r,c-r*.4,c]:[-c,-c+r,c-r,c]
   let xs=cuts(s[a]),ys=cuts(s[b]),L=xs.length;
   for(const u of xs)for(const v0 of ys){
    let q=[0,0,0];q[ax]=s[ax]*side;q[a]=u;q[b]=v0
    let origin=q.map((val,i)=>clip(val,r-s[i],s[i]-r)),n=norm(sub(q,origin))
    if(!r)n[ax]=side;
    else q=add(origin,mul(n,r))
    pts.push(add([x,y,z],v(q).applyEuler(R).toArray()))
    nn.push(v(n).applyEuler(R).toArray());light.push(abs(n[ax])<.9?1.13:1)
   }
   for(let i=0;i<L-1;i++)for(let j=0;j<L-1;j++){
    const t=base+i*L+j
    if(side>0)f.push([t,t+L,t+1],[t+1,t+L,t+L+1]);else f.push([t,t+1,t+L],[t+1,t+L+1,t+L])
   }
  }
  this.poly(pts,f,nn,light)
 }
 // Extrude an arbitrary side outline with chamfered edges along the normal axis.
 panel(axis,center,width,outline,edge=.002){
  let A=(axis+1)%3,B=(axis+2)%3;
  const xy=outline.map(a=>a.slice()),len=xy.length
  let area=0;
  for(let i=0;i<len;i++){let j=(i+1)%len;area+=xy[i][0]*xy[j][1]-xy[j][0]*xy[i][1]}
  if(area>0)xy.reverse()
  let u=xy.reduce((a,p)=>a+p[0]/len,0),v0=xy.reduce((a,p)=>a+p[1]/len,0)
  const ctr=[u,v0],pts=[],val=[];
  edge=min(edge,width*.45)
  let sections=edge?[[-width/2,edge,1],[-width/2+edge,0,1.22],[width/2-edge,0,1.22],[width/2,edge,1]]:[[-width/2,0,1],[width/2,0,1]]
  // Offset each edge along its inward normal. Clamp the miter near
  // tight corners to prevent thin decorative panels from folding over.
  const offsets=this.hero&&edge?xy.map((p,i)=>{
   const a=sub(p,xy[(i+len-1)%len]),b=sub(xy[(i+1)%len],p)
   const [dx,dy]=add(norm(a),norm(b)),f=min(1.9,2/max(.05,dx*dx+dy*dy))
   const vec0=[dy*f,-dx*f]
   return mul(vec0,min(1,.39*min(hypot(...a),hypot(...b))/max(.001,edge*hypot(...vec0))))
  }):null
  if(offsets&&this.l===2){
   const w=width*.5,e=edge,t=.293*e
   sections=[[-w,e,1],[-w+t,t,1.17],[-w+e,0,1.075],[w-e,0,1.075],[w-t,t,1.17],[w,e,1]]
  }
  for(const [pos,inset,l] of sections)for(let i=0;i<len;i++){
   const xy0=xy[i]
   const k=offsets?add(xy0,mul(offsets[i],inset)):vec(xy0,ctr,inset/max(hypot(xy0[0]-u,xy0[1]-v0),.0001))
   let p=[0,0,0];p[axis]=center+pos;p[A]=k[0];p[B]=k[1];pts.push(p);val.push(l)
  }
  const tris=faces(len,sections.length,false)
  for(let j=0;j<2;j++){
   const base=j*(sections.length-1)*len,off=pts.length;
   for(let k=0;k<len;k++){pts.push(pts[base+k]);val.push(1)}
   let caps=T.ShapeUtils.triangulateShape(xy.map((a,i)=>new T.Vector2(pts[base+i][A],pts[base+i][B])),[])
   for(let [a,b,c] of caps){if(!j)[b,c]=[c,b];tris.push([off+a,off+b,off+c])}
  }
  this.poly(pts,tris,null,val)
 }
}
// The packed vertex grid can collapse a tiny bevel or weld points on a
// cap. Work after AO so surviving positions, tint, normals and seams keep
// exactly their baked values. Never weld across a software culling chunk.
export function cleanSurface(verts,indices,pieces,bands,cluster=false,atlas=null){
 const points=Buffer.allocUnsafe(verts.length),faces=[],ranges=[],runs=[],exact=[]
 const seen=new Uint8Array(verts.length/16),remap=new Uint32Array(seen.length)
 let count=0
 const axis=(i,j)=>verts.readInt16LE(i*16+j)
 for(let k=0;k<pieces.length;k+=8){
  const first=pieces[k+4],last=first+pieces[k+5],off=pieces[k+6],end=off+pieces[k+7]
  const start=count,index=faces.length
  for(let t=off;t<end;t+=3){
   const a=indices[t],b=indices[t+1],c=indices[t+2]
   const x=axis(a,0),y=axis(a,2),z=axis(a,4)
   const u=axis(b,0)-x,v=axis(b,2)-y,w=axis(b,4)-z
   const r=axis(c,0)-x,s=axis(c,2)-y,l=axis(c,4)-z
   if(u*s===v*r&&v*l===w*s&&w*r===u*l)continue
   seen[a]=seen[b]=seen[c]=1
   faces.push(a,b,c)
  }
  if(faces.length===index)continue
  // Store the two sides of a projected seam next to each other. Their
  // positions, normals and colours will then have zero deltas. Distinct UVs
  // still own distinct vertices, and face and chunk order remain intact.
  const ids=new Map(),order=[]
  if(cluster){
   const groups=new Map()
   for(let i=first;i<last;i++)if(seen[i]){
    const key=verts.toString('latin1',16*i,16*i+12)
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(i)
   }
   for(const group of groups.values())order.push(...group)
  }else for(let i=first;i<last;i++)if(seen[i])order.push(i)
  for(const i of order){
   const point=atlas?.[i]
   const data=verts.toString('latin1',16*i,16*i+16)
   // Keep distinct source UVs at a seam even when both rounded to
   // the same 16 bytes. Store deltas only for surviving corners.
   const key=point?.fixed?data+point.du+','+point.dv:data
   if(!ids.has(key)){
    if(point?.fixed)exact.push(count,point.du,point.dv)
    verts.copy(points,count*16,i*16,i*16+16)
    ids.set(key,count++)
   }
   remap[i]=ids.get(key)
  }
  for(let j=index;j<faces.length;j++)faces[j]=remap[faces[j]]
  ranges.push(...pieces.subarray(k,k+4),start,count-start,index,faces.length-index)
  // The source finish is constant within a culling chunk. Count only
  // surviving chunks. Generated trim can share this batch with a zero tag.
  if(bands){
   const tag=bands[k/8]||0
   if(runs.at(-1)===tag)runs[runs.length-2]++
   else runs.push(1,tag)
  }
 }
 return [points.subarray(0,count*16),Uint32Array.from(faces),Float32Array.from(ranges),runs,exact]
}
// Omit UVs only after restoring every coordinate losslessly from the
// archive grid. Keep split vertices until after this check.
function compactCharts(points,faces,density){
 const n=points.length/16,pos=new Float32Array(n*3),uv=new Float32Array(n*2)
 for(let i=0;i<n;i++)for(let j=0;j<3;j++)pos[i*3+j]=points.readInt16LE(16*i+2*j)/8192
 boxUV(pos,faces,density,uv)
 for(let i=0;i<n;i++){
  for(let j=0;j<2;j++)if(uv[i*2+j]!==points.readInt16LE(16*i+12+2*j)/4096)
   throw Error('UV chart does not survive reconstruction at vertex '+i)
  points.writeUInt32LE(0,16*i+12)
 }
}
function chartMode(model,part,material){
 if(model.startsWith('gear'))return /^(AK|MN)_/.test(material)?null:'axial'
 if(['uniform','rescue','airframe'].includes(material))return 'overlay'
 if(/^courier/.test(model)&&part==='coachwork'&&material==='painted')return 'overlay'
 if(/^(atlas|kestrel|stranded|courier|salvage)/.test(model)&&
    ['painted','rubber','edge','metal','silver'].includes(material))return 'axial'
}
export function archive(models,ao=true){
 const descriptor=[],data=[]
 for(const model of models){
  const parts=Array.from(model.parts.values()),buf=[]
  const maps=atlasCorners(parts,model.l)
  let count=0,nt=0;
  for(const p of parts){
   let v=Float32Array.from(p.v);if(v.some(x=>!isFinite(x)))throw Error(model.name+' '+p.j+' bad vertex');
   const idx=Uint32Array.from(p.idx);buf.push(Buffer.from(new Uint32Array([v.length/11,idx.length]).buffer),Buffer.from(v.buffer),Buffer.from(idx.buffer))
   count+=v.length/11;nt+=idx.length/3
  }
  const samples=model.l>0?36:12;
  const raw=Buffer.concat(buf),result=ao?spawnSync(process.env.AO||'/tmp/port-ao',[String(samples),String(model.radius||.09)],{input:raw,maxBuffer:128e6}):null
  if(ao&&result.status!==0)throw result.error||Error(String(result.stderr))
  if(ao&&result.stdout.length!==4*count)throw Error('Incomplete AO for '+model.name)
  const shade=ao?new Float32Array(result.stdout.buffer,result.stdout.byteOffset,count):null;
  let offset=0;
  for(const p of parts){
   const native=/^(AK|MN)_/.test(p.m)
   // Preserve source atlases. Tiled relief is reconstructed on the final grid.
   const field=model.l===1&&/^(gear|addon_)/.test(model.name)
   const wear=edgeWear(model,p,shade,offset)
   const brushed=wear&&burnished(model,p)
   const density=model.relief??model.reliefByMaterial?.[p.m]
   const planes=chartMode(model.name,p.j,p.m)
   const projected=planes==='axial'||(field&&!native&&!density)
   const n=p.v.length/11,indices=Uint32Array.from(p.idx),pieces=Float32Array.from(p.pieces),verts=Buffer.alloc(n*16)
   for(let i=0;i<n;i++){
    const j=i*11,k=i*16
    const occlusion=shade?native?.78+.22*shade[i+offset]:shade[i+offset]:1
    const light=127*occlusion*(1+(wear?.[i]??0)*(native?.87:.74))
    if(!Number.isFinite(light))throw Error('Invalid baked light on '+model.name+' / '+p.j)
    const green=Math.round(p.v[j+9]*light)
    // Use the portrait grid on retained contours even in the opening pack.
    // Baked colours and the rest of the model keep their field precision.
    const coarse=field&&!p.portraitGrid?.has(i)
    for(let a=0;a<3;a++){
     const position=p.v[j+a]*8192,normal=p.v[j+3+a]*127,value=Math.round(p.v[j+8+a]*light)
     verts.writeInt16LE(clip(coarse?2*Math.round(position/2):Math.round(position),-32767,32767),k+a*2)
     verts.writeInt8(clip(coarse?4*Math.round(normal/4):Math.round(normal),-127,127),k+6+a)
     verts.writeUInt8(clip(field?2*(Math.round(green/2)+Math.round((value-green)/2)):value,0,255),k+9+a)
    }
    // Reprojected studio surfaces have no authored UV pair in the
    // archive. The low byte carries an independent scuff mask.
    if(brushed&&planes==='axial')verts.writeUInt8(Math.min(15,Math.round(24*wear[i])),k+12)
    else if(native)for(let a=0;a<2;a++)verts.writeUInt16LE(Math.round(p.v[j+6+a]*65536),k+12+a*2)
    else if(!projected)for(let a=0;a<2;a++)verts.writeInt16LE(clip(Math.round(p.v[j+6+a]*4096),-32767,32767),k+12+a*2)
   }
   offset+=n
   const [points,faces,ranges,runs,exact]=cleanSurface(verts,indices,pieces,p.bands,!!density,maps.get(p))
   count+=points.length/16-n
   nt+=(faces.length-indices.length)/3
   if(!faces.length)continue
   const row=[model.name,p.j,p.m,points.length/16,faces.length,ranges.length]
   if(runs?.length||density||planes||native)row.push(runs?.length?runs:null)
   if(native){
    if(density||planes)throw Error('Conflicting native UV chart')
    row.push(exact)
   }
   if(planes){
    if(density)throw Error('Duplicate chart mode')
    row.push(planes)
   }
   if(density){
    compactCharts(points,faces,density)
    row.push(density)
   }
   descriptor.push(row)
   data.push(points,Buffer.from(faces.buffer),Buffer.from(ranges.buffer))
  }
  console.log(model.name,count,'verts',nt,'triangles')
 }
 return packMeshes([Buffer.concat([header(descriptor),...data])])
}
