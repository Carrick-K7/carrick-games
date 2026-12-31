// A neutral photography tent in camera space. Only the equipment viewer
// and its generated stills request it. Battle rendering has no dependency
// on the tent, an environment download, or a second graphics context.
import {sampleRGB} from './raster.js?v=2.22.49'

const saturate=x=>x<0?0:x>1?1:x
// Preserve the toe in dark finishes and compress bright alloy roll-off.
const film=Uint8Array.from({length:8192},(_,i)=>{
 const v=Math.sqrt(i/2048)
 return 255*(v<.68?v:.68+.32*(v-.68)/(v-.36))
})
const tone=v=>film[Math.min(8191,Math.max(0,v*2048+.5))|0]
const vector=()=>new Float32Array(8192)
const packed=image=>new Uint32Array(image.data.buffer,image.data.byteOffset,image.width*image.height)
// Opposite rays cancel the slope of a planar surface. Missing samples
// never cast a shadow. Limit the falloff to adjacent pieces of the same prop.
function horizon(q,d,f,r){
 if(!q)return 0
 const a=(q-d)*f/q,t=Math.abs(a)/r
 return a/(r+Math.abs(a))*Math.max(0,1-.027*t)
}
function pocket(a,b,d,f,r){
 return Math.max(0,horizon(a,d,f,r)+horizon(b,d,f,r)-.062)
}
class Tent{
 constructor(){
  this.x=vector();this.y=vector();this.z=vector()
  this.s=vector();this.t=vector()
  this.wear=vector();this.band=new Uint32Array(8192)
 }
 prepare(mat,at,curved,portrait=false){
  this.portrait=portrait
  const data=mat.userData
  this.material=mat
  this.bands=at.finishBand
  this.phase=data.phase
  this.worn=at.wear
  const second=mat.normalMap?.channel===1||mat.roughnessMap?.channel===1
  this.chart=second?at.uv1:null
  const channel=this.chart?1:0
  const tile=mat.roughnessMap?.image
  this.tile=tile?.data&&mat.roughnessMap.channel===channel&&tile.width===tile.height?packed(tile):null
  this.side=this.tile?tile.width:0
  this.bits=this.tile?Math.log2(tile.width):0
  const normal=mat.normalMap?.image
  // The field and the stand use the same 256/512 square micro-normal
  // tiles. Do not read UV1 clothing maps through a UV0 colour atlas.
  this.relief=normal?.data&&mat.normalMap.channel===channel?packed(normal):null
  this.grid=this.relief?normal.width:0
  this.stride=this.relief?Math.log2(normal.width):0
  this.gain=mat.normalScale?.x||0
  this.metal=mat.metalness??0
  this.oil=mat.name==='walnut'||data.finish==='wood'
  this.glass=curved||data.windscreen||mat.name==='visor'||mat.name==='coating'||mat.name==='glass'||mat.name==='airGlass'
  this.window=!!data.windscreen
  this.silk=mat.name==='cloth'||mat.name==='weave'||mat.name==='uniform'
  this.rubber=mat.name==='rubber'||mat.name==='soft'
  this.lamp=mat.name==='lume'?1:mat.name==='unit'?mat.emissiveIntensity:0
  this.blade=!!data.knife
  this.alloy=data.atlas&&mat.name.endsWith('_Bright')
 }
 normal(i,k,x,y,z){
  if(this.chart){
   this.s[i]=this.chart.getX(k)
   this.t[i]=this.chart.getY(k)
  }
  this.x[i]=x;this.y[i]=y;this.z[i]=z
  this.wear[i]=this.worn?this.worn.getX(k):0
  const f=this.bands
  this.band[i]=f&&this.phase?f.array[k*3]|f.array[k*3+1]<<8|f.array[k*3+2]<<16:0
 }
 clip(j,a,b,t){
  if(this.chart){
   this.s[j]=this.s[a]+t*(this.s[b]-this.s[a])
   this.t[j]=this.t[a]+t*(this.t[b]-this.t[a])
  }
  this.x[j]=this.x[a]+t*(this.x[b]-this.x[a])
  this.y[j]=this.y[a]+t*(this.y[b]-this.y[a])
  this.z[j]=this.z[a]+t*(this.z[b]-this.z[a])
  this.wear[j]=this.wear[a]+t*(this.wear[b]-this.wear[a])
  this.band[j]=this.band[a]
 }
 plane(a,b,c,da,db,dc,x1,x2,y1,y2,ux,uy,vx,vy,u,v,ddx,ddy,cross){
  // Perspective-correct smooth normals. A mirrored part may intentionally
  // present its back face. Flip the interpolated normal towards the eye.
  const ax=this.x[a]*da,ay=this.y[a]*da,az=this.z[a]*da
  const bx=this.x[b]*db-ax,by=this.y[b]*db-ay,bz=this.z[b]*db-az
  const cx=this.x[c]*dc-ax,cy=this.y[c]*dc-ay,cz=this.z[c]*dc-az
  this.x0=ax;this.y0=ay;this.z0=az
  this.xx=x1*bx+x2*cx;this.xy=y1*bx+y2*cx
  this.yx=x1*by+x2*cy;this.yy=y1*by+y2*cy
  this.zx=x1*bz+x2*cz;this.zy=y1*bz+y2*cz
  const w=this.wear[a],p=this.wear[b]-w,q=this.wear[c]-w
  this.w=w;this.wx=x1*p+x2*q;this.wy=y1*p+y2*q
  const f=this.band[a]
  this.mid=(f>>8&255)/255
  this.minus=this.mid-(f&255)/255
  this.plus=(f>>16)/255-this.mid
  // Clothing, aircraft and vehicle paint carry a second, independent
  // surface chart. Interpolate normalized UV1/depth separately from
  // the pigment atlas, including any new corners on the near plane.
  if(this.chart){
   const h=this.grid||this.side
   this.u0=this.s[a]*da;this.v0=this.t[a]*da
   const ub=this.s[b]*db-this.u0,uc=this.s[c]*dc-this.u0
   const vb=this.t[b]*db-this.v0,vc=this.t[c]*dc-this.v0
   this.ux=x1*ub+x2*uc;this.uy=y1*ub+y2*uc
   this.vx=x1*vb+x2*vc;this.vy=y1*vb+y2*vc
   u=h*this.u0;v=-h*this.v0
   ux=h*this.ux;uy=h*this.uy;vx=-h*this.vx;vy=-h*this.vy
  }
  // Project the two chart axes to the sensor. Bound the relief at
  // grazing angles and suppress detail smaller than one display sample.
  const s=1/da
  const du=(ux-ddx*u*s)*s,dv=(vx-ddx*v*s)*s
  const eu=(uy-ddy*u*s)*s,ev=(vy-ddy*v*s)*s
  const mag=du*du+dv*dv+eu*eu+ev*ev
  const gain=1/Math.sqrt(mag+.0001)/(1+.09*mag)
  this.du=du*gain;this.dv=dv*gain;this.eu=eu*gain;this.ev=ev*gain
  this.detail=!this.moving&&mag<36&&Math.abs(cross)>5
 }
 strip(r,tex,opacity,x0,x1,y,ix,d,dd,u,v,ux,vx,s,t,R,G,B,dR,dG,dB){
  const {w,h,f,buf,z,sx,sy,shift}=r
  const mat=this.material,m=this.metal,shade=this.oil,glass=this.glass,silk=this.silk
  const t0=this.tile,sz=this.side,mask=sz-1,bits=this.bits
  const secondary=this.chart
  const startU=secondary?this.u0+s*this.ux+t*this.uy:0
  const startV=secondary?this.v0+s*this.vx+t*this.vy:0
  const iU=sz/sx,iV=sz/sy,mid=this.mid,phase=this.phase
  const du=this.du,dv=this.dv,eu=this.eu,ev=this.ev
  const yEye=(y+.5-h*.5)/f
  let ax=this.x0+s*this.xx+t*this.xy,ay=this.y0+s*this.yx+t*this.yy,az=this.z0+s*this.zx+t*this.zy
  let wear=this.w+s*this.wx+t*this.wy
  for(let x=x0;x<x1;x++,ix++,d+=dd,u+=ux,v+=vx,R+=dR,G+=dG,B+=dB,ax+=this.xx,ay+=this.yx,az+=this.zx,wear+=this.wx){
   if(d<=z[ix])continue
   const tu=u/d,tv=v/d
   const p=tex?sampleRGB(tex,tu,tv,sx,sy,shift):-1
   if(!(p>>>24))continue
   const cr=(p&255)*R/255,cg=(p>>8&255)*G/255,cb=(p>>16&255)*B/255
   const xx=(w*.5-x-.5)/f,inv=1/Math.sqrt(xx*xx+yEye*yEye+1)
   const ex=xx*inv,ey=yEye*inv,ez=inv
   const n=(ax*ex+ay*ey+az*ez<0?-1:1)/Math.sqrt(ax*ax+ay*ay+az*az+1e-14)
   let nx=ax*n,ny=ay*n,nz=az*n,rough=mat.roughness??.74
   const chartU=secondary?(startU+(x-x0)*this.ux)/d:0
   const chartV=secondary?(startV+(x-x0)*this.vx)/d:0
   if(t0){
    const a=sampleRGB(t0,(secondary?chartU*sz:tu*iU)-.5,(secondary?chartV*sz:sz-tv*iV)-.5,mask,mask,bits)
    rough*=(a>>8&255)/255
    if(mid){
     const e=rough-phase[0]
     const fraction=Math.max(-1.4,Math.min(1.4,e*phase[e<0?1:2]))
     rough=mid+fraction*(e<0?this.minus:this.plus)
    }
   }
   rough=Math.min(.98,Math.max(.12,rough-Math.max(0,rough-.2)*wear*.41))
   if(this.relief&&this.detail){
    const side=this.grid
    const p=sampleRGB(this.relief,(secondary?chartU*side:tu*side/sx)-.5,(secondary?chartV*side:side-tv*side/sy)-.5,side-1,side-1,this.stride)
    const a=((p&255)-128)*this.gain/Math.max(48,(p>>16&255)-128)
    const b=((p>>8&255)-128)*this.gain/Math.max(48,(p>>16&255)-128)
    nx+=(a*du-b*dv)*nz
    ny+=(b*ev-a*eu)*nz
    const q=1/Math.sqrt(nx*nx+ny*ny+nz*nz+1e-12)
    nx*=q;ny*=q;nz*=q
   }else if(tex&&this.detail&&!glass&&!secondary){
    const i=Math.floor(tu),j=Math.floor(tv)
    const a=(tex[(i+1&sx)+((j&sy)<<shift)]>>8&255)-(tex[(i-1&sx)+((j&sy)<<shift)]>>8&255)
    const b=(tex[(i&sx)+((j+1&sy)<<shift)]>>8&255)-(tex[(i&sx)+((j-1&sy)<<shift)]>>8&255)
    const gain=(shade?.0011:.0021)*nz
    nx-=Math.max(-.11,Math.min(.11,(a*du+b*dv)*gain))
    ny+=Math.max(-.11,Math.min(.11,(a*eu+b*ev)*gain))
    const q=1/Math.sqrt(nx*nx+ny*ny+nz*nz+1e-12)
    nx*=q;ny*=q;nz*=q
   }
   const eye=saturate(nx*ex+ny*ey+nz*ez),fr=1-eye,rim=fr*fr
   const rx=2*eye*nx-ex,ry=2*eye*ny-ey,rz=2*eye*nz-ez
   const q=rough*rough,spread=.061+.57*q
   // A large warm left softbox and a feathered overhead strip. A black
   // flag below the barrel keeps the second white card off the flats.
   const slope=ry+.17*rx
   const key=saturate(.61*nz+.64*ny-.465*nx)
   const back=saturate(.795*nx+.53*ny-.24*nz)
   const fill=saturate(-.77*nx-.28*ny+.23*nz)
   const strip=saturate(1.26-Math.abs(slope-.49)/spread)
   const box=saturate(1.42-Math.abs(ry-.35+.58*rx)/(.24+.5*q))*saturate(.61-.89*rx+.36*rz)
   const rail=saturate(1.26-Math.abs(slope+.38)/(.042+.32*q))
   const flag=saturate(.99-Math.abs(ry+.19)*4.2)*saturate(.64+rx)
   const soft=.42+.17*ny+key*1.25+.39*fill+.74*back
   const clear=1-.74*rough
   const edge=.57*rim+back*back*1.24
   const wrap=saturate(1.14-Math.abs(ry-.24*rx+.18)/(.21+.34*q))*saturate(.97-.36*rx)
   const light=(.156+.12*ny-.109*flag+clear*(2.87*strip*strip+1.21*box*box+.44*rail*rail+edge*1.87+wrap*wrap*.86))*(.64+.36*clear)
   const coat=glass?.37:silk?.022:this.rubber?.032:shade?.026:.05
   const shine=coat+(glass?.65:silk?.043:.23)*rim*fr
   const spec=light*shine*(1-.31*m)*(.58+Math.min(.82,cg*2.22))+(silk?.04*rim:.018*edge)
   const diffuse=soft*(1-.44*m)+this.lamp*1.9
   const metal=light*m*(this.blade?1.36:1.22)
   const level=(diffuse+metal)*(this.alloy?.44:1)
   const cool=.15*back+.067*rail-.064*key
   // Ballistic glass carries the firing range's etched laminate map.
   // Keep the overhead panel behind a neutral-density layer. Preserve
   // its moving reflection, wiper sweep and seal on the same UV chart.
   // A broad, lower fill lifts the underside of the helmet. The face
   // keeps its original variations in complexion, eyes and lid colour.
   const face=this.portrait&&cr>cg*1.13&&cg>cb*1.04
   const energy=face?.36:this.window?.246/(.83+light*.55):1
   const sheen=spec*energy
   const lift=face?.46*(.58+.42*nz):0
   const a=tone(cr*cr*(level*(1-cool)+lift*1.055)+sheen*(this.window?.59:shade?1:.91-.15*rail))
   const b=tone(cg*cg*(level+lift)+sheen)
   const c=tone(cb*cb*(level*(1+cool)+lift*.94)+sheen*(this.window?1.39:shade?.86:1.13+.19*rail))
   if(opacity<1){
    const src=buf[ix],inv=1-opacity
    buf[ix]=0xff000000|(a*opacity+(src&255)*inv)|(b*opacity+(src>>8&255)*inv)<<8|(c*opacity+(src>>16&255)*inv)<<16
   }else{buf[ix]=0xff000000|a|b<<8|c<<16;z[ix]=d}
  }
 }
 develop({w,h,f,buf,z}){
  const k=Math.max(1,Math.round(h*.003)),j=k*3,dy=w*k,ay=w*j
  for(let y=j;y<h-j;y++){
   const end=y*w+w-j
   for(let i=y*w+j;i<end;i++){
    const d=z[i]
    if(!d)continue
    const tight=pocket(z[i-k],z[i+k],d,f,k)+pocket(z[i-dy],z[i+dy],d,f,k)
     +pocket(z[i-dy-k],z[i+dy+k],d,f,k*1.414)+pocket(z[i-dy+k],z[i+dy-k],d,f,k*1.414)
    const wide=this.moving?tight:pocket(z[i-j],z[i+j],d,f,j)+pocket(z[i-ay],z[i+ay],d,f,j)
     +pocket(z[i-ay-j],z[i+ay+j],d,f,j*1.414)+pocket(z[i-ay+j],z[i+ay-j],d,f,j*1.414)
    const factor=1-Math.min(.50,.102*tight+.074*wide)
    const a=buf[i]
    if(factor<1)buf[i]=0xff000000|((a&255)*factor+.5)|((a>>8&255)*factor+.5)<<8|((a>>16&255)*factor+.5)<<16
   }
  }
 }
}
export function lightTent(r){
 r.photo=new Tent()
 return r
}
