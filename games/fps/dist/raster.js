const dither=[.5,8.5,2.5,10.5,12.5,4.5,14.5,6.5,3.5,11.5,1.5,9.5,15.5,7.5,13.5,5.5]
import {onFullSize} from './preparation.js?v=2.22.62'
import {coast} from './harbour.js?v=2.22.62'
const gx=coast.groundX,gz=coast.groundZ,ux=512/gx,uz=1024/gz
// Portable perspective rasterizer. Consumes the same indexed meshes as the accelerated path.
import {lightFrame,skyBelt,highAir} from './daylight.js?v=2.22.62'
import * as T from './vendor/three.core.js';
const textures=new WeakMap();
function skyPixels(img){return pixels(img,4096,768,true)}
function pixels(img,w=512,h=w,sky=false){
 const maps=textures.get(img)||{},key=sky?'sky':w;if(maps[key])return maps[key];
 const cv=document.createElement('canvas');cv.width=w;cv.height=h;
 const c=cv.getContext('2d',{willReadFrequently:true});c.drawImage(sky?skyBelt(img):img,0,0,w,h);
 const p=new Uint32Array(c.getImageData(0,0,w,h).data.buffer);maps[key]=p;textures.set(img,maps);return p
}
const rgb=(r,g,b)=>0xff000000|Math.min(255,Math.max(0,r))|Math.min(255,Math.max(0,g))<<8|Math.min(255,Math.max(0,b))<<16;
// The top row ends near 61°. Use the panorama's angular scale to extend
// the remaining latitudes to the zenith without another texture download.
const horizonRow=717,skyScale=652,capHeight=Math.round(skyScale*Math.PI/2-horizonRow)
const dome=Uint32Array.from({length:capHeight+1},(_,y)=>rgb(...highAir(y/capHeight)))
function skyColour(tex,u,v){
 return v<0?dome[Math.min(capHeight,-v)|0]:tex[(Math.min(767,v)<<12)+u]
}
// Bilinear sRGB samples in packed 8-bit pairs for the studio and high detail modes.
export function sampleRGB(p,u,v,maskU,maskV,shift){
 // Split each signed coordinate once at the existing 1/32 texel grid.
 // Arithmetic shifts preserve floor and wrapping at negative UVs.
 const x=Math.floor(u*32)|0,y=Math.floor(v*32)|0,f=x&31,g=y&31
 const a=(x>>5)&maskU,b=(a+1)&maskU,c=(y>>5)&maskV,d=((c+1)&maskV)<<shift
 const A=p[a+(c<<shift)],B=p[b+(c<<shift)],C=p[a+d],D=p[b+d]
 const r=32-f,t=32-g
 const j=((A&0xff00ff)*r+(B&0xff00ff)*f)>>>5&0xff00ff,k=((C&0xff00ff)*r+(D&0xff00ff)*f)>>>5&0xff00ff
 const green=(((A&0xff00)*r+(B&0xff00)*f)*t+((C&0xff00)*r+(D&0xff00)*f)*g)>>>10&0xff00
 return (j*t+k*g)>>>5&0xff00ff|green|A&0xff000000
}
// One texel covers roughly 22 cm. Sample light and concrete coverage at
// texel centres without wrapping across the shoreline. Green is a room
// classification (zero indoors), not a colour to blur into its neighbours.
function sampleValue(a,b,c,d,t,s){
 const u=(a&255)+((b&255)-(a&255))*t
 return u+((c&255)+((d&255)-(c&255))*t-u)*s+.5|0
}
// The upper bytes carry sun exposure and slab coverage. If they are
// constant, filter only the contact shadow and keep the room bit exact.
function sampleQuad(map,k,t,s){
 const a=map[k],b=map[k+1],c=map[k+1024],d=map[k+1025]
 const mask=(a^b)|(a^c)|(a^d)
 if(!mask)return a|0
 const r=sampleValue(a,b,c,d,t,s)
 if(!(mask&0xffff0000))return r|(map[k+(t+.5|0)+((s+.5|0)<<10)]&0xffffff00)
 return mixEdge(a,b,c,d,t,s,r)
}
function mixEdge(a,b,c,d,t,s,r){
 const blue=sampleValue(a>>>16,b>>>16,c>>>16,d>>>16,t,s)
 const alpha=sampleValue(a>>>24,b>>>24,c>>>24,d>>>24,t,s)
 const centre=s<.5?(t<.5?a:b):(t<.5?c:d)
 return r|(centre&0xff00)|blue<<16|alpha<<24
}
export function floorSample(map,u,v){
 const x=Math.min(1023,Math.max(0,u-.5)),y=Math.min(2047,Math.max(0,v-.5))
 const i=Math.min(1022,x|0),j=Math.min(2046,y|0)
 return sampleQuad(map,i+(j<<10),x-i,y-j)>>>0
}

function blendStone(a,b,t){
 const s=1-t
 return rgb((a&255)*s+(b&255)*t,(a>>8&255)*s+(b>>8&255)*t,(a>>16&255)*s+(b>>16&255)*t)
}

// Same linear green channel as WebGL. Sample at the packed mesh's UVs
// once per detail level, then interpolate with the existing vertex light.
const satinCache=new WeakMap()
function satinResponse(geo,mat){
 let values=satinCache.get(geo)
 if(!values){
  const polish=mat.userData.polish
  const uv=geo.attributes.uv,pixels=new Uint32Array(mat.roughnessMap.image.data.buffer)
  const size=mat.roughnessMap.image.width,shift=Math.log2(size)
  const band=geo.attributes.finishBand,scale=mat.userData.phase
  values=new Float32Array(uv.count)
  for(let i=0;i<uv.count;i++){
   const sample=sampleRGB(pixels,uv.getX(i)*size-.5,uv.getY(i)*size-.5,size-1,size-1,shift)
   let roughness=((sample>>8)&255)*mat.roughness/255
   if(band&&scale){
    const mid=band.getY(i)
    if(mid){
     const d=roughness-scale[0]
     const phase=Math.min(1.4,Math.max(-1.4,d*scale[d<0?1:2]))
     roughness=Math.min(1,Math.max(.1,mid+phase*(d<0?mid-band.getX(i):band.getZ(i)-mid)))
    }
   }
   values[i]=Math.min(1.95,polish*polish/(roughness*roughness))
  }
  satinCache.set(geo,values)
 }
 return values
}
const tmp=new T.Matrix4(),MV=new T.Matrix4();
// The projection can grow a small fitting without making its reflections
// brighter. Non-uniform scales occur on installed parts as well. Use the
// inverse transpose only when a rigid transform would distort a normal.
const normal3=new T.Matrix3(),world4=new T.Matrix4(),view4=new T.Matrix4()
function stretchRadius(a){
 // Maximum absolute row sum of AᵀA also bounds a scaled, rotated child.
 let rigid=true,bound=0
 for(let j=0;j<=8;j+=4){
  const x=a[j],y=a[j+1],z=a[j+2]
  const length=x*x+y*y+z*z
  let mixed=0
  for(let k=0;k<=8;k+=4)if(j!==k)
   mixed+=Math.abs(x*a[k]+y*a[k+1]+z*a[k+2])
  if(Math.abs(length-1)+mixed>.00001)rigid=false
  bound=Math.max(bound,length+mixed)
 }
 return rigid?0:Math.sqrt(bound)
}
function unitScale(x,y,z){
 const length=x*x+y*y+z*z
 return length>0?1/Math.sqrt(length):0
}

