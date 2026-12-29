// Perspective-correct textured scan converter used when a WebGL context is unavailable.
// Layout: caller-owned RGBA / reciprocal-depth buffers followed by meshes and texture pyramids.
let frame:usize = 0, depth:usize = 0, shadow:usize=0
let width:i32=1, height:i32=1
let focal:f32=1, cx:f32=0, cy:f32=0, cz:f32=0, co:f32=0, sn:f32=0, cp:f32=1, sp:f32=0
let lightR:f32=1,lightG:f32=1,lightB:f32=1, fogR:f32=1,fogG:f32=1,fogB:f32=1, fogK:f32=0
let contrast:f32=1
let sunX:f32=0,sunZ:f32=0,sunU:f32=0,sunV:f32=0
export function begin(w:i32,h:i32,sh:usize,cam:usize):void {
  width=w;height=h;frame=65536;depth=frame+4*w*h;shadow=sh
  memory.fill(frame,0,8*w*h)
  cx=load<f32>(cam);cy=load<f32>(cam+4);cz=load<f32>(cam+8)
  co=load<f32>(cam+12);sn=load<f32>(cam+16)
  cp=load<f32>(cam+20);sp=load<f32>(cam+24);focal=load<f32>(cam+28)
  lightR=load<f32>(cam+32);lightG=load<f32>(cam+36);lightB=load<f32>(cam+40)
  fogR=load<f32>(cam+44);fogG=load<f32>(cam+48);fogB=load<f32>(cam+52)
  fogK=load<f32>(cam+56);contrast=load<f32>(cam+60)
  sunX=load<f32>(cam+64);sunZ=load<f32>(cam+68)
  sunU=load<f32>(cam+72);sunV=load<f32>(cam+76)
}
// The district map stores height on parallel light rays. Compare each
// sample before interpolating, matching the four depth taps in WebGL.
@inline function districtShade(x:f32,y:f32,z:f32):f32{
  const px=(x+sunU*y)*2+f32(511.5),pz=(z+sunV*y)*2+f32(511.5)
  const edge=f32(511)-Mathf.max(Mathf.abs(px-511.5),Mathf.abs(pz-511.5))
  if(edge<=0||y<-.7)return 0
  const sx=i32(px),sz=i32(pz),dx=px-f32(sx),dz=pz-f32(sz)
  const ip=shadow+sx+(sz<<10),test=y+f32(1.15)
  const a=f32(f32(load<u8>(ip))>=test),b=f32(f32(load<u8>(ip+1024))>=test)
  const c0=a+dx*(f32(f32(load<u8>(ip+1))>=test)-a)
  const c1=b+dx*(f32(f32(load<u8>(ip+1025))>=test)-b)
  return (c0+dz*(c1-c0))*Mathf.min(1,edge/104)*contrast
}
let tex:usize=0, flags:i32=0, ht:i32=0,wt:i32=0, levels:i32=0
let baseR:f32=1,baseG:f32=1,baseB:f32=1
const near:f32=0.095
@inline function channel(v:f32):u32{return u32(Mathf.min(255,v))}
@inline function project(a:usize):void {
  const q=f32(1)/load<f32>(a+8)
  store<f32>(a, <f32>width*.5+load<f32>(a)*q*focal)
  store<f32>(a+4, <f32>height*.5-load<f32>(a+4)*q*focal)
  store<f32>(a+8,q)
  store<f32>(a+12,q*load<f32>(a+12)*<f32>wt)
  store<f32>(a+16,q*load<f32>(a+16)*<f32>ht)
}
function triangle(a:usize,b:usize,c:usize):void {
  let t:usize
  if(load<f32>(b+4)<load<f32>(a+4)){t=a;a=b;b=t}
  if(load<f32>(c+4)<load<f32>(a+4)){t=a;a=c;c=t}
  if(load<f32>(c+4)<load<f32>(b+4)){t=b;b=c;c=t}
  const x0=load<f32>(a),x1=load<f32>(b),x2=load<f32>(c)
  const y0=load<f32>(a+4),y1=load<f32>(b+4),y2=load<f32>(c+4)
  const ya=max(0,i32(Mathf.ceil(y0-.5))),yb=min(height,i32(Mathf.ceil(y2-.5)))
  if(ya>=yb||Mathf.max(x0,Mathf.max(x1,x2))<0||Mathf.min(x0,Mathf.min(x1,x2))>=<f32>width)return
  const ax=x1-x0,bx=x2-x0,ay=y1-y0,by=y2-y0
  const det=ax*by-bx*ay
  if(Mathf.abs(det)<.025)return
  const inv=f32(1)/det,d02=bx/by,d01=ax/Mathf.max(ay,0.00001),d12=(x2-x1)/Mathf.max(y2-y1,.00001)
  const q0=load<f32>(a+8),q1=load<f32>(b+8),q2=load<f32>(c+8)
  const u0=load<f32>(a+12),u1=load<f32>(b+12),u2=load<f32>(c+12)
  const v0=load<f32>(a+16),v1=load<f32>(b+16),v2=load<f32>(c+16)
  const qx=((q1-q0)*by-(q2-q0)*ay)*inv,qy=((q2-q0)*ax-(q1-q0)*bx)*inv
  const ux=((u1-u0)*by-(u2-u0)*ay)*inv,uy=((u2-u0)*ax-(u1-u0)*bx)*inv
  const vx=((v1-v0)*by-(v2-v0)*ay)*inv,vy=((v2-v0)*ax-(v1-v0)*bx)*inv
  let m=0
  if(levels>1){
    const mid=f32(3)/(q0+q1+q2),du=(u0+u1+u2)*mid/3,dv=(v0+v1+v2)*mid/3
    let footprint=Mathf.max(Mathf.abs(ux-du*qx)+Mathf.abs(vx-dv*qx),(.55 as f32)*(Mathf.abs(uy-du*qy)+Mathf.abs(vy-dv*qy)))*mid
    m=clampLevel(footprint,levels)
  }
  const ptr=load<usize>(tex+4*m),maskX=(wt>>m)-1,maskY=(ht>>m)-1,mip=f32(1)/<f32>(1<<m)
  const ground=(flags&1)!=0, emissive=(flags&2)!=0, blend=(flags&4)!=0
  const cr=baseR*(emissive?1:lightR),cg=baseG*(emissive?1:lightG),cb=baseB*(emissive?1:lightB)
  for(let y=ya;y<yb;y++){
    const sy=<f32>y+.5,dy=sy-y0
    const l=x0+d02*dy,r=sy<y1?x0+d01*dy:x1+d12*(sy-y1)
    const start=max(0,i32(Mathf.ceil(Mathf.min(l,r)-.5))),end=min(width,i32(Mathf.ceil(Mathf.max(l,r)-.5)))
    if(start>=end) continue
    const dx=<f32>start+.5-x0
    let q=q0+qx*dx+qy*dy,u=u0+ux*dx+uy*dy,v=v0+vx*dx+vy*dy
    let p:usize=(y*width+start)*4
    const col=(<f32>start+.5-<f32>width*.5)/focal, line=cp-sp*(sy-<f32>height*.5)/focal
    const wy=-sp-cp*(sy-<f32>height*.5)/focal
    let wx=co*col+sn*line,wz=sn*col-co*line
    for(let x=start;x<end;x++,q+=qx,u+=ux,v+=vx,p+=4){
      if(q<=load<f32>(depth+p))continue
      const dist=f32(1)/q
      let color:u32=0xffffffff
      if(ptr!=0){
        if((flags&16)!=0){
          const a=u*dist,b=v*dist
          color=mineral(a,b,(ux-a*qx)*dist,(vx-b*qx)*dist,(uy-a*qy)*dist,(vy-b*qy)*dist)
        }else{
          const off=(i32(Mathf.floor(u*dist*mip))&maskX)+(i32(Mathf.floor(v*dist*mip))&maskY)*(maskX+1)
          color=load<u32>(ptr+(off<<2))
        }
        if((color>>24)<(blend?3:96))continue
      }
      let rr=cr*<f32>(color&255),gg=cg*<f32>((color>>8)&255),bb=cb*<f32>((color>>16)&255)
      if((flags&32)!=0){
        const k=f32(x-start)/focal,dx=wx+k*co,dz=wz+k*sn
        const rim=rainFilm(cx+dist*dx,cz+dist*dz,dx,wy,dz,color)
        rr+=lightR*f32(.285)*rim;gg+=lightG*f32(.332)*rim;bb+=lightB*f32(.38)*rim
      }
      if(ground&&sunU!=0){
        const k=<f32>(x-start)/focal
        const d=districtShade((cx-sunX)+(wx+k*co)*dist,cy+wy*dist,(cz-sunZ)+(wz+k*sn)*dist)
        rr*=f32(1)-d*.46;gg*=f32(1)-d*.37;bb*=f32(1)-d*.24
      }else if(ground){
        const k=<f32>(x-start)/focal
        const px=(cx+2300+(wx+k*co)*dist)*f32(.79)-f32(.5),pz=(cz+5540+(wz+k*sn)*dist)*f32(.42)-f32(.5)
        const sx=i32(px),sz=i32(pz)
        if(u32(sx)<4095&&u32(sz)<4095){
          const dx=px-f32(sx),dz=pz-f32(sz),ip=shadow+sx+(sz<<12)
          const a=f32(load<u8>(ip)),b=f32(load<u8>(ip+4096))
          const c0=a+dx*(f32(load<u8>(ip+1))-a),c1=b+dx*(f32(load<u8>(ip+4097))-b)
          const d=(c0+dz*(c1-c0))*(contrast/255)
          rr*=f32(1)-d*.46;gg*=f32(1)-d*.37;bb*=f32(1)-d*.24
        }
      }
      const f=Mathf.min(1,Mathf.max(0,dist-24)*fogK)
      rr+=(fogR-rr)*f;gg+=(fogG-gg)*f;bb+=(fogB-bb)*f
      if(blend){
        const dst=load<u32>(frame+p),al=<f32>(color>>24)/255
        if(dst==0){store<u32>(frame+p,(color&0xff000000)|channel(rr)|(channel(gg)<<8)|(channel(bb)<<16));continue}
        rr=rr*al+<f32>(dst&255)*(f32(1)-al);gg=gg*al+<f32>((dst>>8)&255)*(f32(1)-al);bb=bb*al+<f32>((dst>>16)&255)*(f32(1)-al)
      }else store<f32>(depth+p,q)
      store<u32>(frame+p,0xff000000|channel(rr)|(channel(gg)<<8)|(channel(bb)<<16))
    }
  }
}
// Two independent 16-bit accumulators for R/B, then G/A. Even two white
// taps plus the rounding bias fit in each lane (255*256 + 128).
@inline function lerpBytes(a:u32,b:u32,t:u32):u32{
  const mask:u32=0x00ff00ff,bias:u32=0x00800080,r=256-t
  const rb=((a&mask)*r+(b&mask)*t+bias)>>8
  const ga=((a>>8)&mask)*r+((b>>8)&mask)*t+bias
  return (rb&mask)|(ga&0xff00ff00)
}
function linearTap(u:f32,v:f32,m:i32):u32{
  const ptr=load<usize>(tex+4*m),w=wt>>m,h=ht>>m,s=f32(1)/f32(1<<m)
  const x=u*s-.5,y=v*s-.5,i=i32(Mathf.floor(x)),j=i32(Mathf.floor(y))
  const dx=u32((x-f32(i))*256),dy=u32((y-f32(j))*256)
  const l=(i&(w-1))*4,r=((i+1)&(w-1))*4
  const a=ptr+(j&(h-1))*w*4,b=ptr+((j+1)&(h-1))*w*4
  return lerpBytes(lerpBytes(load<u32>(a+l),load<u32>(a+r),dx),
                   lerpBytes(load<u32>(b+l),load<u32>(b+r),dx),dy)
}
// Derivatives are in level-zero texels per screen pixel. A single mip
// at the centre of a long triangle gives a hard edge across road joins.
// Blend the two nearest levels. At grazing angles split the long axis.
function mineral(u:f32,v:f32,ax:f32,ay:f32,bx:f32,by:f32):u32{
  const sx=ax*ax+ay*ay,sy=bx*bx+by*by
  const major=Mathf.max(sx,sy),minor=Mathf.min(sx,sy)
  const split=major>Mathf.max(2.25,minor*f32(2.25))
  const footprint=Mathf.sqrt(split?Mathf.max(major*f32(.25),minor):major)
  const m=clampLevel(footprint,levels)
  const dx=(sx>sy?ax:bx)*f32(.25),dy=(sx>sy?ay:by)*f32(.25)
  const a=split?lerpBytes(linearTap(u-dx,v-dy,m),linearTap(u+dx,v+dy,m),128):linearTap(u,v,m)
  if(footprint<=1||m==levels-1)return a
  const b=split?lerpBytes(linearTap(u-dx,v-dy,m+1),linearTap(u+dx,v+dy,m+1),128):linearTap(u,v,m+1)
  return lerpBytes(a,b,u32((footprint/f32(1<<m)-1)*256))
}
function rainFilm(x:f32,z:f32,dx:f32,dy:f32,dz:f32,c:u32):f32{
  const a=(x*f32(.052)+z*f32(.038))*f32(wt),b=(z*f32(.032)-x*f32(.024))*f32(ht)
  const broad=f32(linearTap(a,b,min(3,levels-1))>>24)/255
  const raw=f32(c>>24)/255+f32(.47)*(broad-f32(.738))
  const t=Mathf.max(0,Mathf.min(1,(raw-f32(.596))*f32(2.5)))
  const rim=f32(1)-Mathf.abs(dy)/Mathf.sqrt(dx*dx+dy*dy+dz*dz)
  return (f32(.17)+f32(.83)*t*t*(3-2*t))*rim*rim*rim*rim*255
}
@inline function clampLevel(r:f32,n:i32):i32{return min(n-1,max(0,i32(reinterpret<u32>(r)>>23)-127))}
@inline function cut(dst:usize,a:usize,b:usize):void {
  const amt=(near-load<f32>(a+8))/(load<f32>(b+8)-load<f32>(a+8))
  for(let j:usize=0;j<20;j+=4)store<f32>(dst+j,load<f32>(a+j)+amt*(load<f32>(b+j)-load<f32>(a+j)))
}
const A:usize=24576,B:usize=A+20,C:usize=B+20,O:usize=C+20
export function draw(start:usize,count:i32,mat:usize,x:f32,y:f32,z:f32,rc:f32,rs:f32,wx:f32,wy:f32,oc:f32,os:f32):void{
  tex=mat+16;wt=load<i32>(mat);ht=load<i32>(mat+4);levels=load<i32>(mat+8);flags=load<i32>(mat+12)
  const dx=x-cx,dz=z-cz,tx=dx*co+dz*sn,tz=dx*sn-dz*co
  const cc=rc*co+rs*sn,ss=rc*sn-rs*co
  const h=<f32>width*.5/focal,w=<f32>height*.5/focal
  for(let i=0;i<count;i+=3,start+=96){
    let out:i32=31,inside=0,pt:usize=start
    for(let a=A;a<=C;a+=20,pt+=32){
      const ax=load<f32>(pt),ay=load<f32>(pt+4),xx=ax*oc+ay*os,iy=ay*oc-ax*os,iz=load<f32>(pt+8),yy=iy*wx-iz*wy+y-cy,zz=iz*wx+iy*wy
      const vx=tx+xx*cc+zz*ss,vz=tz+xx*ss-zz*cc
      const sy=vz*sp+yy*cp,dd=vz*cp-yy*sp
      out&=(vx< -dd*h?1:0)|(vx>dd*h?2:0)|(sy< -dd*w?4:0)|(sy>dd*w?8:0)|(dd<near?16:0)
      if(dd>=near)inside++
      store<f32>(a,vx);store<f32>(a+4,sy);store<f32>(a+8,dd)
      store<f32>(a+12,load<f32>(pt+12));store<f32>(a+16,load<f32>(pt+16))
    }
    if(out!=0||inside==0)continue
    baseR=load<f32>(start+20);baseG=load<f32>(start+24);baseB=load<f32>(start+28)
    if(inside==3){
      project(A);project(B);project(C);triangle(A,B,C)
    }else{
      let p=C,d=O
      for(let a=A;a<=C;a+=20){
        const ok=load<f32>(a+8)>=near
        if(ok!=(load<f32>(p+8)>=near)){cut(d,p,a);d+=20}
        if(ok){memory.copy(d,a,20);d+=20}
        p=a
      }
      for(let a=O;a<d;a+=20)project(a)
      triangle(O,O+20,O+40);if(d==O+80)triangle(O,O+40,O+60)
    }
  }
}
