import { type Kit, cream, gold, ink, iron, paper } from './kit.ts'
import type { Lot } from './city.ts'
import { elevation as e } from './facadeSurface.ts'
import { finish } from './finishes.ts'

const orange=0xe99526, rust=0xb16c44, aqua=0x316a6a, stone=0xc5c8be
const sides=[-1,1]

// A full rebuild is scheduled only at breakout and at each sixth of
// progress. All heights follow that same schedule, including on reload.
export function staging(l:Lot){
  const g=l.growth!, step=Math.floor(g.progress*6)
  const n=Math.max(0,Math.floor((l.h*step/6)/1.5))
  const deck=.32+1.5*n
  return {n, step, deck, boom:deck+4.71, hook:deck+2.034}
}

function hoist(k:Kit,h:number,bottom:number) {
  const x=3.414,z=-2.81
  k.box(x,.418,z,.968,.321,1.043,stone,e.stone(.968,.321,1.043))
  for(const a of sides)for(const b of sides){
    k.box(x+a*.266,h*.5+.237,z+b*.266,.086,h-.478,.086,orange,e.bronze)
    k.box(x+a*.266,.611,z+b*.266,.177,.076,.177,iron,e.steel)
  }
  const cells=Math.ceil((h-.652)/.648),rise=(h-.652)/cells
  for(let j=0;j<cells;j++){
    const y=.652+rise*j,s=j%2===0?1:-1
    for(const d of sides){
      k.rod(x-.266*s,y,z+d*.266,x+.266*s,y+rise,z+d*.266,.052,orange,e.bronze,'b')
      k.rod(x+d*.266,y,z+.266*s,x+d*.266,y+rise,z-.266*s,.052,orange,e.bronze,'b')
    }
    if(j%3===0)k.box(x,y,z,.637,.044,.637,0xca7522,e.bronze)
  }
  k.cyl(x,h-.192,z,.873,.193,ink,e.steel)
  k.cyl(x,h-.091,z,.958,.072,bronze,e.bronze)
  k.box(x,h+.067,z,.899,.193,1.165,gold,e.bronze)
  k.box(3.304,h+.475,z+.63,.93,.701,.694,cream,finish.enamel)
  k.box(3.212,h+.542,z+.649,.826,.437,.716,0x27556e,[e.flat,2,1,25])
  k.box(3.265,h+.846,z+.63,1.083,.086,.806,cream,e.steel)
  for(const d of sides)k.box(3.213,h+.549,z+.65+d*.36,.046,.444,.039,orange,e.bronze)
  k.box(3.262,h+.111,z+.811,1.093,.088,.496,orange,e.bronze)
  // Triangular lattice jib. Neither the head nor the hanging fall sticks
  // into the upper formwork when the last floor is added.
  const start=-3.382,end=3.942,inc=(end-start)/14
  k.box(.28,h+.473,z,end-start,.071,.072,orange,e.bronze)
  for(const side of sides){
    k.box(.28,h+.027,z+side*.186,end-start,.081,.076,orange,e.bronze)
    for(let i=0;i<14;i++){
      const u=start+i*inc
      for(const a of [0,1])
        k.rod(u+a*inc,h+.032,z+side*.186,u+inc/2,h+.471,z,.041,orange,e.bronze,'b')
      if(side===1)k.box(u,h+.024,z,.056,.044,.386,rust,e.steel)
    }
    k.rod(x,h+1.461,z,x+side*.349,h+.203,z,.086,orange,e.bronze,'b')
    k.rod(x,h+1.451,z,side>0?1.271:-2.825,h+.512,z,.031,iron,e.steel)
    k.box(3.86,h-.363,z+side*.155,.226,.529,.285,stone,e.stone(.226,.529,.285))
    k.rod(-2.509,h-.109,z+side*.107,-2.509,bottom+.218,z+side*.107,.016,ink,e.steel)
  }
  // Straps join each balance block to the counter-jib. The travelling
  // carriage straddles both bottom chords instead of floating below them.
  for(const side of sides){
    k.box(3.86,h-.074,z+side*.186,.16,.224,.068,iron,e.steel)
    k.box(-2.509,h-.014,z+side*.186,.291,.099,.097,iron,e.steel)
  }
  k.box(-2.509,h-.104,z,.451,.146,.545,iron,e.dark)
  for(const side of sides){
    k.add('c',-2.509,h-.127,z+side*.173,.165,.068,.165,orange,e.bronze,0,Math.PI/2)
    k.add('c',-2.509,bottom+.209,z+side*.078,.19,.079,.19,gold,e.bronze,0,Math.PI/2)
  }
  k.box(-2.509,bottom+.164,z,.157,.182,.098,iron,e.dark)
  for(let j=0;j<7;j++){
    const a=j*.61
    k.rod(-2.462-.048*Math.cos(a),bottom+.054-.056*Math.sin(a),z,
      -2.462-.048*Math.cos(a+.61),bottom+.054-.056*Math.sin(a+.61),z,.033,iron,e.steel)
  }
  k.ball(x,h+1.514,z,.124,.103,.124,0xe85f3e,10)
}
const bronze=0xeaba67

