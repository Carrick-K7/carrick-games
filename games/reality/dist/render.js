export const materials=[];
export function surface(w,h,fn,flags=0,mips=6){
  let c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d',{willReadFrequently:true});fn(ctx,w,h);
  materials.push({c,flags,mips:Math.min(mips,Math.log2(Math.min(w,h))+1)});
  return materials.length-1
}
materials.push({flags:0,mips:1});
export const SOLID=0, GROUND=surface(1,1,g=>{g.fillStyle='white';g.fillRect(0,0,1,1)},1), LIT=surface(1,1,g=>{g.fillStyle='white';g.fillRect(0,0,1,1)},2)
export const sky=document.getElementById('sky'),view=document.getElementById('city');
export const clearTones=[
  {light:[1,1,1],fog:[197,215,226],fogK:.00137,shade:1,sky:['#1461b0','#4b9de2','#abd2ef','#fffaed'],cloud:['#b5cde2','#edf8ff','#ffffff']},
  {light:[1.09,.754,.605],fog:[255,174,138],fogK:.00188,shade:1.18,sky:['#404791','#997cb5','#ffa89a','#ffe4af'],cloud:['#a77da0','#ffb486','#fff0cf']},
  {light:[.315,.397,.57],fog:[40,63,107],fogK:.00190,shade:.42,sky:['#050e27','#0a2250','#22457e','#92628e'],cloud:['#202f58','#344771','#485989']}
];
export let tones=clearTones
// The software depth cache and sky panorama outlive stationary frames.
// A weather change needs to invalidate both, including the mirror pass.
export function atmosphere(next=clearTones){
 if(next===tones)return
 tones=next
 cacheKey=skyKey='';oldSky=undefined
}
const C=Math.cos,S=Math.sin;
let gl,program,wasm,offset=0,sh=0,fb,param,ubo,uniform={},transparent=[],star,skyImg,oldSky;
let W=1,H=1,fy=1,px,py,pz,yaw,pitch,mode=0;
let district,shadowTexture
const noSun=new Float32Array(4)
export let software=false;
const vs=`attribute vec3 aPos, aColor;
attribute vec2 aUV;
uniform vec3 cam,obj;
uniform vec4 turn;
uniform vec4 sun;
uniform vec2 tilt,scale,roll,spin;
varying vec2 uv;
varying vec3 occ;
varying vec3 direction;
varying vec3 col;
void main(){
 vec2 local=vec2(dot(aPos.xy,spin),aPos.y*spin.x-aPos.x*spin.y);
 float rz=aPos.z*roll.x+local.y*roll.y;
 vec3 w=vec3(local.x*turn.z-rz*turn.w,local.y*roll.x-aPos.z*roll.y,rz*turn.z+local.x*turn.w)+obj;
 vec3 d=w-cam;direction=d;
 float z=d.x*turn.y-d.z*turn.x;
 float f=z*tilt.x-d.y*tilt.y;
 gl_Position=vec4(dot(d.xz,turn.xy)*scale.x,(d.y*tilt.x+z*tilt.y)*scale.y,f*1.000049-.190005,f);
 uv=aUV; col=aColor;
 if(sun.z==0.)occ=vec3((w.xz+vec2(2300.,5540.))*(vec2(.79,.42)/4096.),-1000.);
 else occ=vec3((w.xz-sun.xy+w.y*sun.zw)*2.+511.5,w.y);
}`;
const fs=`precision highp float;
uniform sampler2D tex,shadows;
uniform vec4 flags;
uniform vec3 cam;
uniform vec3 light;
uniform vec4 fog;
varying vec2 uv;
varying vec3 occ;
varying vec3 direction;
varying vec3 col;
float shade(vec3 at){
 if(at.z< -900.)return texture2D(shadows,at.xy).r;
 vec2 uv0=(floor(at.xy)+.5)/1024.;
 vec2 f=fract(at.xy);
 float fade=clamp((511.-max(abs(at.x-511.5),abs(at.y-511.5)))/104.,0.,1.);
 if(fade<=0.||at.z<-.7)return 0.;
 vec2 offset=vec2(1./1024.,0.);
 float h=(at.z+1.15)/255.;
 vec4 lit=step(vec4(h),vec4(texture2D(shadows,uv0).r,
   texture2D(shadows,uv0+offset.xy).r,texture2D(shadows,uv0+offset.yx).r,
   texture2D(shadows,uv0+offset.xx).r));
 return fade*mix(mix(lit.x,lit.y,f.x),mix(lit.z,lit.w,f.x),f.y);
}
void main(){
 vec4 p=texture2D(tex,uv);
 if(p.a<(flags.z>0.0?.01:.37))discard;
 vec3 rgb=col*p.rgb*mix(light,vec3(1.),flags.y);
 if(flags.w<0.){
  vec3 ray=normalize(direction);
  // Opaque asphalt stores water coverage above the cutout threshold.
  // Anchor the broad variations to the street rather than the camera.
  vec2 world=cam.xz+direction.xz;
  vec2 across=vec2(dot(world,vec2(.052,.038)),dot(world,vec2(-.024,.032)));
  float pooling=texture2D(tex,across).a;
  float film=smoothstep(.596,.996,p.a+.47*(pooling-.738));
  float rim=pow(max(0.,1.-abs(ray.y)),4.);
  rgb+=vec3(.285,.332,.38)*light*(.17+.83*film)*rim;
 }
 if(flags.w>0.){
  vec3 ray=normalize(direction);
  float fres=pow(1.-max(abs(ray.x),abs(ray.z)),2.);
  float glass=smoothstep(.015,.17,p.b-p.r);
  float skyline=smoothstep(-.18,.32,ray.y);
  vec3 env=mix(vec3(.12,.23,.27),vec3(.62,.81,.94),skyline);
  rgb=mix(rgb,env*light,glass*(.24+.18*skyline+fres*.63));
 }
 if(flags.x>0.)rgb*=vec3(1.)-flags.x*shade(occ)*vec3(.46,.37,.24);
 if(light.r<.5&&flags.y<.5&&p.r>p.b*1.34&&p.r>.84)rgb+=p.rgb*.54;
 gl_FragColor=vec4(mix(rgb,fog.rgb,clamp((1./gl_FragCoord.w-24.)*fog.w,0.,1.)),flags.z>0.?p.a:1.);
}`;
function setupGL(){
 const shader=(type,src)=>{let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
 program=gl.createProgram();
 gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));
 ['aPos','aUV','aColor'].forEach((n,i)=>gl.bindAttribLocation(program,i,n));gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 for(let k of ['cam','obj','turn','tilt','scale','roll','spin','fog','tex','shadows','sun','light','flags'])uniform[k]=gl.getUniformLocation(program,k);
 gl.enable(gl.DEPTH_TEST);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
 gl.uniform1i(uniform.tex,0);gl.uniform1i(uniform.shadows,1);gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);gl.enableVertexAttribArray(2);
}
let allocated=false
function fault(code){return Object.assign(new Error(code),{code})}
function requireGpu(handle){
 if(!handle)throw fault('graphics')
 allocated=true
 return handle
}
export async function init(){
 if(!new URLSearchParams(globalThis.window?.offlineSearch||location.search).has('cpu'))gl=view.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:true,powerPreference:'high-performance'});
 if(gl){
  try{setupGL()}catch(e){throw Object.assign(fault('graphics'),{cause:e})}
  return
 }
 software=true;
 let bytes
 try{
  const response=await fetch('./render.wasm')
  if(response.ok===false)throw fault('network')
  bytes=await response.arrayBuffer()
 }catch(e){throw Object.assign(fault('network'),{cause:e})}
 const lib=await WebAssembly.instantiate(bytes,{env:{abort:()=>{throw Error('renderer')}}});
 wasm=lib.instance.exports;
 document.body.classList.add('cpu');offset=65536+16*2000000;fb=view.getContext('2d',{alpha:true});
}
function reserve(n){
 const a=offset;offset+=Math.ceil(n/16)*16;
 if(offset>wasm.memory.buffer.byteLength){
  try{wasm.memory.grow(Math.ceil((offset-wasm.memory.buffer.byteLength)/65536)+128)}
  catch(e){throw Object.assign(fault('memory'),{cause:e})}
 }
 return a
}
export function upload(shadow){
 district=shadow.update?shadow:null
 const data=district?district.data:shadow,size=district?district.size:4096
 if(gl){
  gl.activeTexture(gl.TEXTURE1);
  shadowTexture=requireGpu(gl.createTexture());gl.bindTexture(gl.TEXTURE_2D,shadowTexture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,size,size,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,data);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,district?gl.NEAREST:gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,district?gl.NEAREST:gl.LINEAR);
  gl.activeTexture(gl.TEXTURE0);
 }else{
  sh=reserve(data.length)
  new Uint8Array(wasm.memory.buffer,sh,data.length).set(data)
 }
 uploadMaterials(0)
}
// A store opened later only uploads materials added since the last scene.
export function uploadMaterials(first){
 const added=materials.slice(first)
 // CPU texture wrap uses (pixel & size-1). WebGL 1 repeat and mipmaps
 // require the same power-of-two sizes. Preserve the original UV extent.
 for(const m of added){
  // Keep lamps, translucent windows and leaf cards independent of the
  // height map. Opaque vehicles, roofs, walls and markings receive light.
  if(district&&!(m.flags&6))m.flags|=1
  if(!m.c)continue
  const {width:w,height:h}=m.c
  if((w&(w-1))===0&&(h&(h-1))===0)continue
  const tmp=document.createElement('canvas')
  tmp.width=2**Math.ceil(Math.log2(w));tmp.height=2**Math.ceil(Math.log2(h))
  tmp.getContext('2d',{willReadFrequently:true}).drawImage(m.c,0,0,tmp.width,tmp.height)
  m.c=tmp;m.mips=Math.floor(m.mips)
  m.resized=[tmp.width,tmp.height]
 }
 if(gl){
  gl.activeTexture(gl.TEXTURE0)
  if(bound)bound.texture=null
  const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
  for(let m of added){
   m.handle=requireGpu(gl.createTexture());gl.bindTexture(gl.TEXTURE_2D,m.handle);
   if(!m.c)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
   else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,m.c);
   if(aniso&&m.c)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,4);
   gl.generateMipmap(gl.TEXTURE_2D);m.c=null;
  }
 }else {
  for(let m of added){
   let {c,mips,flags}=m,w=c?.width||1,h=c?.height||1,ptr=reserve(16+4*mips);m.ptr=ptr;
   // The CPU rasterizer can sample mineral surfaces across adjacent mip
   // levels. Keep these opt-in bits out of the WebGL material state.
   const sample=m.mineral?16+(m.wetRoad?32:0):0
   new Uint32Array(wasm.memory.buffer,ptr,4).set([w,h,mips,flags|sample]);
   if(!c){new Uint32Array(wasm.memory.buffer,ptr+16,1)[0]=0;continue}
   for(let i=0;i<mips;i++){
    let p=reserve(w*h*4);new Uint32Array(wasm.memory.buffer,ptr+16+4*i,1)[0]=p;
    new Uint8Array(wasm.memory.buffer,p,w*h*4).set(c.getContext('2d').getImageData(0,0,w,h).data);
    if(i+1<mips){w/=2;h/=2;const d=document.createElement('canvas');d.width=w;d.height=h;
     d.getContext('2d',{willReadFrequently:true}).drawImage(c,0,0,w,h);c=d}
   }
   m.c=null;
  }
 }
}
export function refreshTexture(id,canvas){
 const m=materials[id]
 if(m.resized){
  const dst=m.scratch??=document.createElement('canvas')
  if(dst.width!==m.resized[0]||dst.height!==m.resized[1]){
   dst.width=m.resized[0];dst.height=m.resized[1]
  }
  const g=dst.getContext('2d',{willReadFrequently:true})
  g.clearRect(0,0,dst.width,dst.height);g.drawImage(canvas,0,0,dst.width,dst.height)
  canvas=dst
 }
 if(gl){
  gl.bindTexture(gl.TEXTURE_2D,m.handle)
  if(bound)bound.texture=m.handle
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,canvas)
  gl.generateMipmap(gl.TEXTURE_2D)
 }else if(wasm){
  const p=new Uint32Array(wasm.memory.buffer,m.ptr+16,1)[0],w=canvas.width,h=canvas.height
  new Uint8Array(wasm.memory.buffer,p,w*h*4).set(canvas.getContext('2d').getImageData(0,0,w,h).data)
 }
}
export let meshCollector;
export function setCollector(fn){meshCollector=fn}
// Cameras in a region with terrain store height above the local datum.
let altitude
export function setAltitude(fn){altitude=fn}
// Recycle the slots of evicted streamed districts for the CPU rasteriser.
const pool=new Map()
let streaming=false
export function streamMeshes(){streaming=true}
export function dropMesh(m){
 if(!m||m.freed)return
 m.freed=true
 if(gl)gl.deleteBuffer(m.handle)
 else if(m.capacity){
  if(!pool.has(m.capacity))pool.set(m.capacity,[])
  pool.get(m.capacity).push(m.handle)
 }
}
export function bake(batch){
 if(meshCollector)return meshCollector(batch);
 const info={parts:[],handle:null};let n=0
 for(let [id,a] of batch){if(!a.length)continue;info.parts.push({m:materials[id],first:n/8,count:a.length/8});n+=a.length}
 if(gl){
  info.handle=requireGpu(gl.createBuffer());gl.bindBuffer(gl.ARRAY_BUFFER,info.handle);gl.bufferData(gl.ARRAY_BUFFER,n*4,gl.STATIC_DRAW);
  let i=0;for(let a of batch.values()){gl.bufferSubData(gl.ARRAY_BUFFER,i,new Float32Array(a));i+=a.length*4}
 }else{
  if(streaming){
   info.capacity=2**Math.ceil(Math.log2(Math.max(512,n*4)))
   info.handle=pool.get(info.capacity)?.pop()??reserve(info.capacity)
  }else info.handle=reserve(n*4)
  const dst=new Float32Array(wasm.memory.buffer,info.handle,n);let i=0;
  for(let a of batch.values()){dst.set(a,i);i+=a.length}
 }
 batch.clear();return info
}
export function resize(w,h){
 if(w==W&&h==H)return;
 view.width=W=w;view.height=H=h;
 if(gl)gl.viewport(0,0,w,h);
}
function paintSky(){
 let index=1;const rand=()=>((index=Math.imul(1664525,index)+1013904223>>>0)/4294967296);
 const c=skyImg=document.createElement('canvas');c.width=4096;c.height=1024;
 let g=c.getContext('2d'),t=tones[mode];
 let grad=g.createLinearGradient(0,0,0,825);
 t.sky.forEach((color,i)=>grad.addColorStop([0,.56,.89,1][i],color));g.fillStyle=grad;g.fillRect(0,0,4096,1024);
 const cloud=t.overcast||0
 if(mode==2&&!cloud)for(let i=0;i<950;i++){g.fillStyle='rgba(245,247,255,'+rand()*.8+')';g.fillRect(rand()*4096,rand()*700,1.8,1.8)}
 g.globalAlpha=1-cloud
 let sx=mode==1?425:3440,sy=mode==1?715:410;
 for(let k of [-1,0,1]){
 let sun=g.createRadialGradient(sx+k*4096,sy,1,sx+k*4096,sy,405);
 sun.addColorStop(0,'#fffefa');sun.addColorStop(.052,'#fffeda');sun.addColorStop(.054,mode==2?'#bfdcff45':'#fffbc2be');sun.addColorStop(1,'#fffcd800');
 g.fillStyle=sun;g.fillRect(0,0,4096,1024)
 }
 g.globalAlpha=1
 // Fractal cumulus cloud banks with sunlit edges.
 const lattice=new Float32Array(65536);for(let i=0;i<65536;i++)lattice[i]=rand();
 const noise=(x,y,period)=>{let a=Math.floor(x),b=Math.floor(y),f=x-a,s=y-b;f*=f*(3-2*f);s*=s*(3-2*s);
 const i=((a%period)+b*256)%65280,j=(((a+1)%period)+b*256)%65280;
 return (lattice[i]*(1-f)+lattice[j]*f)*(1-s)+(lattice[i+256]*(1-f)+lattice[j+256]*f)*s};
 let cv=document.createElement('canvas');cv.width=2048;cv.height=384;
 let ct=cv.getContext('2d'),im=ct.createImageData(2048,384),d=im.data;
 let bands=t.cloud.map(str=>[1,3,5].map(i=>parseInt(str.slice(i,i+2),16)));
 for(let y=0;y<384;y++)for(let x=0;x<2048;x++){
  let sc=y/384,v=0;for(let i=0,f=1;i<6;i++,f*=2)v+=noise(x/64*f,(sc*sc*9+1.12)*f,32*f)/f;
  let a=Math.min(1,Math.max(0,(v-1.34+.323*sc+.44*cloud)*4))*Math.min(1,(384-y)/20);
  let k=4*(y*2048+x),j=Math.min(1,Math.max(0,(v-1.1)*2.05));
  for(let i=0;i<3;i++)d[k+i]=bands[0][i]*(1-j)+bands[2][i]*j;d[k+3]=a*239;
 }
 ct.putImageData(im,0,0);g.drawImage(cv,0,40,4096,768);
 if(document.documentElement?.dataset?.region==='sg'){
  const haze=g.createLinearGradient(0,738,0,822)
  haze.addColorStop(0,'rgba('+t.fog.join(',')+',0)')
  haze.addColorStop(1,'rgb('+t.fog.join(',')+')')
  g.fillStyle=haze;g.fillRect(0,738,4096,286)
  return
 }
 for(let j=0;j<3;j++){
  g.beginPath();g.moveTo(0,846);
  for(let i=0;i<=4096;i+=3)g.lineTo(i,779+j*13+7*S(i*.071+j)+18*S(i*.012-j)+4*S(i*.14+j)+2*rand());
  g.lineTo(4096,846);g.fillStyle=[['#b7d5df','#99bcca','#8fabb6'],['#d49a93','#b4868b','#ad767c'],['#203151','#203045','#152642']][mode][j];g.fill()
 }

}
function backdrop(){
 if(oldSky!==mode){paintSky();oldSky=mode}
 let g=sky.getContext('2d'),w=sky.width,h=sky.height;
 let size=fy*h/H,sw=size*6.283,sh=sw/4;
 let x=w*.5-(yaw/6.283+.5)*sw;x=x%sw;if(x>0)x-=sw;
 let y=h*.5-Math.tan(pitch)*size-sh*.799;
 g.fillStyle=tones[mode].sky[0];g.fillRect(0,0,w,h);
 g.fillStyle='rgb('+tones[mode].fog.join(',')+')';g.fillRect(0,y+sh*.95,w,h*4);
 let mist=g.createLinearGradient(0,y+sh*.825,0,y+sh)
 mist.addColorStop(0,'rgba('+tones[mode].fog.join(',')+',0)');mist.addColorStop(1,'rgb('+tones[mode].fog.join(',')+')')
 for(;x<w;x+=sw)g.drawImage(skyImg,x,y,sw+.35,sh);g.fillStyle=mist;g.fillRect(0,y+sh*.825,w,sh*.181);
}
let c,s,light,cacheKey='',skyKey='',restored=false,staticBlend=[];
export function staticWorld(cam,show){
 if(gl){show();return}if(restored){transparent.push(...staticBlend);return}
 show();let pixels=8*W*H;staticBlend=transparent.slice();
 new Uint8Array(wasm.memory.buffer,65536+16000000,pixels).set(new Uint8Array(wasm.memory.buffer,65536,pixels))
}
export const reflectionView=()=>({yaw,ms:performance.now()})
// Plane distances in camera space, with the radius scaled by each
// plane's normal length. Recompute for every pass, including cab mirrors.
let ct,st,tx,ty,padX,padY
export function sphereVisible(x,y,z,r){
 const dx=x-px,dy=y-py,dz=z-pz,forward=dx*s-dz*c
 const depth=forward*ct-dy*st
 return depth>=-r&&Math.abs(dx*c+dz*s)<=tx*depth+r*padX&&Math.abs(dy*ct+forward*st)<=ty*depth+r*padY
}
// Static street meshes use world-space vertices. A long kerb or soffit
// can lie entirely off screen even when its bounding sphere meets the
// frustum. Use the support point of its box for each of the five planes.
// The quarter metre margin covers the two Float32 coordinate conversions.
const streetView={
 revision:0,planes:Array.from({length:5},()=>({})),
 intersects(b){
  const x=b.x-this.x,y=b.y-this.y,z=b.z-this.z
  for(let i=0;i<5;i++){
   const p=this.planes[i]
   if(x*p.x+y*p.y+z*p.z+b.hx*p.ax+b.hy*p.ay+b.hz*p.az < -p.margin)return false
  }
  return true
 }
}
function streetPlane(index,x,y,z){
 const p=streetView.planes[index]
 p.x=x;p.y=y;p.z=z
 p.ax=Math.abs(x);p.ay=Math.abs(y);p.az=Math.abs(z)
 p.margin=.25*Math.hypot(x,y,z)
}
// Use the actual eye after terrain adjustment and the active pass's
// viewport, including a mirror whose destination is smaller than its source.
export function streetFrustum(){
 const v=streetView
 if(v.revision&&px===v.x&&py===v.y&&pz===v.z&&c===v.c&&s===v.s&&
    ct===v.ct&&st===v.st&&tx===v.tx&&ty===v.ty)return v
 v.x=px;v.y=py;v.z=pz;v.c=c;v.s=s;v.ct=ct;v.st=st;v.tx=tx;v.ty=ty
 const x=s*ct,y=-st,z=-c*ct
 streetPlane(0,x,y,z)
 streetPlane(1,x*tx+c,y*tx,z*tx+s)
 streetPlane(2,x*tx-c,y*tx,z*tx-s)
 streetPlane(3,x*ty+s*st,y*ty+ct,z*ty-c*st)
 streetPlane(4,x*ty-s*st,y*ty-ct,z*ty+c*st)
 v.revision++
 return v
}
// Approximate apparent radius in physical pixels. The camera and focal
// length are different in each mirror, the vehicle studio and the street.
export function apparentRadius(x,y,z,r){
 const dy=y+(altitude?altitude(x,z):0)-py
 return fy*r/Math.max(.01,Math.hypot(x-px,dy,z-pz))
}
export function startFrame(cam){
 [px,py,pz,yaw,pitch,mode]=cam;fy=H*.5/Math.tan(cam[6]/2);c=C(yaw);s=S(yaw);
 if(altitude)py+=altitude(px,pz)
 ct=C(pitch);st=S(pitch);tx=W*.5/fy;ty=H*.5/fy
 padX=Math.hypot(1,tx);padY=Math.hypot(1,ty)
 const t=light=tones[mode],fogK=t.fogK*(cam[7]??1);transparent.length=0;
 const backdropKey=[W,H,mode,pitch,yaw,fy].join(':');
 if(skyKey!==backdropKey){backdrop();skyKey=backdropKey}
 if(!gl){
  const id=[W,H,...cam].join('/');
  restored=cacheKey===id;
  if(restored){const n=8*W*H;new Uint8Array(wasm.memory.buffer,65536,n).set(new Uint8Array(wasm.memory.buffer,65536+16000000,n));return}
  cacheKey=id;
 }
 if(district?.update(px,pz,mode)){
  const {size,data}=district
  if(gl){
   gl.activeTexture(gl.TEXTURE1)
   gl.bindTexture(gl.TEXTURE_2D,shadowTexture)
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,size,size,gl.LUMINANCE,gl.UNSIGNED_BYTE,data)
   gl.activeTexture(gl.TEXTURE0)
  }else new Uint8Array(wasm.memory.buffer,sh,data.length).set(data)
 }
 const sun=district?.uniforms??noSun
 if(gl){
  // The rear and main passes have different camera transforms.
  bound={}
  gl.uniform4fv(uniform.sun,sun)
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniform3f(uniform.cam,px,py,pz);gl.uniform2f(uniform.tilt,ct,st);gl.uniform2f(uniform.scale,2*fy/W,2*fy/H);
  gl.uniform3fv(uniform.light,t.light);gl.uniform4f(uniform.fog,...t.fog.map(v=>v/255),fogK);
 }else{
  new Float32Array(wasm.memory.buffer,32768,20).set([px,py,pz,c,s,ct,st,fy,...t.light,...t.fog,fogK,t.shade,...sun]);
  wasm.begin(W,H,sh,32768);
 }
}
// A district or bus can have many materials on one vertex buffer. Attribute
// pointers retain their source across buffer uploads. Track unit zero through
// both texture uploads and live sign refreshes. Each camera resets the state.
let bound
function part(handle,m,first,count,x,y,z,a,b,rc,rs,cc,ss){
 if(light.wet&&m.wet)m=materials[m.wet];
 if(mode===2&&m.night)m=materials[m.night];
 if(gl){
  if(bound.mesh!==handle){
   gl.bindBuffer(gl.ARRAY_BUFFER,handle)
   gl.vertexAttribPointer(0,3,gl.FLOAT,false,32,0)
   gl.vertexAttribPointer(1,2,gl.FLOAT,false,32,12)
   gl.vertexAttribPointer(2,3,gl.FLOAT,false,32,20)
   bound.mesh=handle
  }
  if(bound.cc!==cc||bound.ss!==ss){
   gl.uniform2f(uniform.spin,cc,ss);bound.cc=cc;bound.ss=ss
  }
  if(bound.rc!==rc||bound.rs!==rs){
   gl.uniform2f(uniform.roll,rc,rs);bound.rc=rc;bound.rs=rs
  }
  if(bound.x!==x||bound.y!==y||bound.z!==z){
   gl.uniform3f(uniform.obj,x,y,z);bound.x=x;bound.y=y;bound.z=z
  }
  if(bound.a!==a||bound.b!==b){
   gl.uniform4f(uniform.turn,c,s,a,b);bound.a=a;bound.b=b
  }
  if(bound.texture!==m.handle){
   gl.bindTexture(gl.TEXTURE_2D,m.handle);bound.texture=m.handle
  }
  const flags=m.flags,finish=m.wetRoad?-1:flags&8
  if(bound.flags!==flags||bound.finish!==finish){
   gl.uniform4f(uniform.flags,(flags&1)*light.shade,flags&2?1:0,flags&4,finish)
   bound.flags=flags;bound.finish=finish
  }
  gl.drawArrays(gl.TRIANGLES,first,count);
 }else wasm.draw(handle+first*32,count,m.ptr,x,y,z,a,b,rc,rs,cc,ss)
}
// Cab mirrors and glazing defer a large number of nearly identical draws.
// Only WebGL can recycle these records. WASM caches a separate frozen frame.
const glassQueue=[]
export function draw(mesh,x=0,y=0,z=0,h=0,roll=0,spin=0){
 const a=C(h),b=S(h),rc=C(roll),rs=S(roll),cc=C(spin),ss=S(spin);
 for(let {m,first,count} of mesh.parts){
   if(!(m.flags&4))part(mesh.handle,m,first,count,x,y,z,a,b,rc,rs,cc,ss)
   else if(gl){
    const q=glassQueue[transparent.length]??=[]
    q[0]=mesh.handle;q[1]=m;q[2]=first;q[3]=count;q[4]=x;q[5]=y;q[6]=z
    q[7]=a;q[8]=b;q[9]=rc;q[10]=rs;q[11]=cc;q[12]=ss
    transparent.push(q)
   }else transparent.push([mesh.handle,m,first,count,x,y,z,a,b,rc,rs,cc,ss])
 }
}
export function finish(){
 if(gl&&allocated){
  allocated=false
  const status=gl.getError()
  if(status===gl.OUT_OF_MEMORY||status===gl.CONTEXT_LOST_WEBGL)throw fault('graphics')
 }
 if(gl){gl.enable(gl.BLEND);gl.depthMask(false)}
 for(const p of transparent){
  part(...p)
  if(gl)p[0]=p[1]=null
 }
 if(gl){gl.disable(gl.BLEND);gl.depthMask(true)}
 else fb.putImageData(new ImageData(new Uint8ClampedArray(wasm.memory.buffer,65536,4*W*H),W,H),0,0)
}
// A second, low-resolution camera. Keep the main framebuffer size and CSS layout stable.
export function rearPass(cam,screen,show,mirror=true,studio=false){
 const w=W,h=H;
 W=Math.min(w,screen.width);H=Math.min(h,screen.height);
 if(gl)gl.viewport(0,0,W,H);
 cacheKey='';skyKey='';startFrame(cam);show();finish()
 const g=screen.getContext('2d');g.save();if(mirror)g.scale(-1,1);else g.translate(screen.width,0);
 g.clearRect(-screen.width,0,screen.width,screen.height)
 if(!studio)g.drawImage(sky,-screen.width,0,screen.width,screen.height);
 g.drawImage(view,0,gl?h-H:0,W,H,-screen.width,0,screen.width,screen.height);g.restore()
 W=w;H=h;if(gl)gl.viewport(0,0,w,h);
 cacheKey='';skyKey=''
}
