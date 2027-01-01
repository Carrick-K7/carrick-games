import * as T from './vendor/three.core.js';
import {onFullSize} from './preparation.js?v=2.22.62'
const primitives={
 cube:new T.BoxGeometry(),plane:new T.PlaneGeometry(),ball:new T.SphereGeometry(.5,10,7),smooth:new T.SphereGeometry(.5,16,10),
 wheel:new T.TorusGeometry(.45,.05,6,20),cyl:new T.CylinderGeometry(.5,.5,1,12),round:new T.CylinderGeometry(.5,.5,1,24),silo:new T.CylinderGeometry(.5,.5,1,72),cone:new T.CylinderGeometry(.38,.5,1,10),rock:new T.DodecahedronGeometry(.5,0)
};
const m=new T.Matrix4(),n=new T.Matrix3(),p=new T.Vector3(),v=new T.Vector3(),sc=new T.Vector3(),e=new T.Euler(),quat=new T.Quaternion(),col=new T.Color(),axis=new T.Vector3(0,1,0);
export const PI=Math.PI;
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
// In local art space the profile is normalised for Pack.add. Pick the
// chart axis on the physical shape, then restore the old transform.
// No atlas is allocated and the software path reuses the same chunks.
function hardSurface(xyz,normal,index,scale,frequency){
 const pos=[],norm=[],uv=[],faces=[],corners=new Int32Array(xyz.length)
 for(let j=0;j<index.length;j+=3){
  const a=index[j]*3,b=index[j+1]*3,c=index[j+2]*3
  const dx=(xyz[b]-xyz[a])*scale[0],dy=(xyz[b+1]-xyz[a+1])*scale[1],dz=(xyz[b+2]-xyz[a+2])*scale[2]
  const ex=(xyz[c]-xyz[a])*scale[0],ey=(xyz[c+1]-xyz[a+1])*scale[1],ez=(xyz[c+2]-xyz[a+2])*scale[2]
  const x=Math.abs(dy*ez-dz*ey),y=Math.abs(dz*ex-dx*ez),z=Math.abs(dx*ey-dy*ex)
  const plane=x>y&&x>z?0:y>z?1:2
  const u=plane===2?0:2,v=plane===1?0:1
  for(let k=j;k<j+3;k++){
   const p=index[k]*3,id=p+plane
   if(!corners[id]){
    corners[id]=pos.length/3+1
    pos.push(xyz[p],xyz[p+1],xyz[p+2])
    norm.push(normal[p],normal[p+1],normal[p+2])
    uv.push(xyz[p+u]*scale[u]*frequency+.5,xyz[p+v]*scale[v]*frequency+.5)
   }
   faces.push(corners[id]-1)
  }
 }
 const g=new T.BufferGeometry()
 for(const [key,p,size] of [['position',pos,3],['normal',norm,3],['uv',uv,2]])
  g.setAttribute(key,new T.Float32BufferAttribute(p,size))
 g.setIndex(faces)
 return g
}
// Unit geometry enters the same material batches and per-part culling
// ranges as the other Pack shapes. Keep the flat faces planar, the lips
// rounded and the texture scale continuous where the rubber turns.
function roundedCase(w,h,d,r,bevel){
 const xyz=[],normal=[],index=[]
 const n=Math.max(w,h)>.09?5:3,m=4*(n+1),u=.5*w-r,v=.5*h-r
 const ring=(z,b,theta)=>{
  const offset=xyz.length/3
  for(let j=0;j<m;j++){
   const side=Math.floor(j/(n+1))
   const a=(side+j%(n+1)/n)*PI*.5
   const x=Math.cos(a),y=Math.sin(a)
   const px=(side===0||side===3?u:-u)+(r-b)*x,py=(side>=2?-v:v)+(r-b)*y
   xyz.push(px/w,py/h,z/d)
   normal.push(w*x*Math.cos(theta),h*y*Math.cos(theta),d*Math.sin(theta))
   if(offset){
    const i=offset+j,k=offset+(j+1)%m
    index.push(i-m,k-m,i,k-m,k,i)
   }
  }
 }
 const half=d*.5
 for(const s of [-1,1])for(let i=0;i<=3;i++){
  const theta=s<0?(i-3)*PI/6:i*PI/6
  ring(s*(half-bevel)+Math.sin(theta)*bevel,(1-Math.cos(theta))*bevel,theta)
 }
 for(const end of [0,1]){
  const offset=end?7*m:0,c=xyz.length/3
  xyz.push(0,0,end?.5:-.5);normal.push(0,0,end?1:-1)
  for(let j=0;j<m;j++){
   const i=offset+j,k=offset+(j+1)%m
   if(end)index.push(c,i,k)
   else index.push(c,k,i)
  }
 }
 return hardSurface(xyz,normal,index,[w,h,d],8)
}
// Revolve an artist's silhouette about Z. Duplicate the cap rim so
// the highlights belong to the lip, not the flat end of the shell.
// Each row gives local depth and diameter, from back to front.
function turnedCase(rows,count,diameter,depth){
 const xyz=[],normal=[],index=[],middle=rows[0][0]+depth*.5
 for(let j=0;j<rows.length;j++){
  const [z,width]=rows[j],a=rows[Math.max(j-1,0)],b=rows[Math.min(j+1,rows.length-1)]
  const slope=(a[1]-b[1])*.5/(b[0]-a[0])
  for(let i=0;i<count;i++){
   const angle=2*PI*i/count,x=Math.cos(angle),y=Math.sin(angle)
   xyz.push(x*width*.5/diameter,y*width*.5/diameter,(z-middle)/depth)
   normal.push(x*diameter,y*diameter,slope*depth)
   if(j){
    const r=count*j+i,s=count*j+(i+1)%count
    index.push(r-count,s-count,r,s-count,s,r)
   }
  }
 }
 for(const sign of [-1,1]){
  const c=xyz.length/3,first=sign<0?0:count*(rows.length-1)
  xyz.push(0,0,sign*.5);normal.push(0,0,sign)
  for(let i=0;i<count;i++){
   const p=3*(first+i)
   xyz.push(xyz[p],xyz[p+1],sign*.5);normal.push(0,0,sign)
   const j=c+i+1,k=c+(i+1)%count+1
   if(sign<0)index.push(c,k,j)
   else index.push(c,j,k)
  }
 }
 return hardSurface(xyz,normal,index,[diameter,diameter,depth],8)
}
export class Pack{
 constructor(surface='flat'){this.surface=surface;this.bins=new Map();this.reset()}
 reset(){this.base=new T.Matrix4();return this}
 at(x,y,z,yaw=0,rx=0,rz=0){this.base.makeRotationFromEuler(e.set(rx,yaw,rz,'YXZ'));this.base.setPosition(x,y,z);return this}
 add(shape,x,y,z,w,h,d,color,mat=this.surface,rx=0,ry=0,rz=0,tx=1,ty=1,curbY=0,curbH=0,startX=0){
  // Keep one transform per part until we know the exact buffer sizes.
  // This also avoids retaining several copies of all the packed floats.
  if(!this.bins.has(mat))this.bins.set(mat,{vertices:0,indices:0,parts:[]})
  const b=this.bins.get(mat),g=typeof shape==='string'?primitives[shape]:shape,count=g.attributes.position.count
  if(rx?.isQuaternion)quat.copy(rx);else quat.setFromEuler(e.set(rx,ry,rz,'YXZ'))
  m.compose(p.set(x,y,z),quat,sc.set(w,h,d)).premultiply(this.base)
  if(typeof color==='number'||typeof color==='string')col.set(color);else col.copy(color)
  b.parts.push({g,matrix:m.clone(),r:col.r,gc:col.g,b:col.b,tx,ty,curbY,curbH,startX,
   high:Math.max(1,Math.abs(h)),radius:Math.hypot(w,h,d)*.505})
  b.vertices+=count;b.indices+=g.index?g.index.count:count
 }
 // Solid, soft-cornered cases and trim. Keep the backing and front
 // panel at the specified depths, including both sides of each bevel.
 pad(x,y,z,w,h,d,color,mat,r,bevel=.002,rx=0,ry=0,rz=0){
  const radius=Math.min(.48*Math.min(w,h),r)
  const roll=Math.min(bevel,d*.42,radius*.86)
  this.add(roundedCase(w,h,d,radius,roll),x,y,z,w,h,d,color,mat,rx,ry,rz)
 }
 turn(x,y,rows,color,mat,count=36){
  const d=rows.at(-1)[0]-rows[0][0],w=Math.max(...rows.map(row=>row[1]))
  this.add(turnedCase(rows,count,w,d),x,y,rows[0][0]+d*.5,w,w,d,color,mat)
 }
 box(...args){this.add('cube',...args)}
 ball(...args){this.add('ball',...args)}
 cyl(...args){this.add('cyl',...args)}
 beam(a,b,w,d,color,mat='flat',shape='cube'){
  const dir=V(b[0]-a[0],b[1]-a[1],b[2]-a[2]),length=dir.length();
  this.add(shape,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,w,length,d,color,mat,new T.Quaternion().setFromUnitVectors(axis,dir.normalize()))
 }
 build(materials,shadows=false){
  const o=new T.Group();
  for(const [key,b] of this.bins){
   const g=new T.BufferGeometry(),count=b.vertices
   const pos=new Float32Array(3*count),norm=new Float32Array(3*count)
   const color=new Float32Array(3*count),uv=new Float32Array(2*count)
   const indices=count>65535?new Uint32Array(b.indices):new Uint16Array(b.indices)
   const chunks=g.userData.chunks=new Float32Array(8*b.parts.length)
   const shadow=key==='flat'||key==='plate'||key==='cement'
   // Weather the painted structures once, at packing time. Route markings,
   // lamps, flags and the player's equipment keep their original colours.
   const structural=shadows&&(shadow||key==='shutter'||key==='hangar'||key==='bayEnd')
   let base=0,start=0,chunk=0
   for(const part of b.parts){
    const {matrix,high,tx,ty,curbY,curbH}=part
    let {r,gc,b:blue}=part
    if(structural){
     const luminance=.213*r+.715*gc+.072*blue
     const amber=r>.32&&gc>r*.34&&blue<gc*.38
     const keep=amber?.84:.42
     const zinc=luminance*(1-keep)+.016
     r=r*keep+zinc*.96;gc=gc*keep+zinc;blue=blue*keep+zinc*1.04
    }
    const a=part.g.attributes,idx=part.g.index,len=a.position.count
    n.getNormalMatrix(matrix)
    chunks[chunk++]=matrix.elements[12];chunks[chunk++]=matrix.elements[13]
    chunks[chunk++]=matrix.elements[14];chunks[chunk++]=part.radius
    chunks[chunk++]=base;chunks[chunk++]=len;chunks[chunk++]=start;chunks[chunk++]=idx?idx.count:len
    for(let i=0;i<len;i++){
     p.fromBufferAttribute(a.position,i).applyMatrix4(matrix)
     v.fromBufferAttribute(a.normal,i).applyMatrix3(n).normalize()
     const j=3*(base+i),k=2*(base+i)
     pos[j]=p.x;pos[j+1]=p.y;pos[j+2]=p.z
     norm[j]=v.x;norm[j+1]=v.y;norm[j+2]=v.z
     const shade=shadow?.72+.28*Math.min(1,Math.max(0,(p.y+.06)*1.15)):1
     color[j]=r*shade;color[j+1]=gc*shade;color[j+2]=blue*shade
     uv[k]=part.startX+a.uv.getX(i)*tx
     uv[k+1]=curbH?(curbY+a.uv.getY(i)*curbH)/ty:a.uv.getY(i)*ty
    }
    if(idx)for(let i=0;i<idx.count;i++)indices[start++]=base+idx.array[i]
    else for(let i=0;i<len;i++)indices[start++]=base+i
    base+=len
   }
   for(const [name,a,size] of [['position',pos,3],['normal',norm,3],['color',color,3],['uv',uv,2]])
    g.setAttribute(name,new T.BufferAttribute(a,size))
   g.setIndex(new T.BufferAttribute(indices,1))
   const mesh=new T.Mesh(g,materials[key]);mesh.castShadow=shadows&&key!=='light';mesh.receiveShadow=shadows;o.add(mesh)
  }
  return o
 }
}

