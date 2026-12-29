import { BufferGeometry, ExtrudeGeometry, Shape, Vector2, Float32BufferAttribute, Int16BufferAttribute, Matrix4 } from 'three'
import { type Kit, custom, cream, gold, ink, iron } from './kit.ts'
import { civicPair, stem, thin } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'
import { corner, deck, width, pad } from './bridges.ts'
import { pi } from './math.ts'
import fine from './liftVent.json' with {type:'json'}
import coarse from './liftVentFar.json' with {type:'json'}

function casting(data:typeof fine){
  return custom(new BufferGeometry()
    .setAttribute('position',new Float32BufferAttribute(data.position,3))
    .setAttribute('normal',new Int16BufferAttribute(data.normal,3,true))
    .setIndex(data.index))
}
export const louvre=civicPair(casting(fine),casting(coarse))
const sides=[-1,1], teal=0x216672, mint=0x6a9c9b
const yellow=0xe8aa48
// Local +Z is the outside of the lift enclosure. Its carriage roof
// reaches 1.554 above the landing. All the motor hardware sits above it.
export function liftHead(k:Kit,sx:number,sz:number){
  const base=k.base.clone(),near=k.near
  const top=deck+1.91
  k.add(thin,0,deck+1.657,0,1.555,.166,1.557,teal,e.steel)
  for(const angle of [sz>0?0:pi,sx*pi/2]){
    k.base.multiply(new Matrix4().makeRotationY(angle))
    k.add(thin,0,deck+1.665,.807,1.263,.247,.106,ink,e.dark)
    k.add(thin,0,deck+1.665,.869,.615,.27,.032,mint,e.steel)
    k.near=true
    k.box(0,deck+1.665,.8855,.482,.207,.003,ink,e.dark)
    k.add(louvre,0,deck+1.665,.885,.548,.238,.024,cream,e.steel)
    for(const v of [-.069,-.023,.023,.069]){
      k.add('b',0,deck+1.665+v,.903,.421,.007,.049,teal,e.steel,0,.47)
    }
    for(const s of sides){
      for(const t of sides){
        k.add(stem,s*.247,deck+1.665+t*.0905,.892,.012,.017,.012,iron,e.dark,0,pi/2)
        k.add(stem,s*.247,deck+1.665+t*.0905,.905,.024,.009,.024,gold,e.bronze,0,pi/2)
      }
      // Paired shutters, narrow service hatch and guide rollers on the
      // outward faces. Leave both the diagonal approach and top exit open.
      k.add(thin,.448*s,deck+1.665,.872,.165,.175,.035,mint,e.steel)
      for(let i=-2;i<=2;i++)k.box(.448*s,deck+1.665+i*.028,.894,.126,.011,.016,ink,e.dark)
      k.box(.672*s,top-.817,.74,.07,1.454,.051,mint,e.steel)
      for(const y of [.42,1.462,2.292,3.454,4.744]){
        k.add(thin,s*.669,y,.786,.158,.142,.151,teal,e.steel)
        k.add(stem,s*.669,y,.871,.068,.021,.068,gold,e.bronze,0,pi/2)
      }
    }
    // Close the back of the original wayfinding signs with a bevelled trim.
    for(const s of sides)k.box(0,1.83+s*.198,.745,1.378,.033,.041,yellow,e.bronze)
    k.box(0,top+.038,.925,1.721,.028,.017,yellow,e.bronze)
    k.base.copy(base)
    k.near=near
  }
  k.add(thin,0,top+.204,0,1.124,.164,.97,iron,e.steel)
  k.near=true
  for(let i=-3;i<=3;i++)k.box(0,top+.286,i*.118,.978,.048,.056,mint,e.steel)
  for(const s of sides)k.add(thin,s*.692,top+.172,0,.058,.074,1.425,teal,e.steel)
  k.near=near
}

