import * as T from 'three'
import { type Kit, cream, paper, gold, ink, iron, custom, labels, sign } from './kit.ts'
import { type Lot } from './city.ts'
import { design, titleOf } from './designs.ts'
import { elevation as e } from './facadeSurface.ts'
import { westTiles, eastTiles } from './roofTiles.ts'
import { plunge } from './courtyard.ts'
import { shrub } from './botany.ts'
import { coir } from './porchSurface.ts'

const brass=0xbb8947, steel=0xbac9cd, blue=0x23455d
const trim=custom(new T.CylinderGeometry(.5,.5,1,18))
const sides=[-1,1]
const gable=custom(new T.ExtrudeGeometry(
  new T.Shape([new T.Vector2(-.5,0),new T.Vector2(.5,0),new T.Vector2(0,1)]),
  {depth:1,bevelEnabled:false}
).translate(0,0,-.5))

// Keep the original three random draws so that neighbouring planting,
// balconies and the colour of the rear wing survive a visual upgrade.
export function hotelFront(k:Kit,l:Lot,w:number,d:number,r:()=>number) {
  const entry=k.near, style=design(l), front=d/2
  const paint=[0x1f4b66,0x1e686c,0x8b3c27][style]
  const metal=style===1?steel:gold
  const cover=r()<.69?1.095:1.005
  const edge=front+cover-.074
  const half=(w-.18)/2
  k.box(0,1.359,-.229,w-.18,2.336,d-.622,0x395668,[e.flat,7,1,l.id])
  k.box(0,2.446,0,w+.18,.349,d+.12,cream,e.stone(w+.18,.349,d+.12))
  k.box(0,.338,-.191,w,.297,d-.338,iron,e.dark)
  for (const s of sides) {
    const wing=half-1.091
    k.box(s*(1.091+wing/2),1.281,front-.213,wing,2.18,.497,0x3d7484,[e.flat,3,1,l.id+s])
    k.box(s*(1.091+wing/2),.329,front-.162,wing,.282,.49,cream,e.stone(wing,.282,.49))
    for (const u of sides) k.box(s*(w/2-.089),1.31,u*(front-.146),.315,2.24,.407,cream,e.stone(.315,2.24,.407))
    k.box(1.087*s,1.317,front-.192,.217,2.25,.881,cream,e.stone(.217,2.25,.881))
    k.box(.49*s,1.05,front-.283,.976,1.705,.061,0x518ea1,[1,1,1,l.id+s])
    k.box(s*.489,.281,front-.24,.972,.155,.044,paint,e.dark)
    k.box(s*.968,1.035,front-.246,.052,1.678,.069,metal,e.bronze)
  }
  const width=[4.27,4.71,4.49][style]
  k.add(style===1?'round':'b',0,1.979,front+cover/2-.303,width,.222,cover+.606,paint,e.dark)
  k.box(0,2.315,edge,width-.493,.597,.151,paint,e.dark)
  sign(k,0,2.315,edge+.079,width-.65,.578,paint,labels.indexOf(titleOf(l)))
  k.near=true
  for(const y of [2.043,2.587])k.box(0,y,edge+.08,width-.473,.019,.029,metal,e.bronze)
  for(let i=-6;i<=6;i++)
    k.box(i*.189,1.872,front+cover*.43,.158,.026,cover*.97,style===2?0x995029:0xb77e50)
  k.box(0,.195,front+.398,1.808,.011,1.049,0x784f35,coir)
  for(const s of sides) {
    for(const u of [.028,.929])k.box(s*u,1.034,front-.245,.035,1.69,.059,paint,e.dark)
    for(const y of [.701,1.143])k.rod(s*.115,y,front-.266,s*.115,y,front-.151,.039,brass,e.bronze,trim)
    k.rod(s*.115,.687,front-.155,s*.115,1.159,front-.155,.031,metal,e.bronze,trim)
    for(const u of [1.339,1.899,2.459])k.box(s*u,1.352,front+.045,.038,1.805,.047,metal,e.bronze)
    k.box(s*2.106,1.598,front+.041,1.89,.042,.055,paint,e.dark)
    const x=s*(width/2-.339),z=edge-.176
    k.add(style===2?'b':trim,x,1.04,z,.132,1.704,.132,style===2?0x753e33:paint,e.dark)
    for(const y of [.239,1.824])k.add(trim,x,y,z,.205,.097,.205,metal,e.bronze)
    k.box(s*.737,1.858,front+.441,.071,.018,.68,paper,16)
    k.box(s*1.089,1.262,front+.293,.173,.435,.1,paint,e.dark)
    k.add(trim,s*1.089,1.277,front+.361,.119,.276,.119,0xffe7bc,15)
    for(const y of [1.12,1.43])k.add(trim,s*1.089,y,front+.36,.154,.05,.154,brass,e.bronze)
  }
  k.box(-w*.393,.682,front+.284,.534,.99,.259,paint,e.dark)
  k.box(-w*.393,.69,front+.419,.457,.849,.025,brass,e.bronze)
  for(let i=0;i<4;i++)k.box(-w*.393,.502+i*.129,front+.434,.343,.021,.01,cream,3)
  k.add(trim,w*.405,.419,front+.489,.602,.469,.602,cream)
  k.add(trim,w*.405,.632,front+.489,.642,.051,.642,brass,e.bronze)
  k.add(trim,w*.405,.658,front+.489,.567,.018,.567,0x493728)
  shrub(k,w*.405,front+.489,.78,r,.657)
  k.near=entry
}

