import * as T from 'three'
import { custom, distantCanopies, gold, iron, type Kit } from './kit.ts'
import { trail } from './places.ts'
import { edge } from './trailFrame.ts'
import type { Ground } from './landform.ts'

const larch=0xb18158,beam=0x815339
const lip=trail.findIndex(q=>q.x===-186 && q.z===-119)
const spans=trail.slice(0,lip+1)
const centre=new T.Vector3(-166,20,-113)
function deck(fine:boolean){
  const p:number[]=[],uv:number[]=[],faces:number[]=[]
  // Top, arrises, drip edge and soffit. Duplicate the corners to keep
  // the top smooth across joints and the underside visibly separate.
  const profile=fine?[
    [-.987,0],[0,0],[.987,0],[1,-.011],[1,-.088],[.977,-.104],
    [.969,-.166],[-.969,-.166],[-.977,-.104],[-1,-.088],[-1,-.011],
  ]:[[-1,0],[0,0],[1,0],[1,-.152],[-1,-.152]]
  const width=profile.length
  let previous=0
  for(const [i,a] of spans.entries()){
    const base=p.length/3
    for(let j=0;j<width;j++)for(const q of [j,(j+1)%width]){
      const [s,drop]=profile[q]
      const b=edge(a,s)
      p.push(b.x-centre.x,b.y+drop-centre.y,b.z-centre.z)
      uv.push(a.run,s*(s<0?a.minus:a.plus))
    }
    if(i){
      for(let j=0;j<width*2;j+=2){
        const b=base+j,c=previous+j
        faces.push(c,c+1,b,b,c+1,b+1)
      }
    }
    previous=base
    if(i===0 || i===lip){
      const middle=p.length/3
      p.push(a.x-centre.x,a.y-.078-centre.y,a.z-centre.z)
      uv.push(a.run,0)
      for(let j=0;j<width*2;j+=2){
        if(i===0)faces.push(middle,base+j,base+j+1)
        else faces.push(middle,base+j+1,base+j)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return custom(g)
}
export const ridgeDeck=deck(true)
distantCanopies.set(ridgeDeck,deck(false))
const stand=0x46515a, stud=0xbeb8a7
export function mountainPath(k:Kit,surface:Ground) {
  k.at().add(ridgeDeck,centre.x,centre.y,centre.z,1,1,1,larch,[60,2])
  const p=trail[0],a=Math.atan2(p.nx,p.nz)
  k.at(p.x,p.y,p.z,a)
  k.box(-.54,-.083,0,1.08,.166,2.14,larch,[60,3])
  for(let j=0;j<4;j++){
    const d=.274-.068*j
    k.box(-1.175-j*.19,d/2-p.y,0,.19,d,2.14,beam)
  }
  k.at()
  for(const sign of [-1,1]){
    const x=p.x-.88*p.nz+sign*p.nx*.873
    const z=p.z+.88*p.nx+sign*p.nz*.873
    const h=p.y-surface(x,z)
    k.cyl(x,p.y-.184-h/2,z,.246,h+.091,stand)
    let prev:ReturnType<typeof edge>|undefined
    let brace:ReturnType<typeof edge>|undefined
    let count=0
    for(const [i,q] of spans.entries()){
      const point=edge(q,.927*sign)
      const {x,y,z}=point
      if(i%2===0){
        const base=edge(q,.81*sign)
        if(brace)k.rod(brace.x,brace.y-.183,brace.z,base.x,y-.183,base.z,.146,beam)
        brace=base
        if(i%6===0){
          const foot=surface(base.x,base.z)
          const end=y-.146
          if(end-foot>.155){
            const h=end-foot+.196
            k.cyl(base.x,end-.5*h,base.z,.187,h,stand)
            k.cyl(base.x,end-.062,base.z,.272,.116,iron)
            k.cyl(base.x,foot+.052,base.z,.336,.359,0x898470)
          }
        }
      }
      if(i%3 && i!==lip && Math.min(q.minus,q.plus)>.825)continue
      const cap=.684
      k.cyl(x,y+.322,z,.066,.718,stand)
      k.cyl(x,y+.023,z,.129,.052,iron)
      k.cyl(x,y+.631,z,.089,.039,stud)
      if(count++%5===1)k.ball(x,y+cap+.032,z,.102,.117,.102,gold,9)
      if(prev){
        for(const h of [cap,.389,.162]){
          k.rod(prev.x,prev.y+h,prev.z,x,y+h,z,h===cap?.069:.023,h===cap?beam:stud)
        }
        k.ball(x,y+cap,z,.073,.073,.073,beam)
      }
      prev=point
    }
  }
}
export const larchShader=`
  // Continuous board stations, aligned across both halves of every turn.
  float run=U.x*6.17;
  float joint=min(fract(run),1.-fract(run));
  float id=floor(run);
  float sampleWidth=max(.0001,fwidth(run));
  vec2 uvWood=vec2(U.y*.017,(run*.036+.014*noise(U.y*vec2(.013,.004)+id*.012)));
  float fibre=noise(uvWood);
  float tint=hash(vec2(id,1.31));
  a*=.729+.32*fibre+.221*tint;
  if(n.y>.33){
    float visible=1.-smoothstep(.29,.93,sampleWidth);
    float seam=1.-smoothstep(0.,.023+sampleWidth*.31,joint);
    a*=1.-.673*visible*seam;
    vec2 d=vec2((fract(run)-.5)*.162,abs(U.y)-.746);
    float hole=length(d);
    float aa=clamp(fwidth(hole),.0001,.013);
    float head=1.-smoothstep(.008-aa,.008+aa,hole);
    a=mix(a,vec3(.224,.197,.151),visible*(1.-smoothstep(.011-aa,.011+aa,hole)));
    a=mix(a,vec3(.53,.551,.543),visible*head);
    float grit=.95+.097*noise(P.xz*.321);
    a*=mix(1.,grit,visible);
    spec+=day*(.064+.212*wet)*pow(max(0.,dot(eye,reflect(-sun,n))),27.);
  }else a*=.77;
`

// Leave an opening to the upper station and another at the final board.
// Timber is fixed down onto paired longitudinal beams and six steel posts.
export function scenicPlatform(k:Kit,surface:Ground) {
  const x0=-193.35, x1=-186, z0=-121.455,z1=-116.625,y=45.03
  const centreX=(x0+x1)*.5,centreZ=(z0+z1)*.5
  k.at()
  k.box(centreX,y-.16,centreZ,x1-x0,.32,z1-z0,larch,[60,3,1])
  k.box(-192.74,44.85,z1+1.62,2.67,.36,3.24,larch,[60,3])
  for(const x of [-193.14,-189.5,-186.24]){
    k.box(x,y-.355,centreZ,.246,.157,4.785,beam)
    for(const z of [-121.28,-116.79]){
      const footing=surface(x,z),h=y-.379-footing
      k.cyl(x,footing+h*.5-.084,z,.28,h+.183,stand)
      k.cyl(x,y-.49,z,.397,.136,stud)
      k.box(x,y-.439,z,.536,.066,.54,iron)
      k.cyl(x,footing,z,.61,.871,0x918b77)
    }
  }
  for(const [a,b,c,d] of [
    [-193.14,-121.28,-186.24,-121.28],
    [-193.14,-116.79,-193.14,-121.28],
    [-191.388,-116.79,-186.24,-116.79],
    [-186.24,-116.79,-186.24,-118.013],
    [-186.24,-121.28,-186.24,-119.987]
  ]) {
    const count=Math.ceil(Math.hypot(c-a,d-b)/1.44)
    for(let j=0;j<=count;j++){
      if(j===count&&c===-193.14&&d===-121.28)continue
      if(!j&&a===-186.24)continue
      const x=a+(c-a)*j/count,z=b+(d-b)*j/count
      k.cyl(x,y+.334,z,.071,.677,stand)
      k.cyl(x,y+.033,z,.174,.075,iron)
      k.cyl(x,y+.639,z,.11,.088,stud)
      k.ball(x,y+.692,z,.107,.107,.107,beam)
    }
    for(const h of [.185,.41,.692])k.rod(a,y+h,b,c,y+h,d,h===.692?.083:.025,h===.692?beam:stud)
  }
  for(const sign of [-1,1]){
    const end=edge(trail[lip],.927*sign)
    k.rod(end.x,y+.684,end.z,-186.24,y+.692,sign<0?-118.013:-119.987,.08,beam)
  }
}