export function girder(k:Kit,plate:number){
  const near=k.near
  const span=corner*2-width
  k.near=true
  for(const s of sides){
    const z=corner+s*(width/2-.037)
    const length=s===1?span:span-2*pad
    const count=Math.ceil(length/1.15)
    k.rod(-length/2,deck+.672,z,length/2,deck+.672,z,.059,yellow,e.bronze,stem)
    for(let i=0;i<=count;i++){
      const x=length*(i/count-.5)
      k.add(thin,x,deck+.054,z,.102,.113,.092,teal,e.steel)
      k.add(thin,x,deck+.334,z,.077,.091,.072,cream,e.steel)
      if(i===count)continue
      const pitch=length/count
      for(let j=1;j<=4;j++){
        const u=x+pitch*j/5
        k.box(u,deck+.337,z,.018,.547,.022,mint,e.steel)
      }
      k.box(x+pitch*.5,deck+.093,z,pitch-.023,.031,.031,teal,e.steel)
    }
    // Recess the web into the original deck. Tie bars do not project
    // below the underside lamps, including those over the expressway.
    const wall=corner+s*(width/2+.039)
    k.box(0,deck-.118,wall-s*.039,span,.083,.053,teal,e.dark)
    for(let j=-3;j<=3;j++){
      const x=j*1.177
      k.add(thin,x,deck-.136,wall,.216,.209,.049,mint,e.steel)
      for(const t of sides)
        k.add(stem,x+t*.061,deck-.133,wall+s*.033,.045,.023,.045,cream,e.steel,0,pi/2)
    }
    k.add(thin,0,deck-.243,z,span,.071,.108,teal,e.steel)
    k.add(thin,0,deck-.083,z+s*.039,span,.043,.095,cream,e.steel)
    for(const x of [-3.02,3.02])
      k.add(thin,x,deck-.261,corner+s*.154,.798,.066,.084,iron,e.steel)
  }
  for(const t of sides){
    const x=t*(plate/2-.116)
    k.add(thin,x,deck+.512,corner+width/2+.019,.131,.104,.134,teal,e.dark)
    k.box(0,deck+.17+t*.343,corner+width/2+.055,plate-.239,.035,.047,cream,e.steel)
  }
  k.near=near
}

// The upper landing meets the flat sides of the floor. Chamfers keep the
// same spans while leaving clearance for the three original guide posts.
const outline=new Shape([
  [-.38,-.49],[.38,-.49],[.49,-.38],[.49,.38],
  [.38,.49],[-.38,.49],[-.49,.38],[-.49,-.38],
].map(([x,z])=>new Vector2(x,z)))
export const carPanel=custom(new ExtrudeGeometry(outline,{
  depth:.866,bevelEnabled:true,bevelThickness:.067,bevelSize:.01,bevelSegments:3,
}).translate(0,0,-.433).rotateX(-pi/2))

export function carriage(k:Kit,sx:number,sz:number){
  k.add(carPanel,0,-.058,0,1.36,.108,1.36,ink,e.dark)
  k.add(carPanel,0,1.52,0,1.32,.068,1.32,cream,e.steel)
  k.add(carPanel,0,-.004,0,1.357,.008,1.357,0xbcb6a7,[46,1.357,1.357])
  for(const y of [.15,.63]){
    k.add(thin,sx*.529,y,0,.043,.056,1.144,gold,e.bronze)
    k.add(thin,0,y,sz*.529,1.144,.056,.043,gold,e.bronze)
  }
  for(const [x,z]of [[sx,sz],[-sx,sz],[sx,-sz]]){
    k.add(thin,x*.529,.743,z*.529,.076,1.492,.076,teal,e.steel)
  }
  k.box(0,1.478,0,.407,.026,.348,0xfef4ce,9)
  k.add(thin,sx*.526,.852,sz*.529,.115,.26,.125,iron,e.steel)
  for(const y of [.806,.898])k.add(stem,sx*.526,y,sz*.464,.053,.009,.053,y>.826?gold:cream,9,0,pi/2)
}
