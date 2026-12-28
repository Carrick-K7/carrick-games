import { lathe } from './pottery.ts'
import { type Kit, shapes, distantCanopies, horizonCanopies, mapCanopies,
  cream, ink, paper, iron, gold } from './kit.ts'
import { elevation as e } from './facadeSurface.ts'
import { TAU, pi } from './math.ts'

const rust=0xd9593e, sea=0x256577, bronze=0xdca75a, navy=0x1c4056

// x is the radial distance from the mast. Keep every profile station at
// every distance so that the window belt never peels off the cabin.
function revolve(name:string,profile:number[][]){
  function lod(n:number){
    const key=lathe(profile,n)
    shapes[key].name=name
    return key
  }
  const key=lod(128)
  distantCanopies.set(key,lod(80))
  horizonCanopies.set(key,lod(48))
  mapCanopies.set(key,lod(32))
  return key
}
export const capsule=revolve('observatory',[
  [0,26.031],[.94,26.031],[1.338,26.082],[1.826,26.239],[2.333,26.474],
  [2.891,26.802],[3.375,27.198],[3.718,27.587],[3.927,27.949],[4.056,28.335],
  [4.113,28.716],[4.06,29.665],[3.968,30.508],[3.89,30.701],[3.635,30.92],
  [3.302,31.131],[2.887,31.284],[2.331,31.415],[1.774,31.47],[.91,31.49],[0,31.49],
])
// Radome spun about the antenna. All of the flanges intersect the
// fibreglass by at least .034 at the lowest circumferential resolution.
export const radome=revolve('radome',Array.from({length:25},(_,i)=>{
  const angle=pi*(i-12)/24
  return [i===0||i===24?0:1.83*Math.cos(angle),1.5*Math.sin(angle)]
}))
const flange=revolve('splice',[
  [.949,-.049],[1,-.049],[1.017,-.032],[1.017,.032],[1,.049],[.949,.049],[.949,-.049],
])
const viewBand=revolve('observatory glazing',[
  [3.905,28.781],[4.122,28.781],[4.263,29.923],[4.245,30.426],[4.218,30.523],[3.905,30.523],[3.905,28.781],
])
const rim=revolve('observatory edge',[
  [3.85,-.072],[4.26,-.072],[4.324,-.058],[4.349,-.027],[4.349,.027],
  [4.324,.058],[4.26,.072],[3.85,.072],[3.85,-.072],
])
function circle(k:Kit,r:number,y:number,diameter:number,color:number,style:number|number[]){
  k.add('ring',0,y,0,2*r,2*r,diameter/.024,color,style,0,pi/2)
}
function platform(k:Kit,y:number,r:number,posts:number){
  k.add('disc',0,y,0,2*r,.108,2*r,0xb2b7ad,e.steel)
  for(const h of [.284,.52])circle(k,r-.067,y+h,.047,paper,e.steel)
  for(let i=0;i<posts;i++){
    const a=i*TAU/posts, x=Math.cos(a), z=Math.sin(a)
    k.cyl(x*(r-.067),y+.28,z*(r-.067),.043,.49,iron,e.steel)
    if(i%2===0)k.rod(x*(r-.14),y-.046,z*(r-.14),x*.52,y-.835,z*.52,.093,iron,e.dark,'b')
  }
}

