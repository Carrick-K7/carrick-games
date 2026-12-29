import { pillow, seam } from './bedroom.ts'
import { shaped } from './workplaces.ts'
import type { Kit } from './kit.ts'
import { cream, paper, ink, iron } from './kit.ts'
import { shell, thin, stem, arc, turned } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'

const glass=turned([[0,0],[.056,0],[.071,.004],[.078,.016],[.078,.207],[.073,.225],
  [.057,.239],[.028,.254],[.026,.271],[0,.271]])
const neck=turned([[0,0],[.032,0],[.035,.006],[.035,.034],[.03,.04],[.017,.04],[.017,.066],[0,.066]])
const spout=arc([[0,0,0],[.056,.0,0],[.097,-.005,0],[.109,-.023,0]],.01)
const rail=arc([[0,.588,-1.411],[0,.833,-1.411],[0,.9,-1.388],[0,.913,-1.295],
  [0,.913,-.566],[0,.9,-.492],[0,.838,-.461],[0,.588,-.461]],.017)
const tire=turned([[0,0],[.066,0],[.079,.004],[.084,.015],[.084,.052],[.077,.066],[.068,.068],[0,.068]],32)

export function pump(k:Kit,x:number,y:number,z:number,c:number){
  k.add(glass,x,y,z,1,1,1,0xcce7df,[39,4])
  k.add(neck,x,y+.271,z,1,1,1,0x456063,e.steel)
  k.add(shell,x,y+.341,z,.062,.022,.055,c,e.steel)
  k.add(spout,x,y+.341,z,1,1,1,c,e.steel)
  k.add(thin,x,y+.123,z+.073,.081,.102,.012,paper,m.paper)
  for(const a of [0,1])k.add(thin,x,y+.135,z+.08,a?.011:.048,a?.048:.011,.003,c)
  k.add(thin,x,y+.092,z+.08,.057,.005,.003,c)
}

export function wardFurniture(k:Kit,c:number){
  pump(k,-2.23,.855,-.88,c)
  for(const y of [.869,.973]){
    k.add(thin,-1.293,y,-.818,.514,.028,.355,0x568193,e.steel)
    k.add(thin,-1.293,y+.039,-.812,.442,.05,.324,paper,m.page)
    k.add(thin,-1.293,y+.065,-.823,.379,.002,.243,0xd1d8c4,m.paper)
    for(let j=0;j<4;j++)k.add(thin,-1.343,y+.0665,-.897+.039*j,.236-.03*j,.002,.006,c)
  }
  for(const s of [-1,1])k.add(thin,-1.293+s*.24,.945,-.818,.032,.18,.341,iron,e.steel)

  // Two steel girts carry the bed tray at .59. The tread rests on the
  // actual .22 room floor. Hub axes are transverse, like the two forks.
  const X=2.96
  k.add(thin,X,.565,-.89,.843,.05,1.76,iron,e.steel)
  for(const z of [-1.411,-.461]){
    k.add(shell,X,.481,z,.676,.118,.131,cream,e.steel)
    for(const side of [-1,1]){
      const x=X+side*.256
      k.add(tire,x+.034,.304,z,1,1,1,0x273b46,e.dark,0,0,Math.PI/2)
      k.rod(x-.054,.304,z,x+.054,.304,z,.099,iron,e.steel,stem)
      for(const a of [-1,1]){
        k.add(thin,x+a*.044,.37,z,.017,.139,.047,cream,e.steel)
        k.rod(x+a*.053,.304,z,x+a*.061,.304,z,.047,c,e.steel,stem)
      }
    }
  }
  k.add(shell,X,.679,-.89,.83,.178,1.77,paper,m.seat(.83,1.77))
  k.add(pillow,X,.843,-1.481,.623,.15,.389,cream,m.seat(.623,.389))
  k.add(seam,X,.843,-1.481,.623,.15,.389,0x80c6bd,m.edge)
  k.add(shell,X,.8,-.52,.821,.064,.964,c,m.seat(.821,.964))
  k.add(shell,X,.846,-.94,.813,.029,.143,0x9fded4,m.seat(.813,.143))
  k.add(shell,X,.743,-1.807,.859,.565,.072,c,e.steel)
  k.add(shell,X,.956,-1.768,.324,.058,.014,0x358589,e.dark)
  for(const s of [-1,1]){
    const x=X+s*.424
    k.add(rail,x,0,0,1,1,1,0xdde3db,e.steel)
    k.add(shell,x,.914,-.937,.052,.054,.735,0x7dbfb9,e.steel)
    for(const z of [-1.411,-.461]){
      k.add(shell,x,.582,z,.059,.096,.069,c,e.dark)
      k.rod(x,.696,z,x,.837,z,.036,iron,e.steel,stem)
    }
  }
}

