import { Skin, swim, type Tailor, type Point, type Coat } from './marineMesh.ts'
import { sin,cos,pi } from './math.ts'
import { type Kit, cream, paper } from './kit.ts'

type Slice=[number,number,number,number] // length, top, bottom, half beam
const profiles:Slice[][]=[
  [[-.342,.045,-.037,.018],[-.292,.047,-.049,.027],[-.223,.096,-.119,.063],
    [-.137,.149,-.153,.087],[.003,.185,-.188,.105],[.148,.177,-.172,.102],
    [.239,.136,-.148,.089],[.309,.081,-.104,.062],[.349,.041,-.062,.037],[.367,.007,-.028,.018]],
  [[-.343,.034,-.037,.019],[-.29,.056,-.052,.024],[-.237,.123,-.118,.04],
    [-.137,.193,-.184,.067],[.001,.218,-.207,.077],[.137,.197,-.194,.075],
    [.201,.157,-.168,.067],[.274,.102,-.121,.056],[.337,.013,-.084,.031],[.365,-.034,-.064,.017]],
  [[-.341,.04,-.032,.013],[-.293,.047,-.053,.023],[-.236,.153,-.139,.046],
    [-.149,.207,-.202,.057],[.012,.235,-.232,.067],[.127,.213,-.212,.065],
    [.196,.162,-.167,.054],[.251,.097,-.104,.041],[.296,.017,-.067,.029],
    [.367,-.021,-.065,.02],[.39,-.027,-.052,.012]],
]
const paint=[0xff762b,0x2d75f5,0xffdf24]
const ink=0x12263a
const eyes=[[.239,.056,.042],[.237,.051,.038],[.191,.071,.034]]
const section=(id:number,x:number)=>{
  const samples=profiles[id]
  const i=Math.max(0,samples.findIndex(p=>p[0]>x)-1)
  const j=x>=samples.at(-1)![0]?samples.length-2:i
  const [a,b,c,d]=[samples[Math.max(0,j-1)],samples[j],samples[j+1],samples[Math.min(samples.length-1,j+2)]]
  const span=c[0]-b[0],u=(x-b[0])/span
  function cubic(k:number){
    const p=(c[k]-a[k])/(c[0]-a[0])*span,q=(d[k]-b[k])/(d[0]-b[0])*span
    return (1+2*u)*(1-u)*(1-u)*b[k]+u*u*(3-2*u)*c[k]+u*(1-u)*(p*(1-u)-q*u)
  }
  return [cubic(1),cubic(2),cubic(3)]
}
const taper=(t:number)=>.054+.946*Math.pow(Math.max(0,sin(pi*t)),.584)
const bodies:Tailor[]=profiles.map((profile,i)=>fine=>{
  const coats:Coat[]=[]
  const tint=paint[i]
  const back=profile[0][0],front=profile.at(-1)![0],face=profile.at(-1)!
  const snout=.5*(face[1]+face[2])
  const body=new Skin().section(fine?72:31,fine?44:19,(u,a)=>{
    const x=back+(front-back)*u
    const [top,bottom,r]=section(i,x)
    return [x,(top+bottom+(top-bottom)*cos(a))*.5,r*sin(a)]
  },[back-.006,0,0],[front+.006,snout,0])
  coats.push([body.end(),0,tint])
  // Sickle of the blue tang, broad saffron paddle and round clown tail.
  const length=[.209,.238,.229][i],reach=[.145,.184,.152][i]
  const tail=new Skin().section(fine?29:14,fine?52:24,(t,a)=>{
    const v=cos(a),width=.024*(1-.88*t)
    const x=-.304-t*length+t*t*([.047,-.076,.039][i])*(v*v-.466)
    const y=v*(.027+(reach-.027)*sin(t*pi*.482))*(1+.039*v)
    return [x,y,width*sin(a)]
  },[-.29,0,0],[-.304-length-.01,0,0])
  coats.push([tail.end(),1,i===1?0xffd832:tint])
  const crest=new Skin()
  for(const d of [1,-1]){
    const a=d>0?-.279:-.26,b=d>0?.194:.059
    const lift=(d>0?[.053,.077,.157]:[.048,.052,.114])[i]
    const centre=(t:number)=>{
      const x=a+(b-a)*t
      const skin=section(i,x)[d>0?0:1]
      const ripple=.889-.119*cos(t*pi*3.6)+.046*sin(t*51.)
      const h=(lift*ripple+.028)*taper(t)
      return [x,skin+d*(h*.5-.02),h]
    }
    const end=(t:number):Point=>{const [x,y]=centre(t);return [x,y,0]}
    crest.section(fine?61:24,fine?12:7,(t,theta)=>{
      const [x,y,h]=centre(t)
      return [x,y+d*h*.5*cos(theta),.014*taper(t)*sin(theta)]
    },end(0),end(1))
  }
  coats.push([crest.end(),2,tint])
  const fins=new Skin(),iris=new Skin(),pupil=new Skin(),glint=new Skin(),cheek=new Skin()
  const [ex,ey,er]=eyes[i]
  const [top,bot,r]=section(i,ex)
  const ez=r*Math.sqrt(1-((2*ey-top-bot)/(top-bot))**2)
  for(const side of [-1,1]){
    const tilt=side*.186
    iris.oval([ex,ey,side*ez],[er,er,.019],fine?17:6,fine?32:10,tilt)
    pupil.oval([ex+.005,ey+.001,side*(ez+.012)],[er*.764,er*.774,.014],fine?12:5,fine?24:9,tilt)
    if(fine)glint.oval([ex+.011,ey+.012,side*(ez+.024)],[.0067,.0067,.0043],7,12)
    const root=section(i,.124)[2]-.017
    const along=(t:number)=>[.124-.171*t,-.024-.062*t+.018*sin(t*pi),root+.109*t]
    const pin=(t:number):Point=>{const [x,y,z]=along(t);return [x,y,side*z]}
    fins.section(fine?24:11,fine?16:8,(u,a)=>{
      const [x,y,z]=along(u)
      const w=(.022+.053*u)*taper(u)
      return [x-.017*u*cos(a),y+w*cos(a),side*(z+.012*sin(a)*taper(u))]
    },pin(0),pin(1))
    if(fine){
      // Follow the beam of the body at every point of the gill cover.
      const gill=(t:number):Point=>{
        const u=t*1.72-.821
        const x=.164-.043*cos(u),y=-.011+.132*sin(u)
        const [a,b,c]=section(i,x)
        return [x,y,side*c*Math.sqrt(1-((2*y-a-b)/(a-b))**2)]
      }
      cheek.section(23,9,(t,theta)=>{
        const [x,y,z]=gill(t)
        return [x+.0041*taper(t)*cos(theta),y,z+.0033*taper(t)*sin(theta)]
      },gill(0),gill(1))
    }
  }
  coats.push([fins.end(),3,i===1?0xf8dc5d:tint],[iris.end(),4,i===2?cream:0xfec845],
    [pupil.end(),5,ink])
  const mouth=new Skin().oval([front+.005,snout-.006,0],[.008,.0048,face[3]*1.127],7,18)
  coats.push([mouth.end(),6,0x63332b])
  if(fine)coats.push([glint.end(),7,paper],[cheek.end(),8,i===2?0xce7322:0x813728])
  return coats
})
export function reefFish(k:Kit,index:number,t:number,size:number,detail:boolean){
  swim(k,bodies[index],25+index,t,size,detail)
}
