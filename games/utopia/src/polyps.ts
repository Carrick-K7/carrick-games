import * as T from 'three'
import paths from './gyri.json' with { type:'json' }
import { sin,cos,TAU,pi } from './math.ts'

type V=T.Vector3
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
const X=v(1,0,0),Y=v(0,1,0)
type Ring=(angle:number)=>V
type Step=[number,number,number] // radius, height, lighter living edge
type Form=(ring:Step,angle:number,index:number)=>V

// Closed loops have no duplicate seam vertices. UV.x follows growth and
// UV.y sets the tissue gradient. Stems, cups and rock lips share the same
// oriented construction. Cap centres may recede into a hollow cup.
class Colony {
  p:number[]=[]
  uv:number[]=[]
  index:number[]=[]
  constructor(readonly fine:boolean){}
  point(p:V,u:number,y:number){
    this.p.push(p.x,p.y,p.z)
    this.uv.push(u,y)
  }
  loft(sides:number,loops:[Ring,number][],root:V,crown:V){
    const start=this.p.length/3
    for(const [i,[shape,tone]] of loops.entries())for(let j=0;j<sides;j++){
      const p=shape(j*TAU/sides)
      this.point(p,i/(loops.length-1),tone)
      if(i){
        const a=start+(i-1)*sides+j,b=a+(j===sides-1?1-sides:1)
        this.index.push(a,a+sides,b,b,a+sides,b+sides)
      }
    }
    const cap=this.p.length/3
    this.point(root,0,loops[0][1])
    this.point(crown,1,loops.at(-1)![1])
    for(let i=0;i<sides;i++){
      const a=start+i,b=start+(i+1)%sides
      const n=(loops.length-1)*sides
      this.index.push(cap,a,b,cap+1,b+n,a+n)
    }
  }
  turn(n:number,profile:Step[],sweep:Form,foot:V,top:V){
    this.loft(n,profile.map((q,i)=>[a=>sweep(q,a,i),q[2]]),foot,top)
  }
  rod(a:V,b:V,r:number,R:number,tone=.5,detail=0){
    const dir=b.clone().sub(a).normalize()
    const side=(Math.abs(dir.x)>.93?Y:X).clone().cross(dir).normalize()
    const u=dir.clone().cross(side)
    const loop=(p:V,r:number):Ring=>t=>p.clone().addScaledVector(u,r*cos(t)).addScaledVector(side,r*sin(t))
    const rows:[Ring,number][]=[[loop(a,r),.09]]
    if(this.fine)rows.push([loop(b.clone().lerp(a,.16),R*1.08),.47*tone])
    rows.push([loop(b,R),tone])
    this.loft(detail||(this.fine?9:5),rows,a,b)
  }
  finish(){
    const g=new T.BufferGeometry().setIndex(this.index)
      .setAttribute('position',new T.Float32BufferAttribute(this.p,3))
      .setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.computeVertexNormals()
    return g
  }
}
function radial(a:number,r:number,h:number){return v(r*cos(a),h,r*sin(a))}

// Staghorn with uneven growing tips and side buds.
function staghorn(g:Colony){
  const base=v(0,-.052,0)
  const branch=(a:V,b:V,d:number,e:number)=>{
    const fork=a.clone().lerp(b,.646)
    g.rod(a,fork,d,e*1.36,.39)
    g.rod(fork,b,e*1.38,e,.93)
    if(g.fine){
      const axis=b.clone().sub(a).normalize()
      g.rod(b,b.clone().addScaledVector(axis,e*.72),e,.58*e,1)
    }
  }
  g.rod(base,v(0,.247,0),.086,.059)
  for(let i=0;i<8;i++){
    const a=i*2.399,t=i/7,r=.126+.243*t
    const shoulder=radial(a,r,.275+.081*cos(i*2.14)+.228*(1-t))
    const tip=radial(a+.092,r+.067,shoulder.y+.145+.072*cos(i*5.49))
    const foot=v(0,.039+.144*(1-t),0)
    g.rod(foot,shoulder,.046,.031)
    branch(shoulder,tip,.034,.021)
    for(const s of [-1,1]){
      const joint=foot.clone().lerp(shoulder,s===1?.69:.458)
      const twig=radial(a+s*.537,r+.103,.072+.975*shoulder.y+.103*sin(i+2*s))
      const elbow=joint.clone().lerp(twig,.61)
      elbow.y-=.032
      g.rod(joint,elbow,.031,.024,.31)
      branch(elbow,twig,.024,.016)
      if(g.fine){
        const small=elbow.clone().add(radial(a+s*1.34,.05,.071))
        g.rod(elbow,small,.014,.009,.78,6)
      }
    }
  }
}