// Legacy scene primitives have normalised UVs. Rescale just the held
// props at packing time so a skinny stripe and a wide pad share a pitch.
// Leave the architectural tiling and its material batches untouched.
export class PropPack extends Pack{
 add(shape,x,y,z,w,h,d,...args){
  if(shape==='cube'||shape==='round'||shape==='cyl'){
   const {attributes:a,index}=primitives[shape]
   shape=hardSurface(a.position.array,a.normal.array,index.array,[w,h,d],8)
  }
  super.add(shape,x,y,z,w,h,d,...args)
 }
}
// Wait for the next paint opportunity. If a visible tab is hidden
// before the callback can run, continue on a timer instead.
export function nextFrame(){
 return new Promise(done=>{
  if(typeof requestAnimationFrame!=='function'||globalThis.document?.hidden){
   setTimeout(done,0)
   return
  }
  const frame=requestAnimationFrame(()=>{clearTimeout(timer);done()})
  const timer=setTimeout(()=>{cancelAnimationFrame(frame);done()},50)
 })
}
export function texture(w,h,draw){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 draw(canvas.getContext('2d'),w,h);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;return tex
}
// Set flags only on the equipped instance. Materials and geometry are
// shared with the showroom, drops and other soldiers. The lens, LEDs and
// reticle remain unobstructed, including between two moving clamps.
export function handShadows(root){
 root.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material
  const solid=!m.transparent&&m.depthWrite!==false&&!m.isMeshBasicMaterial&&
   !['glass','airGlass','coating','lume','mark'].includes(m.name)
  o.castShadow=o.receiveShadow=solid
 })
}
const asImage=image=>image
// Some drivers decode a large HTML image again at texSubImage2D.
// Stage large colour sheets from their completed responses. WebGL
// ignores UNPACK_FLIP_Y_WEBGL on ImageBitmap, so flip while decoding.
// The unflipped HTML master stays in art for Raster and context restore.
export async function uploadSurface(tex,full,encoded,limit,transparent=false){
 const change=image=>{
  tex.dispose()
  tex.image=image
  tex.needsUpdate=true
 }
 if(!encoded||!limit||limit<Math.max(full.width,full.height)||
    typeof createImageBitmap!=='function'||!tex.flipY||tex.onUpdate){
  change(full)
  return
 }
 const initial=tex.image,version=tex.version
 let disposed=false,oriented=false,straight=!transparent,bitmap
 const cancel=()=>{disposed=true}
 tex.addEventListener('dispose',cancel)
 try{
  bitmap=await createImageBitmap(encoded,{
   get imageOrientation(){oriented=true;return 'flipY'},
   // A transparent cloud uses straight alpha. A browser ignoring this
   // option would darken its edges a second time during blending.
   get premultiplyAlpha(){straight=true;return 'none'}
  })
 }catch{
  // The normal decoded image remains valid, including on older devices.
 }finally{tex.removeEventListener('dispose',cancel)}
 if(disposed||initial!==tex.image||version!==tex.version){
  bitmap?.close()
  return
 }
 if(!oriented||!straight||!tex.flipY||tex.onUpdate||bitmap?.width!==full.width||bitmap?.height!==full.height){
  bitmap?.close()
  change(full)
  return
 }
 change(bitmap)
 // Release the staging image immediately after the first upload, or
 // on disposal. If no frame uses it, fall back to the decoded original
 // instead of holding a second 2K bitmap indefinitely in a paused tab.
 const release=()=>{
  clearTimeout(expiry)
  tex.removeEventListener('dispose',release)
  if(tex.onUpdate===release)tex.onUpdate=null
  if(tex.image===bitmap)tex.image=full
  bitmap.close()
 }
 const expiry=setTimeout(release,4000)
 tex.onUpdate=release
 tex.addEventListener('dispose',release)
}
export function texImage(image,prepare=asImage,sheetLimit=0,drawnOnly=false){
 const tex=new T.Texture(prepare(image))
 // A round can receive both rifle colours without ever showing both.
 // Only a preview used by this renderer warrants an extra staging image.
 let drawn=!drawnOnly
 const first=()=>{drawn=true;tex.onUpdate=null}
 const unsubscribe=onFullSize(image,(full,encoded)=>{
  tex.removeEventListener('dispose',unsubscribe)
  if(tex.onUpdate===first)tex.onUpdate=null
  if(drawn&&sheetLimit&&encoded&&prepare===asImage)return uploadSurface(tex,full,encoded,sheetLimit)
  // WebGL 2 allocates immutable storage at the first upload's dimensions.
  // Retire that allocation before reusing this material's texture reference.
  tex.dispose();tex.image=prepare(full);tex.needsUpdate=true
 },drawnOnly&&sheetLimit>0)
 if(unsubscribe){
  tex.addEventListener('dispose',unsubscribe)
  if(drawnOnly&&sheetLimit)tex.onUpdate=first
 }
 tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;tex.needsUpdate=true;return tex
}
export const lighter=(color,mult=1.65)=>new T.Color(color).multiplyScalar(mult);
export function paint(images,sheetLimit=0){
 const m={};
 for(const k of ['flat','plate','cement','ground','graphite','gear','light','mark','shiny']){
  const name=k==='gear'?'plate':k;
  const params={vertexColors:true};
  if(images[name])params.map=texImage(images[name],asImage,k==='ground'?sheetLimit:0);
  if(k==='light'||k==='mark')m[k]=new T.MeshBasicMaterial(params);
  else if(k==='shiny'||k==='gear'||k==='graphite')m[k]=new T.MeshPhongMaterial({...params,specular:0x526073,shininess:k==='shiny'?36:15});
  else m[k]=new T.MeshLambertMaterial(params)
 }
 return m
}
export function glow(){
 return texture(128,128,ctx=>{
  const g=ctx.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'white');g.addColorStop(.13,'#fffb');g.addColorStop(.4,'#fff4');g.addColorStop(1,'#fff0')
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 })
}
