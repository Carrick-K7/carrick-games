import * as T from 'three'
import { type Kit, custom, gold, cream, ink } from './kit.ts'
import { TAU, cos, sin, pi } from './math.ts'
import { goods as f } from './goodsSurface.ts'
import { cafeFinish as glaze } from './cafeSurface.ts'
import { turned, pair, egg, cord, thin, blade } from './marketGeometry.ts'

const bowl=turned([
  [0,.008],[.058,.008],[.063,.001],[.075,0],[.078,.012],[.079,.022],
  [.108,.04],[.143,.073],[.16,.111],[.168,.15],[.171,.156],[.17,.161],
  [.164,.163],[.159,.159],[.154,.146],[.143,.105],[.121,.068],[.097,.048],
  [.072,.036],[0,.036],
],52)
const broth=turned([[0,0],[.147,0],[.151,.009],[.151,.012],[.147,.011],[0,.01]])
const strands=Array.from({length:3},(_,i)=>{
  const p=[]
  for(let j=0;j<67;j++){
    const angle=TAU*j/22+i*2.76
    const r=.032+.067*j/67+.007*sin(angle*4+i)
    p.push([r*cos(angle),.003*sin(angle*4.7+i)+.0029*j/67,r*sin(angle)])
  }
  return cord(p,.0053,100)
})
const springOnion=pair(custom(new T.TorusGeometry(.5,.126,7,16)),custom(new T.TorusGeometry(.5,.126,4,8)))
const eggshell=0xffecba
export function noodles(k:Kit,x:number,y:number,z:number,order:number){
  for(const a of [-1,1]){
    const u=x+a*.181, color=a<0?0x265777:0x3c7561
    k.add(bowl,u,y,z,1,1,1,0xfff5dc,glaze.porcelain)
    k.add(thin,u,y+.156,z,.342,.342,.214,color,glaze.porcelain,0,pi/2)
    k.add(thin,u,y+.141,z,.335,.335,.161,color,glaze.porcelain,0,pi/2)
    k.add(thin,u,y+.025,z,.177,.177,.132,color,glaze.porcelain,0,pi/2)
    k.add(broth,u,y+.119,z,1,1,1,a<0?0xbf742e:0xe5ae58,f.broth)
    for(let i=0;i<3;i++)k.add(strands[i],u,y+.133,z,1,1,1,i?0xf7d18d:0xffe4ad,f.noodle,(i+order)*.49)
    // Halved egg with a raised yolk, two slices, greens and scallion rings.
    k.add(egg,u-.076,y+.145,z-.047,.114,.049,.083,eggshell,f.noodle,-.43)
    k.add(egg,u-.078,y+.165,z-.047,.062,.022,.053,0xff9f21,f.scoop,-.43)
    for(const b of [0,1]){
      k.add(egg,u+.076+b*.019,y+.139+b*.012,z-.066+b*.043,.09,.027,.082,0xc26751,f.rind,.31)
      k.add(egg,u+.076+b*.019,y+.147+b*.012,z-.066+b*.043,.074,.017,.061,0xe69b71,f.pulp,.31)
      k.add(blade,u+.023,y+.132,z+.044,.064,.055,.093,b?0x38623b:0x679447,f.blade,-.91+1.3*b)
    }
    for(let i=0;i<9;i++){
      const t=2.41*i,r=.026+.094*(i%5)/5
      k.add(springOnion,u+r*cos(t),y+.146+(i%3)*.003,z+r*sin(t),
        .017,.017,.014,i%2?0x448356:0x88b949,f.blade,t,pi*.5+.07*i)
    }
    for(const b of [-1,1]){
      const offset=.037+b*.012
      k.rod(u+offset,y+.169,z-.164,u+offset+.018,y+.169,z+.168,.012,ink,glaze.crosspiece)
      k.rod(u+offset+.017,y+.169,z+.127,u+offset+.017,y+.169,z+.151,.013,gold,glaze.brass)
    }
  }
}

const pot=turned([
  [0,.01],[.047,.009],[.053,0],[.065,0],[.07,.008],[.071,.016],[.092,.026],
  [.119,.051],[.128,.084],[.126,.111],[.113,.134],[.095,.153],
  [.071,.163],[.066,.176],[.059,.178],[.05,.176],[.046,.159],[0,.15],
],56)
const lid=turned([[0,0],[.057,0],[.069,.002],[.073,.008],[.069,.013],[.031,.02],[0,.021]],40)
const grip=cord([[-.109,.132,0],[-.17,.149,0],[-.199,.129,0],[-.19,.079,0],[-.146,.046,0],[-.092,.041,0]],.013)
const china=turned([[0,.004],[.029,.004],[.033,0],[.044,0],[.058,.023],[.065,.054],
  [.073,.082],[.076,.087],[.075,.09],[.069,.09],[.062,.072],[.056,.052],[.049,.032],[0,.018]])
// A swept hollow spout. Keep the throat inside the wall and return down
// the bore instead of leaving a solid cap at the pouring end.
function makeSpout(steps:number){
  const path=new T.CatmullRomCurve3([new T.Vector3(.086,.052,0),new T.Vector3(.146,.086,0),
    new T.Vector3(.178,.14,0),new T.Vector3(.196,.167,0),new T.Vector3(.224,.182,0)])
  const geo=new T.BufferGeometry()
  const coords:number[]=[],tri:number[]=[],normals:number[]=[],uv:number[]=[]
  const seq=2*steps+2
  for(let i=0;i<seq;i++){
    const t=i<=steps?i/steps:(seq-1-i)/steps
    const p=path.getPointAt(t),a=path.getTangentAt(t)
    const radius=.019+.035*(1-t)**2+.004*t**7-(i>steps?.006:0)
    for(let j=0;j<=steps;j++){
      const angle=j*TAU/steps, v=cos(angle), w=sin(angle)
      const nx=-a.y*v,ny=a.x*v, flip=i>steps?-1:1
      coords.push(p.x+nx*radius,p.y+ny*radius,w*radius)
      normals.push(nx*flip,ny*flip,flip*w)
      uv.push(j/steps,t)
      if(i===seq-1||j===steps)continue
      const k=i*(steps+1)+j
      tri.push(k,k+1,k+steps+1,k+1,k+steps+2,k+steps+1)
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(tri)
  return custom(geo)
}
const spout=pair(makeSpout(24),makeSpout(8))
export function tea(k:Kit,x:number,y:number,z:number,order:number){
  const u=x-.128,c=order%2?0x486d4f:0x457872
  k.add(pot,u,y,z,1,1,1,c,f.celadon)
  k.add(grip,u,y,z,1,1,1,c,f.celadon)
  k.add(spout,u,y,z,1,1,1,c,f.celadon)
  k.add(lid,u,y+.175,z,1,1,1,c,f.celadon)
  k.add(thin,u,y+.183,z,.146,.146,.129,gold,glaze.brass,0,pi/2)
  k.add(egg,u,y+.203,z,.048,.031,.048,0xbf8542,glaze.brass)
  for(const a of [-1,1]){
    const px=x+.233+.069*a,v=z+.076*a
    k.cyl(px,y+.006,v,.173,.012,0x804526,glaze.slab)
    k.add(china,px,y+.012,v,1,1,1,cream,glaze.porcelain)
    k.add(thin,px,y+.098,v,.15,.15,.108,c,f.celadon,0,pi/2)
    k.cyl(px,y+.077,v,.123,.022,0x89a54e,f.tea)
    k.add(blade,px-.015,y+.087,v,.015,.004,.041,0x527538,f.blade,.95*a)
  }
}
