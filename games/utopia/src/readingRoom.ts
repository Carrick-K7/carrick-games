import { type Kit, cream, gold, ink, paper } from './kit.ts'
import { reading } from './wrappedGoods.ts'
import { shell, thin, turned } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'
import { rand } from './math.ts'

const green=0x22594d, walnut=0x985e40, oak=0xdaa470
const shade=turned([[.211,0],[.224,0],[.228,.002],[.228,.016],[.218,.022],
  [.191,.055],[.154,.137],[.121,.175],[.048,.207],[.047,.218],
  [.034,.218],[.034,.199],[.107,.164],[.142,.132],[.18,.05],[.211,.009],[.211,0]])
const cap=turned([[0,0],[.059,0],[.061,.01],[.047,.038],[.034,.043],[.023,.076],[0,.076]])

export function libraryLamp(k:Kit,x:number,z:number,h:number){
  k.cyl(x,h-.23,z,.021,.46,ink,e.dark)
  k.add(cap,x,h-.482,z,1,1,1,gold,e.bronze)
  k.add(shade,x,h-.694,z,1,1,1,green,e.steel)
  k.cyl(x,h-.69,z,.435,.014,gold,e.bronze)
  // The emitter shares its centre with the lamp registered in roomLight.
  k.cyl(x,h-.71,z,.352,.06,0xffd180,[10,1])
}

export function readingStation(k:Kit,x:number,z:number){
  k.add(thin,x,.635,z,1.21,.081,.622,oak,m.oak)
  k.add(thin,x,.562,z,1.087,.079,.541,walnut,m.oak)
  k.add(shell,x,.422,z-.627,.49,.06,.465,0x548276,m.seat(.49,.465))
  k.add(shell,x,.631,z-.83,.49,.481,.081,green,m.back(.081,.481))
  for(const a of [-1,1]){
    k.add(thin,x+a*.46,.37125,z,.061,.3025,.442,ink,e.dark)
    k.add(thin,x+a*.19,.306,z-.627,.043,.172,.41,walnut,m.upright)
    k.add(thin,x+a*.46,.237,z,.111,.034,.484,0xb2855c,e.bronze)
    k.add(thin,x+a*.46,.483,z,.074,.055,.398,0xb2855c,e.bronze)
  }
  reading(k,x,.6755,z,x>0?1:2,true)
}

export function stacks(k:Kit,x:number,z:number,w:number,rows:number,seed:number){
  const r=rand(seed), colors=[0xad4238,cream,green,oak,0x5989ac,0xf4ab66,0x8b9c69]
  const h=rows*.361+.032
  for(const a of [-1,1])k.add(thin,x+a*w/2,.22+h/2,z,.058,h,.426,walnut,m.upright)
  k.box(x,.22+h/2,z,w-.058,h,.024,0x753f29,m.upright)
  for(let level=0;level<=rows;level++){
    const base=.22+level*.361
    k.add(thin,x,base+.016,z,w+.06,.032,.442,oak,m.oak)
    if(level===rows)break
    for(let j=.13;j<w-.086;j+=.135){
      const height=.18+r()*.13
      if(r()<=.12)continue
      const c=colors[Math.floor(r()*7)]
      const u=x-w/2+j,y=base+.032+height/2
      // Front and back bindings are separate from the central backboard.
      // Both faces are visible when looking down the aisle.
      for(const a of [-1,1]){
        k.add(thin,u,y,z+a*.105,.114,height,.181,c,[39,5,Math.floor(j*50)+level],a<0?Math.PI:0)
      }
    }
  }
}

export function displayBooks(k:Kit){
  for(const side of [-1,1]){
    const x=side*.759
    for(let j=0;j<4;j++){
      const y=.674+j*.066,a=(j-2)*.116,c=[0xb45b42,cream,green,ink][j]
      k.add(thin,x,y+.033,-1.76,.397,.066,.516,c,m.spine,a)
      k.add(thin,x,y+.033,-1.76,.403,.044,.486,paper,m.page,a)
    }
    k.add(thin,x,.939,-1.76,.235,.002,.309,0xbd8b3d,e.bronze,.116)
    k.add(thin,x,.941,-1.76,.219,.002,.293,ink,m.spine,.116)
    k.add(thin,x,.943,-1.76,.172,.002,.048,paper,m.paper,.116)
  }
}