// Hollow barrel sponges. Both the inner throat and the narrow rolled lip
// are real faces. Darken towards the bottom of each throat.
function tubes(g:Colony){
  for(let i=0;i<7;i++){
    const t=i*TAU/6,x=i===6?0:.276*cos(t),z=i===6?0:.247*sin(t)
    const size=i===6?1.31:.89+.12*sin(5.14*i)
    const h=i===6?.586:.364+.14*sin(2.357*i)
    const axis=(y:number)=>v(x*(1+.9*y),y,z*(1+.78*y))
    const rows:Step[]=[
      [.126,-.084,0],[.109,.061,.17],[.081,h*.68,.378],
      [.119,h*.906,.565],[.128,h*.967,.872],[.114,h,1],
      [.092,h*.989,.805],[.081,h*.912,.149],[.055,h*.545,-.86],[.039,h*.481,-1],
    ]
    g.turn(g.fine?26:11,rows,([r,y],a)=>{
      const ripple=1+.057*cos(5*a+t)+.045*sin(8*a+17*y)
      const p=axis(y).add(radial(a,r*ripple*size,0))
      p.y+=.021*cos(3*a+t)*y+.035*sin(2*a)*y
      return p
    },axis(-.084),axis(h*.47))
  }
}

// Stepped scrolls with distinct underside, scalloped growing rim and a
// central attachment. Outer ridges never close over the next tier.
function plates(g:Colony){
  g.rod(v(0,-.08,0),v(0,.569,0),.128,.047)
  for(let i=0;i<5;i++){
    const h=.058+i*.121,size=.518-.06*i
    const offset=radial(i*2.399,i*.016,h)
    const rows:Step[]=[
      [.088,-.061,.1],[.456,-.048,.209],[.883,.012,.603],
      [.987,.056,.888],[1,.07,1],[.937,.081,.978],
      [.758,.041,.44],[.49,.025,.216],[.107,.011,.141],
    ]
    g.turn(g.fine?64:22,rows,([r,y],a)=>{
      const flutes=.076*sin(7*a+.92*i)+.034*sin(15*a-.47*i)+.058*cos(4*a+.43*i)
      const w=size*r*(1+flutes*r)
      return v(offset.x+w*cos(a),h+y+.034*r*r*sin(5*a+i),offset.z+.877*w*sin(a))
    },offset.clone().add(v(0,-.064,0)),offset.clone().add(v(0,.012,0)))
  }
}

// The grooves grow along an azimuthal map, with one value shared by
// the whole pole. Carve the valley into the silhouette as well as the
// colour field. Both resolutions sample the same 192-square colony.
const relief=Uint8Array.from(paths.flatMap(s=>s.match(/../g)!.map(x=>parseInt(x,16))))
function folds(r:number,a:number){
  const x=95.5+r*cos(a),z=95.5+r*sin(a)
  const i=Math.floor(x)+192*Math.floor(z)
  const u=x%1,v=z%1
  return ((relief[i]*(1-u)+relief[i+1]*u)*(1-v)+
    (relief[i+192]*(1-u)+relief[i+193]*u)*v)/255
}
function brain(g:Colony){
  const rows:Step[]=[],n=g.fine?88:30
  const form=(theta:number,a:number)=>{
    const u=folds((pi*.5-theta)*36.71,a)
    const profile=u*(1.644-.644*u)
    const dome=.023*(profile-.536)
    const r=(.497+dome)*cos(theta),y=.147+(.339+dome)*sin(theta)
    const x=cos(a)*r,z=sin(a)*r
    const p=sin(8*x+4*z)+.61*cos(9*z+6*y)
    const lobes=.048*p+.056*cos(5*a)*r
    return {vertex:v(x*(1+lobes),y+.032*p,z*(.862+lobes)),u}
  }
  const sides=g.fine?192:68
  const start=g.uv.length
  for(let i=0;i<=n;i++){
    const a=(-.264+.756*i/n)*pi
    rows.push([0,a,.378+.269*sin(a)])
  }
  const pole=form(pi*.5,0)
  g.turn(sides,rows,([,a],theta)=>form(a,theta).vertex,v(0,-.107,0),pole.vertex)
  for(let i=0;i<=n;i++)for(let j=0;j<sides;j++)
    g.uv[start+(i*sides+j)*2]=folds((pi*.5-rows[i][1])*36.71,j*TAU/sides)
  g.uv[g.uv.length-2]=pole.u
}

