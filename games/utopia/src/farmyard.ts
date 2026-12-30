import * as T from 'three'
import { custom, type Kit, distantCanopies, ink, cream, iron } from './kit.ts'
import { lathe } from './pottery.ts'
import { elevation as e } from './facadeSurface.ts'
import { finish } from './finishes.ts'
import { eastTiles,westTiles } from './roofTiles.ts'
import { pi, TAU, sin, cos } from './math.ts'

const cedar=0x926342,timber=0x67422a,flax=0xb98f5a
function turned(pts:number[][]){
  const kind=lathe(pts,72)
  distantCanopies.set(kind,lathe(pts,24))
  return kind
}

export const bale=turned([[0,-.653],[.205,-.658],[.353,-.654],[.383,-.643],
  [.398,-.594],[.396,-.482],[.397,0],[.396,.482],[.398,.594],[.381,.641],[.353,.653],[0,.657]])
const strap=turned([[.392,-.024],[.401,-.022],[.401,.022],[.392,.024],[.392,-.024]])
export function hay(k:Kit,s:number,i:number){
  // Three rolls rest on the yard, a fourth sits tangent to both bands.
  const lift=Math.sqrt(.802**2-.411**2)
  for(let j=0;j<4;j++){
    const x=3.271+(j===3?(i%2?-.411:.411):.822*(j-1))
    const y=.401+(j===3?lift:0)
    const z=4.22*s
    k.add(bale,x,y,z,1,1,1,j%2?0xcc9e4a:0xd7a755,[60,6,i,j],0,pi/2)
    for(const dz of [-.432,.432])k.add(strap,x,y,z+dz,1,1,1,timber,finish.stile,0,pi/2)
  }
}

// Four staggered courses and individual coping stones around a single water
// surface. The masonry leaves the bore, rope and hanging bucket unobstructed.
function block(inner:number,outer:number){
  const edge:number[][]=[]
  for(const dir of [1,-1])for(let j=0;j<=8;j++){
    const a=dir*(j/8-.5)*(TAU/16-.011)
    const r=dir===1?outer:inner
    edge.push([r*sin(a),-r*cos(a)])
  }
  const face=new T.Shape(edge.map(([x,y])=>new T.Vector2(x,y)))
  return custom(new T.ExtrudeGeometry(face,{depth:1,bevelEnabled:false})
      .translate(0,0,-.5).rotateX(-pi/2))
}
export const wellStone=block(.683,.897),coping=block(.642,.939)
const spring=turned([[0,.383],[.69,.383],[.69,.539],[0,.539]])
export const bucket=turned([[0,-.143],[.121,-.143],[.167,.113],[.178,.118],
  [.178,.135],[.156,.135],[.154,.112],[.108,-.121],[0,-.121]])
export function well(k:Kit,x:number,z:number,color:number){
  const prev=k.near
  for(let j=0;j<=4;j++){
    const cap=j===4,h=cap?.119:.163
    for(let i=0;i<16;i++){
      const a=TAU*(i+.5*(j%2))/16
      const c=cap?0xc2beac:[0x9e998a,0x999785,0xaba392,0xb1ae9e][(i*3+j*5)%4]
      k.add(cap?coping:wellStone,x,-.008+j*.167+h/2,z,1,h,1,c,e.stone(1,h,1),a)
    }
  }
  k.add(spring,x,0,z,1,1,1,0x336375,[60,7])
  const angle=Math.atan2(.637,1.187)
  for(const s of [-1,1]){
    const dx=x+s*.807
    k.box(dx,1.653,z,.121,1.837,.159,cedar,finish.stile)
    k.add('round',dx,.821,z,.184,.139,.212,ink,e.dark)
    k.rod(dx,2.168,z,dx-.356*s,2.531,z,.073,cedar,finish.stile,'b')
    k.add('b',x,2.584,z+s*.5935,2.43,.092,1.347,color,0,0,s*angle)
    k.near=true
    k.add(s>0?eastTiles:westTiles,x,2.584,z+s*.5935,1.368,.56,2.448,
      color,[93,0,s,x],-pi/2,0,-s*angle)
    for(const side of [1,-1]){
      k.add('b',x+side*1.183,2.54,z+s*.5935,.078,.154,1.398,timber,finish.rail,0,s*angle)
    }
    k.box(x,2.245,z+1.181*s,2.38,.113,.082,timber,finish.rail)
    k.near=prev
  }
  k.box(x,2.507,z,2.167,.143,.186,timber,finish.rail)
  k.box(x,2.913,z,2.494,.101,.137,color)
  k.rod(x-.981,1.89,z,x+1.035,1.89,z,.124,timber,finish.stile)
  k.rod(x-.304,1.89,z,x+.304,1.89,z,.276,cedar,finish.stile)
  for(const sign of [-1,1]){
    k.add('disc',x+sign*.319,1.89,z,.355,.069,.355,timber,finish.stile,0,0,pi/2)
    k.add('disc',x+sign*.883,1.89,z,.201,.067,.201,iron,e.dark,0,0,pi/2)
  }
  k.rod(x+1.036,1.89,z,x+1.036,1.613,z,.055,ink,e.dark)
  k.rod(x+1.034,1.613,z,x+1.269,1.613,z,.067,cedar,finish.stile)
  k.near=true
  for(let i=-6;i<7;i++)k.add('disc',x+i*.041,1.89,z,.309,.038,.309,flax,finish.stile,0,0,pi/2)
  k.near=prev
  k.cyl(x,1.622,z+.143,.025,.546,flax)
  k.add(bucket,x,1.059,z+.143,1,1,1,0x67747b,e.steel)
  for(const sign of [-1,1])k.rod(x+sign*.161,1.161,z+.143,x,1.361,z+.143,.015,ink,e.dark)
}

