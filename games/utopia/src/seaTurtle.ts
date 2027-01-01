import { Skin, swim, type Coat, type Point } from './marineMesh.ts'
import { type Kit, paper } from './kit.ts'
import { cos,sin,pi,TAU } from './math.ts'

type UV=[number,number]
const shell=(u:number,v:number,lift=0):Point=>{
  const dome=Math.max(0,1-u*u-v*v)**.733
  return [.648*u,-.021+(.292+.026*u)*dome+lift,.474*v*(1+.161*u)]
}
const polar=(angle:number,radius:number):UV=>[cos(angle)*radius,sin(angle)*radius]

// Inset each separate shield just inside its footprint. Roll its edge
// into the dark underlying shell. Every vertex, not only the centre, is
// evaluated on the same dome. A thin wet rim catches the sunlight.
function plate(s:Skin,edges:UV[],density:number){
  const n=edges.length
  const u=edges.reduce((t,a)=>t+a[0],0)/n,v=edges.reduce((t,a)=>t+a[1],0)/n
  const outline=[
    [.871,-.016],[.947,-.008],[.963,.002],[.953,.008],[.916,.012],
    [.712,.014],[.519,.016],[.241,.018],
  ]
  const contour=(i:number):UV=>{
    const j=Math.floor(i),a=edges[j%n],b=edges[(j+1)%n]
    const f=i-j
    return [a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])]
  }
  s.section(outline.length-1,n*density,(t,a)=>{
    const [r,h]=outline[Math.round(t*(outline.length-1))]
    const i=a/TAU*n,[x,z]=contour(i)
    const l=contour(i+n-.072),b=contour(i+.072)
    const X=x*.62+.19*(l[0]+b[0]),Z=z*.62+.19*(l[1]+b[1])
    return shell(u+(X-u)*r,v+(Z-v)*r,h)
  },shell(u,v,-.021),shell(u,v,.0185))
}
export function carapace(fine:boolean):Coat[]{
  const out:Coat[]=[]
  const back=new Skin().section(fine?38:16,fine?92:36,(t,a)=>{
    const phi=t*pi*.493,r=cos(phi)
    return shell(r*cos(a),r*sin(a))
  },[0,-.081,0],shell(0,0))
  const under=new Skin().section(fine?28:14,fine?86:32,(t,a)=>{
    const r=cos(t*pi*.49)
    const [x,,z]=shell(r*cos(a),r*sin(a))
    return [x,-.021-.194*sin(t*pi*.49),z]
  },[0,.051,0],[0,-.216,0])
  const rim=new Skin().section(12,fine?106:42,(t,a)=>{
    const r=.958+.05*sin(t*pi)
    const [x,,z]=shell(r*cos(a),r*sin(a))
    return [x,-.056+.068*t,z]
  },[0,-.053,0],[0,.009,0])
  out.push([back.end(),0,0x253f35],[under.end(),1,0xf5d69a],[rim.end(),2,0xabaa68])
  // Five vertebral shields, four paired costals, twenty-two short
  // marginals. End shields follow the outline toward the tail and neck.
  const shields=[new Skin(),new Skin(),new Skin()]
  const row=[-.793,-.498,-.171,.169,.506,.813]
  const half=[.046,.261,.317,.332,.262,.067]
  for(let i=0;i<5;i++){
    const a=row[i],b=row[i+1],x=(a+b)/2
    const left=half[i],right=half[i+1],z=.5*(left+right)+.065
    plate(shields[i%2],[[a,-left],[x,-z],[b,-right],[b,right],[x,z],[a,left]],fine?6:3)
  }
  for(const d of [-1,1]){
    for(let j=0;j<4;j++){
      const i=3-j
      const edge=(a:number)=>polar(d*pi*a/4,.826)
      const span=(q:number):UV=>[(row[q]+row[q+1])*.5,d*((half[q]+half[q+1])*.5+.08)]
      plate(shields[(j+1)%2],[span(i),[row[i+1],d*(half[i+1]+.025)],span(i+1),
        edge(j),edge(j+.5),edge(j+1)],fine?6:3)
    }
  }
  for(let j=0;j<22;j++){
    const t=TAU*j/22,end=t+TAU/22
    plate(shields[2],[polar(t,.834),polar(end,.834),polar(end,.995),
      polar(t+TAU/44,.996),polar(t,.995)],fine?4:2)
  }
  out.push([shields[0].end(),9,0x729159],[shields[1].end(),9,0x587557],[shields[2].end(),10,0x988e4c])
  return out
}

function swimmer(fine:boolean) {
  const out=carapace(fine)
  const skin=0x589570
  const fore=new Skin(),rear=new Skin(),head=new Skin()
  const beak=new Skin(),iris=new Skin(),pupil=new Skin(),glint=new Skin(),smile=new Skin()
  head.oval([.606,-.031,0],[.274,.117,.133],24,28)
  head.section(fine?46:18,fine?44:18,(t,a)=>{
    const f=.17+.861*Math.pow(sin(t*pi),.558)
    const r=f*(1-.518*Math.max(0,t-.62))
    return [.563+.397*t,.041+.149*r*cos(a)+.016*t,.155*r*sin(a)]
  },[.551,.042,0],[.967,.047,0])
  head.oval([-.612,-.048,0],[.156,.053,.074],11,15)
  beak.oval([.812,-.016,0],[.167,.071,.125],fine?28:13,fine?30:13)
  smile.oval([.923,-.005,0],[.057,.0046,.094],11,28)
  for(const d of [-1,1]){
    // The base ring sits inside the shoulder. The swimming phase bends
    // the rest of the limb progressively rather than spinning the joint.
    const curve=(t:number):Point=>[.399-.282*t*t+.055*sin(pi*t),-.071+.025*sin(pi*t),d*(.264+.931*t)]
    fore.section(fine?51:20,fine?26:12,(t,a)=>{
      const [x,y,z]=curve(t)
      const w=.173*(.117+.977*Math.pow(sin(pi*t),.618))*(1.3-.661*t)
      return [x+w*cos(a),y+.039*w*sin(3.*a)+.043*sin(a)*(.13+sin(pi*t))-.176*w*cos(a),z]
    },curve(0),curve(1))
    const hip=(t:number):Point=>[-.359-.363*t,-.071+.019*t,d*(.181+.34*t)]
    rear.section(fine?27:14,fine?23:11,(t,a)=>{
      const [x,y,z]=hip(t)
      const f=.12+.91*Math.pow(sin(t*pi),.491)
      return [x+.113*f*cos(a),y+.054*f*sin(a),z]
    },hip(0),hip(1))
    iris.oval([.831,.097,d*.136],[.047,.041,.023],14,22)
    pupil.oval([.834,.096,d*.151],[.032,.034,.016],11,21)
    glint.oval([.842,.107,d*.165],[.0075,.0075,.005],7,14)
    smile.oval([.94,.104,d*.039],[.014,.008,.007],9,14)
  }
  out.push([head.end(),11,skin],[fore.end(),12,skin],[rear.end(),13,0x6a9261],
    [beak.end(),14,0xeedba7],[iris.end(),4,0xb69355],[pupil.end(),5,0x172d34],
    [glint.end(),7,paper],[smile.end(),6,0x4a4531])
  return out
}

export function turtle(k:Kit,t:number){
  swim(k,swimmer,28,t)
}