export function wardDisplay(k:Kit){
  k.add(thin,2.962,1.542,-2.085,.126,.21,.212,iron,e.steel)
  k.add(shell,2.962,1.542,-1.944,.848,.56,.103,paper,e.steel)
  k.add(thin,2.919,1.542,-1.888,.671,.472,.026,ink,e.dark)
  for(let i=0;i<6;i++)k.add(thin,2.917,1.359+i*.067,-1.874,.59,.003,.002,0x397268)
  for(let i=0;i<9;i++)k.add(thin,2.646+i*.067,1.529,-1.874,.003,.344,.002,0x397268)
}

const flask=turned([[0,0],[.056,0],[.065,.005],[.067,.014],[.067,.151],[.064,.157],
  [.047,.171],[.043,.18],[.043,.191],[0,.191]],24)
export function supply(k:Kit,x:number,y:number,index:number){
  const z=-1.724,c=[0x4b9a8f,0x4e83b6,0xde7766][index%3]
  if(index%4===1){
    k.add(flask,x,y,z,1,1,1,0xcaecde,[39,4])
    k.add(stem,x,y+.201,z,.109,.038,.109,c,e.steel)
    k.add(thin,x,y+.09,z+.064,.077,.069,.009,cream,[39,6,index])
  }else{
    k.add(thin,x,y+.109,z,.143,.218,.148,paper,[39,6,index])
    k.add(thin,x,y+.121,z+.075,.141,.029,.006,c)
  }
}

const foot=turned([[0,0],[.134,0],[.149,.006],[.149,.019],[.146,.025],
  [.096,.034],[.061,.041],[.048,.061],[.042,.078],[.042,.168],[0,.168]])
const pull=arc([[-.076,0,0],[-.076,0,.024],[-.061,0,.032],[.061,0,.032],[.076,0,.024],[.076,0,0]],.009)
export function waitingSeat(k:Kit,x:number,colour:number){
  k.add(foot,x,.22,.859,1,1,1,iron,e.steel)
  k.add(stem,x,.389,.859,.177,.036,.177,ink,e.dark)
  k.add(shell,x,.421,.86,.489,.034,.498,0x184651,e.dark)
  k.add(shell,x,.455,.86,.482,.05,.491,colour,m.seat(.482,.491))
  k.add(shaped,x,.636,1.09,.478,.446,.062,colour,m.side(.478,.446))
  k.add(shell,x,.54,1.129,.045,.243,.029,iron,e.steel)
  k.add(thin,x,.426,1.107,.045,.025,.066,iron,e.steel)
  k.add(thin,x,.649,1.109,.045,.027,.065,iron,e.steel)
}

export function clinicCot(k:Kit,colour:number){
  // Full-width base with recessed kick plate, storage on the aisle side.
  const x=-2.61,z=-.574
  k.add(thin,x,.261,z,.635,.082,1.336,ink,e.dark)
  k.add(shell,x,.432,z,.695,.275,1.396,colour,e.steel)
  for(const s of [-1,1]){
    const u=z+s*.34
    k.add(thin,x+.352,.43,u,.022,.216,.648,0x57938e,e.steel)
    k.add(pull,x+.363,.452,u,1,1,1,iron,e.steel,Math.PI/2)
  }
  k.add(thin,x,.572,z,.729,.021,1.42,iron,e.steel)
  k.add(shell,x,.638,z,.742,.111,1.431,paper,m.seat(.742,1.431))
  k.add(pillow,x,.7745,-1.09,.577,.162,.286,cream,m.seat(.577,.286))
  k.add(seam,x,.7745,-1.09,.577,.162,.286,0x72a4ac,m.edge)
  k.add(shell,x,.707,-.184,.726,.027,.581,0x9ccac1,m.seat(.726,.581))
  k.add(shell,x,.722,-.411,.723,.013,.093,0xcfe4dd,m.seat(.723,.093))
  k.add(thin,x,.728,-.389,.714,.003,.008,colour,m.edge)
}
