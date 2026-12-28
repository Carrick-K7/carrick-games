import { type Kit, cream, ink, gold } from './kit.ts'
import { pi, TAU, cos, sin } from './math.ts'
import { goods } from './goodsSurface.ts'
import { cafeFinish as glaze } from './cafeSurface.ts'
import { furnishing as home } from './houseSurface.ts'
import { blade, petal, rounded, turned, cord, egg, thin, leaf } from './marketGeometry.ts'

const bloomVase=turned([[0,0],[.06,0],[.073,.006],[.075,.012],[.1,.077],[.087,.139],
 [.073,.171],[.08,.177],[.08,.186],[.073,.191],[.066,.189],[.063,.169],
 [.076,.135],[.088,.079],[.066,.026],[0,.026]])
const ribbons=[0xf7cc92,0xf4c6ce,0xa2cad8]
// A tulip opens along six cupped petals, three overlapping inner ones.
const tulip=leaf((s,t)=>{
  const a=(s-.5)*2
  const span=.035+.697*Math.sin(t*2.315)
  const r=.048+.442*Math.sin(t*2.32)
  return [a*span*.694,t*(1.22-.263*a*a*t)+.023*Math.sin(6*s)*t,r*(1-.456*a*a)]
},12,16)
export function bouquet(k:Kit,x:number,y:number,z:number,n:number) {
  k.add(bloomVase,x,y,z,1,1,1,n===2?0x386b78:0xf2d7aa,goods.celadon)
  k.add(thin,x,y+.183,z,.16,.16,.18,cream,glaze.porcelain,0,pi/2)
  k.cyl(x,y+.169,z,.149,.03,0xc4765e,goods.cloth)
  for(const s of [-1,1]){
    k.add(thin,x+s*.034,y+.167,z+.081,.068,.037,.193,ribbons[n%3],goods.cloth,0,0,s*.45)
    k.add(rounded,x+s*.017,y+.132,z+.094,.017,.085,.009,ribbons[n%3],goods.cloth,0,-.24,s*.44)
  }
  k.add(egg,x,y+.168,z+.087,.025,.022,.024,ribbons[n%3],goods.cloth)
  for(let i=0;i<7;i++){
    const a=i*TAU/6+n*.33
    const h=i===6?.417:.31+.069*(i%2), r=i===6?0:1
    const u=x+.152*r*cos(a),v=z+.086*r*sin(a)
    k.rod(x+.04*r*cos(a),y+.028,z+.027*r*sin(a),x+.046*r*cos(a),y+.187,z+.028*r*sin(a),.011,0x4e7746)
    k.rod(x+.046*r*cos(a),y+.187,z+.028*r*sin(a),u,y+h,v,.009,0x66894e)
    const color=[0xcf544b,0xffad93,0xffca4d,0xe7829a,0xeeefda][(n+i)%5]
    k.add(blade,(u+x)/2+.023*r*cos(a),y+(h+.187)*.5,(z+v)/2+.014*r*sin(a),.061,.098,.082,0x5c853e,goods.blade,pi*.5-a,-.32)
    const size=i===6?.078:.061
    if((i+n)%2===0||i===6){
      for(let j=0;j<6;j++){
        const open=j%2?.91:1.08
        k.add(tulip,u,y+h,v,size*open,size,size*open,color,goods.bloom,j*TAU/6,.082-open*.082)
      }
      k.add(egg,u,y+h+.023,v,.023,.045,.023,gold,goods.scoop)
      continue
    }
    for(let j=0;j<7;j++){
      const t=j*TAU/7
      k.add(petal,u,y+h,v,size*.686,size*.78,size,color,goods.bloom,t,0,.082)
    }
    for(let j=0;j<5;j++)
      k.add(petal,u,y+h+.008,v,size*.58,size,size*.67,color,goods.bloom,(j+.5)*TAU/5,-.28)
    k.add(egg,u,y+h+.03,v,.042,.048,.043,gold,goods.scoop)
  }
}

