import * as T from 'three'
import { type Kit, custom, cream, gold } from './kit.ts'
import { TAU, cos, sin } from './math.ts'
import { cafeFinish as enamel } from './cafeSurface.ts'
import { goods } from './goodsSurface.ts'
import { turned, pair, egg, blade, rounded } from './marketGeometry.ts'

const caramel=0xc46b27, butter=0xffce7e
// A scored bun, with three shallow cuts slanting across the crown. Keep
// the lower crust flat on the tray. Use the same profile for both meshes.
function bun(n:number){
  const g=new T.SphereGeometry(.5,n*2,n)
  const p=g.attributes.position
  for(let j=0;j<p.count;j++){
    const x=p.getX(j), y=p.getY(j), z=p.getZ(j)
    const roll=Math.abs(x-.27*z)
    const d=Math.min(roll,Math.abs(roll-.215))
    const cut=.087*Math.exp(-875*d*d-19*z*z)
    p.setY(j,y>0?y-cut*y*2:Math.max(-.298,y*.777))
  }
  g.computeVertexNormals()
  return custom(g)
}
const loaf=pair(bun(28),bun(8))
const tart=turned([[0,0],[.071,0],[.079,.006],[.091,.043],[.09,.049],
  [.087,.051],[.08,.051],[.072,.031],[0,.031]],32)
function plum(k:Kit,x:number,y:number,z:number){
  k.add(tart,x,y,z,1,1,1,0xe3a245,goods.crust)
  k.cyl(x,y+.041,z,.157,.019,cream,enamel.porcelain)
  for(let i=0;i<7;i++){
    const t=TAU*i/7, r=.051
    k.add(egg,x+r*cos(t),y+.069,z+r*sin(t),.047,.046,.045,i%3?0x963553:0xd4544f,goods.rind,t)
  }
  k.add(egg,x,y+.067,z,.062,.064,.062,0xee9552,goods.pulp)
  k.add(blade,x,y+.092,z,.037,.035,.066,0x698437,goods.blade,-1.17)
}
function roll(k:Kit,x:number,y:number,z:number){
  k.add(loaf,x,y+.04172,z,.221,.14,.155,0xd79242,goods.crust)
  // Slight raised lips on the cut edges leave the pale interior visible.
  for(const a of [-1,0,1]){
    const d=a*.215
    for(let i=-6;i<=6;i++){
      const t=i*.028,u=d+t*.27
      const rise=Math.sqrt(.25-u*u-t*t)
      const floor=rise*(1-.174*Math.exp(-19*t*t))
      k.add('orb',x+u*.221,y+.04172+floor*.14,z+t*.155,.011,.007,.011,butter,goods.flour,.36)
    }
  }
}
function croissant(k:Kit,x:number,y:number,z:number){
  // Overlapping turns of dough taper and turn in toward the tips.
  for(let i=-4;i<=4;i++){
    const t=i/4
    const a=t*1.43
    const h=.106-.073*Math.abs(t)**1.55
    k.add(egg,x+.093*sin(a),y+h*.5,z+.063*cos(a)-.037,.063,h,.112-.065*t*t,
      i%2?caramel:0xe19137,goods.crust,a)
    if(i!==4)k.add(egg,x+.093*sin(a+.171),y+h*.495,z+.063*cos(a+.171)-.037,
      .04,h*.99,.106-.071*t*t,butter,goods.flour,a+.171)
  }
}

export function pastry(k:Kit,x:number,y:number,z:number,flavor:number) {
  for(let i=-1;i<=1;i++){
    const u=x+.246*i
    const type=(flavor+1+i)%3
    if(!type)roll(k,u,y,z)
    else if(type===1)croissant(k,u,y,z)
    else plum(k,u,y,z)
  }
}

const apple=turned([[0,.008],[.017,.003],[.024,0],[.038,.003],[.059,.026],
  [.071,.057],[.071,.083],[.067,.098],[.052,.116],[.039,.12],[.028,.12],[.015,.114],[0,.099]])
// Flattened mandarin with a sunken calyx and shallow segment seams.
function tangerine(segments:number){
  const g=new T.SphereGeometry(.5,segments,18)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const r=Math.hypot(x,z), seam=Math.cos(Math.atan2(x,z)*10)
    const radius=1-.032*(seam+.31)*Math.exp(-r*r*9)
    p.setXYZ(i,x*radius,Math.max(-.43,y-.09*Math.exp(-r*r*73)*Math.sign(y)),z*radius)
  }
  g.computeVertexNormals()
  const n=g.attributes.normal
  for(let j=0;j<=18;j++){
    const a=j*(segments+1),b=a+segments
    if(j===0||j===18){
      for(let i=a;i<=b;i++)n.setXYZ(i,0,j===0?1:-1,0)
    }else{
      const north=new T.Vector3().fromBufferAttribute(n,a).add(new T.Vector3().fromBufferAttribute(n,b)).normalize()
      for(const i of [a,b])n.setXYZ(i,north.x,north.y,north.z)
    }
  }
  return custom(g)
}
const orange=pair(tangerine(60),tangerine(20))
const pear=turned([[0,.004],[.016,0],[.039,.003],[.058,.018],[.065,.052],
  [.054,.086],[.036,.114],[.031,.141],[.018,.15],[.011,.149],[0,.146]])
export function produce(k:Kit,x:number,y:number,z:number,order:number){
  for(let i=-1;i<=1;i++){
    const u=x+i*.246,t=(order+i+1)%3
    for(const a of [-1,1]){
      const v=z+a*.077
      if(t===2){
        for(let p=0;p<12;p++){
          const r=.044*Math.sqrt(p/12),b=p*2.4
          k.add('orb',u+r*cos(b),y+.025+.061*Math.max(0,1-r/.04)**2,v+r*sin(b),
            .047,.05,.049,[0x645081,0x604a74,0x933f65,0x73518a][p%4],goods.rind)
        }
        k.rod(u,y+.084,v,u+.027,y+.111,v+.018,.006,0x825831)
        k.add(blade,u,y+.087,v,.057,.052,.069,0x719345,goods.blade,a*1.7)
      }else if(t===0&&a>0){
        k.add(orange,u,y+.05246,v,.147,.122,.147,0xf19030,goods.citrus)
        for(let j=0;j<5;j++)
          k.add(blade,u,y+.102,v,.012,.017,.02,0x667d29,goods.blade,j*TAU/5,-.302)
        k.rod(u,y+.101,v,u+.007,y+.126,v-.005,.007,0x736026)
        k.add(blade,u+.005,y+.119,v-.004,.039,.031,.067,0x618349,goods.blade,-1.11,-.126)
      }else{
        const h=y+(t?.146:.106)
        k.add(t?pear:apple,u,y,v,1,1,1,t?0xbdc957:0xc74536,goods.rind)
        k.rod(u,h-.011,v,u+.011,h+.033,v-.008,.006,0x725034)
        k.add(blade,u+.005,h+.017,v-.004,.038,.026,.063,0x568545,goods.blade,.928*a,-.135)
      }
    }
  }
  for(const a of [-1,1]){
    k.add(rounded,x,y+.028,z+a*.168,.769,.056,.015,0xc2844d,enamel.crosspiece)
    k.add(rounded,x+a*.38,y+.048,z,.017,.096,.336,0x995933,enamel.spindle)
    for(const i of [-1,1]) k.add('orb',x+i*.359,y+.031,z+a*.176,.016,.016,.005,gold,enamel.brass)
    k.box(x+a*.123,y+.017,z,.009,.034,.323,0xefa85f,enamel.spindle)
  }
}
