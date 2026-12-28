import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { steam } from './cafeSteam.ts'
import { cafeFinish as glaze } from './cafeSurface.ts'
import { finish } from './finishes.ts'
import * as T from 'three'
import { bar, staffPlatform } from './civicInside.ts'
import shell from './espressoShell.json' with { type: 'json' }
import { Kit, custom, labels, cream, paper, iron, gold } from './kit.ts'
import { clamp, cos, lerp, pi, sin, smooth } from './math.ts'

export type CafeState = {
  stage: 'idle' | 'stock' | 'fetch' | 'prep' | 'cut' | 'plate' | 'brew' | 'serve'
  u: number
  t: number
  stock: number
  seats: number[]
  wet: boolean
  worker?: number
  customer?: number
  sandwich?: boolean
  lot?: number
}

const jade = 0x23665c, fir = 0x164b46, copper = 0xd49051, ochre = 0xffbe4c,
  oak = 0xc38b59, maple = 0xefbb80, coffee = 0x5b321e, china = 0xf5edda, walnut = 0x804832,
  red = 0xda5033, lettuce = 0x79aa3a, mint = 0xb0ddd1, black = 0x283d40
const sides = [-1,1]
const top = .82, board = .862, bx = -1.23, bz = -.993, px = -.701, cx = .142,
  trayX = -1.943, trayZ = -1.003, cabinet = -2.492
const shift = (u:number,a:number,b:number) => smooth((u-a)/(b-a))
// Turn a profile without zero-area faces at the axis. Keep split UV seams
// but normalize all normals after the turn. The working lip is at y=.136.
function lathe(points:number[][],segments=36) {
  const g = new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),segments)
  const ids=g.index!.array, cleaned:number[]=[]
  for(let i=0;i<ids.length;i+=3) {
    const a=ids[i], b=ids[i+1], c=ids[i+2]
    const axial=(j:number)=>points[j%points.length][0]===0?1:0
    if(axial(a)+axial(b)+axial(c)<2) cleaned.push(a,b,c)
  }
  g.setIndex(cleaned)
  g.normalizeNormals()
  return custom(g)
}
const cup = lathe([
  [0,.004],[.041,.004],[.045,.003],[.046,.001],[.048,0],[.054,0],[.056,.001],[.058,.003],
  [.059,.006],[.058,.014],[.061,.018],[.068,.023],[.077,.031],[.085,.042],[.091,.056],
  [.096,.074],[.099,.092],[.101,.107],[.104,.126],[.103,.133],[.101,.1355],[.098,.136],
  [.095,.135],[.094,.132],[.09,.11],[.086,.077],[.08,.057],[.07,.041],[.056,.03],[.041,.024],[0,.022],
],64)
const saucer = lathe([[0,.03],[.21,.03],[.22,0],[.264,0],[.275,.07],[.295,.13],[.36,.19],
  [.465,.578],[.487,.78],[.5,.95],[.493,1],[.471,1],[.455,.935],[.392,.669],[.35,.528],[.272,.476],[0,.466]],56)
const pull = custom(new T.TorusGeometry(.044,.011,14,46,pi*1.21).rotateZ(-.605*pi))
// The upright cup has both ends of its handle seated in the fired wall.
// Flatten the attachment tangents so the top joint stays outside the drink.
const upright = custom(new T.TubeGeometry(new T.CatmullRomCurve3([
  [.0974,.109],[.119,.109],[.143,.098],[.148,.077],[.139,.055],[.113,.0415],[.078,.0415],
].map(([x,y])=>new T.Vector3(x,y,0))),48,.0097,16))
const frill = (()=>{
  const g = new T.SphereGeometry(.5,32,16)
  const p = g.getAttribute('position')
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const ripple=sin(z*19+3*x)+.38*cos(35*z+2*x)
    const edge=(.57+x)**2
    const cup=.173*edge*ripple+.373*z*z
    p.setXYZ(i,x+.046*ripple*edge,.49*y+cup,z+.043*sin(22*x+5*z)*edge)
  }
  g.computeVertexNormals()
  return custom(g)
})()
const tomato = lathe([[0,-.009],[.056,-.009],[.058,-.01],[.061,-.008],[.062,-.005],
  [.062,.006],[.06,.009],[.057,.01],[.056,.009],[0,.009]],40)
