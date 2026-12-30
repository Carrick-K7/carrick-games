import * as T from 'three'
import { custom, type Kit, glass, cream, distantCanopies } from './kit.ts'
import { finish } from './finishes.ts'
import { lathe } from './pottery.ts'
import { elevation as metal } from './facadeSurface.ts'
import { wear } from './woven.ts'
import { TAU, pi, sin, cos } from './math.ts'

export const mill={x:-268,z:-9,h:9.21,hub:4.36,speed:.39}
const oak=0x986745,tar=0x604833,lead=0x384959,roof=0x336577
const turn=(p:number[][])=>{
  const part=lathe(p,96)
  distantCanopies.set(part,lathe(p,36))
  return part
}
export const tower=turn([[0,.052],[3.36,.052],[3.36,.342],[3.318,.388],[2.176,10.708],[0,10.708]])
const foot=turn([[0,-.042],[3.491,-.042],[3.491,.17],[3.392,.284],[3.392,.611],
  [3.431,.634],[3.431,.716],[3.311,.764],[0,.764]])
const cap=[[0,10.432],[3.014,10.432],[3.112,10.521],[3.112,10.644],[2.941,10.709],
  [2.742,10.891],[2.513,11.217],[2.263,11.698],[1.959,12.276],[1.608,12.774],
  [1.172,13.194],[.714,13.511],[.286,13.738],[.117,13.839],[0,13.857]]
export const millRoof=turn(cap)
const eaves=turn([[0,-.178],[2.266,-.178],[2.361,-.14],[2.361,-.043],[2.305,.024],
                  [2.618,.092],[2.618,.169],[2.513,.202],[0,.202]])
const axle=turn([[0,-.5],[.37,-.5],[.48,-.488],[.5,-.472],[.5,.471],[.478,.499],[0,.5]])
const bracket=turn([[0,-.5],[.469,-.5],[.5,-.422],[.5,.423],[.476,.5],[0,.5]])
export const hub=turn([[0,-.344],[.492,-.344],[.566,-.302],[.576,-.239],[.575,.284],
  [.526,.339],[.459,.353],[.382,.403],[.239,.455],[.088,.473],[0,.476]])
const rot=new T.Matrix4()
const ledge=(h:number)=>3.318-(h-.388)*(1.142/10.32)

export function millHouse(k:Kit){
  const {x,z,h,hub:d}=mill
  k.at(x,0,z)
  k.add(tower,0,0,0,1,1,1,cream,finish.plaster)
  k.add(foot,0,0,0,1,1,1,0x969788,metal.stone(1,1,1))
  k.add(eaves,0,10.262,0,1,1,1,tar,finish.rail)
  k.add(millRoof,0,0,0,1,1,1,roof,metal.dark)
  k.cyl(0,13.88,0,.237,.373,lead,metal.dark)
  k.ball(0,14.032,0,.242,.275,.242,0xb59552,metal.bronze)
  // The shaft is carried by the reinforced front wall, behind the rotor.
  k.add(axle,0,h,(d+1.724)*.5, .49,d-1.724,.49,tar,finish.stile,0,pi/2)
  k.add(bracket,0,h,2.305,1.394,.449,1.394,oak,finish.stile,0,pi/2)
  k.add(bracket,0,h,2.607,.918,.244,.918,lead,metal.dark,0,pi/2)
  k.add(bracket,0,h,d-.44,.748,.324,.748,lead,metal.dark,0,pi/2)
  const prev=k.near
  k.near=true
  for(let i=0;i<20;i++){
    const a=TAU*i/20
    const q=sin(a),r=cos(a)
    for(let j=4;j<cap.length-1;j++){
      const [u,y]=cap[j], [v,w]=cap[j+1]
      k.rod(q*u,y,r*u,q*v,w,r*v,.038,0x588291,metal.dark)
    }
    k.add('b',2.425*q,10.275,2.425*r,.143,.114,.912,oak,finish.stile,a,-.226)
  }
  for(let i=0;i<12;i++){
    const a=TAU*i/12
    k.add('post',.56*sin(a),h+.56*cos(a),2.545,.111,.073,.111,0xaa936e,metal.bronze,0,pi/2)
  }
  k.near=prev
  const slope=-Math.atan(1.142/10.32)
  for(let level=0;level<2;level++)for(let i=0;i<8;i++){
    if(level&&i===0)continue
    const a=TAU*i/8, y=level?8.019:4.783,r=ledge(y)
    k.at(x+sin(a)*r,y,z+cos(a)*r,a)
    k.base.multiply(rot.makeRotationX(slope))
    k.box(0,0,.016,.913,1.307,.159,tar,finish.stile)
    k.box(0,0,.106,.736,1.117,.034,glass,[1,1,1,i+level*8])
    k.box(0,-.681,.096,1.037,.115,.363,0xcdc5ac,metal.stone(1.037,.115,.363))
    k.near=true
    for(const s of [-1,1]){
      k.box(.403*s,0,.14,.077,1.214,.128,oak,finish.stile)
      k.box(0,.581*s,.14,.831,.069,.132,oak,finish.rail)
    }
    k.box(0,0,.152,.042,1.126,.058,cream,finish.stile)
    k.box(0,.047,.152,.779,.042,.058,cream,finish.rail)
    k.near=prev
  }
  k.at(x,0,z)
  k.box(0,1.56,3.199,1.887,3.101,.377,tar,finish.stile)
  for(const s of [-1,1]){
    k.box(.419*s,1.496,3.406,.813,2.73,.109,oak,finish.stile)
    k.box(.914*s,1.498,3.325,.137,3.037,.319,tar,finish.stile)
  }
  k.box(0,.054,3.612,2.174,.148,1.088,0xbbb69c,metal.stone(2.174,.148,1.088))
  k.box(0,3.062,3.271,2.141,.201,.576,tar,finish.rail)
  k.near=true
  for(const s of [-1,1]){
    for(let j=1;j<=3;j++)k.box(s*(.013+.201*j),1.486,3.466,.012,2.706,.017,tar)
    for(const level of [.506,2.436]){
      k.box(.608*s,level,3.48,.611,.083,.038,lead,metal.dark)
      for(const j of [.384,.626,.83])k.ball(j*s,level,3.504,.039,.039,.024,0xbbaf88,metal.bronze)
    }
    k.add('lowring',s*.14,1.357,3.542,.181,.181,1,0xaf925a,metal.bronze)
    k.ball(s*.14,1.445,3.506,.081,.063,.127,lead,metal.dark)
  }
  k.near=prev
  k.at()
}

