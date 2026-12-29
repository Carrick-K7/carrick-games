import { Vector3 } from 'three'
import { type Kit, cream, gold, ink, paper } from './kit.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'
import { ring, shell, stem, thin, turned } from './civicObjects.ts'
import { goods } from './goodsSurface.ts'
import { tea } from './teaService.ts'
import { visitorChair } from './workplaces.ts'
import { yacht, station } from './yacht.ts'

const dark=0x76391f, cedar=0xaa5f35, green=0x326457, sides=[-1,1]
const baluster=turned([[0,0],[.266,0],[.284,.013],[.284,.041],[.216,.068],[.115,.08],
  [.091,.108],[.084,.163],[.067,.175],[.061,.375],[.074,.401],[.143,.441],[.202,.45],[.222,.49],[0,.49]])
const jar=turned([[0,0],[.091,0],[.099,.019],[.084,.032],[.132,.122],[.156,.252],[.157,.276],
  [.142,.309],[.071,.361],[.065,.411],[.084,.448],[.081,.458],[.069,.461],[.049,.425],[.056,.366],
  [.067,.342],[.112,.294],[.137,.259],[.081,.071],[.067,.039],[0,.039]])

export function tearoom(k:Kit){
  // Pottery has a real inner profile down to the foot. Shelf boards also
  // provide the bearing height for the vessels on the next tier.
  for(const s of sides){
    const x=s*1.571
    k.add(thin,x,1.161,-2.503,1.952,1.886,.119,dark,m.upright)
    for(const a of sides)k.add(thin,x+a*.947,1.161,-2.283,.062,1.886,.529,cedar,m.upright)
    for(let i=0;i<=3;i++){
      const y=.267+i*.603
      k.add(thin,x,y,-2.276,1.906,.064,.546,cedar,m.oak)
      k.add(thin,x,y,-2.001,1.87,.015,.013,gold,e.bronze)
      if(i===3)continue
      for(let j=-1;j<=1;j++){
        const u=x+.549*j, h=.787+.202*Math.sin(i*6.94+j*4.7+s)
        k.add(jar,u,y+.032,-2.247,1,h,1,[green,0x396777,cream,0x9a542b][(i+j+4+s)%4],goods.celadon)
        k.add(ring,u,y+.032+h*.27,-2.247,.335,.335,.159,0xc19241,e.bronze,0,Math.PI/2)
      }
    }
    for(const j of sides){
      const z=j*.916+.206
      k.add(baluster,x,.218,z,1,1,1,dark,m.upright)
      k.add(stem,x,.708,z,.919,.064,.919,green,goods.celadon)
      k.add(stem,x,.77,z,1.148,.084,1.148,cedar,m.oak)
      k.add(stem,x,.811,z,1.003,.011,1.003,0xffd88d,goods.cloth)
      k.add(thin,x,.833,z,.851,.033,.474,dark,m.oak)
      tea(k,x,.8495,z,Number(s===j))
      for(const a of sides) {
        // The backs face away from the table, even on the left bank.
        k.at(x+a*.889,0,z,a*Math.PI/2)
        visitorChair(k,0,0,1,j>0?0x944d34:green)
      }
      k.at()
    }
  }
  k.add(thin,0,1.02,-2.417,1.19,1.604,.139,0xb76334,m.upright)
  for(let i=-3;i<=3;i++){
    k.box(.139*i,1.072,-2.333,.025,1.471,.036,dark,m.upright)
    k.box(0,1.069+.162*i,-2.33,.962,.021,.041,dark,m.oak)
  }
  k.add(stem,0,1.163,-2.307,.721,.033,.721,green,goods.celadon,0,Math.PI/2)
  k.add(ring,0,1.163,-2.289,.73,.73,.277,gold,e.bronze)
  k.add(stem,0,1.163,-2.27,.171,.042,.171,0xe5ab65,e.bronze,0,Math.PI/2)
}