export function observatory(k:Kit){
  k.add(capsule,0,0,0,1,1,1,0xef664b,e.bronze)
  k.add(viewBand,0,0,0,1,1,1,navy,[e.round,44,1,6])
  for(const y of [28.78,30.519]){
    k.add(rim,0,y,0,1,1,1,bronze,e.bronze)
    circle(k,4.342,y,.073,0xffcb77,9)
  }
  k.add(radome,0,37.41,0,1,1,1,0xe15a39,e.bronze)
  const near=k.near
  k.near=true
  for(let j=-1;j<=1;j++){
    const r=1.83*(j?Math.cos(pi/6):1)
    k.add(flange,0,37.41+j*.75,0,r,j?.637:1,r,j?0xb84227:0xffcc88,e.bronze)
    if(!j)for(let i=0;i<40;i++){
      const a=i*TAU/40
      k.ball(r*1.017*Math.cos(a),37.41,r*1.017*Math.sin(a),.048,.048,.048,iron,e.steel)
    }
  }
  for(const j of [-1,1]){
    k.add('disc',0,37.41+j*1.441,0,1.574,.187,1.574,0xa83e24,e.bronze)
    k.add('disc',0,37.41+j*1.558,0,1.257,.093,1.257,0xf6d08d,e.bronze)
  }
  for(let i=0;i<44;i++){
    const a=i*TAU/44, x=Math.cos(a), z=Math.sin(a)
    k.rod(4.119*x,28.792,4.119*z,4.263*x,29.924,4.263*z,.052,cream,e.steel,'b')
    k.rod(4.263*x,29.895,4.263*z,4.237*x,30.509,4.237*z,.052,cream,e.steel,'b')
    if(i%2)continue
    k.rod(2.311*x,26.431,2.311*z,3.768*x,27.544,3.768*z,.103,0xd1a477,e.bronze,'b')
    k.rod(3.768*x,27.544,3.768*z,4.14*x,28.809,4.14*z,.097,0xa05538,e.bronze,'b')
  }
  platform(k,31.495,2.019,24)
  platform(k,35.638,1.282,16)
  platform(k,24.722,1.766,20)
  for(const y of [4,9.52,15.04,20.56]){
    const x=4.9*(1-.91*(y-.16)/27.84)
    for(const j of [-1,1])for(const h of [-1,1]){
      k.rod(j*x,y,h*x,j*.432,y,h*.432,.238,cream,e.steel,'b')
      k.add('c',j*x,y,h*x,1.043,.212,1.043,rust,e.bronze)
    }
  }
  for(let j=0;j<6;j++){
    const a=j*TAU/6, x=.639*Math.cos(a), z=.639*Math.sin(a)
    k.cyl(x,33.459,z,.113,3.849,iron,e.steel)
    k.cyl(x,33.629,z,.147,1.797,0xf3e2cb,e.steel)
    k.cyl(x,33.656,z,.161,.114,rust,e.bronze)
  }
  for(let i=0;i<6;i++){
    const r=.369-.046*i
    k.cyl(0,39.6+i*1.34,0,2*r,.139,iron,e.steel)
    if(i<2)for(const j of [-1,1])k.box(0,39.552+i*1.34,j*(r+.098),.145,.713,.191,cream,e.steel)
  }
  k.cyl(0,46.04,0,.119,1.621,iron,e.steel)
  k.cyl(0,46.79,0,.373,.164,navy,e.steel)
  k.near=near
}

export function crownDeck(k:Kit,y:number,z:number,w:number,d:number){
  const near=k.near
  k.near=true
  for(const s of [-1,1]){
    k.box(0,y+.147,z+s*(d/2+.074),w-.56,.071,.085,bronze,e.bronze)
    k.box(s*(w/2+.074),y+.147,z,.083,.071,d-.55,bronze,e.bronze)
    for(let i=-3;i<=3;i++){
      const x=i*(w-.921)/6
      k.box(x,y+.336,z+s*(d/2+.024),.043,.425,.049,ink,e.steel)
    }
    const rx=w/2+.024,rz=d/2+.024
    k.box(0,y+.564,z+s*rz,w-.812,.041,.046,cream,e.steel)
    k.box(s*rx,y+.564,z,.046,.041,d-.812,cream,e.steel)
    for(let i=-3;i<=3;i++)
      k.box(s*rx,y+.336,z+i*(d-.921)/6,.049,.425,.043,ink,e.steel)
    for(const h of [-1,1]){
      k.rod(s*(rx-.446),y+.564,z+h*rz,s*rx,y+.564,z+h*(rz-.446),.045,cream,e.steel,'b')
      k.rod(s*(rx-.344),y+.147,z+h*(rz+.05),s*(rx+.05),y+.147,z+h*(rz-.344),.078,bronze,e.bronze,'b')
    }
    for(const h of [-1,1])
      k.box(s*(w/2-.216),y-.112,z+h*(d/2-.205),.237,.584,.234,0xc5d5d2,e.steel)
  }
  k.near=near
}

