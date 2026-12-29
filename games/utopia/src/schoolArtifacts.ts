import * as T from 'three'
import { custom, type Kit, cream, ink, paper } from './kit.ts'
import { arc, civicPair, stem, turned, thin } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as m } from './houseSurface.ts'
import fine from './clockCase.json' with {type:'json'}
import coarse from './clockCaseFar.json' with {type:'json'}

function rim(data:typeof fine){
  return custom(new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(data.position,3))
    .setAttribute('normal',new T.Int16BufferAttribute(data.normal,3,true))
    .setIndex(data.index))
}
export const clockCase=civicPair(rim(fine),rim(coarse))
export const enamel=civicPair(custom(new T.CylinderGeometry(.5,.5,1,152)),custom(new T.CylinderGeometry(.5,.5,1,56)))
const brass=0xbb7433,pale=0xfcd98b, si=Math.SQRT1_2
const button=turned([[0,0],[.024,0],[.024,.019],[.022,.022],[.013,.023],[0,.023]],32)
export function clockRim(k:Kit){
  const y=4.6
  k.add(clockCase,0,y,2.9,1.392,1.392,.076,brass,e.bronze)
  for(const a of [-1,1]) for(const b of [-1,1]){
    const x=.654*si*a,v=y+.654*si*b
    k.rod(x,v,2.9,x,v,2.955,.03,ink,e.dark,stem)
    k.add(button,x,v,2.955,1,1,1,pale,e.bronze,0,Math.PI/2)
    k.add(thin,x,v,2.978,.031,.005,.002,ink,e.dark,0,0,a*b*.49)
  }
  k.add(enamel,0,y,2.94,1.214,.052,1.214,0xffefcc,[39,0],0,Math.PI/2)
  // The raised indices stay clear of both hands even at twelve o'clock.
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,major=i%3===0
    k.add(thin,Math.sin(a)*.529,y+Math.cos(a)*.529,2.973,
      major?.053:.028,major?.108:.069,.014,ink,e.dark,0,0,-a)
  }
  k.rod(0,y,2.966,0,y,3.035,.105,brass,e.bronze,stem)
  k.add(button,0,y,3.035,1,1,1,pale,e.bronze,0,Math.PI/2)
}
const sphere=civicPair(custom(new T.SphereGeometry(.5,96,64)),custom(new T.SphereGeometry(.5,28,16)))
const globeStand=turned([[0,0],[.137,0],[.151,.003],[.154,.008],[.154,.022],[.15,.029],
  [.122,.035],[.121,.042],[.074,.049],[.048,.059],[.037,.086],[.033,.136],[.038,.149],
  [.039,.162],[.032,.17],[0,.17]])
const rimArc=arc(Array.from({length:21},(_,i)=>{
  const a=.378+Math.PI*i/20
  return [.258*Math.sin(a),.258*Math.cos(a),0]
}),.011)
export function atlasGlobe(k:Kit,c:number){
  const x=-2.11,y=1.274,z=-.844, ax=Math.sin(.378),ay=Math.cos(.378)
  k.add(globeStand,x,.855,z,1,1,1,0x72452c,m.oak)
  k.add(stem,x,.892,z,.243,.006,.243,pale,e.bronze)
  k.add(rimArc,x,y,z,1,1,1,brass,e.bronze)
  k.rod(x-.271*ax,y-.271*ay,z,x+.271*ax,y+.271*ay,z,.024,ink,e.dark,stem)
  for(const a of [-1,1])k.rod(x+.225*a*ax,y+.225*a*ay,z,x+.246*a*ax,y+.246*a*ay,z,.045,pale,e.bronze,stem)
  k.add(sphere,x,y,z,.44,.44,.44,0x2581ac,[39,1],.18,0,-.378)
  for(let i=0;i<3;i++){
    const v=.855+i*.067,a=.081*i,color=[c,0xd0983f,0xb45734][i]
    k.add(thin,-.725,v+.0335,-.816,.412,.067,.277,color,m.spine,a)
    k.add(thin,-.725,v+.0335,-.816,.381,.042,.285,cream,m.page,a)
    if(i!==2)continue
    k.add(thin,-.725,v+.066,-.816,.213,.002,.137,0xe6be6c,e.bronze,a)
    k.add(thin,-.725,v+.067,-.816,.202,.002,.126,color,m.spine,a)
    k.add(thin,-.725,v+.068,-.816,.133,.002,.014,paper,m.paper,a)
  }
}