function sideboard(k:Kit,z:number,w:number,wood:number){
  for(const s of sides)for(const a of sides)k.add(thin,s*(w/2-.092),.285,z+a*.258,.097,.134,.095,dark,m.upright)
  k.add(thin,0,.553,z,w,.41,.686,wood,m.oak)
  k.add(thin,0,.786,z,w+.076,.056,.723,0xe2ad6f,m.oak)
  for(const s of sides){
    k.add(thin,s*w*.243,.552,z+.347,w*.47,.347,.042,cedar,m.drawer)
    k.add(thin,s*.111,.572,z+.383,.032,.142,.045,gold,e.bronze)
  }
}

export const modelScale=.164
export function sailingClub(k:Kit){
  // A model of the boat moored outside. Reuse the real hull,
  // taffrail, mast and stays in a scaled local frame.
  const z=-2.773, water=1.211, scale=modelScale
  sideboard(k,z,2.63,dark)
  k.add(thin,0,.837,z,2.055,.046,.666,green,e.dark)
  k.add(thin,0,.865,z,2.006,.01,.627,gold,e.bronze)
  for(const t of [.34,.727]){
    const {x,sheer}=station(t)
    const top=water+scale*(sheer-1.718)+.001
    k.add(stem,x*scale,(top+.87)/2,z,.053,top-.87,.053,0xbd8a44,e.bronze)
  }
  k.at(0,water,z).base.scale(new Vector3(scale,scale,scale))
  yacht(k,0,0,true)
  k.at()
  // The mounting is independent of the rear wall on all four views.
  for(const s of sides){
    const x=s*3.059
    k.add(stem,x,.257,z,.552,.078,.552,ink,e.steel)
    k.add(stem,x,.811,z,.06,1.03,.06,gold,e.bronze)
    k.add(ring,x,1.414,z,.891,.891,.938,s>0?0xc25035:green,goods.canvas)
    k.add(ring,x,1.414,z,.649,.649,.692,gold,e.bronze)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,dx=Math.sin(a),dy=Math.cos(a)
      k.rod(x+dx*.087,1.414+dy*.087,z,x+dx*.424,1.414+dy*.424,z,.029,cedar,m.oak,stem)
      k.rod(x+dx*.452,1.414+dy*.452,z,x+dx*.539,1.414+dy*.539,z,.047,dark,m.oak,stem)
    }
    k.add(stem,x,1.414,z,.213,.129,.213,gold,e.bronze,0,Math.PI/2)
    k.add(stem,x,1.414,z+.069,.142,.027,.142,green,e.steel,0,Math.PI/2)
  }
}

export function lakesideRoom(k:Kit){
  // A reading bench, pencil box, sketchbook and a pair of field glasses
  // under the windows. The high side is opposite the coffee table.
  const z=-1.914
  sideboard(k,z,2.986,0x805331)
  k.add(jar,-1.075,.814,z,.816,1,.816,0x255d65,goods.celadon)
  for(let i=-2;i<=2;i++){
    const x=-1.075+.072*i,y=1.664+.104*Math.cos(i*1.513)
    k.rod(-1.075,1.155,z,x,y,z+.083,.011,green,m.leaves,'pole')
    k.add(shell,x,y,z+.081,.093,.172,.077,i%2?paper:gold,goods.bloom,0,.19,-i*.113)
  }
  for(const s of sides){
    k.add(thin,s*.217,.842,z,.434,.056,.522,paper,m.page)
    k.box(s*.217,.872,z,.367,.005,.489,s===1?0x87b6ae:cream,m.paper)
    for(let j=0;j<5;j++)k.box(s*.217,.878,z+.167-.065*j,.27-.017*j,.007,.019,s===1?0x3c7560:green)
    const x=.933+s*.114
    k.add(stem,x,.908,z,.188,.327,.188,ink,e.dark,0,Math.PI/2)
    k.add(stem,x,.908,z-.151,.188,.05,.188,0x557584,e.steel,0,Math.PI/2)
    k.add(stem,x,.908,z+.177,.138,.069,.138,ink,e.dark,0,Math.PI/2)
    k.add(stem,x,.908,z+.214,.105,.009,.105,0x538093,goods.celadon,0,Math.PI/2)
  }
  k.add(thin,.933,.928,z,.193,.049,.103,ink,e.steel)
}