// Return rail and the sockets are centred on the floor slab, never on
// a translated window. The opposite wing shares the mirrored dimensions.
export function returnRail(k:Kit,x:number,y:number,z:number,w:number,side:number,height:number) {
  const close=k.near
  k.near=true
  for (const s of sides) {
    const u=x+s*(w/2-.03)
    k.box(u,y+height/2,z,.041,height,.047,steel,e.steel)
    k.box(u,y+height/2,z-side*.258,.034,height-.047,.472,0x78abb5,e.balustrade(.472,height-.047))
    k.box(u,y+height,z-side*.251,.052,.044,.551,steel,e.steel)
    k.box(u,y+.013,z,.079,.037,.079,blue,e.dark)
  }
  k.box(x,y+height,z,w,.042,.055,steel,e.steel)
  k.near=close
}

export function pitched(k:Kit,x:number,y:number,z:number,brick:number) {
  const close=k.near,run=1.893,rise=.832
  k.add(gable,x,y+.116,z,run*2,rise,5.564,cream)
  for(const s of sides) {
    const pitch=-s*Math.atan2(rise,run)
    const length=Math.hypot(rise,run)
    const u=x+s*run/2
    k.add('b',u,y+.559,z,length+.016,.119,5.571,brick,0,0,0,pitch)
    k.near=true
    k.add(s<0?westTiles:eastTiles,u,y+.559,z,length+.052,1,5.606,0xb45b36,[93,0,s,x],0,0,pitch)
    k.box(x,y+.396,z+s*2.787,.464,.317,.029,ink)
    for(let i=-2;i<=2;i++)k.add('b',x,y+.394+i*.053,z+s*2.804,.445,.025,.074,brick,0,0,s*.417)
    for (const end of sides) {
      k.add('b',u,y+.543,z+end*2.812,length+.047,.141,.053,cream,0,0,0,pitch)
    }
    k.box(x+s*run,y+.111,z,.085,.108,5.655,iron,e.steel)
    k.near=close
  }
  k.rod(x,y+1.035,z-2.856,x,y+1.035,z+2.856,.188,brick,[93,1,0,x],trim)
  k.near=true
  for(let j=-12;j<=12;j++)k.rod(x,y+1.035,z+j*.226-.016,x,y+1.035,z+j*.226+.016,.203,0x98482c,[93,1,0,j],trim)
  k.near=close
}

export function skyPool(k:Kit,l:Lot,h:number) {
  const frame=k.base.clone(),close=k.near
  k.base.multiply(new T.Matrix4().makeTranslation(-1.35,h-.045,-2.07))
  plunge(k,l)
  k.base.copy(frame)
  // The roof deck begins at h + .115. Leave space for the planters,
  // the ladder at the right edge and the air handling plant behind it.
  k.near=true
  for(const s of sides) {
    k.box(0,h+.392,s*3.086,6.51,.55,.03,0x6ea2af,e.balustrade(6.51,.55))
    for(const y of [.138,.664])k.box(0,h+y,s*3.086,6.535,.039,.058,steel,e.steel)
    for(let i=-4;i<=4;i++)k.box(i*.811,h+.391,s*3.086,.039,.553,.059,steel,e.steel)
    k.box(s*3.572,h+.391,0,.039,.553,5.42,0x649baf,e.balustrade(5.42,.553))
    k.box(s*3.572,h+.664,0,.062,.039,5.42,steel,e.steel)
    k.box(s*3.572,h+.137,0,.062,.039,5.42,steel,e.steel)
    k.box(s*3.572,h+.391,0,.054,.553,.05,steel,e.steel)
    for(const end of sides){
      const width=Math.hypot(.342,.386)
      k.box(s*3.401,h+.392,end*2.893,width,.548,.03,0x6ea2af,e.balustrade(width,.548),
        end*s*Math.atan2(.386,.342))
      for(const y of [.137,.664])
        k.rod(s*3.23,h+y,end*3.086,s*3.572,h+y,end*2.7,.052,steel,e.steel,trim)
      for(let j=1;j<4;j++)k.box(s*3.572,h+.391,end*.9*j,.054,.553,.05,steel,e.steel)
    }
  }
  k.near=close
}

// Pair of hooked straps. Keep the planter and the soil outside the
// balcony glazing. Its back meets the straps just beyond the handrail.
export function sillBox(k:Kit,x:number,y:number,z:number,level:number) {
  const clay=level%2?0xaa502d:0x965b42
  for (const a of sides) {
    const u=x+.307*a
    k.box(u,y+.507,z+.063,.029,.297,.025,iron,e.dark)
    k.box(u,y+.668,z+.013,.029,.029,.129,iron,e.dark)
    k.box(u,y+.625,z-.045,.03,.081,.019,iron,e.dark)
    k.box(u,y+.361,z+.177,.029,.024,.238,iron,e.dark)
  }
  k.add('round',x,y+.455,z+.179,.931,.164,.213,clay)
  k.add('round',x,y+.544,z+.179,.965,.041,.231,clay)
  k.add('round',x,y+.564,z+.179,.917,.014,.201,0x564238)
  for(let i=-3;i<=3;i++){
    const a=.931*i+.64*level
    const u=x+i*.129,v=z+.176+.027*Math.sin(a)
    k.ball(u,y+.611,v,.203,.121+.039*Math.cos(a),.224,i%2?0x608246:0x428657,4)
    if(i%2 || level%2)k.ball(u+.021,y+.671,v+.041,.073,.067,.074,level%2?0xff9a84:0xf2d584)
  }
}