// A single paper signature rising out of the gutter. The two leaves
// curve separately before turning down onto the underlying book block.
const bend=(u:number,v:number)=>.116*(1-Math.exp(-u*17))+.04*sin(pi*u)+.014*cos(v*pi)
const page=leaf((u,v)=>[u,bend(u,v),v-.5],21,7)
// Drape the silk bookmark over the curved left page. Its last fold
// runs down the page edge and ends just above the cover.
const bookmark=leaf((s,t)=>{
  const x=-.026+.018*(s-.5)+t*.008
  if(t>.8){
    const r=(t-.8)*5
    return [x,.054+.19*bend(-x/.294,0)+.0013-.049*r*r,.178+.013*sin(r*pi*.5)]
  }
  const z=-.103+t*.35125
  return [x,.054+.19*bend(-x/.294,.5-z/.355)+.0013,z]
},6,20)
const binding=cord([[0,0,-.172],[0,.006,-.097],[0,.003,.109],[0,0,.175]],.006,10)
const jackets=[0x3c8581,0xac4b37,0xe4ab48,0x294055,0xfff1d5]
export function book(k:Kit,x:number,y:number,z:number,n:number,w=.481,d=.31) {
  const c=jackets[n%5]
  k.add(rounded,x,y+.006,z,w,.012,d,c,home.paper)
  k.box(x,y+.035,z,w-.024,.052,d-.03,cream,home.page)
  k.add(rounded,x,y+.065,z,w,.012,d,c,home.paper)
  k.add(rounded,x,y+.035,z+d*.5-.007,w,.069,.023,c,home.spine)
  for(const a of [-1,1])
    k.box(x+a*(w*.5-.041),y+.036,z+d*.5+.005,.007,.053,.003,gold,glaze.brass)
  k.add(rounded,x,y+.071,z,.164,.002,.11,cream,goods.label)
  k.box(x,y+.0725,z,.123,.001,.013,c,goods.print)
}
export function reading(k:Kit,x:number,y:number,z:number,n:number,open:boolean){
  if(!open){
    for(let i=0;i<3;i++)book(k,x+(i-1)*.023,y+.071*i,z,n+i,.49-i*.017,.316)
    return
  }
  const c=jackets[n%5]
  k.add(rounded,x,y+.007,z,.615,.014,.389,c,home.paper)
  k.add(binding,x,y+.057,z,1,1,1,c,home.paper)
  for(const a of [-1,1]){
    k.add(rounded,x+a*.148,y+.032,z,.28,.042,.359,cream,home.page)
    const turn=a<0?pi:0
    for(let j=0;j<3;j++)
      k.add(page,x,y+.028+j*.013,z,.29+j*.002,.19,.355,cream,j===2?goods.print:home.page,turn)
  }
  k.add(bookmark,x,y,z,1,1,1,0xb75847,goods.cloth)
  k.add(rounded,x+.355,y+.0075,z,.024,.015,.321,0xd0a437,glaze.crosspiece,-.18)
  k.box(x+.379,y+.008,z-.13,.026,.016,.022,gold,glaze.brass,-.18)
}

export function album(k:Kit,x:number,y:number,z:number,n:number) {
  const c=jackets[n%5]
  k.add(rounded,x,y+.259,z-.045,.491,.491,.042,c,goods.album(n%2))
  k.add('disc',x,y+.259,z-.016,.415,.019,.415,0x1d2031,home.vinyl,0,pi/2)
  k.add('disc',x,y+.259,z-.003,.118,.01,.118,n%2?0xe19b46:0x3a8984,goods.label,0,pi/2)
  k.add('disc',x,y+.259,z+.004,.019,.007,.019,ink,glaze.nickel,0,pi/2)
  k.add(rounded,x,y+.017,z-.028,.499,.034,.126,0x895431,glaze.crosspiece)
}
const arm=cord([[.261,.071,-.092],[.237,.078,-.025],[.193,.066,.068],[.066,.053,.075]],.006)
export function turntable(k:Kit,x:number,y:number,z:number,n:number) {
  k.add(rounded,x,y+.024,z,.664,.048,.348,0x262b43,glaze.paint)
  const centre=x-.069
  k.add('disc',centre,y+.05,z,.319,.017,.319,0x8d9698,glaze.brushed)
  k.add('disc',centre,y+.063,z,.315,.01,.315,0x171d2a,home.vinyl)
  k.add('disc',centre,y+.069,z,.1,.004,.1,jackets[(n+1)%4],goods.label)
  k.cyl(centre,y+.077,z,.009,.023,cream,glaze.nickel)
  k.cyl(x+.261,y+.067,z-.092,.065,.044,0xa67649,glaze.brass)
  k.add(arm,x,y+.027,z,1,1,1,0xbabdb1,glaze.nickel)
  k.add(rounded,x+.066,y+.082,z+.075,.048,.026,.025,cream,glaze.paint,.16)
  k.rod(x+.059,y+.077,z+.075,x+.054,y+.068,z+.074,.004,ink)
  for(let j=0;j<4;j++)k.cyl(x+.193+.034*j,y+.057,z+.122,.029,.021,j?0xd3b680:0xc67656,glaze.brushed)
}
