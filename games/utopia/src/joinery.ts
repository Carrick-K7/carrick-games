import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { type Kit, custom, cream, ink, gold, iron } from './kit.ts'
import { pi, rand } from './math.ts'
import { lathe } from './pottery.ts'
import { cafeFinish as glaze } from './cafeSurface.ts'
import { furnishing as f } from './houseSurface.ts'

const oak=0xc28656,teak=0x865235
const rounded=custom(new RoundedBoxGeometry(1,1,1,3,.102))
const curved=custom(new RoundedBoxGeometry(1,1,1,4,.227))

export function bookcase(k:Kit,x:number,y:number,z:number,seed:number,s:number,span=1) {
  const r=rand(seed)
  const w=span*1.06
  k.box(x-s*.114,y+.61,z,.034,1.20,w,0x613c2e,f.upright)
  for(const a of [-1,1])k.box(x,y+.612,z+a*(w/2-.018),.31,1.18,.036,teak,f.upright)
  k.add(rounded,x,y+1.213,z,.322,.034,w+.014,oak,f.oak)
  for(let j=0;j<4;j++){
    const base=y+.028+.301*j
    k.add(rounded,x,base,z,.317,.05,w+.013,oak,f.drawer)
    for(let i=0;i<10;i++){
      const h=.128+.111*r(),v=z+(i-4.5)*(w-.084)*.1
      const color=[cream,0x397168,0xe7994d,0x35638a,0xa45043][Math.floor(r()*5)]
      const d=(w-.084)*(.087+.01*Math.sin(i*4+j)), front=x+s*(.146+.015*Math.sin(i*6.5+j))
      const u=front-s*.106,mid=base+.025+h*.5
      k.box(u,mid,v,.185,h-.016,d-.011,0xf1debb,f.page)
      for(const side of [-1,1])
        k.box(u,mid,v+side*(d*.5-.004),.197,h,.008,color,f.paper)
      k.add(curved,front-s*.011,mid,v,.026,h,d,color,f.spine)
      if((i+j)%3===0){
        for(const side of [-1,1]){
          k.box(front+s*.002,mid+side*h*.258,v,.002,.005,d*.74,0xe6bb78,glaze.brass)
        }
      }
    }
  }
}

export function wardrobe(k:Kit,x:number,z:number,s:number){
  k.add(rounded,x,.87,z,.354,1.26,1.26,oak,f.upright)
  k.add(rounded,x,1.488,z,.39,.024,1.287,teak,f.drawer)
  k.box(x,.253,z,.362,.043,1.198,teak,f.drawer)
  for(const side of [-1,1]){
    const u=x+s*.187,v=z+side*.29
    k.add(rounded,u,.87,v,.042,1.19,.555,0xe7c092,f.upright)
    for(const a of [-1,1]){
      k.box(u+s*.024,.872,v+.24*a,.013,1.109,.025,oak,f.upright)
      k.box(u+s*.024,.872+.54*a,v,.013,.029,.47,oak,f.drawer)
      k.rod(u+s*.016,.901+a*.092,v-side*.172,u+s*.042,.901+a*.092,v-side*.172,.021,
        gold,glaze.brass)
      k.add('pole',u+s*.009,.874+a*.38,v+side*.281,.023,.086,.023,teak,glaze.brass)
    }
    k.cyl(u+s*.042,.901,v-side*.172,.021,.208,gold,glaze.brass)
  }
}

const bell=lathe([[.202,-.105],[.209,-.103],[.211,-.098],[.207,-.09],
  [.197,-.086],[.183,-.082],[.166,-.07],[.14,-.046],[.102,.013],
  [.086,.041],[.07,.058],[.048,.064],[.04,.087],[.026,.101],[0,.101]],56)
const ribbed=(()=>{
  const g=new T.CylinderGeometry(.132,.187,.209,160,3,true)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const a=Math.atan2(p.getZ(i),p.getX(i)),d=1+.015*Math.cos(a*40)
    p.setX(i,p.getX(i)*d)
    p.setZ(i,p.getZ(i)*d)
  }
  g.computeVertexNormals()
  return custom(g)
})()

export function pendant(k:Kit,x:number,y:number,z:number,c:number,lit:boolean){
  k.cyl(x,y+.348,z,.022,.471,ink,glaze.paint)
  k.cyl(x,y+.483,z,.117,.041,teak,glaze.paint)
  k.cyl(x,y+.095,z,.091,.079,ink,glaze.brass)
  k.add(bell,x,y,z,1,1,1,c,glaze.paint)
  k.add('lowring',x,y-.102,z,.41,.41,.49,gold,glaze.brass,0,pi/2)
  k.add('disc',x,y-.103,z,.398,.012,.398,cream,glaze.porcelain)
  k.add('disc',x,y-.114,z,.333,.023,.333,lit?0xffdc92:0xd1be9d,lit?[10,3]:0)
}

