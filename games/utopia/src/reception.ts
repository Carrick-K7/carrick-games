import { BoxGeometry } from 'three'
import { type Kit, custom, gold, ink, cream, paper, iron } from './kit.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'
import { ring, shell, stem, thin, turned } from './civicObjects.ts'
import { design } from './designs.ts'
import type { Lot } from './city.ts'

const palettes = [0x236262,0x376281,0x924c33,0x31564c,0x605173,0x844245]
export const accent = (l:Lot) => palettes[l.kind==='twin'?3:l.kind==='spire'?4:design(l)]
const sides = [-1,1]
const lampshade = turned([[0,0],[.107,0],[.153,.014],[.173,.053],[.174,.187],[.148,.235],[.074,.269],[0,.269]])
const vessel = turned([[0,0],[.153,0],[.157,.031],[.202,.27],[.224,.279],[.226,.32],[.182,.32],[.18,.295],[0,.295]])

export function planter(k:Kit,x:number,z:number,h:number,y:number,foliage:string) {
  k.add(vessel,x,y,z,h,h,h,0xa95435,m.vinyl)
  k.add(stem,x,y+.297*h,z,.367*h,.014*h,.367*h,0x523520)
  for(let i=0;i<3;i++){
    const b=1-i*.243
    k.add(foliage,x,y+(.303+.015*i)*h,z,b*h,h*(.555+.262*i),b*h,
      [0x38755a,0x549151,0x87a045][i],m.leaves,.667*i)
  }
}

export function gate(k: Kit,l:Lot) {
  const c=accent(l),z=-1.427
  for(const s of sides){
    const x=3.214+.537*s
    k.add(thin,x,.248,z,.27,.06,.909,ink,e.dark)
    k.add(shell,x,.544,z,.211,.557,.812,iron,e.steel)
    k.add(thin,x,.84,z,.237,.071,.849,c,e.steel)
    k.add(thin,x,.884,z+.171,.159,.019,.243,ink,e.dark)
    k.add(ring,x,.894,z+.171,.086,.086,.067,0x65efd2,3,0,Math.PI/2)
    k.add(thin,x,.699,z+.411,.149,.048,.013,0x73d5af,3)
    k.add(stem,x-.127*s,.527,z,.061,.501,.061,gold,e.bronze)
    k.add(thin,x-.287*s,.533,z,.288,.401,.024,0x76adb3,e.balustrade(.288,.401))
    k.box(x-.287*s,.569,z+.014,.244,.026,.006,cream)
  }
}

export function sconces(k:Kit,l:Lot,z:number){
  const c=accent(l)
  for(const s of sides){
    const x=s*2.352
    k.add(thin,x,1.571,z+.158,.616,2.497,.091,c,e.steel)
    for(let i=-2;i<=2;i++)k.box(x+.111*i,1.571,z+.221,.038,2.409,.052,gold,e.bronze)
    k.rod(x,2.749,z+.197,x,2.749,z+.692,.043,ink,e.dark,stem)
    k.rod(x,2.749,z+.692,x,2.252,z+.692,.028,gold,e.bronze,stem)
    k.add(lampshade,x,2.041,z+.692,1,1,1,0xffdb97,3)
    for(const y of [2.061,2.269])k.add(stem,x,y,z+.692,.326,.035,.326,gold,e.bronze)
    k.add(stem,x,2.317,z+.692,.143,.066,.143,ink,e.dark)
  }
}

// Keep the folds of the two faces and of the hems in register by warping
// the vertices of a closed solid before the curtains are instanced.
function pleat(){
  const g=new BoxGeometry(1,1,.018,80,16,1),p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const wave=2*Math.PI*(x+.5)*5
    const tie=Math.exp(-32*(y+.078)**2)
    p.setXYZ(i,x*(.974-.277*tie-.048*y)+.109*tie,
      y+.008*Math.cos(wave)*(.5-y),
      z+.105*(1-.59*tie)*Math.sin(wave)+.051*(.5-y))
  }
  g.computeVertexNormals()
  return custom(g)
}
export const curtain=pleat()

export function drapes(k:Kit,span:number,h:number,c:number){
  const y=h+.018, width=span-.79
  k.rod(-width*.5,y,.426,width*.5,y,.426,.041,gold,e.bronze,stem)
  for(const s of sides) {
    const x=s*(width*.5-.414)
    k.rod(x,y,.102,x,y,.426,.046,ink,e.dark,stem)
    k.add(curtain,x,y-1.151,.426,.624,2.234,.49,c,m.side(.624,2.234),s>0?0:Math.PI)
    k.add(shell,x+s*.068,y-1.326,.426,.474,.104,.138,gold,m.edge)
    for(let i=-2;i<=2;i++)
      k.add(ring,x+.117*i,y-.019,.426,.105,.105,.177,gold,e.bronze,Math.PI/2)
  }
}

export function valet(k:Kit,c:number){
  // Foot bench and open luggage rack have distinct, usable footprints.
  for(const s of sides)for(const b of sides){
    k.add(thin,-1.44+s*.711,.357,.492+b*.184,.063,.278,.069,0x89502f,m.upright)
    k.rod(2.967+s*.224,.218,1.096+b*.343,2.967-s*.224,.626,1.096+b*.327,.042,iron,e.steel,stem)
  }
  k.add(thin,-1.44,.477,.492,1.641,.053,.473,0xae7443,m.oak)
  k.add(shell,-1.44,.557,.492,1.681,.119,.507,c,m.seat(1.681,.507))
  for(const s of sides){
    k.add(shell,-1.44+s*.499,.619,.492,.091,.009,.51,gold,m.edge)
    k.rod(2.967+s*.224,.626,.721,2.967+s*.224,.626,1.471,.046,iron,e.steel,stem)
  }
  for(let i=-2;i<=2;i++)k.add(thin,2.967,.651,1.096+i*.143,.47,.019,.083,0x875435,m.oak)
  k.add(shell,2.967,.757,1.096,.442,.193,.644,0x8c5337,m.vinyl)
  k.add(shell,2.967,.86,1.096,.449,.044,.65,0xbd8153,m.vinyl)
  k.add(thin,2.726,.762,1.096,.041,.049,.219,gold,e.bronze)
  k.add(thin,2.954,.89,.971,.178,.017,.117,paper,m.paper)
}