const blade = (()=>{
  const s = new T.Shape()
  s.moveTo(.068,.028)
  s.lineTo(.281,.028)
  s.bezierCurveTo(.328,.028,.363,.019,.387,.012)
  s.bezierCurveTo(.368,-.012,.317,-.026,.248,-.027)
  s.lineTo(.076,-.027)
  s.quadraticCurveTo(.067,-.027,.068,-.02)
  s.closePath()
  const g=new T.ExtrudeGeometry(s,{depth:.005,bevelSize:.002,bevelThickness:.002,bevelSegments:3,curveSegments:12})
  g.translate(0,0,-.0025).rotateY(-pi/2)
  return custom(g)
})()
const knob = custom(new T.TorusGeometry(.037,.0056,16,64))
const gaugeFace = custom(new T.CylinderGeometry(.5,.5,1,64).rotateX(pi/2))
const rounded = (w:number,h:number,d:number,r:number) => custom(new RoundedBoxGeometry(w,h,d,3,r))
const cabinetDoor = rounded(.477,.651,.038,.014)
const cabinetPanel = rounded(.383,.551,.019,.008)
const shelf = rounded(1.93,.062,.402,.016)
const coolerRail = rounded(.051,1.427,.423,.016)
const slat = rounded(.047,.379,.031,.012)
const lid = lathe([[0,0],[.092,0],[.098,.003],[.099,.009],[.096,.012],[.096,.025],[.092,.032],[.082,.035],[.051,.035],[.049,.032],[0,.032]])
const hood = rounded(.782,.022,.49,.009)
const cheek = rounded(.059,.483,.453,.023)
const foot = rounded(.755,.056,.509,.022)
const rail = rounded(.019,.006,.344,.0028)
const screen = rounded(.313,.217,.034,.016)
const half = (()=>{
  const s = new T.Shape()
  s.moveTo(0,-.956)
  s.lineTo(0,.956)
  s.quadraticCurveTo(0,1,.053,.947)
  s.lineTo(.924,.08)
  s.quadraticCurveTo(1.01,0,.924,-.08)
  s.lineTo(.053,-.947)
  s.quadraticCurveTo(0,-1,0,-.956)
  return custom(new T.ExtrudeGeometry(s,{depth:.961,bevelEnabled:true,bevelSize:.012,bevelThickness:.019,bevelSegments:2,curveSegments:3})
    .translate(0,0,-.48).rotateX(-pi/2))
})()
const folded = lathe([[0,0],[.012,.08],[.059,.408],[.062,.492],[.047,.512],[0,.525]])
const caddy = lathe([[0,0],[.071,0],[.091,.023],[.103,.14],[.101,.162],[.085,.181],[.085,.195],[.091,.202],[0,.207]])