export function pleated(k:Kit,x:number,y:number,z:number,c:number,lit:boolean) {
  k.add(ribbed,x,y,z,1,1,1,lit?0xf7d9a4:cream,f.shade)
  k.add('disc',x,y,z,.242,.144,.242,lit?0xffce8a:cream,lit?[10,3]:0)
  k.add('disc',x,y+.103,z,.264,.012,.264,cream,glaze.porcelain)
  for(const [h,d] of [[-.104,.373],[.105,.269]])
    k.add('lowring',x,y+h,z,d,d,.519,c,glaze.paint,0,pi/2)
  k.cyl(x,y+.116,z,.028,.023,gold,glaze.brass)
}

export function deck(k:Kit,x:number,z:number,s:number){
  k.add(rounded,x,.876,z,.555,.093,.346,ink,glaze.paint)
  const u=x-s*.069
  k.add('disc',u,.928,z,.312,.016,.312,iron,glaze.brushed)
  k.add('disc',u,.939,z,.307,.009,.307,0x191c27,f.vinyl)
  k.add('disc',u,.944,z,.091,.004,.091,0xf7b157,f.paper)
  k.cyl(u,.951,z,.012,.017,cream,glaze.nickel)
  const base=x+s*.192
  k.cyl(base,.939,z+.108,.063,.036,teak,glaze.brass)
  k.rod(base,.959,z+.108,x+s*.124,.967,z-.051,.013,iron,glaze.nickel)
  k.rod(x+s*.124,.967,z-.051,x+s*.059,.951,z-.084,.014,iron,glaze.nickel)
  k.add(rounded,x+s*.059,.954,z-.084,.029,.018,.02,cream,glaze.paint)
  for(const a of [-1,1]) k.cyl(base+s*a*.031,.93,z-.113,.037,.028,cream,glaze.brushed)
}

// A turned planter with an uninterrupted clay wall, glazed band and inner
// lip. The soil sits inside the lip, with the petioles emerging through it.
const pot=lathe([
  [0,0],[.077,0],[.089,.003],[.093,.009],[.094,.023],[.118,.18],
  [.119,.188],[.126,.191],[.13,.199],[.13,.214],[.126,.223],[.12,.226],
  [.113,.225],[.108,.219],[.107,.199],[.083,.037],[.078,.031],[0,.031],
],48)
const bead=custom(new T.TorusGeometry(.119,.006,9,48).rotateX(-pi/2))
const pad=custom(new T.SphereGeometry(.5,24,16))
export function succulent(k:Kit,x:number,y:number,z:number) {
  k.add(pot,x,y,z,1,1,1,0xc8714e,glaze.porcelain)
  k.add(bead,x,y+.222,z,1,1,1,cream,glaze.porcelain)
  k.add(pad,x,y+.197,z,.217,.025,.217,0x603f2f)
  for(let i=0;i<13;i++){
    const a=i*2.4, r=.071+i%4*.008
    k.add(pad,x+r*Math.cos(a),y+.206,z+r*Math.sin(a),.018,.012,.013,[0xf2d4a7,0xb69785,0x7d5641][i%3],0,a)
  }
  for(let i=0;i<7;i++){
    const a=2.4*i, h=.238+.029*(i%3)
    const c=Math.cos(a), s=Math.sin(a), b=.442+.249*(i%2)
    const r=.016+Math.sin(b)*h*.44
    const cy=y+.205+Math.cos(b)*h*.437
    k.add(pad,x+r*c,cy,z-r*s,.049,h,.106,[0x49734d,0x82a465,0x659161][i%3],f.leaves,a,0,-b)
  }
  k.add(pad,x,y+.353,z,.092,.317,.107,0x6a9046,f.leaves)
  k.cyl(x,y+.491,z,.012,.112,0x5e8531)
  for(let i=0;i<6;i++){
    const a=i*pi/3
    k.add(pad,x+.023*Math.cos(a),y+.549,z-.023*Math.sin(a),.056,.029,.026,0xf18568,f.leaves,a,0,.47)
  }
  k.add(pad,x,y+.556,z,.032,.023,.032,0xfcd35c)
}