// A wide, flat crown covers the small jitter of the planting grid. Each
// furrow tapers to the original surface rather than ending on a box face.
function ridge(n:number){
  const rows=[[-.336,.068],[-.303,.087],[-.224,.142],[-.162,.179],[-.094,.203],
    [.094,.203],[.162,.179],[.224,.142],[.303,.087],[.336,.068]]
  const p=[],idx=[],uv=[]
  for(let i=0;i<=n;i++){
    const z=(i/n-.5)*13.13
    const f=Math.min(1,(6.565-Math.abs(z))/.193)
    for(let j=0;j<rows.length;j++){
      const [w,h]=rows[j]
      const swell=Math.abs(w)<=.094?0:sin(z*4.6+j*.312)*.012+cos(z*6.35)*.007
      const a=p.length/3
      p.push(w+swell,.068+f*(h-.068+.48*swell),z)
      uv.push(j/(rows.length-1),i/n)
      if(i&&j)idx.push(a-11,a-1,a,a-11,a,a-10)
    }
  }
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return custom(g)
}
export const bed=ridge(134)
distantCanopies.set(bed,ridge(53))

export function beds(k:Kit,s:number){
  for(let j=-6;j<=6;j++)if(j)k.add(bed,j,0,26.5*s,1,1,1,0x85543a,[60,5,j])
  const prev=k.near
  for(const side of [-1,1]){
    const z=33.54*s
    for(const y of [.287,.582])
      k.add('round',side*3.567,y,z-s*.082,5.398,.108,.073,cream,finish.rail)
    for(let j=0;j<=3;j++){
      const x=side*(.964+1.714*j)
      k.box(x,.392,z,.137,.801,.138,cedar,finish.stile)
      k.add('wedge',x,.833,z,.141,.098,.142,timber,finish.stile)
      k.near=true
      for(const y of [.287,.582])k.add('post',x,y,z-s*.123,.038,.032,.038,iron,e.dark,0,pi/2)
      k.near=prev
    }
  }
}

export const farmSoil=`
    if(V.y==5.){
      spec=lawnFinish(a,n,P,eye,sun,day,wet,1.);
      float dust=noise(P.xz*vec2(.175,.052));
      a*=.744+.27*dust+.098*smoothstep(.111,.214,Q.y);
      a*=1.-.25*wet;
    }else if(V.y==6.){
      vec2 q=Q.xz;
      float radius=length(q);
      float side=1.-smoothstep(.618,.652,abs(Q.y));
      float count=side>.5?173.:236.;
      float cut=1.-smoothstep(.11,.86,length(fwidth(Q))*count);
      float stripe=atan(q.x,q.y+.000041)*48.+3.6*Q.y+V.z;
      float spiral=radius*213.+1.73*sin(stripe/24.);
      float grain=sin(mix(spiral,stripe,side));
      a*=.88+.123*noise(Q.xy*.63)+.108*cut*grain;
      a*=1.-.212*wet;
    }else{
      float rim=1.-smoothstep(.413,.718,length(Q.xz));
      vec3 reflection=reflect(-eye,n);
      a*=.61+.39*rim;
      spec=skyColor(reflection)*(.084+.089*rim);
    }
`