function pot(k:Kit,x:number,y:number,z:number,c:number) {
  k.add(caddy,x,y,z,1,1,1,c,glaze.porcelain)
  k.add(lid,x,y+.194,z,1,1,1,oak,glaze.slab)
  k.add('disc',x,y+.209,z,.196,.006,.196,copper,glaze.brass)
  k.box(x,y+.109,z+.101,.094,.058,.006,cream)
  k.box(x,y+.114,z+.105,.066,.008,.003,walnut)
  k.box(x,y+.099,z+.105,.046,.005,.003,walnut)
}
function fern(k:Kit,x:number,y:number,z:number) {
  k.cyl(x,y+.096,z,.264,.192,0xbf6749)
  k.cyl(x,y+.18,z,.296,.047,maple)
  k.cyl(x,y+.207,z,.256,.016,coffee)
  for(let i=0;i<13;i++) {
    const a=i*2.4,r=.172-.009*i
    k.rod(x,y+.195,z,x+cos(a)*r,y+.228+.014*i,z-sin(a)*r,.009,0x426637)
    k.add('orb',x+cos(a)*r,y+.228+.014*i,z-sin(a)*r,.33-.01*i,.074,.126,
      [0x438351,0x80a64b,0x5b9c66][i%3],0,a,0,.16+i*.087)
  }
}
function wall(k:Kit) {
  // Patinated rails, stacked mugs, an enamel sign and a tiled backsplash.
  k.box(-.06,1.13,-2.07,5.73,1.795,.059,fir)
  k.box(.348,.97,-2.037,4.911,1.133,.033,0x6f9687)
  for(let j=0;j<7;j++) for(let i=0;i<15;i++)
    k.box(-1.933+i*.327,.493+j*.159,-2.029,.32,.152,.033,[0x95b7a6,0xa6c7b6,0xaccab5][(i+2*j*j)%3],[glaze.tile,1.91*i+5.21*j])
  k.add('round',-.47,1.86,-2.006,2.32,.607,.095,copper,glaze.brass)
  k.box(-.47,1.86,-1.95,2.269,.547,.04,jade,glaze.paint)
  // Negative width marks the indoor fascia. Street signs keep their own lighting.
  k.add('plane',-.47,1.86,-1.928,2.17,.519,1,jade,[5,labels.indexOf('海风咖啡'),labels.length,-1])
  for(const s of sides) {
    k.ball(-.47+1.062*s,1.86,-1.92,.04,.04,.023,gold,[9,1])
    k.box(-.47+.946*s,2.257,-2,.036,.207,.064,copper)
  }
  for(const y of [1.433,1.927]) {
    k.add(shelf,1.8,y,-1.871,1,1,1,oak,glaze.slab)
    k.box(1.8,y-.009,-1.671,1.88,.009,.005,copper,glaze.brass)
    for(const side of sides) {
      const x=1.8+side*.78
      k.box(x,y-.149,-1.989,.047,.235,.04,fir,glaze.paint)
      k.rod(x,y-.234,-1.983,x,y-.032,-1.714,.023,copper,glaze.brass)
      k.ball(x,y-.254,-1.967,.016,.016,.009,iron,glaze.nickel)
    }
    k.box(1.8,y-.035,-1.725,1.83,.022,.034,0xffc887,[9,1])
    for(let i=0;i<6;i++) {
      const x=1.071+i*.291
      if(i===5 && y>1.8) fern(k,x,y+.034,-1.843)
      else if(y>1.8 || i%3===0) pot(k,x,y+.032,-1.819,[jade,copper,0xb85f46,china][i%4])
      else for(let j=0;j<2;j++) {
        k.add(cup,x,y+.035+j*.116,-1.794,.89,.91,.89,j?china:mint,glaze.cup)
        k.add(upright,x,y+.035+j*.116,-1.794,.89,.91,.89,j?china:mint,glaze.porcelain)
      }
    }
  }
  // Back bar, narrow enough to keep the passage to the till open.
  k.add('round',1.81,.599,-1.874,2.15,.731,.389,jade,glaze.paint)
  k.add('round',1.81,.976,-1.874,2.19,.048,.412,maple,finish.top)
  k.box(1.81,.241,-1.679,2.069,.046,.056,0x183e38,finish.rail)
  for(let i=0;i<4;i++) {
    const x=1.043+i*.512
    k.add(cabinetDoor,x,.598,-1.673,1,1,1,0x2f7062,glaze.paint)
    k.box(x,.597,-1.653,.416,.587,.009,fir,glaze.paint)
    k.add(cabinetPanel,x,.597,-1.651,1,1,1,jade,glaze.spindle)
    const dir=i%2?-1:1
    for(const y of [.439,.752]) k.cyl(x-dir*.24,y,-1.659,.019,.067,copper,glaze.brass)
    k.rod(x+dir*.126,.791,-1.648,x+dir*.126,.791,-1.612,.027,copper,glaze.brass)
    k.ball(x+dir*.126,.791,-1.611,.053,.052,.031,gold,glaze.brass)
  }
  for(let i=0;i<4;i++) pot(k,1.039+i*.271,1.001,-1.86,[china,jade,china,copper][i])
  fern(k,2.462,1,-1.819)
}
function refrigerator(k:Kit) {
  k.add('round',cabinet,.926,-2.041,.844,1.424,.073,iron)
  k.box(cabinet,.904,-1.998,.755,1.297,.029,0x8dafad)
  for(const s of sides) {
    k.add(coolerRail,cabinet+s*.397,.934,-1.859,1,1,1,0xd9e3dc,glaze.paint)
    k.box(cabinet+s*.367,.889,-1.638,.016,1.072,.022,0x2d534f,glaze.paint)
    k.box(cabinet+s*.388,.889,-1.646,.019,1.068,.021,iron,glaze.brushed)
    k.box(cabinet+s*.347,.932,-1.968,.023,1.26,.023,0xffecc5,[9,1])
  }
  for(const h of [.346,.591,.833,1.133,1.395]) {
    k.box(cabinet,h,-1.831,.749,.023,.341,china)
    k.box(cabinet,h,-1.656,.751,.028,.016,iron,glaze.brushed)
  }
  k.add('round',cabinet,.281,-1.863,.855,.136,.445,jade,glaze.paint)
  k.add('round',cabinet,1.532,-1.863,.855,.279,.445,jade,glaze.paint)
  k.box(cabinet,1.401,-1.668,.709,.022,.048,0xe0ffff,[10,2])
  k.box(cabinet,1.546,-1.63,.338,.117,.035,black,glaze.paint)
  for(const j of sides) k.add('disc',cabinet+.143*j,1.546,-1.611,.013,.006,.013,copper,glaze.brass,0,pi/2)
  k.box(cabinet,1.664,-1.638,.78,.011,.011,copper,glaze.brass)
  for(let i=0;i<3;i++) k.box(cabinet-.085+i*.086,1.546,-1.61,.052,.022,.011,mint,[9,1])
  for(let i=0;i<4;i++) k.box(cabinet+.234+i*.032,1.546,-1.63,.015,.095,.018,black)
  for(const s of sides) k.box(cabinet+s*.32,.278,-1.633,.107,.036,.012,black)
}
// Authored offline in tools/espresso_shell.py. One shared mesh across the
// street view and the cutaway, with the same mounting points as the old case.
const enamelCase = custom(
  new T.BufferGeometry()
    .setAttribute('position', new T.Float32BufferAttribute(shell.position, 3))
    .setAttribute('normal', new T.Int16BufferAttribute(shell.normal, 3, true))
    .setIndex(shell.index),
)
function espresso(k:Kit, lot?: number) {
  // A rolled drip tray with a dark well, a copper return and removable rails.
  k.add(foot,.205,top+.028,-.932,1,1,1,black,glaze.paint)
  k.add('round',.205,top+.054,-.969,.639,.006,.365,0x17262c)
  k.box(.205,top+.034,-.677,.656,.008,.003,copper,glaze.brass)
  for(const s of sides) {
    k.add(cheek,.205+s*.342,top+.267,-.925,1,1,1,jade,glaze.paint)
    k.box(.205+s*.342,top+.213,-.697,.017,.268,.005,0x469083,glaze.paint)
    k.box(.205+s*.342,top+.09,-.694,.022,.025,.004,copper,glaze.brass)
  }
  k.add(lot === 19 ? enamelCase : 'round',.205,top+.446,-.929,.777,.176,.488,china,lot===19?glaze.case:glaze.paint)
  k.add(hood,.205,top+.538,-.929,1,1,1,copper,glaze.brass)
  for(let i=0;i<15;i++) k.add(rail,-.076+i*.04,top+.059,-.977,1,1,1,0x94abaf,glaze.brushed)
  for(const s of sides) k.box(.205,.878,-.977+.174*s,.606,.006,.006,0xc5d0cd,glaze.nickel)
  for(const x of [cx,.372]) {
    // The sealing ring and brass union surround the actual spout.
    k.add('disc',x,top+.329,bz,.122,.071,.122,black,glaze.paint)
    k.add('disc',x,top+.305,bz,.127,.017,.127,iron,glaze.brushed)
    k.add('disc',x,top+.294,bz,.105,.007,.105,0x344852,glaze.nickel)
    k.cyl(x,top+.286,bz,.027,.036,copper,glaze.brass)
    k.cyl(x,top+.273,bz,.032,.006,0x93603d,glaze.brass)
    k.rod(x,top+.333,bz,x+.078,top+.333,bz-.146,.019,iron,glaze.nickel)
    k.rod(x+.073,top+.333,bz-.14,x+.111,top+.329,bz-.228,.042,walnut,glaze.spindle)
    // Dial and pointer share the original mounting plane. Recess the scale
    // behind the needle and fasten it with a two-tone centre pin.
    const y=top+.438
    k.add(knob,x,y,-.681,1,1,1,copper,glaze.brass)
    k.add(gaugeFace,x,y,-.681,.068,.068,.009,0x1a373d,glaze.dial)
    const angle=x===cx?.596:-.41
    k.rod(x-.006*sin(angle),y-.006*cos(angle),-.674,x+.025*sin(angle),y+.025*cos(angle),-.674,.0038,cream,glaze.porcelain)
    k.ball(x,y,-.671,.012,.012,.004,copper,glaze.brass)
    k.ball(x,y,-.669,.004,.004,.002,0x533523)
    k.add(gaugeFace,x+.06,top+.444,-.682,.031,.031,.008,0x795235,glaze.brass)
    k.ball(x+.06,top+.444,-.678,.022,.022,.015,mint,[9,1])
  }
  for(let i=0;i<3;i++) {
    const x=.001+.209*i
    const color=i===1?mint:china
    // The turned lip touches the copper tray. The handle leans against
    // both attachment pads, including in the illustrated cutaway.
    k.add(cup,x,top+.549+.136*.845,-.967,.847,.845,.847,color,glaze.cup,0,0,pi)
    k.add(pull,x+.084,top+.604,-.967,.762,.746,.746,color,glaze.porcelain,0,0,.28)
  }
  k.add('round',.812,.834,-.885,.197,.027,.114,black,glaze.paint)
  k.box(.812,.929,-.885,.063,.206,.071,black,glaze.paint)
  k.add(screen,.812,1.045,-.877,1,1,1,jade,glaze.paint,0,-.236)
  k.add('b',.812,1.043,-.857,.27,.177,.008,0x193638,glaze.brass,0,-.236)
  k.add('b',.812,1.046,-.851,.248,.151,.005,black,[glaze.display,1],0,-.236)
}
export function cafeArt(k:Kit,rear=true,section=false,lot?: number) {
  // All coordinates are room-local, preserved across the 3D and cutaway renderers.
  if(rear) wall(k)
  refrigerator(k)
  staffPlatform(k, bar, walnut)
  k.add('round',-.916,.476,-.88,3.78,.526,.531,jade)
  k.add('round',-.916,.743,-.88,3.901,.051,.613,walnut)
  // Local X in the horizontal plane. Zero is reserved for bare wood.
  const axis = k.base.elements
  k.add('round',-.916,.794,-.88,3.943,.052,.637,0xffe0b4,lot === 19 ? [53, .42, axis[0], axis[2]] : 0)
  for(let i=0;i<39;i++) {
    const x=-2.732+i*.095
    k.add(slat,x,.487,-.606,1,1,1,i%3?0x327e70:0x418775,glaze.paint)
  }
  k.box(-.913,.694,-.591,3.691,.022,.023,copper,glaze.brass)
  k.box(-.913,.298,-.595,3.697,.027,.021,copper,glaze.brass)
  k.add('round',bx,.841,bz,.618,.042,.397,oak,finish.top)
  k.add('round',bx,.858,bz,.595,.008,.381,maple,finish.top)
  for(let i=-4;i<=4;i++) k.box(bx,board+.0006,bz+i*.041,.559,.001,.002,0xd29d63)
  for(const x of [-2.62,-2.368]) {
    k.cyl(x,.917,-.702,.202,.19,x< -2.5?jade:cream,glaze.porcelain)
    k.cyl(x,1.011,-.702,.187,.012,coffee)
    for(let i=0;i<5;i++) k.add('b',x+(i-2)*.026,1.079,-.722,.013,.235,.025,i%2?copper:iron,glaze.brushed,0,0,(2-i)*.112)
  }
  espresso(k,lot)
  if(!section) for(const x of [-2.35,-.528,.81]) {
    k.cyl(x,2.283,-.84,.014,.5,black)
    k.add('cone',x,2.04,-.84,.368,.177,.368,jade,glaze.paint)
    k.cyl(x,1.967,-.84,.339,.026,copper,glaze.brass)
    k.ball(x,1.946,-.84,.214,.083,.214,0xffd497,[10,1])
  }
  // Leave space on the tables for whichever breakfast the simulation assigns.
  for(const tx of [-1.77,1.77]) {
    k.add('round',tx,.677,1.35,1.091,.005,.487,0xd09c6b)
    k.add('round',tx,.683,1.35,1.059,.007,.457,china,[glaze.weave,3,1.059,.457])
    for(const s of sides) k.box(tx+.47*s,.6875,1.35,.009,.002,.412,0xc87753)
    k.box(tx+.394,.693,1.351,.093,.015,.282,0x91beac,[glaze.weave,3,.093,.282])
    k.rod(tx+.397,.715,1.241,tx+.397,.715,1.389,.012,iron,glaze.nickel)
    k.ball(tx+.397,.716,1.419,.049,.009,.083,iron,glaze.nickel)
  }
  for(const s of sides) k.cyl(.919+s*.118,.425,1.82,.022,.387,copper,glaze.brass)
  k.add('ring',.919,.614,1.82,.292,.292,1.2,jade,glaze.paint,0,pi/2)
  k.add('disc',.919,.249,1.82,.304,.059,.304,jade,glaze.paint)
  k.add('disc',.919,.279,1.82,.27,.004,.27,black,glaze.paint)
  for(const y of [.268,.571]) k.add('ring',.919,y,1.82,.294,.294,.812,copper,glaze.brass,0,pi/2)
}

