import { type Kit, cream, gold, ink, iron, paper } from './kit.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'
import { arc, ring, shell, stem, thin, turned } from './civicObjects.ts'
import { cafeFinish } from './cafeSurface.ts'
import { visitorChair } from './workplaces.ts'
import { goods } from './goodsSurface.ts'

const white=0xf3f2e9, green=0x277675, midnight=0x263746, orange=0xd76d32
const sides=[-1,1]
const arm=arc([[0,.061,-.164],[0,.222,-.164],[0,.387,-.115],[0,.435,-.031],[0,.436,.08]],.038)
const objective=turned([[0,0],[.032,0],[.036,.009],[.037,.092],[.047,.101],[.048,.125],[0,.125]])
const vessel=turned([[0,0],[.068,0],[.077,.008],[.084,.024],[.086,.073],[.044,.153],
  [.032,.18],[.032,.257],[.038,.261],[.038,.274],[0,.274]])

export function optics(k:Kit,x:number,z:number,y:number) {
  k.add(shell,x,y+.037,z,.347,.074,.47,white,e.steel)
  k.add(arm,x,y,z,1,1,1,white,e.steel)
  k.add(stem,x,y+.078,z+.071,.143,.019,.143,0x6ececd,3)
  k.add(thin,x,y+.201,z+.017,.316,.026,.283,midnight,e.dark)
  k.add(thin,x,y+.218,z+.074,.192,.008,.077,0x87caca,cafeFinish.porcelain)
  k.add(stem,x,y+.398,z+.081,.159,.056,.159,midnight,e.dark)
  k.add(objective,x,y+.245,z+.079,1,1,1,iron,e.steel)
  for(const s of sides) {
    k.add(stem,x+.057*s,y+.442,z+.086,.073,.174,.073,white,e.steel,0,.287)
    k.add(stem,x+.057*s,y+.547,z+.117,.061,.066,.061,ink,e.dark,0,.287)
    k.rod(x+s*.023,y+.259,z-.147,x+s*.106,y+.259,z-.147,.082,midnight,e.dark,stem)
    k.rod(x+s*.106,y+.259,z-.147,x+s*.117,y+.259,z-.147,.046,iron,e.steel,stem)
    k.add(thin,x+.113*s,y+.218,z+.016,.031,.011,.173,iron,e.steel)
  }
}

export function laboratory(k:Kit){
  for(const i of sides)for(const j of sides){
    const x=i*1.982,z=j*1.388
    k.at(x,0,z,j>0?0:Math.PI)
    for(const a of sides){
      k.add(thin,a, .524,0,.594,.612,.827,0x4e7375,e.steel)
      for(let h=0;h<3;h++){
        k.add(thin,a,.347+h*.179,.415,.542,.16,.031,paper,e.steel)
        k.add(thin,a,.382+h*.179,.442,.184,.027,.031,ink,e.dark)
      }
    }
    k.add(thin,0,.855,0,2.723,.071,1.015,cream,e.stone(2.723,.071,1.015))
    k.add(thin,0,1.004,-.466,2.677,.238,.071,0x58868b,e.steel)
    optics(k,-.504,.094,.8905)
    k.add(thin,-.973,.916,0,.524,.051,.388,ink,e.dark)
    k.add(thin,-.973,.947,.032,.493,.013,.278,0x4e959c,[38,1])
    k.rod(-1.067,.978,.027,-.847,.978,.071,.029,paper,e.steel,stem)
    for(let b=0;b<3;b++){
      const u=.673+b*.212
      k.add(vessel,u,.8905,-.123,1,1,1,[0x71b9b9,0xc7d4a1,0xa4cdd0][b],goods.celadon)
      k.add(stem,u,1.176,-.123,.089,.039,.089,[green,orange,ink][b],e.steel)
      k.add(thin,u,.954,-.037,.105,.053,.008,paper,[39,6,b])
    }
    k.add(thin,.467,.92,.201,.78,.059,.266,0x51818c,e.steel)
    for(let a=-2;a<=2;a++)for(const b of sides){
      const u=.467+a*.131,v=.201+b*.056
      k.add(stem,u,1.021,v,.07,.186,.07,0xa7dadb,cafeFinish.porcelain)
      k.add(stem,u,1.113,v,.084,.029,.084,a<0?green:orange,e.steel)
    }
    visitorChair(k,-.426,.868,1,0x38707e)
    k.at()
  }
  // Instrument cabinet with vented rack modules and recessed handles.
  for(let i=-1;i<=1;i++){
    const x=i*1.404
    k.add(thin,x,.844,-3.093,1.364,1.252,.929,ink,e.dark)
    for(let b=0;b<4;b++){
      const y=.43+b*.289
      k.add(thin,x,y,-2.611,1.279,.264,.053,iron,e.steel)
      k.add(thin,x-.313,y,-2.583,.47,.156,.015,0x386668,[38,1])
      for(let a=0;a<9;a++)k.box(x+.073+.039*a,y,-2.578,.016,.15,.013,midnight)
      for(let a=0;a<=2;a++)k.rod(x+.466,y-.069+.069*a,-2.589,x+.466,y-.069+.069*a,-2.568,.036,a===0?gold:0x6ccac3,3,'pole')
    }
  }
}