export function works(k:Kit,l:Lot) {
  const g=l.growth!,{deck,boom,hook,n,step}=staging(l)
  const accent=g.zone==='home'?0x439d78:g.zone==='office'?0x507dba:0xe89437
  const near=k.near
  k.add('round',0,.134,0,8.48,.27,8.48,0xdbbf97)
  for(const s of sides){
    k.box(0,.462,s*4.09,8.28,.52,.106,accent,finish.enamel)
    k.box(s*4.09,.462,0,.108,.52,8.18,accent,finish.enamel)
    k.box(0,.72,s*4.09,8.292,.042,.126,paper,e.steel)
    k.box(s*4.09,.722,0,.119,.044,8.181,cream,e.steel)
    k.near=true
    for(let u=-4;u<=4;u++){
      k.box(u,.483,s*4.14,.072,.596,.062,paper,e.steel)
      k.box(s*4.139,.483,u,.061,.596,.072,paper,e.steel)
      if(u<4)k.box(u+.5,.377,s*4.146,.915,.031,.022,0xd3dbbb)
    }
    k.near=near
  }
  if(!g.progress){
    for(const s of sides){
      k.box(s*2.82,.28,0,.049,.021,5.866,cream)
      k.box(0,.28,s*2.92,5.666,.021,.049,cream)
      for(const h of sides)k.box(s*2.82,.42,h*2.92,.084,.319,.083,orange)
    }
    return
  }
  for(let i=0;i<=n;i++){
    const h=i*1.5+.32
    k.box(0,h,0,5.64,.19,5.84,0xdce2dd,e.stone(5.64,.19,5.84))
    for(const x of [-2.59,0,2.59])for(const z of [-2.66,2.66])
      k.box(x,h+.75,z,.189,1.498,.19,stone)
  }
  if(n>0)k.box(0,.32+.75*n,0,5.121,n*1.5,5.337,0x51968e,[e.flat,5,n,l.id])
  hoist(k,boom,hook)
  k.near=true
  // Slab shuttering, projecting steel and the temporary edge screen.
  for(const s of sides) {
    k.box(0,deck+.102,s*2.911,5.672,.256,.058,0x96633e,finish.rail)
    k.box(s*2.821,deck+.102,0,.066,.251,5.852,0xbc8343,finish.rail)
    for(const x of [-2.59,0,2.59]){
      k.box(x,deck+1.302,s*2.66,.237,.262,.238,0xc78a4f,finish.stile)
      for(const a of sides)for(const b of sides)
        k.box(x+a*.059,deck+1.677,s*2.66+b*.059,.021,.361,.023,rust,e.dark)
    }
    for(let i=-3;i<=3;i++){
      const z=s*3.192,x=i*.929
      if(i===3&&s<0)continue
      k.box(x,(deck+1.335)/2+.126,z,.046,deck+1.093,.051,iron,e.steel)
      k.box(x,.311,z,.141,.083,.151,orange,e.bronze)
      if(i===3||i===2&&s<0)continue
      const y=Math.max(.368,deck-1.48)
      k.rod(x,y,z,x+.929,deck+.991,z,.037,0xc9cdba,e.steel,'b')
    }
    const back=s<0,w=back?4.66:5.573,x=back?-.465:0
    k.box(x,deck+.112,s*3.172,w,.094,.366,0xad714b,finish.rail)
    k.box(x,deck+.903,s*3.192,w,.037,.049,orange,e.bronze)
    for(let j=0;j<7;j++)
      k.box(x,deck+.228+.106*j,s*3.196,w,.027,.021,aqua)
    for(let j=0;j<(back?40:48);j++)
      k.box(x-w*.5+(j+.5)*w/(back?40:48),deck+.558,s*3.209,.018,.687,.018,aqua)
    for(let j=0;j<2+step;j++)
      k.box(-1.519,.307+j*.065,s*3.68,2.34,.064,.27,0xc48f51,finish.rail)
  }
  k.near=near
}
