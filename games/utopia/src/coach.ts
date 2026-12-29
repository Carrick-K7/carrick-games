import * as T from 'three'
import { custom, type Kit, ink, paper, cream, gold } from './kit.ts'
import { pi } from './math.ts'
import { transitPane } from './transitGlass.ts'

const silver=0xb8cbcc, rubber=0x192e3e, smoke=0x32637a
function frame(name:string,w:number,h:number,y:number,opening:number,height:number,d:number,r:number){
  const panel=new T.Shape()
  panel.moveTo(-w*.5,-h*.5).lineTo(w*.5,-h*.5).lineTo(w*.5,h*.5).lineTo(-w*.5,h*.5).closePath()
  const hole=new T.Path()
  const a=opening*.5, b=y-height*.5,t=y+height*.5
  hole.moveTo(-a+r,b).lineTo(a-r,b).quadraticCurveTo(a,b,a,b+r)
    .lineTo(a,t-r).quadraticCurveTo(a,t,a-r,t)
    .lineTo(-a+r,t).quadraticCurveTo(-a,t,-a,t-r)
    .lineTo(-a,b+r).quadraticCurveTo(-a,b,-a+r,b)
  panel.holes.push(hole)
  const shell=new T.ExtrudeGeometry(panel,{depth:d,curveSegments:4,bevelEnabled:false}).translate(0,0,-d*.5)
  shell.name=name
  return custom(shell)
}

// Recesses are genuine openings in the wall. The narrow lip on both faces
// hides the edge of the pane at oblique angles. Dimensions include the sliding clearance.
const leaf=frame('sliding leaf',.306,1.143,.212,.241,.582,.02,.043)
const seal=frame('door seal',.265,.607,0,.214,.537,.034,.032)
const longBay=frame('centre window',1.122,1.158,.255,1.033,.589,.065,.061)
const sideBay=frame('end window',.755,1.158,.255,.666,.589,.065,.061)
const longSeal=frame('centre reveal',1.06,.619,0,.994,.551,.087,.049)
const sideSeal=frame('end reveal',.691,.619,0,.627,.551,.087,.049)
export function coachLeaf(k:Kit,x:number,s:number){
  const a=s<0?pi:0
  k.add(leaf,x,.991,1.024*s,1,1,1,silver,49,a)
  k.add(seal,x,1.203,1.029*s,1,1,1,rubber,50,a)
  k.add(transitPane,x,1.203,1.031*s,.234,.558,1,smoke,0,a)
}

function benchShell(){
  // Transverse section of the folded shell, from the returned lip at the
  // front to the rolled head of the backrest. Extrude along the coach.
  const shape=new T.Shape()
  shape.moveTo(.573,.637).quadraticCurveTo(.55,.625,.556,.59)
    .lineTo(.578,.552).lineTo(.598,.565).lineTo(.588,.594)
    .lineTo(.785,.587).quadraticCurveTo(.863,.594,.871,.672)
    .lineTo(.907,.87).quadraticCurveTo(.908,.91,.873,.912)
    .lineTo(.859,.903).lineTo(.827,.683).quadraticCurveTo(.812,.63,.762,.629)
    .lineTo(.614,.634).closePath()
  const g=new T.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,curveSegments:5})
    .translate(0,0,-.5).rotateY(-pi/2)
  g.name='moulded bench'
  return custom(g)
}
const bench=benchShell()
const loop=new T.Shape()
loop.moveTo(-.044,-.021).lineTo(.044,-.021).quadraticCurveTo(.072,-.021,.052,.009)
  .lineTo(.013,.067).lineTo(-.013,.067).lineTo(-.052,.009)
  .quadraticCurveTo(-.072,-.021,-.044,-.021)
loop.holes.push(new T.Path([new T.Vector2(-.041,-.005),new T.Vector2(.041,-.005),new T.Vector2(0,.048)]))
const grip=custom(new T.ExtrudeGeometry(loop,{depth:.018,bevelEnabled:false,curveSegments:4}).translate(0,0,-.009))

export function passengerSpace(k:Kit,color:number){
  k.box(0,.405,0,4.021,.03,1.923,0x627278,50)
  k.box(0,1.547,0,3.978,.035,1.894,cream)
  for(const s of [-1,1]){
    const a=s<0?pi:0
    k.add('round',2.004*s,.979,0,.226,1.17,1.941,paper,48)
    k.box(1.886*s,.983,0,.036,1.114,1.417,0x415762,50)
    k.box(1.862*s,1.199,0,.021,.501,.987,0x243946,52)
    k.box(1.858*s,.738,0,.036,.034,1.293,silver,49)
    k.box(0,1.525,.613*s,3.823,.034,.091,0xffedc5,10)
    k.box(0,1.419,.379*s,3.64,.023,.022,silver,49)
    for(const x of [-1.773,-.466,.466,1.773]){
      k.add('pole',x,.975,.379*s,.024,1.121,.024,0xe1b14e,49)
      k.box(x,1.419,.379*s,.033,.061,.033,ink,50)
    }
    for(const x of [-1.536,-.197,.197,1.536]){
      k.box(x,1.369,.379*s,.026,.099,.013,0x46565c,50)
      k.add(grip,x,1.257,.379*s,1,1,1,gold,48)
    }
    for(const j of [-1,0,1]){
      const x=j*1.556,w=j?.755:1.122
      k.add(j?sideBay:longBay,x,.979,.946*s,1,1,1,paper,48,a)
      k.add(j?sideSeal:longSeal,x,1.234,.947*s,1,1,1,rubber,50,a)
      k.add(transitPane,x,1.234,.955*s,w-.102,.575,1,smoke,0,a)
      k.box(x,.685,.989*s,w,.198,.026,color,48)
      k.box(x,.561,.986*s,w,.016,.019,silver,49)
      k.box(x,.506,.767*s,w-.174,.196,.243,0x4b636b,49)
      k.add(bench,x,0,0,w-.124,1,1,j?0x267e8c:0x338d9d,48,a)
      for(const n of j?[0]:[-1,0,1]){
        k.box(x+n*.226,.78,.836*s,.008,.178,.008,0x315d67,50)
      }
    }
    for(const j of [-1,1])k.box(j*1.56,1.234,.989*s,.024,.559,.031,silver,49)
  }
}