export function researchModel(k:Kit){
  // Split shell of a tabletop wind tunnel with four exposed support hoops.
  k.add(thin,0,.903,0,.884,.086,.268,green,e.steel)
  for(let i=0;i<4;i++){
    const x=-.339+i*.226
    k.add(ring,x,1.124,0,.349,.349,.275,iron,e.steel,Math.PI/2)
  }
  k.rod(-.446,1.124,0,.447,1.124,0,.077,ink,e.dark,stem)
  for(const s of sides)for(let i=0;i<5;i++){
    const a=i*Math.PI*.4
    k.add(shell,.335*s,1.124+.077*Math.cos(a),.077*Math.sin(a),.039,.157,.038,s>0?0xee8351:0x54bfbd,e.steel,0,a,.067)
  }
}

const straps=0xd9ba84
export function freight(k:Kit) {
  for(const s of sides)
    for(let i=-1;i<=1;i++) {
      const x=s*3.64,z=i*2.49
      for(const u of sides)for(const v of sides){
        k.add(thin,x+u*1.349,.241,z+v*.898,.227,.046,.216,midnight,e.dark)
        k.add(thin,x+u*1.349,1.467,z+v*.898,.087,2.498,.091,0x385771,e.steel)
        k.box(x+u*1.349,1.467,z+v*.938,.027,2.451,.017,iron,e.steel)
        k.add(thin,x+u*1.349,.402,z+v*.898,.136,.286,.129,gold,e.steel)
      }
      for(let j=0;j<3;j++){
        const y=.376+j*.809
        for(const a of sides){
          k.add(thin,x,y-.074,z+a*.888,2.691,.128,.097,orange,e.steel)
          k.add(thin,x,y-.074,z+a*.941,.635,.079,.013,paper,[39,6,i+j+3])
          k.rod(x+a*1.346,y-.038,z-.867,x+a*1.346,y+.638,z+.867,.045,iron,e.steel,stem)
        }
        k.box(x,y-.041,z,2.662,.082,1.719,0x658294,e.steel)
        for(let h=-1;h<=1;h++){
          const u=x+h*.856
          for(const a of [-1,0,1])k.add(thin,u+a*.316,y+.033,z,.086,.066,1.503,0x95552e,m.oak)
          for(let a=-3;a<=3;a++) k.box(u,y+.081,z+a*.216,.796,.03,.19,0xcb9255,m.oak)
          for(const v of sides){
            const t=z+v*.361,height=.494+.043*Math.sin(2.486*u+t+j)
            const c=(i+j+h+v)%3?0xd8a368:0x5d9994
            k.add(thin,u,y+.096+height/2,t,.781,height,.686,c,goods.canvas)
            k.box(u,y+.099+height,t,.084,.009,.681,straps)
            k.box(u,y+.128+height/2,t+v*.342,.084,height-.048,.009,straps)
            k.add(thin,u-.178,y+.199,t+v*.348,.187,.114,.011,cream,[39,6,j+h+1])
            for(const a of sides) {
              k.box(u+.287*a,y+.099+height,t,.017,.012,.686,0x785535)
              k.box(u+.287*a,y+.096+height/2,t+v*.343,.017,height,.012,0x785535)
            }
          }
        }
      }
    }
  for(const s of sides)k.box(s*1.664,.222,0,.043,.008,8.142,gold)
  for(let i=-4;i<=4;i++) k.box(0,.222,i*.91,.098,.008,.514,cream)
}

export function dispatch(k:Kit) {
  k.add(thin,0,1.714,-4.213,5.732,2.086,.226,ink,e.dark)
  for(let j=0;j<2;j++)for(let i=-1;i<=1;i++) {
    const x=i*1.842,y=1.221+j*.996
    k.add(thin,x,y,-4.091,1.778,.938,.036,0x1d5160,e.dark)
    for(let b=0;b<4;b++){
      const u=x-.667,v=y+.326-.207*b
      k.add(thin,u,v,-4.067,.28,.044,.012,b===0?gold:white,3)
      const w=.261+.546*Math.abs(Math.sin(x+y+b))
      k.add(thin,x-.414+w/2,v,-4.067,w,.097,.012,b===2?orange:0x4aaca9,3)
      for(let a=0;a<=2;a++)k.add(thin,x+.538+a*.098,v,-4.067,.057,.074,.012,a>=b?iron:0x87dca6,3)
    }
  }
}