export function casement(k:Kit,x:number,y:number,z:number,w:number,c:number) {
  // A translucent reeded privacy light in the back of a street sash.
  // Its inside face stops behind the staff bead and stays out of the door.
  k.box(x,y,z-.028,w,.986,.008,0xb6cfcb,f.reed)
  for(const a of [-1,1]){
    k.add(rounded,x+a*w*.5,y,z-.047,.054,1.033,.062,cream,glaze.paint)
    k.add(rounded,x,y+.493*a,z-.048,w+.07,.048,.064,cream,glaze.paint)
    k.add(rounded,x,y+.472*a,z-.072,w-.027,.013,.019,c,glaze.paint)
  }
  k.add(rounded,x,y,z-.055,.031,.981,.038,cream,glaze.paint)
  k.add(rounded,x,y-.537,z-.082,w+.094,.049,.142,oak,f.oak)
  k.add(rounded,x,y-.097,z-.083,.022,.056,.015,0x986036,glaze.brass)
  k.rod(x,y-.091,z-.086,x+.07,y-.127,z-.109,.014,gold,glaze.brass)
}

const turnedWheel=custom(new T.CylinderGeometry(.5,.5,1,48))
// A painted wood engine and three stamped blocks. Wheels rest on the
// wardrobe cap at 1.500 and all four axle ends sit within the trim.
export function nursery(k:Kit,x:number,z:number) {
  const red=0xd26145, blue=0x35638a, pine=0x397168
  k.add(rounded,x,1.585,z,.175,.061,.369,pine,glaze.paint)
  k.add(rounded,x,1.615,z,.171,.013,.357,oak,f.oak)
  k.add(rounded,x,1.683,z-.107,.157,.138,.124,red,glaze.paint)
  k.add(curved,x,1.754,z-.107,.192,.033,.149,blue,glaze.paint)
  k.rod(x,1.648,z-.055,x,1.648,z+.149,.117,pine,glaze.paint)
  k.rod(x,1.648,z+.139,x,1.648,z+.158,.1,gold,glaze.brass)
  k.rod(x,1.648,z+.156,x,1.648,z+.172,.068,cream,glaze.paint)
  k.cyl(x,1.711,z+.089,.048,.081,red,glaze.paint)
  k.cyl(x,1.751,z+.089,.065,.024,oak,f.oak)
  k.cyl(x,1.764,z+.089,.031,.003,ink)
  for(const a of [-1,1]){
    k.add(rounded,x+a*.078,1.705,z-.112,.006,.053,.06,cream,glaze.paint)
    k.add(curved,x+a*.081,1.705,z-.112,.005,.043,.051,0x608794,glaze.porcelain)
    for(const i of [-1,1]){
      const w=z+i*.115
      k.rod(x+a*.063,1.548,w,x+a*.116,1.548,w,.096,ink,glaze.paint,turnedWheel)
      k.rod(x+a*.11,1.548,w,x+a*.12,1.548,w,.078,red,glaze.paint,turnedWheel)
      k.rod(x+a*.116,1.548,w,x+a*.125,1.548,w,.034,gold,glaze.brass,turnedWheel)
    }
  }
  for(let i=0;i<3;i++){
    const y=1.562+.124*i,b=z-.453,a=i*.217,cs=Math.cos(a),sn=Math.sin(a)
    k.add(rounded,x,y,b,.136,.124,.137,[blue,gold,red][i],glaze.paint,a)
    for(const side of [-1,1]){
      const xx=x+.069*side*cs,zz=b-.069*side*sn
      k.add(rounded,xx,y,zz,.004,.094,.094,cream,glaze.paint,a)
      for(let n=0;n<=i;n++){
        const t=(n-i*.5)*.027
        k.add(pad,xx+side*.003*cs+t*sn,y+t,zz-side*.003*sn+t*cs,.004,.026,.026,[blue,teak,red][i],glaze.paint,a)
      }
    }
  }
}

export function slidingPanel(k:Kit,x:number,z:number,w:number,side:number,cut:boolean) {
  const top=cut?.656:1.98
  const inner=x-side*(w/2-.076)
  // All pulls and battens are on the fixed leaves, clear of the centre.
  k.box(x,cut?.427:1.13,z,w,cut?.39:1.799,.074,cream,f.paper)
  for(const face of [-1,1]){
    for(const y of [.276,top])
      k.add(rounded,x,y,z+face*.045,w,.052,.026,teak,f.drawer)
    for(let i=1;i<5;i++)
      k.box(x+(i/5-.5)*w,(top+.276)*.5,z+face*.042,.014,top-.276,.013,oak,f.upright)
    if(cut)continue
    for(const y of [.753,1.353,1.722])
      k.box(x,y,z+face*.05,w,.024,.014,oak,f.drawer)
    k.add(rounded,inner,1.054,z+face*.048,.054,.183,.019,teak,f.upright)
    k.add(rounded,inner,1.054,z+face*.058,.034,.158,.007,0x4f352c,glaze.paint)
    k.add(curved,inner,1.054,z+face*.062,.013,.124,.006,gold,glaze.brass)
  }
  k.add(rounded,x-side*(w/2-.021),(top+.2315)*.5,z,.059,top-.2315,.119,teak,f.upright)
  k.add(rounded,x,top,z,w,.056,.106,teak,f.drawer)
}
