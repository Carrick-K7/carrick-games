import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { cafeFinish as glaze } from './cafeSurface.ts'
import { finish } from './finishes.ts'
import { Kit, custom } from './kit.ts'
import { pi } from './math.ts'

const maple = 0xdcaa6d, walnut = 0x925036, brass = 0xc38a51, ebony = 0x233a3e
const jade = 0x357869, moss = 0x277064
const side = [-1,1]
const slab = (w:number,h:number,d:number,r:number) => custom(new RoundedBoxGeometry(w,h,d,3,r))
const top = slab(1.21,.073,.622,.024)
const seat = slab(.484,.067,.44,.032)
const pipe = slab(.49,.01,.444,.0048)
const back = slab(.414,.299,.061,.029)
const apron = slab(.485,.049,.457,.016)
const header = slab(.49,.061,.077,.022)

// Keep the existing top at .6755 and sitting plane at .452. The front
// edge, backrest and splayed legs remain inside the walkable footprint.
export function cafeDesk(k:Kit,x:number,z:number) {
  const chair=z-.627
  k.add(top,x,.639,z,1,1,1,maple,glaze.slab)
  k.add('round',x,.598,z,1.17,.021,.583,walnut,finish.top)
  for(const s of side) {
    const tx=x+s*.46
    k.box(x,.559,z+s*.21,.909,.055,.044,walnut,finish.rail)
    k.box(tx,.556,z,.084,.079,.473,ebony,glaze.paint)
    k.rod(tx,.227,z,tx,.553,z,.084,ebony,glaze.paint)
    k.add('round',tx,.233,z,.131,.031,.473,ebony,glaze.paint)
    k.cyl(tx,.274,z,.088,.027,brass,glaze.brass)
    k.cyl(tx,.497,z,.088,.017,brass,glaze.brass)
  }
  k.add(apron,x,.369,chair,1,1,1,walnut,glaze.slab)
  k.add(seat,x,.4185,chair,1,1,1,jade,[glaze.weave,1])
  k.add(pipe,x,.417,chair,1,1,1,0x87b89a,glaze.weave)
  k.add(back,x,.659,chair-.2,1,1,1,moss,[glaze.weave,2],0,-.05)
  k.add(header,x,.841,chair-.211,1,1,1,walnut,glaze.crosspiece)
  for(const s of side) {
    const cx=x+s*.212
    k.rod(cx,.355,chair-.171,cx,.843,chair-.213,.048,walnut,glaze.spindle)
    for(const j of side){
      const foot=chair+j*.191
      k.rod(x+s*.187,.37,chair+j*.154,cx,.227,foot,.042,walnut,glaze.spindle)
      k.cyl(cx,.228,foot,.043,.021,brass,glaze.brass)
    }
    k.add('disc',cx,.839,chair-.171,.018,.009,.018,brass,glaze.brass,0,pi/2)
    k.box(cx,.526,chair-.169,.017,.218,.013,brass,glaze.brass)
  }
  for(let i=-1;i<=1;i++)
    k.ball(x+i*.119,.654,chair-.169,.018,.018,.006,0x226256,glaze.weave)
}

// Small inward returns catch daylight while the street itself remains
// visible. The clear opening and umbrella clearance stay unchanged.
export function cafeWindows(k:Kit,half:number,d:number,h:number) {
  for(const s of side){
    const x=s*(half+.89)*.5,w=half-.89
    k.add('round',x,.444,d-.046,w,.047,.224,maple,finish.top)
    k.box(x,.41,d-.122,w-.037,.033,.046,walnut,finish.rail)
    k.box(x,.483,d-.064,w-.033,.015,.058,brass,glaze.brass)
    k.box(x,h-.708,d-.036,w-.033,.029,.068,maple,finish.rail)
    for(const dx of [.938,half*.615,half-.097]){
      k.box(s*dx,(h-.237)*.5,d-.062,.062,h-1.17,.044,walnut,finish.stile)
      k.box(s*dx,(h-.237)*.5,d-.088,.012,h-1.17,.011,brass,glaze.brass)
    }
    // A low wainscot and a chair rail behind the tables.
    const inner=s*(half-.118)
    k.box(inner,.519,0,.052,.61,d*2-.28,0x22584d,glaze.paint)
    for(let j=-6;j<=6;j++) k.box(inner-s*.033,.52,j*.303,.02,.545,.026,moss,finish.stile)
    for(const y of [.273,.836]) {
      k.box(inner-s*.03,y,0,d*2-.329,.066,.086,walnut,finish.rail,pi/2)
      k.box(inner-s*.075,y+.014,0,d*2-.329,.009,.008,brass,glaze.brass,pi/2)
    }
  }
}