function gorgonian(g:Colony){
  // Every branch starts at its parent. Fork into a broader irregular
  // crown, bending each successive row out of the plane. A subset of
  // lateral veins grow obliquely to a second parent.
  const radialNodes=g.fine?[1,3,5,7,10,14,18,23,29,35,41,48]:[1,3,5,8,12,17,23]
  const depth=radialNodes.length-1
  const root=v(0,.079,0)
  g.rod(v(0,-.043,0),root,.071,.037)
  let parents=[root]
  for(let j=1;j<=depth;j++){
    const count=radialNodes[j]
    const nodes:V[]=[]
    for(let i=0;i<count;i++){
      const noise=sin(9.52*j+5.839*i*i)+.534*cos(6.586*j*i+1.57*i)
      const edge=i===0||i===count-1
      const angle=((i+(edge?0:noise*.183))/(count-1)-.5)*2.29
      const t=(j+.152*noise+.116*sin(14.15*angle+1.16*j))/depth
      const span=angle+.07*sin(3.763*t+2.177*angle)*sin(t*pi)
      const h=t*(.701+.063*cos(6*angle)+.032*sin(13*angle))
      const x=.943*h*sin(span)
      const y=.079+.318*t+h*.578*cos(span)
      const p=v(x,y,.097*sin(7*x+2*t)*t+.073*x+.009*noise)
      nodes.push(p)
      const position=i*(parents.length-1)/(count-1)
      const k=Math.round(position)
      const w=(g.fine?.013:.018)*(1.169-.861*t)
      g.rod(parents[k],p,w*1.136,w,t*.943,g.fine?7:5)
      if(!edge&&j>3){
        const m=k+(position>k?1:-1)
        if(parents[m]&&Math.abs(noise)<.711)
          g.rod(p,parents[m],w*.519,w*.623,t*.732,g.fine?5:4)
        else if(i>0&&noise<.968){
          const q=p.clone().lerp(nodes[i-1],.48)
          q.y+=noise*.014
          g.rod(p,q,w*.483,w*.376,t*.871,5)
          g.rod(q,nodes[i-1],w*.376,w*.486,t*.77,5)
        }
      }
      if(j===depth&&g.fine){
        const bud=p.clone().sub(parents[k]).normalize().multiplyScalar(.022+.005*noise)
        bud.x+=.01
        g.rod(p,p.clone().add(bud),w*.851,w*.527,.986,6)
      }
    }
    parents=nodes
  }
}

function anemone(g:Colony){
  const base:Step[]=[[.113,-.112,.04],[.171,.028,.19],[.309,.126,.31],[.29,.171,.464]]
  g.turn(g.fine?32:13,base,([r,y],a)=>radial(a,r,y),v(0,-.112,0),v(0,.166,0))
  for(let i=0;i<(g.fine?64:39);i++){
    const a=2.397*i,l=Math.sqrt((i+.73)/(g.fine?64:39))
    const path=(t:number)=>radial(a+.19*sin(5*t+i)*t,l*(.244+.227*t)+.026*t*t,
      .154+t*(.469-.21*l+.047*cos(i*5)))
    const w=.013+.004*sin(7*i)
    const n=g.fine?6:3,rows:[Ring,number][]=[]
    for(let j=0;j<=n;j++){
      const t=j/n,p=path(t)
      rows.push([a=>p.clone().add(radial(a,w*(1.5-.59*t),0)),.12+.37*t])
    }
    const top=path(1)
    rows.push([a=>top.clone().add(radial(a,1.52*w,1.38*w)),.824])
    rows.push([a=>top.clone().add(radial(a,.713*w,2.47*w)),1])
    g.loft(g.fine?9:5,rows,path(0),top.clone().add(v(0,2.65*w,0)))
  }
}