// The sandwich is prepared as two matching halves. The knife runs down their
// common diagonal, so the bread, greens, egg, cheese and tomato separate together.
function layer(k:Kit,x:number,y:number,z:number,index:number,gap=0) {
  for(const s of sides) {
    const a = s>0 ? 0 : pi
    const r = x+s*gap
    const slice = (h:number,size:number,t:number,c:number,fx:number|number[]=0) => k.add(half,r,y+h,z,size,t,size,c,fx,a)
    if(index===0 || index===4) {
      slice(.016,.166,.032,0xc7803e,[glaze.crumb,1,s])
      slice(.017,.153,.035,0xffdfa2,[glaze.crumb,index===4?2:0,s])
      k.box(r+s*.001,y+.016,z,.003,.022,.298,0xffedbb,[glaze.crumb,3,s])
      if(index===4) {
        for(let j=-2;j<=2;j++) {
          k.ball(r+s*(.111-.029*Math.abs(j)),y+.037,z+j*.041+.011,.014,.003,.007,cream)
        }
      }
    } else if(index===1) {
      slice(.012,.157,.018,0x689133)
      for(let j=-3;j<=3;j++) {
        const d=.138-Math.abs(j)*.038, angle=a+j*.243
        k.add(frill,r+s*d,y+.013,z+.04*j,.083,.023,.068,j%2?lettuce:0xa2c948,0,angle,sin(2.4*j)*.179,.071*s)
        if(j%2===0) k.rod(r+s*d,y+.018,z+.04*j,r+s*(d+.031),y+.022,z+.04*j-.023*j*.22,.0027,0xd0df65)
      }
    } else if(index===2) {
      slice(.011,.141,.018,0xbb432a)
      for(const j of sides){
        const ox=r+s*.068,oz=z+.061*j
        k.add(tomato,ox,y+.011,oz,1,1,1,0xde4729,glaze.paint)
        k.cyl(ox,y+.02,oz,.104,.003,0xf57343)
        for(let i=0;i<6;i++) {
          const phi=i*pi/3
          k.add('orb',ox+.036*cos(phi),y+.022,oz-.036*sin(phi),.014,.002,.006,0xffc268,0,phi)
        }
      }
    } else {
      slice(.009,.166,.016,ochre)
      slice(.023,.158,.014,0xfff5c9)
      k.ball(r+s*.054,y+.031,z,.096,.016,.11,0xffb524)
    }
  }
}
const levels = [0,.035,.062,.084,.117]
function sandwich(k:Kit,x:number,y:number,z:number,gap:number) {
  levels.forEach((h,i)=>layer(k,x,y+h,z,i,gap))
}
function mug(k:Kit,x:number,y:number,z:number,t:number,fill:number,foam:number) {
  k.add(cup,x,y,z,1,1,1,china,glaze.cup)
  k.add(upright,x,y,z,1,1,1,china,glaze.porcelain)
  k.add('disc',x,y+.012,z,.119,.005,.119,copper,glaze.brass)
  if(fill<=.01) return
  const h=.025+.098*fill
  // The inside of the turned wall is narrower at the heel. A disk of
  // constant diameter would emerge through the body during the first pour.
  const diameter=2*(h<.03?.041+(h-.024)*2.5:h<.041?.056+(h-.03)*1.273:
    h<.057?.07+(h-.041)*.625:h<.077?.08+(h-.057)*.3:h<.11?.086+(h-.077)*.1212:.09+(h-.11)*.1818)
  k.add('disc',x,y+h-.001,z,diameter+.0006,.002,diameter+.0006,coffee,[glaze.coffee,foam])
  if(foam>.81) k.add(steam,x,y+h,z,.172,.176,1,0xfff4df,[glaze.steam,t,shift(foam,.81,1)])
}
function meal(k:Kit,tx:number,t:number) {
  const x=tx+.096,z=1.346
  k.add('disc',x+.009,.688,z+.01,.431,.003,.427,0xc4a27b)
  k.add(saucer,x,.689,z,.421,.034,.421,0x227468,glaze.porcelain)
  k.add(saucer,x,.694,z,.403,.031,.403,china,glaze.porcelain)
  sandwich(k,x,.712,z,.033)
  k.add(saucer,tx-.296,.69,z,.31,.026,.31,0x337568,glaze.porcelain)
  mug(k,tx-.311,.703,z,t,1,1)
}
function foldedUmbrellas(k:Kit) {
  for(let i=0;i<3;i++) {
    const x=.919+.069*cos(i*2.1), z=1.819+.066*sin(i*2.1)
    k.add(folded,x,.29,z,1,1,1,[ochre,jade,red][i])
    k.cyl(x,.922,z,.015,.236,walnut)
    k.cyl(x,.553,z,.096,.037,[jade,china,china][i])
    k.add(pull,x+.045,1.038,z,1,1,1,walnut,0,0,0,pi/2)
    for(let j=0;j<6;j++) k.rod(x,.355,z,x+.062*cos(j*pi/3),.773,z+.062*sin(j*pi/3),.006,china)
  }
}
function cooler(k:Kit,state:CafeState,door:number) {
  // A rolling night blind clears the operator's hands, even on the narrow aisle.
  const h=.752*(1-door)
  if(h>.006) {
    k.add('round',cabinet,1.373-h/2,-1.631,.722,h,.018,0xa2c8c3,glaze.paint)
    for(let j=0;j<10;j++) k.box(cabinet,1.371-h*(.05+j*.1),-1.614,.694,.007,.013,0x83b2ad,glaze.brushed)
    k.box(cabinet,1.375-h,-1.608,.368,.022,.043,iron,glaze.nickel)
  }
  for(let i=0;i<Math.min(6,state.stock);i++) {
    const x=cabinet+(i%3-1)*.241, y=i<3?.364:.608
    k.add('round',x,y+.049,-1.813,.22,.097,.236,[jade,0xba6744,copper][i%3])
    k.box(x,y+.072,-1.691,.122,.035,.013,cream)
    for(let j=0;j<3;j++) k.ball(x+(j-1)*.069,y+.123,-1.793,.095,.088,.105,[lettuce,red,ochre][i%3])
  }
  for(let i=0;i<4;i++) {
    const x=cabinet+.172*(i-1.5)
    k.cyl(x,1.234,-1.816,.115,.169,paper)
    k.ball(x,1.316,-1.816,.116,.061,.116,paper)
    k.cyl(x,1.355,-1.816,.069,.043,i%2?red:jade)
    k.cyl(x,1.24,-1.816,.117,.072,i%2?0xf09f73:mint)
  }
}
function tray(k:Kit,x:number,y:number,z:number,angle:number,packed:boolean) {
  k.add('round',x,y+.017,z,.411,.034,.338,iron,0,angle)
  k.add('round',x,y+.027,z,.4,.024,.33,cream,0,angle)
  if(packed) for(let j=0;j<5;j++) layer(k,x,y+.038+levels[j],z,4-j)
}
function knife(k:Kit,x:number,y:number,z:number,tilt:number) {
  const roll=tilt*pi*.5
  k.rod(x,y,z-.081,x,y,z+.073,.032,walnut,glaze.spindle)
  for(const dz of [-.05,-.016,.023]) k.ball(x+.015*cos(roll),y+.015*sin(roll),z+dz,.006,.006,.006,gold)
  k.rod(x,y,z+.05,x,y,z+.072,.037,iron,glaze.nickel)
  k.add(blade,x,y,z,1,1,1,0xd0dce1,glaze.brushed,0,0,roll)
  k.add('b',x+.027*sin(roll),y-.027*cos(roll),z+.167,.004,.003,.178,paper,glaze.nickel,0,0,roll)
}
type Target={x:number;y:number;z:number;cup?:number}
type Hands = [Target,Target]
export type CafeHands = Hands
const point=(x:number,y:number,z:number):Target=>({x,y,z})
const toward=(a:Target,b:Target,f:number)=>point(lerp(a.x,b.x,f),lerp(a.y,b.y,f),lerp(a.z,b.z,f))
const home=-.39, forward=-pi/2
function choreography(s:CafeState,k?:Kit) {
  const {stage,t}=s, u=clamp(s.u)
  const v=(a:number,b:number)=>shift(u,a,b)
  let x=home,z=-1.385,a=forward
  const y=.291
  let grip:Hands|undefined,hold=0
  const phase=['idle','stock','fetch','prep','cut','plate','brew','serve'].indexOf(stage)
  const transfer=stage==='stock'||stage==='fetch'
  let door=0
  const gripAt = (p:Target,w:number,angle=0):Hands => [
    point(p.x-w*cos(angle),p.y,p.z+w*sin(angle)),point(p.x+w*cos(angle),p.y,p.z-w*sin(angle))
  ]
  if(transfer) {
    const load=stage==='stock'
    const q=load ? 1-u : u
    const f=(lo:number,hi:number)=>shift(q,lo,hi)
    const arrive=f(.03,.39),turn=f(.536,.907),lift=f(.433,.571)-f(.866,.979)
    x=lerp(home,-2.453,arrive)+.51*shift(turn,0,.84)
    z-=.014*arrive*(1-turn)
    a=forward-pi*(arrive-turn)
    const theta=pi*(1-turn)
    const p=point(x-.381*sin(theta),lerp(.847,top,turn)+.08*lift,z+.382*cos(theta))
    if(q<.433) {p.x=-2.453;p.z=-1.781}
    if(q>.914) {p.x=trayX;p.z=trayZ}
    door=f(.217,.407)-f(.699,.939)
    hold=f(.32,.438)-f(.958,1)
    grip=gripAt(point(p.x,p.y+.044,p.z),.208,theta)
    if(k) tray(k,p.x,p.y,p.z,theta,true)
  }
  if(k) {
    cooler(k,s,door)
    if(!transfer && s.stock>0) tray(k,-2.453,.847,-1.781,0,true)
  }
  const prep=stage==='prep',cut=stage==='cut',plate=stage==='plate',brew=stage==='brew',serve=stage==='serve'
  if(prep) {
    const slide=v(0,.136)
    x=lerp(trayX,-1.475,slide)+.245*v(.913,1)
    const tx=trayX+.159*slide
    if(k) tray(k,tx,top,trayZ,0,false)
    const idx=clamp((u-.138)*5/.776,0,4.99999)
    const pass=Math.floor(idx),part=idx-pass,move=shift(part,.144,.831)
    const ox=lerp(tx,bx,move),oy=lerp(top+.038+levels[4-pass],board+levels[pass],move)+.097*sin(move*pi)
    if(k) for(let i=0;i<5;i++) {
      if(i<pass) layer(k,bx,board+levels[i],bz,i)
      else if(i===pass) layer(k,ox,oy,bz,i)
      else layer(k,tx,top+.038+levels[4-i],trayZ,i)
    }
    const reach=shift(part,.004,.144)-shift(part,.845,.998)
    const workingHand=toward(point(tx+.127,1.067,-1.117),point(ox-.064,oy+.053,bz-.048),reach)
    grip=[workingHand,point(bx+.118,.934+levels[pass],bz-.089)]
    hold=v(.066,.157)-v(.912,.993)
  } else if(k && phase>3 && s.sandwich) tray(k,trayX+.159,top,trayZ,0,false)
  const knifeHome=point(-.874,.842,-1.075)
  let blade=knifeHome, tilt=1
  if(cut) {
    x=bx
    const carry=v(.106,.328)-v(.763,.955)
    const draw=clamp((u-.322)/.446)
    const down=v(.345,.706)-v(.721,.813)
    blade=toward(knifeHome,point(bx,1.079,-1.178),carry)
    blade.z+=.043*sin(draw*pi*6)
    blade.y-=.185*down
    tilt=1-carry
    hold=v(0,.104)-v(.95,1)
    grip=[point(bx-.109,board+.158,bz-.037),blade]
  }
  if(k) knife(k,blade.x,blade.y,blade.z,tilt)
  const slide=serve?v(.686,.928):0
  const trayBase=top+.027, mealZ=bz+.225*slide
  if(k) {
    k.add('round',-.532,top+.012,mealZ,.766,.026,.417,walnut,finish.top)
    k.add('round',-.532,top+.024,mealZ,.745,.007,.406,maple,[glaze.tray,serve?v(.475,.558):0])
    k.add(saucer,px,trayBase,mealZ,.406,.034,.406,jade,glaze.porcelain)
    k.add(saucer,px,trayBase+.003,mealZ,.387,.033,.387,china,glaze.porcelain)
  }
  if(cut) {
    if(k) sandwich(k,bx,board,bz,.013*v(.669,.84))
  } else if(phase>=5 && s.sandwich) {
    const go=plate?v(.163,.838):1
    const ox=lerp(bx,px,go),oy=lerp(board,trayBase+.02,go)+.097*sin(pi*go)
    if(plate) {
      x=ox
      grip=gripAt(point(ox,oy+.087,mealZ),.171)
      hold=v(0,.173)-v(.839,1)
    }
    if(k) sandwich(k,ox,oy,mealZ,.013+.017*go)
  }
  if(brew) {
    z-=.103*v(0,.085)
    x=lerp(px,cx,v(.014,.245))
    grip=[point(cx-.148,.953,-1.057),point(cx+.116,1.145,-1.137+.051*sin(pi*v(.206,.657)))]
    hold=v(.198,.313)-v(.82,.986)
  }
  const pour=brew?v(.338,.779):serve?1:0,foam=brew?v(.653,.953):serve?1:0
  // Withdraw through the back, carry around the left column, then
  // lower the cup on the serving tray. Keep the actor behind the cup.
  const pullBack=serve?v(.065,.208)-v(.426,.554):0
  const carry=serve?v(.183,.454):0
  const cupX=lerp(cx,-.343,carry), cupZ=mealZ-.297*pullBack
  const cupY=lerp(top+.062,trayBase+.0005,carry)+.039*pullBack
  if(serve) {
    z-=.103*(1-v(.92,1))+.086*pullBack
    x=cupX-.094*v(.497,.722)+.023*slide
    const setDown=v(.513,.687)
    const left=toward(point(cupX-.151,cupY+.076,cupZ-.053),point(-.696,.874,mealZ-.204),setDown)
    const right=toward(point(cupX+.119,cupY+.072,cupZ-.115),point(-.283,.874,mealZ-.204),setDown)
    grip=[left,right]
    hold=v(0,.082)-v(.951,1)
  }
  if(k) {
    mug(k,cupX,cupY,cupZ,t,pour,foam)
    if(brew && pour>0 && pour<1) k.rod(cx,top+.274,bz,cx,cupY+.024+.098*pour,bz,.012,foam>0?china:coffee)
    for(const seat of s.seats) if(seat===0||seat===1) meal(k,seat?1.77:-1.77,t)
    if(s.wet) foldedUmbrellas(k)
  }
  const local=(side:number):Target => {
    const base=point(.218,.594+.009*sin(t*2+side),side*.172)
    if(!grip||!hold) return base
    const hand=grip[side>0?0:1],dx=hand.x-x,dz=hand.z-z
    const contact=toward(base,point(dx*cos(a)-dz*sin(a),hand.y-y,dx*sin(a)+dz*cos(a)),hold)
    if(serve)contact.cup=hold*(1-v(.513,.687))
    return contact
  }
  const hands:Hands=[local(-1),local(1)]
  return {x,y,z,a,hands}
}
export function cafePose(state:CafeState) {return choreography(state)}
// Both views use the very same tray edge. The customer faces -Z at the
// pickup mark. During the last slide the two hands meet the front lip.
export function cafeHands(s:CafeState|undefined, id:number):CafeHands|undefined {
  if(!s)return
  if(id===s.worker)return cafePose(s).hands
  if(id!==s.customer || s.stage!=='serve')return
  const reach=shift(s.u,.52,.88)
  const edge=bz+.225*shift(s.u,.686,.928)+.207
  return [-1,1].map(side=>toward(point(.18,.435,side*.172),
    point(-.26-edge,top+.024-.224,side*.228),reach)) as CafeHands
}
export function cafeMotion(k:Kit,state:CafeState) {choreography(state,k)}
// The resident renderer already owns the head, torso, apron and gait. Only replace
// its default arm swing when this resident is the one operating the work station.
export function cafeArm(k:Kit,hands:Hands,s:number,skin:number,cloth:number) {
  const p=hands[s<0?0:1],height=Math.hypot(k.base.elements[0],k.base.elements[1],k.base.elements[2])
  // Fingertips scale with the resident, the ceramic wall does not.
  // Move the wrist along each contact normal as the grip closes.
  const offset=(p.cup??0)*(height-(s<0?1.035:1.017))
  const hand=new T.Vector3(p.x-offset*(s<0?.052:.015),p.y,p.z+offset*(s<0?-.045:.061)).multiplyScalar(1/height)
  const shoulder=new T.Vector3(0,.606,s*.148)
  const reach=hand.clone().sub(shoulder),len=reach.length()
  const axis=reach.normalize(),bend=new T.Vector3(-.14,-1,s*.58)
  bend.addScaledVector(axis,-bend.dot(axis)).normalize()
  const elbow=shoulder.clone().lerp(hand,.497).addScaledVector(bend,Math.sqrt(Math.max(.0002,.052-len*len*.25)))
  // Preserve the counter edge when the torso leans into a long reach.
  if(elbow.x>.15) elbow.y=Math.max(elbow.y,.578/height)
  const cuff=elbow.clone().lerp(hand,.446)
  const segment=(a:T.Vector3,b:T.Vector3,d:number,c:number) => k.rod(a.x,a.y,a.z,b.x,b.y,b.z,d,c)
  k.ball(shoulder.x,shoulder.y,shoulder.z,.125,.123,.125,cloth)
  segment(shoulder,elbow,.114,cloth)
  k.ball(elbow.x,elbow.y,elbow.z,.111,.109,.111,cloth)
  segment(elbow,cuff,.104,cloth)
  segment(cuff.clone().lerp(elbow,.27),cuff,.11,china)
  segment(cuff,hand,.078,skin)
  k.ball(hand.x,hand.y,hand.z,.103,.087,.093,skin,12)
  k.ball(hand.x+.023,hand.y+.022,hand.z-.033*s,.058,.045,.042,skin,12)
}