const ax=new Float32Array(8192),ay=new Float32Array(8192),az=new Float32Array(8192),au=new Float32Array(8192),av=new Float32Array(8192);
const ar=new Float32Array(8192),ag=new Float32Array(8192),ab0=new Float32Array(8192);
const poly=new Int32Array(6),camV=new T.Vector3();
// Linear, periodic data. Sample at texel centres including negative XZ.
// The texture is read directly, with no Canvas colour conversion.
export function yardSample(data,u,v,channel=3){
 const x=128*u-.5,z=128*v-.5,i=Math.floor(x),j=Math.floor(z)
 const a=((i&127)<<2)+channel,b=(((i+1)&127)<<2)+channel
 const c=(j&127)<<9,d=((j+1)&127)<<9
 const tx=x-i,tz=z-j
 const top=data[a+c]+(data[b+c]-data[a+c])*tx
 return (top+(data[a+d]+(data[b+d]-data[a+d])*tx-top)*tz)/255
}
// Intersect the water a metre below the dock, then reflect the sky and
// the same piers used by the hardware shader. No extra scene or timer.
function tidePixel(view,px,pz,eye,d,vy,azimuth){
 const y=eye.y,scale=(y+1)/Math.max(y,.01),vx=(px-eye.x)/d,vz=(pz-eye.z)/d
 const x=eye.x+(px-eye.x)*scale,z=eye.z+(pz-eye.z)*scale
 const data=view.yard,t=view.tide.value,{first,edge,spacing,lots}=view.front
 const u=x/52+.011*t,v=z/15-.026*t,s=z/16-.024*t,w=x/5.7-.015*t
 const nx=.182*(yardSample(data,u,v,0)+.43*yardSample(data,s,w,1)-.718)
 const nz=.315*(yardSample(data,u,v,1)+.43*yardSample(data,s,w,0)-.718)
 const a=-2*(vy+vx*nx+vz*nz)/(1+nx*nx+nz*nz)
 const rx=vx+a*nx,rz=vz+a*nz,ry=vy+a
 const slope=Math.max(.05,Math.abs(rx)),reach=(edge-Math.abs(x))/slope
 const j=Math.round((z+rz*reach-first)/spacing)
 let cover=0
 if(j>=0&&j<lots&&reach>0&&x*rx>0){
  const distance=reach+(4+6*(j%4))/slope,roof=9+(7*j)%8
  const edgeZ=Math.abs(z+rz*distance-first-j*spacing)
  const wall=Math.min(1,Math.max(0,(1.6-ry*reach)/.62))
  const face=Math.min(1,Math.max(0,(16.1-edgeZ)/2.1))*Math.min(1,Math.max(0,(roof+1.6-ry*distance)*2.5))
  cover=Math.max(wall,face)
 }
 const norm=1/Math.sqrt(vx*vx+vy*vy+vz*vz)
 const sample=skyColour(view.sky,(azimuth+652*a*(nx*vz-nz*vx)|0)&4095,717-Math.max(0,652*ry*norm))
 const glance=Math.max(0,1-.5*a*norm)
 const f=.105+.748*glance**4
 const coast=.75+.25*Math.max(0,Math.min(1,(Math.abs(x)-gx)/4.8))
 const fade=d*d/(d*d+23040),gain=coast*(1-fade)
 const clear=f*(1-.85*cover),steel=f*.85*cover
 return rgb((47*(1-f)+86*steel+(sample&255)*clear)*gain+fade*163,
  (79*(1-f)+101*steel+((sample>>8)&255)*clear)*gain+fade*184,
  (85*(1-f)+105*steel+((sample>>16)&255)*clear)*gain+fade*195)
}
export class Raster{
 constructor(canvas,art){
  this.ctx=canvas.getContext('2d',{alpha:!art});this.canvas=canvas;this.shadowMap={};
  this.showroom=!art
  if(!art)return;
  this.sky=skyPixels(art.sky);this.road=pixels(art.ground);this.slab=art.cement?pixels(art.cement):this.road;
  this.frame=0;this.roadMip=pixels(art.ground,128,128)
  onFullSize(art.sky,img=>{this.sky=skyPixels(img)})
  onFullSize(art.ground,img=>{this.road=pixels(img);this.roadMip=pixels(img,128,128)})
  if(art.cement)onFullSize(art.cement,img=>{this.slab=pixels(img)})
 }
 setSize(w,h){
  this.w=this.canvas.width=w;this.h=this.canvas.height=h;
  this.skyU=new Int32Array(w);this.cosines=new Float32Array(w)
  this.image=this.ctx.createImageData(w,h);this.buf=new Uint32Array(this.image.data.buffer);this.z=new Float32Array(w*h);
 }
 clear(){this.layer=0;this.frame++}
 clearDepth(){this.layer=1;this.z.fill(0)}
 // Keep the dock plane in the depth test, but shade visible background
 // only. Opaque geometry writes nonzero alpha, including opaque black.
 groundDepth(cam){
  const w=this.w,h=this.h,f=this.f,z=this.z,cp=Math.cos(cam.rotation.x),sp=Math.sin(cam.rotation.x)
  const roll=cam.rotation.z,sr=Math.sin(roll),cr=Math.cos(roll),tilt=Math.abs(roll)>.009
  const sky=-.006+(tilt?Math.abs(sr)*w/f*.51:0),height=-cam.position.y
  this.buf.fill(0)
  for(let y=0;y<h;y++){
   const i=y*w,dy=(h*.5-y)/f,vy=sp+cp*dy
   if(vy>=sky)z.fill(0,i,i+w)
   else if(!tilt)z.fill(1/(height/vy),i,i+w)
   else for(let x=0;x<w;x++){
    const v=sp+cp*(cr*dy+sr*((x-w*.5)/f))
    z[i+x]=v>=-.006?0:1/(height/v)
   }
  }
 }
 backdrop(cam){
  const w=this.w,h=this.h,f=this.f,zbuf=this.z,buf=this.buf,pos=cam.position,sun=this.sky,road=this.road,ao=this.ao,yard=this.yard;
  const cp=Math.cos(cam.rotation.x),sp=Math.sin(cam.rotation.x),cy=Math.cos(cam.rotation.y),sy=-Math.sin(cam.rotation.y);
  const yaw=-cam.rotation.y,roll=cam.rotation.z;
  // A rolled horizon needs a different floor depth at each pixel. Keep
  // the straight-ahead scanline fast path when the camera is upright.
  const sr=Math.sin(roll),cr0=Math.cos(roll),tilt=Math.abs(roll)>.009
  const field=this.field,data=field?.data,ox=field?.x||0,oz=field?.z||0;
  // Horizontal rays intersect the dock plane. The sky is sampled from the same angular panorama as the probe.
  const u=this.skyU,cs=this.cosines,edge=horizonRow-w*.365*Math.abs(roll);
  for(let x=0;x<w;x++){
   const a=(x-w*.5)/f;let s=(.5+(yaw+Math.atan(a))/Math.PI)*2048|0;s&=4095;
   u[x]=s;cs[x]=1/Math.sqrt(1+a*a)
  }
  for(let y=0;y<h;y++){
   const dy=(h*.5-y)/f,vy0=sp+cp*dy,forward=cp-sp*dy;
   let ofs=y*w;
   if(vy0>=-.006+(tilt?Math.abs(sr)*w/f*.51:0)){
    const latitude=Math.atan2(vy0,forward)*skyScale;
    // At ordinary aim angles every pixel on the row is in the photograph.
    if(latitude<=edge){
     for(let x=0;x<w;x++,ofs++){
      if(buf[ofs])continue
      const row=Math.min(767,horizonRow-latitude*cs[x]+roll*(w*.5-x)*.73)
      buf[ofs]=sun[(row<<12)+u[x]];zbuf[ofs]=0
     }
    }else for(let x=0;x<w;x++,ofs++){
     if(buf[ofs])continue
     buf[ofs]=skyColour(sun,u[x],horizonRow-latitude*cs[x]+roll*(w*.5-x)*.73);zbuf[ofs]=0
    }
   }else{
    let vy=vy0,d=-pos.y/vy,k=d*forward
    const dx=cy*d/f,dz=sy*d/f;
    let px=pos.x+k*sy-dx*w/2,pz=pos.z-k*cy-dz*w/2;
    let fade=Math.min(1,d*d/(d*d+11800)),depth=1/d;
    let fine=w>900&&d<11;
    let hi=.07+.52*Math.min(1,3/(.7+Math.abs(k))),lo=1-hi;
    for(let x=0;x<w;x++,ofs++,px+=dx,pz+=dz){
     if(buf[ofs])continue
     if(tilt){
      const u0=(x-w*.5)/f,ac=cr0*u0-sr*dy,up=cr0*dy+sr*u0
      vy=sp+cp*up
      if(vy>=-.006){
       buf[ofs]=skyColour(sun,u[x],horizonRow-Math.atan2(vy,cp-sp*up)*skyScale*cs[x]);zbuf[ofs]=0;continue
      }
      d=-pos.y/vy;depth=1/d;k=d*(cp-sp*up)
      px=pos.x+k*sy+d*cy*ac;pz=pos.z-k*cy+d*sy*ac
      fade=d*d/(d*d+11800);fine=w>900&&d<11
      hi=.07+.52*Math.min(1,3/(.7+Math.abs(k)));lo=1-hi
     }
     zbuf[ofs]=depth;
     if(Math.abs(px)>=gx||Math.abs(pz)>=gz){
      buf[ofs]=tidePixel(this,px,pz,pos,d,vy,u[x]);continue
     }
     // Interior samples need no clamp. At either shore, repeat the last texel.
     const fx=px*ux+511.5,fz=pz*uz+1023.5
     const ix=fx|0,iz=fz|0
     const surface=fx>=0&&ix<1023&&fz>=0&&iz<2047?sampleQuad(ao,ix+(iz<<10),fx-ix,fz-iz):floorSample(ao,fx+.5,fz+.5)
     const indoors=(surface&0xff00)===0
     let texel=0,base=0,light=(surface&255)*(1/255)
     if(indoors){
      texel=this.slab[((px*146.286)&511)+(((pz*146.286)&511)<<9)]
      base=0xff818683
      const seam=Math.min(Math.abs(px-3.5*Math.round(px/3.5)),Math.abs(pz-3.5*Math.round(pz/3.5)))
      light=light*.858+.175
      if(seam<.017&&d<16)light*=.81
     }else{
      // Dark seam between asphalt and poured concrete. The ramp spans
      // the same central part of the coverage mask as the GPU material.
      const opacity=surface>>>24
      if(opacity>187){
       texel=fine?sampleRGB(road,px*151.032,-pz*151.032,511,511,9):road[((px*151.032)&511)+(((-pz*151.032)&511)<<9)]
       base=this.roadMip[((px*37.758)&127)+(((-pz*37.758)&127)<<7)]
      }
      if(opacity<231){
       const cast=fine?sampleRGB(this.slab,px*(512/3),-pz*(512/3),511,511,9):this.slab[((px*(512/3))&511)+(((-pz*(512/3))&511)<<9)]
       let apron=1
       if(opacity<=187){
        texel=cast;base=0xff747f82
       }else{
        const t=(231-opacity)/44
        apron=t*t*(3-2*t)
        texel=blendStone(texel,cast,apron)
        base=blendStone(base,0xff747f82,apron)
        if(d<25)light*=1-.47*apron*(1-apron)*Math.min(1,(25-d)/19)
       }
       if(d<31){
        const gap=Math.min(Math.abs(px-3*Math.round(px/3)),Math.abs(pz-3*Math.round(pz/3)))
        const pixel=Math.max(.003,d/(f*Math.max(.2,-vy)))
        if(gap<.022+.5*pixel){
         const cut=Math.min(1,.024/pixel,Math.max(0,.5+(.012-gap)/pixel))
         const edge=Math.min(1,.044/pixel,.5+(.022-gap)/pixel)
         light*=1+(.052*edge-.31*cut)*apron*Math.min(1,(31-d)/23)
        }
       }
      }
     }
     // Stable large-scale wet areas, even in the 320px opening art.
     const basin=indoors?0:yardSample(yard,px*(1/13.5),pz*(1/18.7))
     const dust=indoors?0:yardSample(yard,(.88*pz-.47*px)*(1/5.73),(.47*pz+.88*px)*(1/5.73))
     const fill=.68*basin+.32*dust
     const margin=fill<.47?0:Math.min(1,(fill-.47)*6.67)
     const pool=fill<.626?0:Math.min(1,(fill-.626)*37.04)
     const wet=indoors?.066:.052+.25*margin+.62*pool
     const glance=1+vy*cs[x]
     const reflect=sun[(Math.max(0,Math.min(767,717+622*vy*cs[x]))<<12)+u[x]]
     const glint=indoors?wet:wet*(.045+.54*glance*glance*glance)
     if(!indoors)light*=(1-.107*margin-.076*pool)*(.914+.16*dust)
     let exposure=1-(1-((surface>>>16)&255)*(1/255))*(indoors?.12:.28),heat=0;
     const xx=(px-ox)*16|0,zz=(pz-oz)*16|0;
     if(data&&((xx|zz)>>>0)<512){
      const o=((zz<<9)+xx)*4;
      if(data[o]||data[o+1]){
       const feather=Math.min(1,(256-Math.max(Math.abs(xx-256),Math.abs(zz-256)))*.052);
       exposure=Math.min(exposure,1-data[o]*.00316*feather);
       heat=(data[o+1]*.387+data[o+2]*(.14+1.75*wet)*(texel&255)/89)*feather*(.23+.77*light)
      }
     }
     const a=light*(1-fade)*exposure,shine=Math.max(0,1-Math.abs(u[x]-886)/290)*wet*Math.min(1,k*.18);
     const haze=shine*41;
     const cr=(((texel&255)*hi+(base&255)*lo)*.97+haze+(reflect&255)*glint*.71)*a+heat+fade*162;
     const cg=((((texel>>8)&255)*hi+((base>>8)&255)*lo)*(indoors?1.065:1.002)+haze*.76+((reflect>>8)&255)*glint*.72)*a+heat*.427+fade*183;
     const cb=((((texel>>16)&255)*hi+((base>>16)&255)*lo)*(indoors?1.14:1.031)+haze*.49+((reflect>>16)&255)*glint*.73)*a+heat*.099+fade*195;
     buf[ofs]=0xff000000|Math.min(255,cr)|Math.min(255,cg)<<8|Math.min(255,cb)<<16
    }
   }
  }
 }
 render(scene,cam){
  cam.updateMatrixWorld();scene.updateMatrixWorld();
  this.f=cam.projectionMatrix.elements[5]*this.h/2;
  this.near=this.layer?.02:.11;
  let pending=!this.layer
  if(pending){
   if(!this.ao)scene.traverse(o=>{
    const u=o.material?.uniforms
    if(u?.ao){
     this.ao=pixels(u.ao.value.image,1024,2048)
     this.yard=u.yard.value.image.data
    }
    if(u?.ripple){this.tide=u.phase;this.front=o.userData.front}
   })
   this.groundDepth(cam)
  }
  const sprites=[];
  scene.traverseVisible(o=>{
   if(o.isSprite){sprites.push(o);return}
   if(!o.isMesh||o.material.isShaderMaterial||o.geometry.type==='PlaneGeometry'&&o.geometry.parameters.width>400)return;
   if(pending&&o.material.opacity<1&&(!o.isInstancedMesh||o.count)){this.backdrop(cam);pending=false}
   if(o.isInstancedMesh){
    for(let i=0;i<o.count;i++){o.getMatrixAt(i,tmp);tmp.premultiply(o.matrixWorld);this.mesh(o,tmp,cam)}
   }else this.mesh(o,o.matrixWorld,cam)
  });
  if(pending)this.backdrop(cam)
  const e=cam.matrixWorldInverse.elements
  for(const s of sprites){
   const p=s.matrixWorld.elements
   s.userData.viewDepth=e[2]*p[12]+e[6]*p[13]+e[10]*p[14]
  }
  sprites.sort((a,b)=>a.renderOrder-b.renderOrder||a.userData.viewDepth-b.userData.viewDepth)
  for(const s of sprites)this.sprite(s,cam)
  if(this.layer||!this.deferPresent){
   if(this.photo&&this.layer)this.photo.develop(this)
   if(this.field&&this.lightTable)lightFrame(this.buf,this.lightTable)
   this.ctx.putImageData(this.image,0,0)
  }
 }
 mesh(obj,model,cam){
  this.coverage=obj.userData.coverage??1
  const mat=obj.material,geo=obj.geometry,at=geo.attributes,ch=geo.userData.chunks;
  const pt=at.position.array,nl=at.normal.array,cc=at.color?.array,uv=at.uv.array,idx=geo.index.array;
  const m=MV.multiplyMatrices(cam.matrixWorldInverse,model).elements,world=model.elements;
  const w=this.w,h=this.h,f=this.f,cx=w*.5,cy=h*.5,near=this.near;
  const mx=cx/f,my=cy/f,isLight=mat.isMeshBasicMaterial;
  const dynamic=obj.isInstancedMesh;
  const baked=mat.userData.atlas,atlasSize=baked?(this.field&&this.w<970?1024:2048):0
  const count=ch?ch.length:8,tex=mat.map?(baked?pixels(mat.map.image,atlasSize,atlasSize):mat.userData.hd?pixels(mat.map.image,2048,1024):mat.userData.long?pixels(mat.map.image,1024,512):pixels(mat.map.image)):null;
  this.sx=mat.userData.hd?2047:mat.userData.long?1023:511;this.sy=mat.userData.hd?1023:511;this.shift=mat.userData.hd?11:mat.userData.long?10:9;
  if(baked){this.sx=this.sy=atlasSize-1;this.shift=atlasSize===2048?11:10}
  const forged=!!geo.userData.forge;
  const metal=mat.metalness||0,rough=mat.roughness||.74,glass=mat.name==='glass'||mat.name==='airGlass',glint=mat.name==='lume'?1:mat.name==='unit'?mat.emissiveIntensity:0;
  const red=mat.color.r,green=mat.color.g,blue=mat.color.b;
  const coating=mat.name==='coating',curved=coating&&obj.userData.curvedLens
  const roadGlass=mat.userData.windscreen&&mat.userData.sky?skyPixels(mat.userData.sky):null
  const mirror=(coating||mat.name==='visor')&&mat.userData.sky?skyPixels(mat.userData.sky):null
  const steel=mat.name==='blued'||mat.name==='edge'||mat.userData.finish==='steel',oil=mat.name==='walnut'||mat.userData.finish==='wood'
  const bright=baked&&mat.name.endsWith('_Bright')
  const finish=steel||oil||mat.name==='shellac'||coating
  const photo=forged&&this.layer&&this.photo
  if(photo)photo.prepare(mat,at,!!curved,geo.userData.face)
  const satin=!photo&&(mat.userData.surface||mat.userData.powder)?satinResponse(geo,mat):null
  const blade=mat.userData.knife
  const polish=blade?(mat.name==='edge'?.54:.31):steel?(baked?.286:.173):oil?(baked?.065:.037):.026
  const basis=this.layer&&!this.showroom&&this.viewWorld
  const block=basis?this.sunBlock||0:0
  const key=this.layer?this.viewSun:null,sx=key?key.x:-.397,sy=key?key.y:.534,sz=key?key.z:-.754;
  const scaled=forged?stretchRadius(world):0
  const nw=scaled?world4.setFromMatrix3(normal3.getNormalMatrix(model)).elements:world
  const nv=scaled?view4.setFromMatrix3(normal3.getNormalMatrix(MV)).elements:m
  const radius=scaled||1
  const lx=nw[0]*sx+nw[1]*sy+nw[2]*sz,ly=nw[4]*sx+nw[5]*sy+nw[6]*sz,lz=nw[8]*sx+nw[9]*sy+nw[10]*sz;
  const sideX=Math.sqrt(1+mx*mx),sideY=Math.sqrt(1+my*my)
  const horizon=Math.max(135,cam.far)
  for(let ci=0;ci<count;ci+=8){
   const x=ch?ch[ci]:0,y=ch?ch[ci+1]:0,z=ch?ch[ci+2]:0,rad=ch?ch[ci+3]*radius:4;
   const depth=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
   if(depth+rad<=near||depth-rad>horizon)continue;
   if(forged&&depth>7&&rad*f<depth*.94)continue;
   // Resolve support details by their angular size. A wheel across the
   // basin may fill a scope even when the camera itself has not moved.
   if(!dynamic&&!forged&&depth>12&&rad*f<depth*1.65)continue;
   if(dynamic&&depth>25&&rad<.085&&rad*f<depth*.77)continue;
   const tx=m[0]*x+m[4]*y+m[8]*z+m[12],ty=m[1]*x+m[5]*y+m[9]*z+m[13];
   if(Math.abs(tx)>depth*mx+rad*sideX||Math.abs(ty)>depth*my+rad*sideY)continue;
   let from=ch?ch[ci+4]:0,len=ch?ch[ci+5]:pt.length/3,first=ch?ch[ci+6]:0,last=ch?first+ch[ci+7]:idx.length;
   const fog=this.layer?0:Math.min(.86,depth*depth/(depth*depth+11800)),fade=(1-fog)*1.04;
   let left=0,right=0,top=0,bottom=0,bad=0;
   this.smooth=forged&&(this.layer||depth<9||depth<16&&this.w>=850);
   this.filtered=(this.w>900||!this.field)&&(this.layer||depth<9)&&!mat.alphaTest;
   const high=this.smooth;
   const heat=!this.field||isLight?0:this.layer?this.field.local*1.46+(this.flash||0)*12:depth>26?0:
    this.field.light(world[0]*x+world[4]*y+world[8]*z+world[12],world[2]*x+world[6]*y+world[10]*z+world[14])*2.4;
   for(let j=0;j<len;j++){
    const k=from+j,i=k*3;
    const px=pt[i],py=pt[i+1],pz=pt[i+2],zz=-(m[2]*px+m[6]*py+m[10]*pz+m[14]);
    az[j]=zz;
    ax[j]=(m[0]*px+m[4]*py+m[8]*pz+m[12])*f;
    ay[j]=-(m[1]*px+m[5]*py+m[9]*pz+m[13])*f;
    au[j]=uv[k*2]*this.sx;av[j]=(1-uv[k*2+1])*this.sy;
    if(high){
     const x=nl[i],y=nl[i+1],z=nl[i+2];
     const rx=nv[0]*x+nv[4]*y+nv[8]*z,ry=nv[1]*x+nv[5]*y+nv[9]*z,rz=nv[2]*x+nv[6]*y+nv[10]*z
     const unit=scaled?unitScale(rx,ry,rz):1
     const vx=rx*unit,vy=ry*unit,vz=rz*unit
     if(photo){
      photo.normal(j,k,vx,vy,vz)
      ar[j]=Math.sqrt(cc[i]*red);ag[j]=Math.sqrt(cc[i+1]*green);ab0[j]=Math.sqrt(cc[i+2]*blue)
      continue
     }
     const ny=basis?basis[1]*vx+basis[5]*vy+basis[9]*vz:(nw[1]*x+nw[5]*y+nw[9]*z)*unit
     const sun=Math.max(0,x*lx+y*ly+z*lz)*unit*(1-.84*block)
     // Warm key, cool hemisphere, and a view-dependent strip reflection.
     const top=Math.max(0,ny),rim=1-Math.min(1,Math.abs(vz));
     const b=Math.max(0,-.5*vx+.64*vy+.58*vz),b2=b*b,b4=b2*b2;
     const spec=b4*b4*(.24+metal*2.7);
     const reflected=basis?2*ny*vz-basis[9]:2*vy*vz;
     const sky=Math.min(1,Math.max(0,reflected*2.5+.48));
     const refl=glass?(.27+1.2*sky+2.4*rim*rim):metal*(.25*sky+.62*rim*rim);
     const edge=Math.max(0,vx*.82+vy*.33-vz*.43);
     const back=edge*edge*edge*(this.layer?1.24:.68);
     const studio=this.layer?.15:.015;
     const val=(.60+studio+ny*.22+sun*1.11+refl+spec+back)*(1-(this.layer?.29:0)*(this.roof||0))+glint*2;
     const shine=(rim*rim*(1-rough)*.68+spec*.39+refl*.32+back*.23);
     ar[j]=Math.sqrt(cc[i]*red*(val+.12*sun+heat)+.014*shine+.012*heat)*fade;
     ag[j]=Math.sqrt(cc[i+1]*green*(val+.035*top+.36*heat)+.021*shine+.003*heat)*fade;
     ab0[j]=Math.sqrt(cc[i+2]*blue*(val+.15*top+.215*back-.19*sun+.049*heat)+.027*shine)*fade;
     let horizon=2*vy*vz,drift=2*vx*vz,azimuth=0
     if(finish||basis&&mirror){
      // Reflection at the actual vertex-to-eye angle. Long facets no
      // longer share a constant highlight during inspection or motion.
      const dx=-ax[j]/f,dy=ay[j]/f,inv=1/Math.sqrt(dx*dx+dy*dy+zz*zz+.00000001)
      const eye=Math.min(1,Math.max(0,(dx*vx+dy*vy+zz*vz)*inv))
      const rx=2*vx*eye-dx*inv,ry=2*vy*eye-dy*inv,rz=2*vz*eye-zz*inv
      if(basis){
       // The view layer is drawn with a stationary lens. Rotate rays out
       // of lens space before looking up the steel strips or the sky.
       drift=basis[0]*rx+basis[4]*ry+basis[8]*rz
       horizon=basis[1]*rx+basis[5]*ry+basis[9]*rz
       if(mirror)azimuth=basis[2]*rx+basis[6]*ry+basis[10]*rz
      }else{horizon=ry;drift=rx}
      const slope=horizon+.156*drift
      const topBand=Math.max(0,1-Math.abs(slope-.594)*(steel?3.87:2.43))
      const lowBand=Math.max(0,1-Math.abs(slope+.173)*9)
      const fresnel=(1-eye)*(1-eye)
      const strip=blade?Math.max(0,1-Math.abs(slope-.21)*12):0
      const glimmer=(satin?polish*satin[k]:polish)*(topBand*topBand*.88+.28*lowBand*lowBand+.64*fresnel+strip*strip)
      // The bright steel atlas stores a high specular albedo. On the CPU,
      // modulate it with an environment band instead of clipping it to white.
      const contrast=blade?.65+.44*sky:bright?.384+.212*Math.max(0,horizon):baked?(steel?.94+.16*Math.max(0,horizon):1.09):steel?.822+.224*Math.max(0,horizon):.964
      ar[j]=contrast*ar[j]+glimmer*(oil?1.21:.87)
      ag[j]=contrast*ag[j]+glimmer
      ab0[j]=contrast*ab0[j]+glimmer*(oil?.77:1.08)
      if(this.showroom&&!coating){
       // Broad bounced light and a narrow edge light opposite the key.
       // Protect bright alloy highlights, especially on the silver pistol.
       const dark=Math.max(0,1-cc[i+1]*3.2)
       const bounce=Math.max(0,1-Math.abs(slope-.15*drift+.015)*2.35)
       const edge=Math.min(1,Math.max(0,.61*vx+.67*vy+.26*eye))
       const reflect=steel?.14:oil?.055:.095
       const fill=dark*(.029+reflect*(.79+.21*(satin?satin[k]:1))*
        (bounce*bounce+.83*fresnel+1.68*edge*edge*edge))
       ar[j]+=fill*(oil?1:.79)
       ag[j]+=fill*(oil?.86:.96)
       ab0[j]+=fill*(oil?.71:1.09)
      }
     }
     if(roadGlass){
      // Same local normal and reflected world vector as the glass in WebGL.
      const dx=-ax[j]/f,dy=ay[j]/f,inv=1/Math.sqrt(dx*dx+dy*dy+zz*zz+1e-8)
      const eye=Math.min(1,Math.max(0,(dx*vx+dy*vy+zz*vz)*inv))
      const rx=2*vx*eye-dx*inv,ry=2*vy*eye-dy*inv,rz=2*vz*eye-zz*inv
      const a=cam.matrixWorld.elements
      const x=a[0]*rx+a[4]*ry+a[8]*rz,y=a[1]*rx+a[5]*ry+a[9]*rz,z=a[2]*rx+a[6]*ry+a[10]*rz
      const u=Math.floor((1+Math.atan2(z,x)/Math.PI)*2048)&4095
      const v=horizonRow-Math.asin(Math.min(1,Math.max(0,y)))*skyScale
      const rgb=skyColour(roadGlass,u,v)
      const skyWeight=mat.userData.canopy?.457:.22
      const light=(skyWeight+.137*(1-eye)**3)*(.42+.58*Math.min(1,Math.max(0,7*y+.32)))
      ar[j]=(.061+light*(rgb&255)*.0032)*fade
      ag[j]=(.09+light*((rgb>>>8)&255)*.0041)*fade
      ab0[j]=(.106+light*((rgb>>>16)&255)*.0046)*fade
     }
     if(mirror){
      // Reflection vector of the curved lens against the game's sky panorama.
      const elevation=Math.max(-1,Math.min(1,horizon)),dx=drift
      const u=basis?((1+Math.atan2(azimuth,dx)/Math.PI)*2048|0)&4095:Math.floor(1024+dx*882+world[8]*97)&2047
      const v=basis?horizonRow-Math.asin(elevation)*skyScale:Math.max(0,644-elevation*637)
      const rgb=skyColour(mirror,u,v)
      const fresnel=.54+.21*rim+.36*rim*rim
      const light=(.09+.33*Math.max(0,elevation+.24))*fresnel
      const ribbon=Math.max(0,1-Math.abs(elevation-.652)*7)
      const diffuse=Math.max(0,-elevation)*.035
      ar[j]=(.072+diffuse+light*(rgb&255)*.0032+ribbon*.092)*fade
      ag[j]=(.105+diffuse+light*((rgb>>>8)&255)*.0041+ribbon*.109)*fade
      ab0[j]=(.13+diffuse+light*((rgb>>>16)&255)*.0048+ribbon*.123)*fade
      if(curved){
       // A single blue reflection would obscure the difference between
       // the objective and ocular. Take the tint from the actual lens.
       const r=Math.sqrt(cc[i]),g=Math.sqrt(cc[i+1]),b=Math.sqrt(cc[i+2])
       const stripe=Math.max(0,1-Math.abs(elevation+.18*dx-.197)*7.2)
       const sky=.32*stripe*stripe+.09*stripe
       const gain=.38+.33*rim
       ar[j]=ar[j]*(.26+r*1.7)+r*gain+sky*(.31+2*r)
       ag[j]=ag[j]*(.22+g*1.45)+g*gain+sky*(.39+1.7*g)
       ab0[j]=ab0[j]*(.18+b*1.66)+b*gain+sky*(.35+2*b)
      }else if(coating){
       const stripe=Math.max(0,1-Math.abs(elevation+.13*dx-.157)*5.8)
       ar[j]=ar[j]*.51+.062+.154*stripe
       ag[j]=ag[j]*.89+.043+.225*stripe
       ab0[j]=ab0[j]*1.05+.017+.264*stripe
      }
     }
    }
    if(zz<=near)bad++;
    if(ax[j]<-zz*cx)left++;if(ax[j]>zz*cx)right++;if(ay[j]<-zz*cy)top++;if(ay[j]>zz*cy)bottom++
   }
   if(left===len||right===len||top===len||bottom===len||bad===len)continue;
   for(let j=first;j<last;j+=3){
    const i0=idx[j]-from,i1=idx[j+1]-from,i2=idx[j+2]-from;
    let size=3;poly[0]=i0;poly[1]=i1;poly[2]=i2;
    if(bad&&(az[i0]<near||az[i1]<near||az[i2]<near)){
     let tail=len;size=0;
     for(let k=0;k<3;k++){
      const a=idx[j+k]-from,b=idx[j+(k+1)%3]-from;
      if(az[a]>=near)poly[size++]=a;
      if((az[a]<near)!==(az[b]<near)){
       const t=(near-az[a])/(az[b]-az[a]);
       ax[tail]=ax[a]+t*(ax[b]-ax[a]);ay[tail]=ay[a]+t*(ay[b]-ay[a]);az[tail]=near;
       au[tail]=au[a]+(au[b]-au[a])*t;av[tail]=av[a]+(av[b]-av[a])*t;if(high){
        if(photo)photo.clip(tail,a,b,t)
        ar[tail]=ar[a]+t*(ar[b]-ar[a]);ag[tail]=ag[a]+t*(ag[b]-ag[a]);ab0[tail]=ab0[a]+t*(ab0[b]-ab0[a]);
       }
       poly[size++]=tail++
      }
     }
    }
    for(let k=1;k<size-1;k++){
     const a=poly[0],b=poly[k],c=poly[k+1];
     const za=1/az[a],zb=1/az[b],zc=1/az[c],x0=ax[a]*za+cx,y0=ay[a]*za+cy,x1=ax[b]*zb+cx,y1=ay[b]*zb+cy,x2=ax[c]*zc+cx,y2=ay[c]*zc+cy;
     if((x0<.5&&x1<.5&&x2<.5)||(x0>w-.5&&x1>w-.5&&x2>w-.5)||
        (y0<.5&&y1<.5&&y2<.5)||(y0>h-.5&&y1>h-.5&&y2>h-.5))continue
     const cross=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0);
     if(cross>-.18&&(mat.side!==2||cross<.18))continue;
     if(high){this.tri(x0,y0,za,x1,y1,zb,x2,y2,zc,cross,a,b,c,tex,ar[a],ag[a],ab0[a],fog,roadGlass?mat.opacity:1);continue}
     const ni=idx[j]*3;
     const x=nl[ni],y=nl[ni+1],z=nl[ni+2]
     const unit=scaled?unitScale(nw[0]*x+nw[4]*y+nw[8]*z,nw[1]*x+nw[5]*y+nw[9]*z,nw[2]*x+nw[6]*y+nw[10]*z):1
     const diff=(x*lx+y*ly+z*lz)*unit
     const shine=this.layer?.22+.46*Math.pow(Math.max(0,nl[ni+1]*.74+nl[ni+2]*.53-nl[ni]*.41),6):0;
     const value=isLight?1:geo.userData.forge?(.78+.17*nl[ni+1]+.86*Math.max(0,diff)+shine):(.51+.11*nl[ni+1]+.82*Math.max(0,diff)+shine);
     const rr=Math.sqrt((cc?cc[ni]*red:red)*(value+heat))*fade,gg=Math.sqrt((cc?cc[ni+1]*green:green)*(value+.36*heat))*fade,bb=Math.sqrt((cc?cc[ni+2]*blue:blue)*(value+.065+.049*heat))*fade;
     this.tri(x0,y0,za,x1,y1,zb,x2,y2,zc,cross,a,b,c,tex,rr,gg,bb,fog,mat.opacity)
    }
   }
  }
 }
 tri(x0,y0,z0,x1,y1,z1,x2,y2,z2,cross,a,b,c,tex,rr,gg,bb,fog,opacity){
  const w=this.w,h=this.h,buf=this.buf,depth=this.z;
  let yStart=Math.max(0,Math.ceil(Math.min(y0,y1,y2)-.5)),yEnd=Math.min(h,Math.ceil(Math.max(y0,y1,y2)-.5));
  if(yEnd<=yStart||Math.ceil(Math.min(x0,x1,x2)-.5)>=Math.ceil(Math.max(x0,x1,x2)-.5))return;
  const dx1=(y2-y0)/cross,dx2=(y0-y1)/cross,dy1=(x0-x2)/cross,dy2=(x1-x0)/cross;
  const ddx=dx1*(z1-z0)+dx2*(z2-z0),ddy=dy1*(z1-z0)+dy2*(z2-z0);
  const ua=au[a]*z0,ub=au[b]*z1,uc=au[c]*z2,va=av[a]*z0,vb=av[b]*z1,vc=av[c]*z2;
  const ux=dx1*(ub-ua)+dx2*(uc-ua),uy=dy1*(ub-ua)+dy2*(uc-ua),vx=dx1*(vb-va)+dx2*(vc-va),vy=dy1*(vb-va)+dy2*(vc-va);
  const kr=fog*167,kg=fog*184,kb=fog*195,solid=rgb(rr*255+kr,gg*255+kg,bb*255+kb);
  const smooth=this.smooth&&Math.abs(cross)>1;
  const coverage=this.coverage
  let rx=0,ry=0,gx=0,gy=0,bx=0,by=0;
  if(smooth){
   rx=dx1*(ar[b]-rr)+dx2*(ar[c]-rr);ry=dy1*(ar[b]-rr)+dy2*(ar[c]-rr);
   gx=dx1*(ag[b]-gg)+dx2*(ag[c]-gg);gy=dy1*(ag[b]-gg)+dy2*(ag[c]-gg);
   bx=dx1*(ab0[b]-bb)+dx2*(ab0[c]-bb);by=dy1*(ab0[b]-bb)+dy2*(ab0[c]-bb)
  }
  const photo=this.smooth&&this.photo
  if(photo)photo.plane(a,b,c,z0,z1,z2,dx1,dx2,dy1,dy2,ux,uy,vx,vy,ua,va,ddx,ddy,cross)
  const s0=(x1-x0)/(y1-y0),s1=(x2-x1)/(y2-y1),s2=(x0-x2)/(y0-y2);
  for(let y=yStart;y<yEnd;y++){
   const py=y+.5,off=py-y0;
   const ab=(py<y0)!==(py<y1),bc=(py<y1)!==(py<y2);
   const l=ab?x0+off*s0:x2+(py-y2)*s2,r=bc?x1+(py-y1)*s1:x2+(py-y2)*s2;
   const start=Math.max(0,Math.ceil(Math.min(l,r)-.5)),end=Math.min(w,Math.ceil(Math.max(l,r)-.5));
   if(start>=end)continue
   let ix=y*w+start,delta=start+.5-x0,d=z0+delta*ddx+off*ddy,u=ua+delta*ux+off*uy,v=va+delta*vx+off*vy;
   if(photo){
    photo.strip(this,tex,opacity,start,end,y,ix,d,ddx,u,v,ux,vx,delta,off,
     rr+delta*rx+off*ry,gg+delta*gx+off*gy,bb+delta*bx+off*by,rx,gx,bx)
    continue
   }
   if(smooth){
    let R=rr+delta*rx+off*ry,G=gg+delta*gx+off*gy,B=bb+delta*bx+off*by;
    for(let x=start;x<end;x++,ix++,d+=ddx,u+=ux,v+=vx,R+=rx,G+=gx,B+=bx){
     if(d<=depth[ix]||coverage<1&&coverage*16<=dither[(y&3)*4+(x&3)])continue;
     const p=tex?(this.filtered?sampleRGB(tex,u/d,v/d,this.sx,this.sy,this.shift):tex[((u/d)&this.sx)+(((v/d)&this.sy)<<this.shift)]):-1;
     if(!(p>>>24))continue;
     const lit=rgb((p&255)*R+kr,((p>>8)&255)*G+kg,((p>>16)&255)*B+kb)
     if(opacity<1){
      const a=buf[ix],s=1-opacity
      buf[ix]=rgb((lit&255)*opacity+(a&255)*s,((lit>>>8)&255)*opacity+((a>>>8)&255)*s,((lit>>>16)&255)*opacity+((a>>>16)&255)*s)
     }else{buf[ix]=lit;depth[ix]=d}
    }
    continue
   }
   for(let x=start;x<end;x++,ix++,d+=ddx,u+=ux,v+=vx){
    if(d<=depth[ix]||coverage<1&&coverage*16<=dither[(y&3)*4+(x&3)])continue;
    if(tex){
     const p=this.filtered?sampleRGB(tex,u/d,v/d,this.sx,this.sy,this.shift):tex[((u/d)&this.sx)+(((v/d)&this.sy)<<this.shift)];
     if(!(p>>>24))continue;
     if(opacity<1){
      const t=(p>>>24)*opacity/255,s=1-t,q=buf[ix]
      buf[ix]=rgb(((p&255)*rr+kr)*t+(q&255)*s,(((p>>8)&255)*gg+kg)*t+((q>>8)&255)*s,(((p>>16)&255)*bb+kb)*t+((q>>16)&255)*s)
      continue
     }
     buf[ix]=rgb((p&255)*rr+kr,((p>>8)&255)*gg+kg,((p>>16)&255)*bb+kb)
    }else if(opacity<.8)buf[ix]=((buf[ix]>>1)&0x7f7f7f)+((solid>>1)&0x7f7f7f)|0xff000000;
    else buf[ix]=solid;
    depth[ix]=d
   }
  }
 }
 sprite(o,cam){
  const p=camV.setFromMatrixPosition(o.matrixWorld).applyMatrix4(cam.matrixWorldInverse),d=-p.z
  const mat=o.material,air=mat.userData.air
  if(d<.05||(!this.layer&&d<(air?.48:1.3)))return
  const scale=this.f/d,w=this.w,h=this.h,x=p.x*scale+w*.5,y=-p.y*scale+h*.5
  const hx=o.scale.x*scale*.5,hy=o.scale.y*scale*.5
  if(hx<.01||hy<.01)return
  const cos=Math.cos(mat.rotation),sin=Math.sin(mat.rotation)
  const dw=Math.abs(cos*hx)+Math.abs(sin*hy),dh=Math.abs(cos*hy)+Math.abs(sin*hx)
  const left=Math.max(0,Math.floor(x-dw)),right=Math.min(w,x+dw)
  const top=Math.max(0,Math.floor(y-dh)),bottom=Math.min(h,y+dh)
  if(left>=right||top>=bottom)return
  const z=1/d,add=mat.blending===T.AdditiveBlending
  const use=air&&air.sheets.blend.value<.5?air.sheets.low.value:mat.map
  const m=pixels(use.image,air?1024:128),c=mat.color
  const cr=Math.sqrt(c.r),cg=Math.sqrt(c.g),cb=Math.sqrt(c.b)
  const cell=air?.cell,first=air?((cell.x>>3)<<17)+((cell.x&7)<<7):0
  const second=air?((cell.y>>3)<<17)+((cell.y&7)<<7):0
  const q=air?cell.z:0,r=1-q
  const near=air?Math.min(1,(d-.48)/1.06):1
  const opacity=mat.opacity*near/255
  const sh=air?10:7
  const basis=cam.matrixWorld.elements,pos=o.matrixWorld.elements
  const f=1/(.069+o.scale.y*.073)
  for(let j=top;j<bottom;j++){
   const py=y-j-.5
   for(let i=left;i<right;i++){
    const k=j*w+i,opaque=this.z[k]
    if(opaque>z)continue
    const px=i+.5-x,u=(px*cos+py*sin)*64/hx+64,v=(px*sin-py*cos)*64/hy+64
    if(u<0||u>=128||v<0||v>=128)continue
    const xy=(v<<sh)+(u|0),s=m[first+xy],t=q?m[second+xy]:s
    let a=(s>>>24)*r*opacity,b=(t>>>24)*q*opacity
    if(a+b<.008)continue
    if(air){
     const surface=(pos[13]+(px*basis[1]+py*basis[5])/scale+.006)*f
     const gap=opaque>0?(1/opaque-d)*f:1
     const fade=Math.max(0,Math.min(1,gap,surface))
     if(!fade)continue
     a*=fade;b*=fade
    }
    const old=this.buf[k],keep=add?1:1-a-b
    this.buf[k]=rgb((old&255)*keep+cr*((s&255)*a+(t&255)*b),
     ((old>>8)&255)*keep+cg*(((s>>8)&255)*a+((t>>8)&255)*b),
     ((old>>16)&255)*keep+cb*(((s>>16)&255)*a+((t>>16)&255)*b))
   }
  }
 }
}
