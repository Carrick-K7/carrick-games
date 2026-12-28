import * as T from './vendor/three.core.js';
import {onFullSize} from './preparation.js?v=2.22.21'
const primitives={
 cube:new T.BoxGeometry(),plane:new T.PlaneGeometry(),ball:new T.SphereGeometry(.5,10,7),smooth:new T.SphereGeometry(.5,16,10),
 wheel:new T.TorusGeometry(.45,.05,6,20),cyl:new T.CylinderGeometry(.5,.5,1,12),round:new T.CylinderGeometry(.5,.5,1,24),silo:new T.CylinderGeometry(.5,.5,1,72),cone:new T.CylinderGeometry(.38,.5,1,10),rock:new T.DodecahedronGeometry(.5,0)
};
const m=new T.Matrix4(),n=new T.Matrix3(),p=new T.Vector3(),v=new T.Vector3(),sc=new T.Vector3(),e=new T.Euler(),quat=new T.Quaternion(),col=new T.Color(),axis=new T.Vector3(0,1,0);
export const PI=Math.PI;
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export class Pack{
 constructor(surface='flat'){this.surface=surface;this.bins=new Map();this.reset()}
 reset(){this.base=new T.Matrix4();return this}
 at(x,y,z,yaw=0,rx=0,rz=0){this.base.makeRotationFromEuler(e.set(rx,yaw,rz,'YXZ'));this.base.setPosition(x,y,z);return this}
 add(shape,x,y,z,w,h,d,color,mat=this.surface,rx=0,ry=0,rz=0,tx=1,ty=1,curbY=0,curbH=0,startX=0){
  // Keep one transform per part until we know the exact buffer sizes.
  // This also avoids retaining several copies of all the packed floats.
  if(!this.bins.has(mat))this.bins.set(mat,{vertices:0,indices:0,parts:[]})
  const b=this.bins.get(mat),g=primitives[shape],count=g.attributes.position.count
  if(rx?.isQuaternion)quat.copy(rx);else quat.setFromEuler(e.set(rx,ry,rz,'YXZ'))
  m.compose(p.set(x,y,z),quat,sc.set(w,h,d)).premultiply(this.base)
  if(typeof color==='number'||typeof color==='string')col.set(color);else col.copy(color)
  b.parts.push({g,matrix:m.clone(),r:col.r,gc:col.g,b:col.b,tx,ty,curbY,curbH,startX,
   high:Math.max(1,Math.abs(h)),radius:Math.hypot(w,h,d)*.505})
  b.vertices+=count;b.indices+=g.index?g.index.count:count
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
export function texImage(image,prepare=asImage){
 const tex=new T.Texture(prepare(image))
 onFullSize(image,full=>{
  // WebGL 2 allocates immutable storage at the first upload's dimensions.
  // Retire that allocation before reusing this material's texture reference.
  tex.dispose();tex.image=prepare(full);tex.needsUpdate=true
 })
 tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;tex.needsUpdate=true;return tex
}
export const lighter=(color,mult=1.65)=>new T.Color(color).multiplyScalar(mult);
export function paint(images){
 const m={};
 for(const k of ['flat','plate','cement','ground','graphite','gear','light','mark','shiny']){
  const name=k==='gear'?'plate':k;
  const params={vertexColors:true};
  if(images[name])params.map=texImage(images[name]);
  if(k==='light'||k==='mark')m[k]=new T.MeshBasicMaterial(params);
  else if(k==='shiny'||k==='gear'||k==='graphite')m[k]=new T.MeshPhongMaterial({...params,specular:0x526073,shininess:k==='shiny'?36:15});
  else m[k]=new T.MeshLambertMaterial(params)
 }
 return m
}
export function glow(kind='glow'){
 return texture(128,128,(ctx,w,h)=>{
  const g=ctx.createRadialGradient(64,64,0,64,64,64);
  if(kind==='smoke'){
   for(let i=0;i<180;i++){
    let an=Math.random()*6.283,r=Math.random()*41,x=64+r*Math.cos(an),y=64+r*Math.sin(an),gray=100+Math.random()*65+(65-y)*1.2;
    let fill=ctx.createRadialGradient(x,y,0,x,y,12+Math.random()*14);
    fill.addColorStop(0,'rgba('+gray+','+gray+','+gray+',.36)');fill.addColorStop(1,'rgba(100,100,100,0)');ctx.fillStyle=fill;ctx.fillRect(0,0,w,h)
   }
  }else{
   g.addColorStop(0,'white');g.addColorStop(.13,'#fffb');g.addColorStop(.4,'#fff4');g.addColorStop(1,'#fff0');
   ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
  }
 })
}
// A small set of animated emissive billboards, layered over point glows at burning vehicles.
export function flame(seed){
 return texture(128,128,(c,w,h)=>{
  const lum=c.createLinearGradient(0,0,0,128);
  lum.addColorStop(.05,'#ff300520');lum.addColorStop(.43,'#ff5407bb');lum.addColorStop(.85,'#ffd240');lum.addColorStop(1,'#fff3ab36');
  c.fillStyle=lum;c.shadowBlur=6;c.shadowColor='#ff4f14';
  for(let i=0;i<25;i++){
   let l=13+86*Math.random(),r=l+randWidth(),tip=Math.random()*72+Math.abs(l-54)*.78,drift=Math.sin(l+seed)*14;
   c.beginPath();c.moveTo(l,119);c.bezierCurveTo(l-17,75,l+drift+7,55,l+drift,tip);c.bezierCurveTo(r+drift,tip+34,r-9,96,r,120);c.closePath();c.fill()
  }
  function randWidth(){return 8+Math.random()*16}
  c.globalCompositeOperation='destination-in';const mask=c.createLinearGradient(0,0,0,128);
  mask.addColorStop(0,'#fff0');mask.addColorStop(.43,'white');mask.addColorStop(.77,'white');mask.addColorStop(1,'#fff0');c.shadowBlur=0;c.fillStyle=mask;c.fillRect(0,0,128,128)
 })
}
