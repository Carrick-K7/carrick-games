import * as T from 'three'
import { type Kit, custom, gold, cream, ink, iron } from './kit.ts'
import { elevation as e } from './facadeSurface.ts'
import { cafeFinish as finish } from './cafeSurface.ts'
import { turned } from './marketGeometry.ts'
import { TAU } from './math.ts'

const bronze=0xce9246
const base=turned([[0,0],[.227,0],[.233,.006],[.232,.021],[.218,.029],[.132,.043],
  [.104,.069],[.063,.14],[.057,.173],[0,.173]],48)

// The viewer's elevation and bearing are baked into one orthonormal frame
// for every collar, keeping both ends square to its optical axis.
export function viewer(k:Kit,s:number){
  const x=s*3.04,z=-.912,y=.219
  k.add(base,x,y,z,1,1,1,0x2b4458,e.steel)
  k.cyl(x,.922,z,.101,1.073,0x456371,e.steel)
  k.cyl(x,.476,z,.122,.194,bronze,e.bronze)
  for(const h of [.424,.539,1.228,1.346])k.cyl(x,h,z,.136,.023,gold,e.steel)
  k.cyl(x,1.351,z,.199,.112,0x2d4655,e.steel)
  const a=.34*s,b=.186,cs=Math.cos(a),sn=Math.sin(a)
  for(const hand of [-1,1]){
    k.box(x+hand*.173*cs,1.48,z-hand*.173*sn,.051,.339,.151,0xbabdb3,e.steel,a)
    k.add('c',x+hand*.179*cs,1.601,z-hand*.179*sn,.149,.133,.149,iron,e.steel,a,0,Math.PI/2)
    k.add('c',x+hand*.25*cs,1.601,z-hand*.25*sn,.091,.022,.091,bronze,e.bronze,a,0,Math.PI/2)
    k.add('post',x+hand*.266*cs,1.601,z-hand*.266*sn,.048,.014,.048,ink,e.dark,a,0,Math.PI/2)
  }
  const fit=(along:number,w:number,d:number,c:number,f:number|number[])=>{
    k.add('disc',x-along*sn*Math.cos(b),1.601+along*Math.sin(b),z-along*cs*Math.cos(b),
      w,d,w,c,f,a,b-Math.PI/2)
  }
  fit(.038,.266,.637,0x204d62,e.dark)
  fit(-.289,.207,.143,iron,e.steel)
  fit(-.381,.142,.083,ink,e.dark)
  fit(-.424,.101,.005,0x286491,21)
  fit(.339,.282,.163,0xe9dcc2,e.steel)
  fit(.428,.311,.065,0xb78652,e.bronze)
  fit(.459,.253,.006,0x204560,21)
  for(const v of [-.319,-.242,-.149,.228,.268,.379])fit(v,v<-.25?.221:.29,.014,gold,e.bronze)
}

// Three freestanding studies of the bay, each with a different rhythm.
// Derive the plinth contact from the actual tube vertices after lofting.
class Current extends T.Curve<T.Vector3>{
  constructor(readonly n:number){super()}
  getPoint(t:number,point=new T.Vector3()){
    const a=t*TAU
    const r=.548+.088*Math.sin(a*this.n+.41)
    return point.set(r*Math.cos(a),r*1.05*Math.sin(a),.143*Math.sin(this.n*a))
  }
}
const studies=[2,3,5].map(n=>{
  const m=new T.TubeGeometry(new Current(n),128,.048,12,true)
  m.computeBoundingBox()
  const low=m.boundingBox!.min.y
  m.translate(0,-low,0)
  m.name='tidal-study-'+n
  return {shape:custom(m),low}
})
export function exhibition(k:Kit){
  for(let i=-1;i<=1;i++){
    const x=i*2.458,z=.141,{shape,low}=studies[i+1]
    k.add('round',x,.276,z,1.023,.112,1.044,ink,e.dark)
    k.add('round',x,.659,z,.954,.674,.944,cream,e.stone(.954,.674,.944))
    k.add('round',x,.998,z,.991,.022,.987,bronze,e.bronze)
    k.add('round',x,1.018,z,.944,.02,.955,0x473d34,e.dark)
    k.add(shape,x,1.028,z,1,1,1,[0xb67943,0xd5a548,0x789494][i+1],e.bronze,i*.416)
    const orbY=1.028-low
    k.cyl(x,(1.028+orbY)/2,z,.021,orbY-1.028,bronze,e.bronze)
    k.cyl(x,1.046,z,.117,.038,bronze,e.bronze)
    k.ball(x,orbY,z,.421,.421,.421,[0x318881,0xd66644,0x28516f][i+1],finish.porcelain)
    k.box(x,.758,z+.481,.291,.113,.026,0x244e61,e.steel)
    for(let j=-1;j<=1;j++)k.box(x-.008*j,.758+j*.022,z+.495,.219-.029*j,.009,.004,cream)
    for(const s of [-1,1])k.add('c',x+s*.125,.758,z+.498,.012,.01,.012,gold,e.bronze,0,Math.PI/2)
  }
}