export function beacon(k:Kit,y:number){
  const near=k.near
  k.near=true
  for(let i=0;i<8;i++){
    const a=i*pi/4, x=Math.cos(a),z=Math.sin(a)
    k.rod(x*1.466,y+.01,z*1.465-1.4,x*.176,63.589,z*.176-1.4,.108,cream,e.steel,'b')
    k.cyl(x*1.463,y+.134,z*1.46-1.4,.32,.26,ink,e.dark)
  }
  for(const h of [60.81,62.065,63.477,64.709,65.966])
    k.cyl(0,h,-1.4,h<64?.694:.361,.132,bronze,e.bronze)
  k.cyl(0,66.281,-1.4,.352,.113,navy,e.steel)
  k.near=near
}

export function skyPot(k:Kit,x:number,y:number,z:number){
  k.add('round',x,y+.122,z,1.472,.241,1.571,cream,e.stone(1.472,.241,1.571))
  k.add('round',x,y+.248,z,1.475,.058,1.573,bronze,e.bronze)
  k.add('round',x,y+.274,z,1.323,.051,1.402,0x664b36)
  const near=k.near
  k.near=true
  const phase=x*.51+z*.72
  for(let j=0;j<13;j++){
    const a=j*TAU/13+phase
    const h=.213+.147*Math.cos(4*a+phase)
    const cx=x+.477*Math.cos(a), cz=z+.508*Math.sin(a)
    k.add('leaf',cx,y+.288+h*.391,cz,.351,h,.396,j%3?0x458254:0x84ae54,0,a)
    if(j%4===0)k.add('leaf',cx,y+.28+h*.86,cz,.185,.108,.146,j%8?0xffe8b4:0xe78a69,0,a)
  }
  k.near=near
}
export function skyWalk(k:Kit,y:number){
  const near=k.near
  k.near=true
  k.add('round',0,y+1.321,.05,1.483,.214,7.556,cream,e.stone(1.483,.214,7.556))
  k.add('round',0,y+1.437,.05,1.486,.057,7.559,bronze,e.bronze)
  k.add('round',0,y+1.468,.05,1.329,.057,7.404,0x664b36)
  for(const s of [-1,1]){
    for(let i=-5;i<=5;i++){
      k.box(s*1.124,y+1.254,i*.827,.692,.064,.799,0xbf945b,63)
      k.box(s*1.508,y+1.448,i*.827,.047,.47,.052,sea,e.steel)
    }
    for(const h of [1.744,1.453])k.box(s*1.505,y+h,0,.065,.043,8.367,bronze,e.bronze)
    k.box(0,y+1.483,s*5.159,3.136,.49,.067,0x6aa8a2,e.balustrade(3.136,.49))
    k.box(0,y+1.762,s*5.159,3.203,.067,.078,cream,e.steel)
    k.box(0,y-.838,s*5.244,3.254,.072,.046,0xfdd581,16)
    for(const d of [-1,0,1])k.box(d*1.483,y+1.478,s*5.159,.057,.502,.103,ink,e.steel)
  }
  k.near=near
}
export function lobby(k:Kit,z:number){
  const near=k.near
  k.near=true
  k.add('round',0,2.213,z+.462,4.753,.16,1.246,0x295362,e.steel)
  k.box(0,2.154,z+1.071,4.373,.05,.046,bronze,e.bronze)
  k.box(0,2.109,z+.818,4.125,.072,.106,0xffdea5,16)
  k.box(0,.227,z+.512,3.956,.038,1.041,0x405964)
  for(const s of [-1,1]){
    k.box(s*1.879,1.145,z+.81,.162,2.009,.155,bronze,e.bronze)
    k.box(s*.596,1.162,z+.092,1.172,1.926,.128,navy,[e.flat,1,1,136])
    for(const x of [1.224,.031])k.box(s*x,1.164,z+.159,.052,1.928,.067,cream,e.steel)
    k.cyl(s*.152,1.037,z+.238,.061,.639,gold,e.bronze)
    for(const y of [.786,1.288])k.box(s*.152,y,z+.186,.041,.053,.122,iron,e.steel)
  }
  k.near=near
}
