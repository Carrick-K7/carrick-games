// The first three stamps are irregular deposits from hot gases. The
// fourth records short, cool scour lines around a landed freight box.
// Share the low mip shape with the offline Material Maker bake.
const sat=x=>Math.min(1,Math.max(0,x))
const {cos,sin,abs,hypot,atan2}=Math
export function deposits(ctx,n,drift){
 const im=ctx.createImageData(n*2,n*2)
 const p=im.data
 let seed=932591
 for(let k=0;k<4;k++){
  const slide=k===3,phase=2.99*k
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const i=x+(k&1)*n,j=y+(k>>1)*n
   const u=(x+.5)*2/n-1,v=(y+.5)*2/n-1
   const a=atan2(v,u),d=hypot(u,v)
   if(slide?Math.max(abs(u),abs(v))>.984:d>.986)continue
   const edge=slide?sat((.985-Math.max(abs(u),abs(v)))*13):sat((.986-d)*9)
   const noise=(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5
   const f=sin(u*19+v*3+phase+sin(11*v))*cos(v*14+u*9-phase)
   const flow=drift?.(i,j,0)??f
   const grit=drift?.(i,j,1)??noise*1.5
   let alpha,r,g,b
   if(slide){
    const dx=abs(u)-.356,dz=abs(v)-.71
    const q=hypot(Math.max(0,dx),Math.max(0,dz)),dir=dx>dz?u:v
    const angle=atan2(dz,dx)
    const scuff=cos(578*dir+3*f+3*flow)
    const dirt=.07*flow+.05*f+.026*grit
    const rim=sat(1-q/(.22+dirt*.53))
    const scrape=sat(.64+.49*scuff-.4*grit)*sat(1-abs(q-.04)*16)
    const corner=sat(1-hypot(dx,dz)/.36)*sat(.64+.31*sin(14*angle+f))
    alpha=(.31*rim+.37*corner+.41*scrape+noise*.108*rim)*sat(2.4-q*9+2*dirt)
    r=83+97*scrape+25*grit;g=r-8;b=r-18
   }else{
    const t=a+phase+.47*f*.15
    const wave=.81*sin(t*5)+.6*cos(t*9+f)+.34*sin(t*17+d*7)
    const streak=sat(.07+.53*cos(t*23+f*2.1)+.44*sin(t*47+phase)+.18*flow)**2
    const drift=.63*sin(u*7+v*4+phase)+.41*cos(8*v+phase+u*3)+.28*f
    const lobe=1+.087*wave+.147*streak+.153*cos(t)+.073*flow+.17*drift
    const q=d/Math.max(.43,lobe)+.072*flow+.043*grit+.038*noise+.026*f
    const char=sat((.399-q)*4.61),halo=sat((.821-q)*1.98)
    const soot=sat(char+.64*halo+streak*.33)
    const ash=sat((1-abs(q-.48)*4.82)*(.63+.33*flow-.36*grit+.32*noise))
    const flakes=sat(1.13+grit-.66*flow+noise*.45)
    alpha=(.81*char+.385*halo+.28*ash+Math.min(.27,streak*halo)*.56)*
     (.68+.32*flakes+.09*noise)
    r=41+50*(1-soot)+79*ash+noise*32-13*char+7*flow
    g=r-3-11*halo*(1-char);b=g-2-7*halo*(1-char)
   }
   const p0=4*(j*2*n+i)
   p[p0]=r;p[p0+1]=g;p[p0+2]=b;p[p0+3]=255*edge*sat(alpha)
  }
 }
 ctx.putImageData(im,0,0)
 return im
}
