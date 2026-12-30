import { BufferGeometry, Float32BufferAttribute } from 'three'
import { type Kit, custom, paper, ink, cream, gold, iron, glass } from './kit.ts'
import { homesteads } from './islanders.ts'
import { finish } from './finishes.ts'
import { doorLever } from './doorLever.ts'
import { planter, rack, tools } from './gardenProps.ts'
import { westTiles, eastTiles, hipTiles } from './roofTiles.ts'
import { masonry } from './brick.ts'
import { pi } from './math.ts'
import { cafeFinish } from './cafeSurface.ts'

const oak=0x916243,beam=0x68402d,stone=0xada697,lead=0x51565b
const tint=[0x456c61,0x435975,0x8a5532,0x526963,0x7d4632,0x8d6c45,0x4a6869,0x793c35]

function loft(){
  // Section through the two sloping rafters. Share the exact apex and
  // springing points between both end triangles and the long roof sides.
  const p=[],uv=[],index=[]
  for(const x of [-.5,.5])for(const [y,z] of [[0,-.5],[1,0],[0,.5]]){
    p.push(x,y,z)
    uv.push(z,y)
  }
  index.push(2,1,0,3,4,5)
  for(let a=0;a<3;a++){
    const b=(a+1)%3
    index.push(a,b,b+3,a,b+3,a+3)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setIndex(index)
  const faces=g.toNonIndexed()
  faces.computeVertexNormals()
  return custom(faces)
}
export const gable=loft()

function tiledRoof(k:Kit,i:number){
  const {roof}=homesteads[i]
  const near=k.near
  const run=3.243,rise=1.762,apex=4.992
  const slope=Math.atan2(rise,run),l=Math.hypot(run,rise)
  k.add(gable,0,3.264,0,7.227,apex-3.334,6.052,cream,finish.plaster)
  for(const s of [-1,1]){
    const z=s*run/2,y=apex-rise/2
    k.add('b',0,y,z,8.269,.132,l,roof,0,0,slope*s)
    k.box(0,3.21,s*3.205,8.299,.159,.118,beam,finish.rail)
    k.near=true
    k.add(s>0?eastTiles:westTiles,0,y,z,l+.039,1,8.291,roof,[93,0,s,i],-pi/2,0,-s*slope)
    k.box(0,3.18,s*3.342,8.195,.112,.146,lead,[92,4])
    for(const side of [-1,1]){
      k.add('b',4.132*side,y,z,.133,.213,l+.058,paper,finish.stile,0,s*slope)
      k.add('b',3.624*side,4.061,1.427*s,.093,.098,3.27,oak,finish.stile,0,s*slope)
      k.add('b',3.629*side,3.744,.724*s,.089,.081,1.733,oak,finish.rail,0,.521*s)
    }
    for(let j=-6;j<=6;j++)k.add('b',j*.643,3.24,2.921*s,.087,.182,.739,
      oak,finish.stile,0,s*slope)
    const x=(i%3===1?1:-1)*3.435
    k.cyl(x,1.566,s*2.704,.087,2.756,iron,[92,4])
    k.rod(x,2.916,s*2.704,x,3.182,s*3.335,.091,iron,[92,4])
    k.rod(x,.206,s*2.704,x,.106,s*2.981,.091,iron,[92,4])
    for(const height of [.47,1.591,2.74]){
      k.cyl(x,height,s*2.704,.115,.049,ink)
      k.box(x,height,s*2.639,.132,.04,.116,lead)
    }
    k.near=near
  }
  k.rod(-4.188,5.061,0,4.188,5.061,0,.214,roof)
  for(const s of [-1,1]){
    k.box(s*3.639,4.078,0,.083,1.442,.144,beam,finish.stile)
    k.box(s*3.64,3.398,0,.155,.185,5.801,beam,finish.rail)
  }
  if(i%2===0){
    k.box(-1.29,4.123,1.557,1.73,1.362,1.546,cream,finish.plaster)
    k.box(-1.29,4.289,2.347,1.128,.837,.068,glass,[1,2,1,i])
    k.add('wedge',-1.29,5.184,1.58,2.195,.821,2.147,roof)
    k.near=true
    k.add(hipTiles,-1.29,5.184,1.58,2.195,.821,2.147,roof,[93,0,1,i])
    for(const x of [-.601,0,.601])k.box(x-1.29,4.27,2.408,.075,.958,.094,oak,finish.stile)
    for(const y of [3.818,4.721])k.box(-1.29,y,2.408,1.273,.079,.115,oak,finish.rail)
    k.near=near
  }else{
    k.add('b',-4.744,2.16,0,2.83,.123,4.23,roof,0,0,0,.31)
    for(const j of [-1,1]){
      k.box(-5.92,.884,j*1.87,.139,1.787,.139,oak,finish.stile)
      k.box(-5.92,.097,j*1.87,.25,.212,.25,stone)
      k.rod(-5.92,1.313,j*1.87,-5.32,1.903,j*1.87,.1,oak,finish.rail,'b')
    }
    k.near=true
    for(let j=-5;j<=5;j++)k.add('b',-4.744,2.227,j*.401,2.83,.057,.043,ink,[92,4],0,0,.31)
    k.near=near
  }
  // Four masonry returns leave the opening visible from the cable car.
  const x=2.324,z=-1.115,fire=0xb67151
  k.box(x,4.596,z,.717,1.623,.68,fire,masonry(.717,1.623,.68))
  k.box(x,5.418,z,.831,.086,.764,ink)
  for(const sign of [-1,1]){
    k.box(x+.288*sign,5.632,z,.133,.401,.697,fire,masonry(.133,.401,.697))
    k.box(x,5.632,z+.286*sign,.444,.401,.125,fire,masonry(.444,.401,.125))
    k.box(x+.312*sign,5.84,z,.169,.132,.84,lead)
    k.box(x,5.84,z+.32*sign,.456,.132,.2,lead)
  }
}


// This local elevation always faces +Z. Turn the complete sill, ledge,
// handle and light as a unit rather than mirroring their individual shapes.
function elevation(k:Kit,i:number,front:boolean){
  const n=k.near,shade=tint[i],tile=homesteads[i].roof
  const z=2.623
  for(const s of [-1,1]){
    const x=s*2.165
    k.box(x,1.828,z,1.354,1.332,.078,glass,[1,2,1,i+1])
    k.box(x,1.064,2.761,1.724,.144,.416,stone)
    k.box(x,2.556,2.702,1.592,.146,.212,beam,finish.rail)
    k.near=true
    for(const dx of [-.708,0,.708])k.box(x+dx,1.837,2.704,dx?.094:.05,1.447,.114,oak,finish.stile)
    for(const y of [1.155,1.817,2.495])k.box(x,y,2.701,1.479,.056,.124,oak,finish.rail)
    for(const q of [-1,1]){
      const u=x+q*.962
      k.box(u,1.847,2.641,.356,1.424,.081,shade,finish.stile)
      for(let j=0;j<10;j++)k.add('b',u,1.292+.123*j,2.706,
        .332,.086,.053,shade,finish.rail,0,-.419)
      for(const y of [1.237,2.452])k.box(u-q*.049,y,2.73,.294,.046,.042,lead,cafeFinish.brushed)
    }
    for(const q of [-1,1])planter(k,x+q*.349,1.136,2.841,jardiniere(i,q,s))
    k.near=n
    k.box(.59*s,.871,2.657,.137,1.723,.143,beam,finish.stile)
    k.box(.83*s,.859,3.52,.111,1.777,.132,oak,finish.stile)
    k.add('round',.83*s,.124,3.52,.232,.254,.216,stone)
    k.rod(.83*s,1.296,3.52,.83*s,1.777,3.071,.088,oak,finish.rail,'b')
    k.rod(.83*s,1.306,3.52,.468*s,1.711,3.52,.078,oak,finish.rail,'b')
  }
  k.box(0,.036,3.146,1.487,.068,1.167,0xb5a48a)
  k.box(0,.714,z,1.083,1.341,.074,shade,finish.stile)
  k.box(0,1.498,z,1.096,.297,.079,glass,[1,2,1,i])
  k.box(0,1.351,2.68,1.182,.089,.112,beam,finish.rail)
  k.box(0,1.727,3.521,1.92,.125,.178,beam,finish.rail)
  k.add('b',0,1.89,3.159,2.259,.094,1.431,tile,0,0,.116)
  k.near=true
  for(let l=-5;l<=5;l++)k.add('b',l*.209,1.949,3.157,.031,.036,1.443,paper,finish.stile,0,.116)
  for(const s of [-1,1]){
    k.box(s*.244,.722,2.672,.384,1.018,.023,shade,finish.stile)
    for(const y of [.212,.708,1.22])k.box(s*.244,y,2.697,.435,.043,.043,beam,finish.rail)
    for(const x of [-.209,.204])k.box(s*.244+x,.715,2.696,.042,1.052,.042,beam,finish.stile)
    k.box(s*.17,1.513,2.687,.036,.282,.063,paper)
  }
  doorLever(k,.401,.629,2.714,1)
  k.cyl(0,1.737,3.023,.037,.282,ink)
  k.add('round',0,1.594,3.023,.177,.216,.177,gold,9)
  k.cyl(0,1.72,3.023,.268,.058,ink)
  k.cyl(0,1.483,3.023,.213,.038,ink)
  if(front){
    rack(k,2.751,.005,4.918,tint[(i+2)%8])
    rack(k,1.776,.005,4.918,tint[(i+4)%8])
    for(const x of [-3.012,-1.813]){
      k.box(x,.474,4.713,.072,.944,.071,beam,finish.stile)
      k.box(x,.065,4.713,.172,.13,.214,stone)
    }
    for(const y of [.219,.728])k.box(-2.413,y,4.71,1.298,.123,.102,oak,finish.rail)
    for(const [j,x] of [-2.859,-2.564,-2.27].entries()){
      k.cyl(x,.543,4.785,.033,1.033,oak,finish.stile)
      k.add('round',x,1.026,4.785,.057,.118,.055,beam)
      k.add('disc',x,.727,4.82,.069,.038,.061,ink,cafeFinish.brushed,0,pi/2)
      if(j===1){
        k.box(x,.132,4.776,.228,.044,.045,lead)
        for(let b=-3;b<=3;b++)k.rod(x+b*.032,.132,4.776,x+b*.032,.004,4.831,.011,iron)
      }else k.add('round',x,.127,4.776,.152,.248,.034,j?iron:ink,cafeFinish.brushed,0,-.093)
    }
    k.box(-1.934,.132,4.892,.393,.25,.45,oak,finish.rail)
    tools(k,-2.009,.258,4.906,shade)
  }
  k.near=n
}
function jardiniere(i:number,q:number,s:number){
  return [0xee7555,0xeba729,0xffecba,0xa593cf][(i+(q>0?1:0)+(s>0?2:0))%4]
}

// Leave a hat's radius between the first visible farm pose and the door.
export const farmCenter=9.514
export const porchEnd=3.146+1.167/2
export function farmhouse(k:Kit,i:number){
  const {x,s}=homesteads[i]
  const z=s*farmCenter,heading=s===1?0:pi
  k.at(x,0,z,heading)
  k.box(0,.193,0,7.518,.381,5.146,stone)
  k.box(0,1.824,0,7.21,3.032,5.18,i%3?cream:0xf7dca4,finish.plaster)
  k.box(0,3.34,0,7.43,.161,5.65,oak,finish.rail)
  for(const sign of [-1,1]){
    for(const side of [-1,1]){
      k.box(3.557*side,1.732,sign*2.569,.158,3.218,.13,oak,finish.stile)
      k.box(3.558*side,.195,sign*2.573,.198,.393,.14,lead)
    }
    for(const side of [-1,1]){
      const u=side*.678
      k.box(3.626*sign,1.837,u,.107,1.315,1.124,glass,[1,3,1,i])
      k.box(3.68*sign,1.135,u,.291,.131,1.329,stone)
      k.box(3.672*sign,2.554,u,.192,.126,1.319,oak,finish.rail)
      for(const d of [-.564,0,.564])k.box(3.689*sign,1.84,u+d,.092,1.377,.065,oak,finish.stile)
      k.box(3.699*sign,1.841,u,.085,.049,1.117,paper)
    }
  }
  tiledRoof(k,i)
  elevation(k,i,true)
  k.at(x,0,z,heading+pi)
  elevation(k,i,false)
  k.at()
}
