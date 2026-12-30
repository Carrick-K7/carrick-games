// Offline texture audit. Inputs to lab() are *linear* sRGB under D65.
// Standard CIEDE2000, parametric factors 1/1/1. No display profile or
// grade is applied to the comparison.
const rad=Math.PI/180,tau=Math.PI*2
const prime=x=>Math.sqrt(x**7/(x**7+25**7))
export function de00([l1,a1,b1],[l2,a2,b2]){
 const c=(Math.hypot(a1,b1)+Math.hypot(a2,b2))*.5
 const gain=1+(1-prime(c))*.5
 a1*=gain;a2*=gain
 const c1=Math.hypot(a1,b1),c2=Math.hypot(a2,b2)
 const h1=c1?(Math.atan2(b1,a1)+tau)%tau:0
 const h2=c2?(Math.atan2(b2,a2)+tau)%tau:0
 const arc=h2-h1
 const short=Math.abs(arc)<=Math.PI
 const dh=c1*c2===0?0:short?arc:arc>0?arc-tau:arc+tau
 const h=c1*c2===0?h1+h2:(h1+h2+(short?0:h1+h2<tau?tau:-tau))*.5
 const t=1-.17*Math.cos(h-30*rad)+.24*Math.cos(2*h)+.32*Math.cos(3*h+6*rad)-.2*Math.cos(4*h-63*rad)
 const chroma=.5*(c1+c2),light=((l1+l2)*.5-50)**2
 const rt=-2*prime(chroma)*Math.sin(60*rad*Math.exp(-(((h/rad-275)/25)**2)))
 const dl=(l2-l1)/(1+.015*light/Math.sqrt(20+light))
 const dc=(c2-c1)/(1+.045*chroma)
 const hue=(2*Math.sqrt(c1*c2)*Math.sin(.5*dh))/(1+.015*chroma*t)
 return Math.sqrt(dl*dl+dc*dc+hue*hue+rt*dc*hue)
}
export function lab(r,g,b){
 const f=x=>x>(6/29)**3?Math.cbrt(x):x*(29/6)**2/3+4/29
 const x=f((.4124564*r+.3575761*g+.1804375*b)/.95047)
 const y=f(.2126729*r+.7151522*g+.072175*b)
 const z=f((.0193339*r+.119192*g+.9503041*b)/1.08883)
 return [116*y-16,500*(x-y),200*(y-z)]
}
export const srgb=Float64Array.from({length:256},(_,i)=>{
 const n=i/255
 return n<=.04045?n/12.92:((n+.055)/1.055)**2.4
})