// Outer face of a limestone knob, undercut below the living shelf. The
// central pad is planar so any of the six residents can root in it. Match
// the pad, bottom and outer lips at both resolutions.
function knob(g:Colony,seed:number){
  const shape:Step[]=[
    [.52,-.46,.04],[.878,-.137,.052],[.953,-.047,.168],[.868,.123,.239],
    [.753,.163,.187],[.768,.219,.224],[.944,.261,.327],[.974,.339,.481],
    [.934,.371,.632],[.706,.416,.707],[.509,.417,.554],[.357,.417,.309],
  ]
  g.turn(g.fine?58:20,shape,([r,h],a,j)=>{
    const rough=.104*cos(3*a+seed)+.056*cos(7*a-1.2*seed)+.031*sin(11*a+.72*seed)
    const strata=sin(a*5+2.44*seed)+.347*cos(a*12-8*h)
    const reach=r*(1+rough+.023*cos(8*a+12*h))
    const height=h+(j>8?0:.022*strata)
    return v(reach*cos(a)+.147*(height-.41),height,.819*reach*sin(a))
  },v(0,-.48,0),v(0,.417,0))
}

// Elliptic folded sections turn along each leaf. A solid pointed end and
// back face keep the silhouette intact when the diver looks up through it.
function eelgrass(g:Colony,seed:number){
  const leaves=seed?11:14
  for(let j=0;j<leaves;j++){
    const a=j*2.39996+seed,spread=.044+.163*j/leaves
    const h=(.518+.394*sin(1.7*j+1))*(.713+.237*cos(a*1.23))+.273
    const w=.014+.016*(.5+.5*sin(1.57*j+seed))
    const axis=(t:number)=>radial(a,.186*t*t+.055*sin(4.31*t)*t+spread,-.102+(h+.102)*t)
      .add(radial(a+1.57,.041*t*sin(a+t*5.31),0))
    const n=g.fine?13:6,rows:[Ring,number][]=[]
    for(let i=0;i<=n;i++){
      const t=.993*i/n,angle=a+.92*t+.49*sin(a+3.7*t),p=axis(t)
      const width=w*(.59+.55*sin(pi*t))*(1-.91*t*t*t*t)
      rows.push([b=>p.clone().add(radial(angle,width*.193*cos(b),0))
        .add(radial(angle+pi*.5,width*sin(b),0)),t])
    }
    g.loft(g.fine?8:4,rows,axis(0),axis(1))
  }
}

function seastar(g:Colony){
  const rows:Step[]=[[.576,-.094,.21],[.926,-.043,.54],[1,.024,.64],[.921,.094,.883],
    [.649,.136,.92],[.343,.19,1],[.13,.226,.797]]
  g.turn(g.fine?120:40,rows,([r,h],a)=>{
    const star=Math.pow(.5+.5*cos(5*a),3.76)
    const distance=r*(.317+.625*star)
    return radial(a,distance,h*(1.-.53*star*r))
  },v(0,-.118,0),v(0,.237,0))
}

function cockle(g:Colony){
  // Fan from a narrow living hinge to a broad scalloped lip.
  const rows:Step[]=[[.73,-.097,.24],[.95,-.044,.41],[1,.026,.85],
    [.971,.063,1],[.791,.173,.671],[.508,.249,.83],[.157,.31,.46]]
  g.turn(g.fine?108:42,rows,([r,y],a)=>{
    const x=r*cos(a),z=r*sin(a)
    const rib=cos(35* Math.atan2(z,x+1.13))
    return v(x+.037*x*rib,y+.041*r*rib,.804*z*(1+.32*x+.052*rib))
  },v(0,-.125,0),v(0,.311,0))
}

export const species=['staghorn','barrel','scroll','brain','fan','anemone'] as const
export const reefForms=[...species,'ledge','spur','head','ribbon','grass','star','shell'] as const
export type ReefForm=typeof reefForms[number]
const forms:Record<ReefForm,(g:Colony)=>void>={
  staghorn,barrel:tubes,scroll:plates,brain,fan:gorgonian,anemone,
  ledge:g=>knob(g,0),spur:g=>knob(g,2.46),head:g=>knob(g,4.56),
  ribbon:g=>eelgrass(g,0),grass:g=>eelgrass(g,1),star:seastar,shell:cockle
}
export function polypMesh(form:ReefForm,fine:boolean){
  const g=new Colony(fine)
  forms[form](g)
  return g.finish()
}
