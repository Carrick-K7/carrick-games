import { Skin, swim, type Coat, type Point } from './marineMesh.ts'
import { type Kit, paper } from './kit.ts'
import { sin, cos, pi } from './math.ts'

const width=1.462
// A single continuous section from one wing tip to the other. Taper the
// trailing edge much sooner than the leading edge for the diamond plan.
function wing(z:number,theta:number):Point{
  const s=Math.abs(z/width)
  const root=Math.exp(-18*s*s)
  const radius=.61*Math.pow(1.023-s,.702)
  const centre=.028-.065*root-.59*s*s
  const arch=.019*s*s-.021*s
  const thickness=.009+.041*(1-s)+.111*root
  const c=cos(theta)
  return [centre+radius*c,arch+thickness*(1+.386*c)*sin(theta),z]
}
function form(fine:boolean){
  const out:Coat[]=[]
  const disc=new Skin().section(fine?138:56,fine?84:36,(t,a)=>wing(width*(2*t-1),a),
    [-.572,-.002,-width-.011],[-.572,-.002,width+.011])
  out.push([disc.end(),0,0x254364])
  const snout=new Skin().section(fine?52:22,fine?64:22,(t,a)=>{
    const o=.14+.943*Math.pow(sin(t*pi),.477)
    const radius=.208*o*(1.16-.384*t)
    return [.224+.609*t,.032-.049*t*t+.112*o*(1.311-.714*t)*cos(a),radius*sin(a)]
  },[.218,.031,0],[.842,-.016,0])
  snout.oval([.744,-.051,0],[.174,.042,.142],fine?23:10,fine?38:16)
  out.push([snout.end(),15,0x2e5573])
  const tail=new Skin().section(fine?92:42,fine?22:8,(t,a)=>{
    const r=.004+.066*(1-t)**2.21
    return [-.486-1.75*t,-.011+.049*t*t+r*cos(a),r*sin(a)]
  },[-.482,-.011,0],[-2.253,.039,0])
  // Short dorsal and two pelvic fins surround the root of the whip.
  tail.section(25,12,(t,a)=>{
    const w=.116*(.082+Math.pow(1-t,.86))
    return [-.603-.14*t+w*cos(a),.036+.186*t,.173*w*sin(a)]
  },[-.603,.031,0],[-.748,.23,0])
  const pupil=new Skin(),iris=new Skin(),glint=new Skin(),incisions=new Skin()
  for(const d of [-1,1]){
    tail.oval([-.538,-.028,.119*d],[.197,.035,.103],fine?20:10,fine?26:10,d*.307)
    iris.oval([.581,.068,.178*d],[.055,.044,.039],15,26)
    pupil.oval([.591,.071,.199*d],[.04,.031,.028],13,24)
    glint.oval([.605,.084,.221*d],[.009,.009,.006],7,12)
    for(let j=0;j<5;j++){
      const slot=(t:number):Point=>{
        const z=d*(.095+.107*t-.012*j)
        const [x,y]=wing(z,pi+1.603+.118*(4-j)+.202*t+.068*sin(t*pi))
        return [x,y,z]
      }
      incisions.section(fine?17:8,fine?10:6,(t,a)=>{
        const [x,y,z]=slot(t)
        const f=.121+.879*sin(t*pi)
        return [x+.009*f*cos(a),y+.006*f*sin(a),z]
      },slot(0),slot(1))
    }
    incisions.oval([.711,-.086,.061*d],[.024,.009,.011],9,14,d*.318)
  }
  incisions.oval([.669,-.084,0],[.012,.009,.089],11,26)
  out.push([tail.end(),16,0x233749],[iris.end(),4,0x78949d],[pupil.end(),5,0x071932],
    [glint.end(),7,paper],[incisions.end(),6,0x263b43])
  return out
}
export function eagleRay(k:Kit,t:number){
  swim(k,form,29,t)
}