// Linen pulled over battens. The windward edge is held by the spar,
// the leeward edge is wider at the tip. A billow returns to zero at
// every batten. Front and back use separate normals and matching UVs.
const width=(u:number)=>.672+.167*u
const radius=(u:number)=>1.923+4.95*u
function fabric(slices:number,cross:number){
  const p=[],uv=[],idx=[]
  for(let side=0;side<2;side++)for(let i=0;i<=slices;i++)for(let j=0;j<=cross;j++){
    const u=i/slices,v=j/cross
    const pocket=sin(pi*9*u)**2
    const y=-.048-(width(u)-.067)*v
    const depth=.155+.066*pocket*sin(pi*v)+.012*sin(5*pi*v)*pocket
    p.push(radius(u),y,depth)
    uv.push(u,v)
    if(!(i&&j))continue
    const k=p.length/3-1
    const a=k-cross-2,b=k-cross-1,c=k-1
    if(side)idx.push(a,c,b,c,k,b)
    else idx.push(a,b,c,c,b,k)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return custom(g)
}
export const sheet=fabric(72,12)
distantCanopies.set(sheet,fabric(18,4))

export function rotor(k:Kit,t:number){
  const {x,z,h,hub:d,speed}=mill
  k.at(x,h,z+d)
  k.add(hub,0,0,0,1,1,1,0x974431,metal.dark)
  k.add('lowring',0,0,.355,.819,.819,1,0xbc944c,metal.bronze)
  for(let i=0;i<4;i++){
    k.at(x,h,z+d)
    k.base.multiply(rot.makeRotationZ(t*speed+pi*.5*i))
    k.box(3.548,0,0,6.669,.183,.181,oak,finish.rail)
    k.add(sheet,0,0,0,1,1,1,0xf6e9c8,wear.cotton)
    for(const r of [.744,1.472]){
      k.box(r,0,0,.151,.201,.208,lead,metal.dark)
      k.add('post',r,0,.126,.068,.064,.068,0xc4bda0,metal.steel,0,pi/2)
    }
    for(let j=0;j<10;j++){
      const u=j/9,w=width(u)
      k.box(radius(u),(.381-w)*.5,.119,.067,w+.44,.072,oak,finish.stile)
    }
    for(const [inner,outer] of [[.361,.361],[-.672,-.839],[-.362,-.445]]){
      k.rod(radius(0),inner,.102,radius(1),outer,.102,.066,tar,finish.rail)
    }
    k.add('post',.27,0,.452,.097,.06,.097,0xd0b465,metal.bronze,0,pi/2)
  }
  k.at()
}
