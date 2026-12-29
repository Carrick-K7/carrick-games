import { type Kit, ink, paper, cream, iron, gold } from './kit.ts'
import { elevation as e } from './facadeSurface.ts'
import { arc, shell, stem, thin, ring, turned } from './civicObjects.ts'
import { curtain } from './reception.ts'
import { furnishing as m } from './houseSurface.ts'
import { cafeFinish } from './cafeSurface.ts'

const steel=0xb6cace, teal=0x367978
const basin=turned([[0,0],[.119,0],[.164,.022],[.19,.083],[.195,.123],[.19,.132],
  [.175,.136],[.161,.129],[.149,.089],[.126,.062],[.075,.043],[0,.041]])
const tap=arc([[0,0,0],[0,.186,0],[0,.257,.052],[0,.261,.116],[0,.23,.159],[0,.199,.162]],.014)
const hook=arc([[0,0,0],[.071,0,0],[.114,-.013,0],[.117,-.067,0],[.083,-.071,0],[.07,-.051,0]],.011)
const tube=arc([[0,0,0],[.014,-.103,.012],[.046,-.316,.146],[.028,-.441,.312],[-.158,-.522,.348]],.006)
const bottle=turned([[0,0],[.084,0],[.094,.019],[.097,.356],[.096,.41],[.091,.431],[.074,.447],[.034,.464],[.033,.491],[0,.491]])
const hose=arc([[0,0,0],[-.071,-.011,0],[-.111,-.047,0],[-.124,-.135,.024],[-.113,-.274,.055]],.014)

export function clinicSink(k:Kit){
  // Keep the side stand between the cot and the counter, leaving the
  // route behind the reception desk unchanged. No new ceiling is needed.
  const x=-1.997,z=-.904
  k.add(thin,x,.257,z,.343,.074,.403,ink,e.dark)
  k.add(thin,x,.52,z,.383,.476,.419,teal,e.steel)
  k.add(thin,x,.507,z+.213,.349,.417,.022,0x7cbcb1,e.steel)
  k.add(thin,x,.642,z+.238,.127,.026,.036,iron,e.steel)
  k.add(thin,x,.763,z,.422,.052,.534,cream,e.stone(.422,.052,.534))
  k.add(basin,x,.789,z+.028,1,1,1,paper,cafeFinish.porcelain)
  k.add(stem,x,.831,z+.028,.054,.005,.054,iron,e.steel)
  k.add(stem,x,.799,z-.203,.074,.021,.074,iron,e.steel)
  k.add(tap,x,.802,z-.203,1,1,1,steel,e.steel)
  k.rod(x,.93,z-.203,x+.082,.958,z-.203,.024,iron,e.steel,stem)
  // The fabric is drawn back at the foot of the bed. A freestanding
  // rail stays up after the wall is cut away.
  const end=-2.961, front=.221, y=1.952
  for(const side of [end,end+.806]){
    k.add(stem,side,.235,front,.127,.03,.127,teal,e.steel)
    k.add(stem,side,1.094,front,.029,1.716,.029,iron,e.steel)
    k.ball(side,y,front,.061,.061,.061,teal,e.steel)
  }
  k.rod(end,y,front,end+.806,y,front,.03,steel,e.steel,stem)
  k.add(curtain,end+.171,1.211,front,.246,1.417,.299,0x71b9b1,m.side(.246,1.417))
  for(let j=0;j<5;j++)k.add(ring,end+.076+j*.047,y-.024,front,.077,.077,.099,iron,e.steel,Math.PI/2)
  k.add(shell,end+.197,1.102,front,.195,.071,.094,cream,m.edge)
}

export function ivPole(k:Kit){
  // Clamped to the bed girder, with no extra feet in the patient aisle.
  const x=3.558,z=-1.35
  k.add(thin,x-.106,.558,z,.281,.134,.109,0x387978,e.steel)
  k.add(stem,x,.916,z,.043,.805,.043,iron,e.steel)
  k.add(stem,x,1.31,z,.076,.058,.076,teal,e.steel)
  k.add(stem,x,1.668,z,.031,.704,.031,steel,e.steel)
  k.add(hook,x,2.013,z,1,1,1,iron,e.steel)
  k.add(hook,x,2.013,z,1,1,1,iron,e.steel,Math.PI)
  k.add(ring,x-.097,1.914,z,.086,.086,.097,teal,e.steel)
  k.add(shell,x-.097,1.749,z,.147,.289,.067,0xc3e6e3,cafeFinish.porcelain)
  k.add(thin,x-.097,1.716,z+.034,.103,.092,.006,paper,[39,6,2])
  k.add(stem,x-.097,1.573,z,.045,.09,.045,teal,e.steel)
  k.add(tube,x-.097,1.536,z,1,1,1,0xa6d3c8,cafeFinish.porcelain)
  k.add(thin,x-.254,1.011,z+.349,.049,.194,.051,teal,e.steel)
  k.add(thin,x-.217,.931,z+.349,.133,.034,.057,iron,e.steel)
}

export function extinguisher(k:Kit){
  const x=1.892,z=-1.699
  k.add(stem,x,.238,z,.239,.036,.239,ink,e.dark)
  k.add(bottle,x,.256,z,1,1,1,0xca3524,e.steel)
  k.add(stem,x,.727,z,.084,.078,.084,ink,e.dark)
  k.add(thin,x+.023,.782,z,.178,.035,.043,0xb34932,e.steel,0,0,.126)
  k.add(thin,x+.056,.759,z,.169,.022,.039,ink,e.dark)
  k.add(stem,x,.486,z,.198,.139,.198,cream,cafeFinish.porcelain)
  k.add(thin,x,.486,z+.099,.089,.089,.008,0x943427,[39,6,1])
  k.rod(x,.683,z+.056,x,.683,z+.094,.073,gold,e.bronze,stem)
  k.rod(x,.683,z+.093,x,.683,z+.104,.056,cream,cafeFinish.dial,stem)
  k.add(hose,x,.742,z,1,1,1,ink,e.dark)
  k.add(stem,x-.113,.41,z+.055,.041,.13,.041,ink,e.dark)
}

export function privacyScreens(k:Kit){
  // Keep the handover opening in the middle of the counter and retain a
  // full line of sight to the radio and the service agent.
  for(const x of [-1.39,.627]){
    for(const z of [-.927,-.701]){
      k.add(stem,x,.868,z,.079,.026,.079,iron,e.steel)
      k.add(stem,x,1.118,z,.03,.516,.03,iron,e.steel)
    }
    k.add(thin,x,1.159,-.814,.025,.384,.223,0x80acbb,e.balustrade(.223,.384))
    k.add(thin,x,1.36,-.814,.042,.028,.246,iron,e.steel)
    for(const s of [-1,1])k.box(x+.014*s,1.147,-.814,.006,.029,.216,cream)
  }
}
